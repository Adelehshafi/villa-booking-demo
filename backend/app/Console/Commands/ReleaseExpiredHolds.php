<?php

namespace App\Console\Commands;

use App\Services\BookingService;
use Illuminate\Console\Command;

class ReleaseExpiredHolds extends Command
{
    protected $signature = 'bookings:release-expired';

    protected $description = 'Free the nights of holds that were not paid in time';

    public function handle(BookingService $bookings): int
    {
        $this->info("Released {$bookings->releaseAllExpiredHolds()} expired hold(s).");

        return self::SUCCESS;
    }
}
