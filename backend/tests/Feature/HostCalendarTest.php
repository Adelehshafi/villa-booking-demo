<?php

namespace Tests\Feature;

use App\Models\Property;
use App\Models\User;
use Illuminate\Foundation\Http\Middleware\ValidateCsrfToken;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class HostCalendarTest extends TestCase
{
    use RefreshDatabase;

    private Property $villa;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo('2026-12-22 12:00:00');
        $this->villa = $this->villa();
    }

    public function test_only_the_owner_can_change_the_calendar(): void
    {
        $url = '/api/v1/host/properties/VB-804/nights/2027-01-04';

        $this->patchJson($url, ['blocked' => true])->assertUnauthorized();
        $this->actingAs(User::factory()->create())->patchJson($url, ['blocked' => true])->assertForbidden();
        $this->actingAs($this->villa->host)->patchJson($url, ['blocked' => true])->assertOk()->assertJsonPath('data.status', 'blocked');
        $this->actingAs($this->villa->host)->patchJson($url, ['blocked' => false])->assertOk()->assertJsonPath('data.status', 'available');
    }

    public function test_a_blocked_night_cannot_be_booked(): void
    {
        $this->actingAs($this->villa->host)
            ->patchJson('/api/v1/host/properties/VB-804/nights/2027-01-05', ['blocked' => true])->assertOk();

        $this->postJson('/api/v1/bookings/reserve', $this->stay(), ['Idempotency-Key' => Str::random(32)])
            ->assertConflict()->assertJsonPath('conflicting_nights', ['2027-01-05']);
    }

    public function test_a_guest_booking_cannot_be_unblocked(): void
    {
        $this->postJson('/api/v1/bookings/reserve', $this->stay(), ['Idempotency-Key' => Str::random(32)])->assertCreated();

        $this->actingAs($this->villa->host)
            ->patchJson('/api/v1/host/properties/VB-804/nights/2027-01-04', ['blocked' => false])
            ->assertConflict()->assertJsonPath('code', 'NIGHT_BOOKED');
    }

    public function test_price_changes_reach_the_guest_calendar(): void
    {
        $this->actingAs($this->villa->host);
        $this->patchJson('/api/v1/host/properties/VB-804/rates', ['weekend_price' => 8_000_000])->assertOk();
        $this->patchJson('/api/v1/host/properties/VB-804/nights/2027-01-04', ['price' => 5_500_000])->assertOk();

        $this->getJson('/api/v1/properties/VB-804/availability?from=2027-01-04&to=2027-01-06')
            ->assertJsonPath('data.0.price', 5_500_000)
            ->assertJsonPath('data.1.price', 4_800_000)
            ->assertJsonPath('data.2.price', 8_000_000);
    }

    public function test_a_stale_csrf_token_returns_a_419_the_client_can_recognise(): void
    {
        // Laravel skips CSRF checks while testing, so switch the real check on.
        $this->app->bind(ValidateCsrfToken::class, fn ($app) => new class($app, $app['encrypter']) extends ValidateCsrfToken
        {
            protected function runningUnitTests(): bool
            {
                return false;
            }
        });

        $this->postJson('/api/v1/bookings/calculate-price', $this->stay(), ['Origin' => 'http://localhost:3000'])
            ->assertStatus(419)
            ->assertJsonPath('code', 'CSRF_TOKEN_EXPIRED');
    }

    public function test_browsing_does_not_use_up_the_login_attempts(): void
    {
        for ($i = 0; $i < 6; $i++) {
            $this->getJson('/api/v1/properties/VB-804')->assertOk();
        }

        $login = fn () => $this->postJson('/api/v1/host/session', ['email' => 'nobody@example.com', 'password' => 'wrong']);

        for ($i = 0; $i < 5; $i++) {
            $login()->assertUnprocessable();
        }

        $login()->assertTooManyRequests();
    }
}
