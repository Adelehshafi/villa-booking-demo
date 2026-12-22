<?php

namespace App\Services;

use App\Enums\BookingStatus;
use App\Exceptions\ApiException;
use App\Models\Booking;
use App\Models\OccupiedNight;
use App\Models\Property;
use App\Models\Voucher;
use App\Support\StayRange;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;

class BookingService
{
    public function __construct(private readonly PricingService $pricing) {}

    /**
     * Hold the nights for one guest.
     *
     * Two layers stop a double booking:
     *  1. `lock()` makes requests for the same villa wait for each other, so the
     *     availability check is still true when the rows are written.
     *  2. The unique index on (property_id, night) rejects the second writer even
     *     if some other code path forgets the lock.
     *
     * @param  array{check_in: string, check_out: string, adults: int, children: int, guest_name: string, guest_phone: string, voucher?: string|null, expected_total: int}  $data
     */
    public function hold(Property $property, array $data, string $idempotencyKey): Booking
    {
        $hash = $this->fingerprint($property, $data);

        // A retry after a lost response must return the first booking, not a second one.
        if ($existing = $this->replay($idempotencyKey, $hash)) {
            return $existing;
        }

        $stay = new StayRange($data['check_in'], $data['check_out']);

        try {
            return DB::transaction(function () use ($property, $data, $idempotencyKey, $hash, $stay): Booking {
                $property = $this->lock($property->id);

                // The same request may have finished while this one waited for the lock.
                if ($existing = $this->replay($idempotencyKey, $hash)) {
                    return $existing;
                }

                $this->releaseExpiredHolds($property);

                if ($taken = $this->takenNights($property, $stay)) {
                    throw ApiException::datesUnavailable($taken);
                }

                $quote = $this->pricing->quote(
                    $property,
                    $stay,
                    $data['adults'] + $data['children'],
                    empty($data['voucher']) ? null : Voucher::findValid($data['voucher']),
                );

                // Never silently charge a price the guest has not seen.
                if ($quote['grand_total'] !== $data['expected_total']) {
                    throw ApiException::priceChanged($quote['grand_total']);
                }

                $booking = Booking::create([
                    'code' => $this->newCode(),
                    'property_id' => $property->id,
                    'check_in' => $data['check_in'],
                    'check_out' => $data['check_out'],
                    'adults' => $data['adults'],
                    'children' => $data['children'],
                    'guest_name' => $data['guest_name'],
                    'guest_phone' => $data['guest_phone'],
                    'quote' => $quote,
                    'grand_total' => $quote['grand_total'],
                    'status' => BookingStatus::Held,
                    'expires_at' => now()->addMinutes(config('booking.hold_minutes')),
                    'idempotency_key' => $idempotencyKey,
                    'request_hash' => $hash,
                ]);

                OccupiedNight::insert(array_map(fn (string $night): array => [
                    'property_id' => $property->id,
                    'booking_id' => $booking->id,
                    'night' => $night,
                ], $stay->nights()));

                return $booking;
            }, attempts: 3);
        } catch (UniqueConstraintViolationException $e) {
            // Lost the race on the idempotency key: hand back the winner's booking.
            if ($existing = $this->replay($idempotencyKey, $hash)) {
                return $existing;
            }

            // Otherwise it must be the nights; anything else is a real fault.
            if ($taken = $this->takenNights($property, $stay)) {
                throw ApiException::datesUnavailable($taken);
            }

            throw $e;
        }
    }

    public function confirm(Booking $booking): Booking
    {
        return DB::transaction(function () use ($booking): Booking {
            // Same lock order as hold(): villa first, then booking. No deadlocks.
            $this->lock($booking->property_id);
            $booking = Booking::query()->whereKey($booking->id)->lockForUpdate()->firstOrFail();

            // Payment gateways may call back twice; the second call changes nothing.
            if ($booking->status === BookingStatus::Confirmed) {
                return $booking;
            }

            if ($booking->status === BookingStatus::Expired || $booking->expires_at?->isPast()) {
                throw ApiException::holdExpired();
            }

            $booking->update(['status' => BookingStatus::Confirmed, 'expires_at' => null]);

            return $booking;
        }, attempts: 3);
    }

    /**
     * Lock one villa until the surrounding transaction ends, and read it fresh.
     *
     * A no-op UPDATE is used instead of SELECT ... FOR UPDATE because SQLite ignores
     * the latter: every request would start as a reader and then fail with "database
     * is locked" when it tries to write. An UPDATE takes the row lock on MySQL and
     * PostgreSQL and the write lock on SQLite, so one code path is safe on all three.
     */
    public function lock(int $propertyId): Property
    {
        Property::query()->whereKey($propertyId)->toBase()->update(['id' => $propertyId]);

        return Property::query()->findOrFail($propertyId);
    }

    /** Must run inside a transaction that already holds the villa lock. */
    public function releaseExpiredHolds(Property $property): int
    {
        $ids = $this->expiredHolds()->where('property_id', $property->id)->pluck('id');

        if ($ids->isEmpty()) {
            return 0;
        }

        OccupiedNight::query()->whereIn('booking_id', $ids)->delete();

        return Booking::query()->whereIn('id', $ids)->update(['status' => BookingStatus::Expired]);
    }

    /** Villa by villa, so the cleanup never blocks the whole platform. */
    public function releaseAllExpiredHolds(): int
    {
        return (int) $this->expiredHolds()->distinct()->pluck('property_id')->sum(
            fn (int $id): int => DB::transaction(fn (): int => $this->releaseExpiredHolds($this->lock($id)), attempts: 3),
        );
    }

    /** @return Builder<Booking> */
    private function expiredHolds(): Builder
    {
        return Booking::query()->where('status', BookingStatus::Held)->where('expires_at', '<=', now());
    }

    /** @return list<string> */
    private function takenNights(Property $property, StayRange $stay): array
    {
        return $property->occupiedNights()
            ->whereIn('night', $stay->nights())
            ->orderBy('night')
            ->pluck('night')
            ->all();
    }

    private function replay(string $key, string $hash): ?Booking
    {
        $booking = Booking::query()->where('idempotency_key', $key)->first();

        if ($booking && ! hash_equals($booking->request_hash, $hash)) {
            throw ApiException::idempotencyMismatch();
        }

        return $booking;
    }

    /** @param array<string, mixed> $data */
    private function fingerprint(Property $property, array $data): string
    {
        ksort($data);

        return hash('sha256', $property->id.json_encode($data, JSON_THROW_ON_ERROR));
    }

    private function newCode(): string
    {
        do {
            $code = 'BK-'.random_int(100000, 999999);
        } while (Booking::query()->where('code', $code)->exists());

        return $code;
    }
}
