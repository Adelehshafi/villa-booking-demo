<?php

namespace App\Services;

use App\Enums\NightKind;
use App\Models\Property;
use App\Models\Voucher;
use App\Support\StayRange;
use Carbon\CarbonImmutable;

/**
 * The only place where a price is calculated. The client may show an estimate,
 * but the amount that is stored and charged always comes from here.
 */
class PricingService
{
    /**
     * Price and kind of each night.
     *
     * @param  list<string>  $nights
     * @return array<string, array{price: int, kind: NightKind, label: string|null}>
     */
    public function nightlyPrices(Property $property, array $nights): array
    {
        // One query for the whole range instead of one per night (N+1).
        $rates = $property->rates()->whereIn('night', $nights)->get()->keyBy('night');
        $prices = [];

        foreach ($nights as $night) {
            $rate = $rates->get($night);
            $weekend = in_array(CarbonImmutable::parse($night)->dayOfWeek, config('booking.weekend_nights'), true);

            $prices[$night] = match (true) {
                $rate !== null => ['price' => $rate->price, 'kind' => $rate->kind, 'label' => $rate->label],
                $weekend => ['price' => $property->weekend_price, 'kind' => NightKind::Weekend, 'label' => null],
                default => ['price' => $property->base_price, 'kind' => NightKind::Base, 'label' => null],
            };
        }

        return $prices;
    }

    /** @return array<string, mixed> */
    public function quote(Property $property, StayRange $stay, int $guests, ?Voucher $voucher = null): array
    {
        $prices = $this->nightlyPrices($property, $stay->nights());

        $groups = [
            'regular' => ['count' => 0, 'amount' => 0],
            'peak' => ['count' => 0, 'amount' => 0],
        ];
        $nights = [];

        foreach ($prices as $night => $rate) {
            $group = $rate['kind']->isPeak() ? 'peak' : 'regular';
            $groups[$group]['count']++;
            $groups[$group]['amount'] += $rate['price'];
            $nights[] = ['date' => $night, 'price' => $rate['price'], 'kind' => $rate['kind']->value];
        }

        $extraGuests = max(0, $guests - $property->base_capacity);
        $extraFee = $extraGuests * $stay->length() * $property->extra_guest_fee;
        $accommodation = $groups['regular']['amount'] + $groups['peak']['amount'] + $extraFee;

        // Integer arithmetic only: round down to a whole Toman, then cap.
        $discount = $voucher
            ? min(intdiv($accommodation * $voucher->percent, 100), $voucher->max_discount)
            : 0;

        $stayTotal = $accommodation - $discount + $property->cleaning_fee;
        $upfront = intdiv($stayTotal * config('booking.upfront_percent') + 99_999, 100_000) * 1000;
        $grandTotal = $stayTotal + $property->damage_deposit;

        return [
            'nights_count' => $stay->length(),
            'nights' => $nights,
            'regular' => $groups['regular'],
            'peak' => $groups['peak'],
            'extra_guests' => $extraGuests,
            'extra_guests_fee' => $extraFee,
            'cleaning_fee' => $property->cleaning_fee,
            'voucher' => $voucher?->code,
            'discount' => $discount,
            'stay_total' => $stayTotal,
            'damage_deposit' => $property->damage_deposit,
            'grand_total' => $grandTotal,
            'pay_now' => $upfront,
            'pay_at_check_in' => $grandTotal - $upfront,
        ];
    }

    /** @param list<string> $nights */
    public function minimumNights(Property $property, array $nights): int
    {
        foreach ($this->nightlyPrices($property, $nights) as $rate) {
            if ($rate['kind']->isPeak()) {
                return config('booking.peak_min_nights');
            }
        }

        return 1;
    }
}
