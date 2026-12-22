<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        // Named limits, because `throttle:5,1` and `throttle:60,1` count in the same
        // bucket per visitor: browsing the calendar would use up the login attempts.
        $perMinute = ['browse' => 120, 'reserve' => 10, 'login' => 5, 'host' => 60];

        foreach ($perMinute as $name => $limit) {
            RateLimiter::for($name, fn (Request $request) => Limit::perMinute($limit)->by($name.'|'.($request->user()->id ?? $request->ip())));
        }
    }
}
