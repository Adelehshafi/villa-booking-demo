<?php

namespace App\Http\Controllers\Host;

use App\Enums\NightKind;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Resources\PropertyResource;
use App\Models\Property;
use App\Services\AvailabilityService;
use App\Services\BookingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Validator;

class CalendarController extends Controller
{
    public function updateRates(Request $request, Property $property): PropertyResource
    {
        Gate::authorize('manage', $property);

        $property->update($request->validate([
            'weekend_price' => ['required', 'integer', 'min:100000', 'max:1000000000'],
        ]));

        return new PropertyResource($property);
    }

    public function updateNight(
        Request $request,
        Property $property,
        string $night,
        AvailabilityService $availability,
        BookingService $bookings,
    ): JsonResponse {
        Gate::authorize('manage', $property);

        $data = Validator::make([...$request->all(), 'night' => $night], [
            'night' => ['bail', 'required', 'date_format:Y-m-d', 'after_or_equal:today'],
            'blocked' => ['sometimes', 'boolean'],
            'price' => ['sometimes', 'nullable', 'integer', 'min:100000', 'max:1000000000'],
        ])->validate();

        DB::transaction(function () use ($property, $night, $data, $bookings): void {
            // The same lock as a guest booking, so a block and a booking cannot cross.
            $bookings->lock($property->id);
            $bookings->releaseExpiredHolds($property);

            if (array_key_exists('blocked', $data)) {
                $occupied = $property->occupiedNights()->where('night', $night)->first();

                if ($occupied?->booking_id !== null) {
                    throw ApiException::nightsOccupied();
                }

                if ($data['blocked'] && ! $occupied) {
                    $property->occupiedNights()->create(['night' => $night]);
                } elseif (! $data['blocked']) {
                    $occupied?->delete();
                }
            }

            if (array_key_exists('price', $data)) {
                $rate = $property->rates()->where('night', $night);

                $data['price'] === null
                    ? $rate->where('kind', NightKind::Custom)->delete()
                    : $property->rates()->updateOrCreate(
                        ['night' => $night],
                        // A repriced holiday is still a holiday for the minimum-stay rule.
                        ['price' => $data['price'], 'kind' => $rate->value('kind') ?? NightKind::Custom],
                    );
            }
        }, attempts: 3);

        return response()->json(['data' => $availability->calendar($property, $night, $night)[0]]);
    }
}
