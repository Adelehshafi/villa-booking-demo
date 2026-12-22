<?php

namespace Tests\Feature;

use App\Enums\NightKind;
use App\Services\PricingService;
use App\Support\StayRange;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Legacy\LegacyBooking;
use Tests\TestCase;

class PricingTest extends TestCase
{
    use RefreshDatabase;

    /** @return array<string, mixed> */
    private static function contract(): array
    {
        return json_decode((string) file_get_contents(__DIR__.'/../../../contracts/pricing-cases.json'), true, flags: JSON_THROW_ON_ERROR);
    }

    /** @return iterable<string, array{array<string, mixed>}> */
    public static function cases(): iterable
    {
        foreach (self::contract()['cases'] as $case) {
            yield $case['name'] => [$case];
        }
    }

    /** @param array<string, mixed> $case */
    #[DataProvider('cases')]
    public function test_it_matches_the_shared_contract(array $case): void
    {
        $contract = self::contract();
        $villa = $this->villa([...$contract['property'], ...$case['property'] ?? []]);

        foreach ($contract['holidays'] as $night => $price) {
            $villa->rates()->create(['night' => $night, 'price' => $price, 'kind' => NightKind::Holiday]);
        }

        $quote = app(PricingService::class)->quote(
            $villa,
            new StayRange($case['check_in'], $case['check_out']),
            $case['guests'],
            $case['voucher'] ? $this->voucher() : null,
        );

        $this->assertEquals($case['expect'], array_intersect_key($quote, $case['expect']));
    }

    public function test_the_legacy_price_overcharged_a_two_night_stay(): void
    {
        $villa = $this->villa();

        // Wednesday to Friday: two weekend nights, 14,400,000.
        $this->assertSame(14_400_000, LegacyBooking::price($villa, '2027-01-06', '2027-01-08'),
            'Here two mistakes cancel out: three cheap days instead of two expensive nights.');

        // Monday to Wednesday: the guest was charged for a third day.
        $this->assertSame(14_400_000, LegacyBooking::price($villa, '2027-01-04', '2027-01-06'));

        $quote = app(PricingService::class)->quote($villa, new StayRange('2027-01-04', '2027-01-06'), 2);
        $this->assertSame(9_600_000, $quote['regular']['amount']);
    }

    public function test_a_long_stay_does_not_query_once_per_night(): void
    {
        $villa = $this->villa();
        DB::enableQueryLog();

        app(PricingService::class)->quote($villa, new StayRange('2027-01-01', '2027-01-30'), 2);

        $this->assertCount(1, DB::getQueryLog());
    }
}
