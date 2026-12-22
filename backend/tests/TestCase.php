<?php

namespace Tests;

use App\Models\Property;
use App\Models\User;
use App\Models\Voucher;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    /** @param array<string, mixed> $attributes */
    protected function villa(array $attributes = []): Property
    {
        return Property::create([
            'host_id' => User::factory()->create()->id,
            'code' => 'VB-804',
            'title' => 'Test villa',
            'city' => 'Chaboksar',
            'base_capacity' => 6,
            'max_extra_guests' => 4,
            'base_price' => 4_800_000,
            'weekend_price' => 7_200_000,
            'extra_guest_fee' => 450_000,
            'cleaning_fee' => 600_000,
            'damage_deposit' => 3_000_000,
            ...$attributes,
        ]);
    }

    protected function voucher(): Voucher
    {
        return Voucher::create(['code' => 'VILLA1405', 'percent' => 10, 'max_discount' => 2_000_000, 'valid_until' => '2027-03-20']);
    }

    /**
     * Monday 4 to Wednesday 6 January 2027: two regular nights, 13,200,000 in total.
     *
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    protected function stay(array $overrides = []): array
    {
        return [
            'property_code' => 'VB-804',
            'check_in' => '2027-01-04',
            'check_out' => '2027-01-06',
            'adults' => 2,
            'children' => 0,
            'guest_name' => 'Test Guest',
            'guest_phone' => '09120000000',
            'expected_total' => 13_200_000,
            ...$overrides,
        ];
    }
}
