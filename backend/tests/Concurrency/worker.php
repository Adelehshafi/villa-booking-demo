<?php

/**
 * One guest in a real operating-system process with its own database connection.
 * Usage: php worker.php <fixed|legacy> <go-file> <ready-file>
 */

use App\Exceptions\ApiException;
use App\Models\Property;
use App\Services\BookingService;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Str;
use Tests\Legacy\LegacyBooking;

require __DIR__.'/../../vendor/autoload.php';
$app = require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

[, $mode, $go, $ready] = $argv;
$villa = Property::query()->where('code', 'VB-804')->firstOrFail();

// Wait at the line until every worker has booted, then all start together.
touch($ready);
for ($deadline = microtime(true) + 30; ! file_exists($go); usleep(500)) {
    if (microtime(true) > $deadline) {
        exit('timeout');
    }
    clearstatcache(true, $go);
}

if ($mode === 'legacy') {
    exit(LegacyBooking::reserve($villa, '2027-01-04', '2027-01-06') ? 'booked' : 'refused');
}

try {
    app(BookingService::class)->hold($villa, [
        'check_in' => '2027-01-04', 'check_out' => '2027-01-06', 'adults' => 2, 'children' => 0,
        'guest_name' => 'Guest', 'guest_phone' => '09120000000', 'expected_total' => 13_200_000,
    ], Str::random(32));
    echo 'booked';
} catch (ApiException $e) {
    echo $e->errorCode === 'DATES_UNAVAILABLE' ? 'refused' : $e->errorCode;
}
