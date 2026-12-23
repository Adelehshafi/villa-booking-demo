<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\PropertyResource;
use App\Models\Property;
use App\Services\AvailabilityService;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class PropertyController extends Controller
{
    public function show(Property $property): PropertyResource
    {
        return new PropertyResource($property);
    }

    public function availability(Request $request, Property $property, AvailabilityService $availability): JsonResponse
    {
        $range = $request->validate([
            'from' => ['bail', 'required', 'date_format:Y-m-d'],
            'to' => ['bail', 'required', 'date_format:Y-m-d', 'after_or_equal:from'],
        ]);

        // Keep one request from asking for years of data.
        if (CarbonImmutable::parse($range['from'])->diffInDays($range['to']) > 200) {
            throw ValidationException::withMessages(['to' => __('The requested date range is too long.')]);
        }

        return response()
            ->json(['data' => $availability->calendar($property, $range['from'], $range['to'])])
            ->header('Cache-Control', 'no-store');
    }
}
