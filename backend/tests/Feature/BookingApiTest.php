<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\OccupiedNight;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

class BookingApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo('2026-12-22 12:00:00');
        $this->villa();
    }

    /** @param array<string, mixed> $overrides */
    private function reserve(array $overrides = [], ?string $key = null): TestResponse
    {
        return $this->postJson('/api/v1/bookings/reserve', $this->stay($overrides), ['Idempotency-Key' => $key ?? Str::random(32)]);
    }

    public function test_it_holds_the_nights_for_fifteen_minutes(): void
    {
        $this->reserve()
            ->assertCreated()
            ->assertJsonPath('data.status', 'held')
            ->assertJsonPath('data.quote.grand_total', 13_200_000)
            ->assertJsonPath('data.expires_at', '2026-12-22T12:15:00+03:30')
            ->assertJsonMissingPath('data.guest_phone');

        $this->assertSame(['2027-01-04', '2027-01-05'], OccupiedNight::orderBy('night')->pluck('night')->all());
    }

    public function test_an_overlapping_stay_gets_409_with_the_taken_nights(): void
    {
        $this->reserve()->assertCreated();

        $this->reserve(['check_in' => '2027-01-05', 'check_out' => '2027-01-08', 'expected_total' => 0])
            ->assertConflict()
            ->assertJsonPath('code', 'DATES_UNAVAILABLE')
            ->assertJsonPath('conflicting_nights', ['2027-01-05']);
    }

    public function test_a_guest_can_arrive_on_the_day_another_leaves(): void
    {
        $this->reserve()->assertCreated();
        $this->reserve(['check_in' => '2027-01-06', 'check_out' => '2027-01-08', 'expected_total' => 18_000_000])->assertCreated();
    }

    public function test_the_database_itself_refuses_a_second_booking(): void
    {
        $this->reserve()->assertCreated();

        $this->expectException(UniqueConstraintViolationException::class);
        OccupiedNight::create(['property_id' => Booking::firstOrFail()->property_id, 'night' => '2027-01-04']);
    }

    public function test_a_retry_returns_the_same_booking(): void
    {
        $key = Str::random(32);
        $first = $this->reserve(key: $key)->assertCreated()->json('data.code');

        $this->reserve(key: $key)->assertOk()->assertJsonPath('data.code', $first);
        $this->assertSame(1, Booking::count());
    }

    public function test_a_key_cannot_be_reused_for_another_stay(): void
    {
        $key = Str::random(32);
        $this->reserve(key: $key)->assertCreated();

        $this->reserve(['adults' => 3], $key)->assertUnprocessable()->assertJsonPath('code', 'IDEMPOTENCY_KEY_REUSED');
    }

    public function test_a_missing_key_is_rejected(): void
    {
        $this->postJson('/api/v1/bookings/reserve', $this->stay())->assertJsonValidationErrorFor('idempotency_key');
    }

    public function test_a_price_the_guest_has_not_seen_is_never_charged(): void
    {
        $this->reserve(['expected_total' => 1_000])
            ->assertConflict()
            ->assertJsonPath('code', 'PRICE_CHANGED')
            ->assertJsonPath('current_total', 13_200_000);

        $this->assertSame(0, Booking::count());
    }

    public function test_an_unpaid_hold_frees_its_nights(): void
    {
        $code = $this->reserve()->json('data.code');
        $this->travel(16)->minutes();

        $this->postJson("/api/v1/bookings/{$code}/demo-pay", ['guest_phone' => '09120000000'])
            ->assertStatus(410)->assertJsonPath('code', 'HOLD_EXPIRED');

        // Available again even before the scheduled cleanup has run.
        $this->getJson('/api/v1/properties/VB-804/availability?from=2027-01-04&to=2027-01-04')
            ->assertJsonPath('data.0.status', 'available');

        $this->reserve()->assertCreated();
    }

    public function test_paying_twice_changes_nothing(): void
    {
        $code = $this->reserve()->json('data.code');
        $url = "/api/v1/bookings/{$code}/demo-pay";

        $this->postJson($url, ['guest_phone' => '09120000000'])->assertOk()->assertJsonPath('data.status', 'confirmed');
        $this->postJson($url, ['guest_phone' => '09120000000'])->assertOk()->assertJsonPath('data.status', 'confirmed');

        $this->travel(1)->hours();
        $this->artisan('bookings:release-expired')->assertSuccessful();
        $this->assertDatabaseCount('occupied_nights', 2);
    }

    public function test_the_scheduled_cleanup_frees_unpaid_nights(): void
    {
        $this->reserve()->assertCreated();
        $this->travel(16)->minutes();

        $this->artisan('bookings:release-expired')->expectsOutputToContain('Released 1')->assertSuccessful();
        $this->assertDatabaseCount('occupied_nights', 0);
        $this->assertDatabaseHas('bookings', ['status' => 'expired']);
    }

    public function test_a_booking_code_alone_reveals_nothing(): void
    {
        $code = $this->reserve()->json('data.code');

        $this->postJson("/api/v1/bookings/{$code}/demo-pay", ['guest_phone' => '09129999999'])->assertNotFound();
    }

    public function test_it_validates_the_dates(): void
    {
        $this->reserve(['check_in' => '2027-01-06', 'check_out' => '2027-01-04'])->assertJsonValidationErrorFor('check_out');
        $this->reserve(['check_in' => '2026-12-21'])->assertJsonValidationErrorFor('check_in');
        $this->reserve(['check_in' => '2027-02-31'])->assertJsonValidationErrorFor('check_in');
        $this->reserve(['check_in' => ['x']])->assertJsonValidationErrorFor('check_in');
    }

    public function test_a_weekend_needs_two_nights_and_capacity_is_enforced(): void
    {
        $this->reserve(['check_in' => '2027-01-06', 'check_out' => '2027-01-07'])->assertJsonValidationErrorFor('check_out');
        $this->reserve(['adults' => 9, 'children' => 2])->assertJsonValidationErrorFor('adults');
    }

    public function test_persian_digits_are_accepted(): void
    {
        $this->reserve(['guest_phone' => '۰۹۱۲۳۴۵۶۷۸۹'])->assertCreated();

        $this->assertDatabaseHas('bookings', ['guest_phone' => '09123456789']);
    }

    public function test_an_international_phone_number_is_accepted(): void
    {
        $this->reserve(['guest_phone' => '+1 (202) 555-0123'])->assertCreated();

        $this->assertDatabaseHas('bookings', ['guest_phone' => '+12025550123']);
        $this->reserve(['guest_phone' => '12345'])->assertJsonValidationErrorFor('guest_phone');
    }

    public function test_messages_are_english_by_default_and_persian_on_request(): void
    {
        $url = '/api/v1/bookings/calculate-price';
        $reversed = $this->stay(['check_in' => '2027-01-06', 'check_out' => '2027-01-04']);
        $english = 'The check-out date must be after the check-in date.';

        $this->postJson($url, $reversed, ['Accept-Language' => ''])->assertJsonPath('errors.check_out.0', $english);
        $this->postJson($url, $reversed, ['Accept-Language' => 'de-DE'])->assertJsonPath('errors.check_out.0', $english);
        $this->postJson($url, $reversed, ['Accept-Language' => 'fa'])->assertJsonPath('errors.check_out.0', 'تاریخ خروج باید بعد از تاریخ ورود باشد.');
    }

    public function test_vouchers(): void
    {
        $this->voucher();
        $url = '/api/v1/bookings/calculate-price';

        $this->postJson($url, $this->stay(['voucher' => 'villa1405']))->assertOk()->assertJsonPath('data.discount', 960_000);
        $this->postJson($url, $this->stay(['voucher' => 'NOPE']))->assertJsonValidationErrorFor('voucher');
    }
}
