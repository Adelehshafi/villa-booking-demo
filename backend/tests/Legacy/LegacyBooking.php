<?php

namespace Tests\Legacy;

use App\Models\Booking;
use App\Models\Property;
use Carbon\Carbon;
use Illuminate\Support\Str;

/**
 * Intentionally wrong code, kept only under tests/ so the suite can prove that
 * each bug is real and that the version in app/ fixes it. Never ship this.
 */
final class LegacyBooking
{
    /** BUG 1: check, then write. Two requests can both pass the check before either one writes. */
    public static function reserve(Property $property, string $checkIn, string $checkOut, int $workMs = 50): bool
    {
        $taken = Booking::query()
            ->where('property_id', $property->id)
            ->where('check_in', '<', $checkOut)
            ->where('check_out', '>', $checkIn)
            ->exists();

        if ($taken) {
            return false;
        }

        // Stands for the work real requests do here (pricing, an SMS call...).
        usleep($workMs * 1000);

        Booking::create([
            'code' => Str::random(12), 'property_id' => $property->id,
            'check_in' => $checkIn, 'check_out' => $checkOut, 'adults' => 2, 'children' => 0,
            'guest_name' => 'Legacy', 'guest_phone' => '09120000000', 'quote' => [], 'grand_total' => 0,
            'status' => 'confirmed', 'idempotency_key' => Str::random(32), 'request_hash' => str_repeat('0', 64),
        ]);

        return true;
    }

    /** BUG 2: `<=` charges the check-out day, and isWeekend() means Saturday/Sunday. */
    public static function price(Property $property, string $checkIn, string $checkOut): int
    {
        $total = 0;

        for ($day = Carbon::parse($checkIn); $day <= Carbon::parse($checkOut); $day->addDay()) {
            $total += $day->isWeekend() ? $property->weekend_price : $property->base_price;
        }

        return $total;
    }
}
