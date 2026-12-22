<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\ReserveRequest;
use App\Http\Requests\StayRequest;
use App\Http\Resources\BookingResource;
use App\Models\Booking;
use App\Services\BookingService;
use App\Services\PricingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class BookingController extends Controller
{
    public function calculatePrice(StayRequest $request, PricingService $pricing): JsonResponse
    {
        return response()->json(['data' => $pricing->quote(
            $request->property(),
            $request->stay(),
            $request->guests(),
            $request->voucher(),
        )]);
    }

    public function reserve(ReserveRequest $request, BookingService $bookings): JsonResponse
    {
        $booking = $bookings->hold($request->property(), $request->bookingData(), $request->idempotencyKey());

        // 201 for a new hold, 200 when a retry returns the existing one.
        return (new BookingResource($booking))
            ->response()
            ->setStatusCode($booking->wasRecentlyCreated ? 201 : 200);
    }

    /**
     * Stand-in for a payment gateway callback. A real gateway must be verified
     * server-to-server with its own reference before a booking is confirmed,
     * so this route is only registered outside production.
     */
    public function demoPay(Request $request, Booking $booking, BookingService $bookings): BookingResource
    {
        $data = $request->validate(['guest_phone' => ['required', 'string']]);
        abort_unless(hash_equals($booking->guest_phone, $data['guest_phone']), 404);

        return new BookingResource($bookings->confirm($booking));
    }
}
