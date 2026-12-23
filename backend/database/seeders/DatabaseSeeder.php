<?php

namespace Database\Seeders;

use App\Enums\NightKind;
use App\Models\Property;
use App\Models\User;
use App\Models\Voucher;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

/** Sample data only. The villa, the host and every price are made up. */
class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $password = config('booking.demo_host_password') ?: Str::password(16, symbols: false);

        $host = User::factory()->create([
            'name' => 'Sample Host',
            'email' => 'host@example.com',
            'password' => $password,
        ]);

        $this->command->info("Demo host: host@example.com / {$password}");

        $villa = Property::create([
            'host_id' => $host->id,
            'code' => 'VB-804',
            'title' => 'Modern Pool Villa in Chaboksar',
            'city' => 'Chaboksar',
            'base_capacity' => 6,
            'max_extra_guests' => 4,
            'base_price' => 4_800_000,
            'weekend_price' => 7_200_000,
            'extra_guest_fee' => 450_000,
            'cleaning_fee' => 600_000,
            'damage_deposit' => 3_000_000,
        ]);

        foreach (['2027-02-11' => 'Islamic Revolution Day'] as $night => $label) {
            $villa->rates()->create(['night' => $night, 'price' => 8_900_000, 'kind' => NightKind::Holiday, 'label' => $label]);
        }

        for ($day = 20; $day <= 31; $day++) {
            $villa->rates()->create(['night' => "2027-03-{$day}", 'price' => 9_800_000, 'kind' => NightKind::Holiday, 'label' => 'Nowruz (Persian New Year)']);
        }

        foreach ([3, 4, 5, 13, 14, 22, 23, 24, 36, 37, 48, 49, 50] as $offset) {
            $villa->occupiedNights()->create(['night' => today()->addDays($offset)->toDateString()]);
        }

        Voucher::create(['code' => 'VILLA1405', 'percent' => 10, 'max_discount' => 2_000_000, 'valid_until' => '2027-03-20']);
    }
}
