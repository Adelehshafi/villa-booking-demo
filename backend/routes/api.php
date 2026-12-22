<?php

use App\Http\Controllers\Api\BookingController;
use App\Http\Controllers\Api\PropertyController;
use App\Http\Controllers\Host\CalendarController;
use App\Http\Controllers\Host\SessionController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function (): void {
    Route::middleware('throttle:browse')->group(function (): void {
        Route::get('properties/{property}', [PropertyController::class, 'show']);
        Route::get('properties/{property}/availability', [PropertyController::class, 'availability']);
        Route::post('bookings/calculate-price', [BookingController::class, 'calculatePrice']);
    });

    Route::post('bookings/reserve', [BookingController::class, 'reserve'])->middleware('throttle:reserve');

    if (! app()->isProduction()) {
        Route::post('bookings/{booking}/demo-pay', [BookingController::class, 'demoPay'])->middleware('throttle:reserve');
    }

    Route::post('host/session', [SessionController::class, 'store'])->middleware('throttle:login');

    Route::middleware(['auth:sanctum', 'throttle:host'])->prefix('host')->group(function (): void {
        Route::delete('session', [SessionController::class, 'destroy']);
        Route::patch('properties/{property}/rates', [CalendarController::class, 'updateRates']);
        Route::patch('properties/{property}/nights/{night}', [CalendarController::class, 'updateNight']);
    });
});
