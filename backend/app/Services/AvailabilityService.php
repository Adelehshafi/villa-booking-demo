<?php

namespace App\Services;

use App\Enums\BookingStatus;
use App\Models\Property;
use Carbon\CarbonImmutable;

class AvailabilityService
{
    public function __construct(private readonly PricingService $pricing) {}

    /** @return list<array{date: string, price: int, kind: string, label: string|null, status: string}> */
    public function calendar(Property $property, string $from, string $to): array
    {
        $days = [];

        for ($day = CarbonImmutable::parse($from), $end = CarbonImmutable::parse($to); $day <= $end; $day = $day->addDay()) {
            $days[] = $day->toDateString();
        }

        // An expired hold must not hide a night just because the cleanup job has not run yet.
        $occupied = $property->occupiedNights()
            ->whereBetween('night', [$from, $to])
            ->where(fn ($query) => $query
                ->whereNull('booking_id')
                ->orWhereHas('booking', fn ($booking) => $booking
                    ->where('status', BookingStatus::Confirmed)
                    ->orWhere('expires_at', '>', now())))
            ->pluck('booking_id', 'night');

        $result = [];

        foreach ($this->pricing->nightlyPrices($property, $days) as $date => $rate) {
            $result[] = [
                'date' => $date,
                'price' => $rate['price'],
                'kind' => $rate['kind']->value,
                'label' => $rate['label'] === null ? null : __($rate['label']),
                'status' => match (true) {
                    ! $occupied->has($date) => 'available',
                    $occupied->get($date) === null => 'blocked',
                    default => 'booked',
                },
            ];
        }

        return $result;
    }
}
