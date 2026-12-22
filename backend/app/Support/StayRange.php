<?php

namespace App\Support;

use Carbon\CarbonImmutable;
use InvalidArgumentException;

/**
 * A stay as a half-open range of calendar days: [check-in, check-out).
 * The check-out day is not a night, so it is never charged and never occupied,
 * and the next guest can arrive on it.
 */
final readonly class StayRange
{
    public CarbonImmutable $checkIn;

    public CarbonImmutable $checkOut;

    public function __construct(string $checkIn, string $checkOut)
    {
        $this->checkIn = self::day($checkIn);
        $this->checkOut = self::day($checkOut);

        if ($this->checkOut <= $this->checkIn) {
            throw new InvalidArgumentException('Check-out must be after check-in.');
        }
    }

    /** @return list<string> every charged night as Y-m-d */
    public function nights(): array
    {
        $nights = [];

        for ($day = $this->checkIn; $day < $this->checkOut; $day = $day->addDay()) {
            $nights[] = $day->toDateString();
        }

        return $nights;
    }

    public function length(): int
    {
        return (int) $this->checkIn->diffInDays($this->checkOut);
    }

    /** UTC keeps day arithmetic free of DST jumps; these are dates, not moments. */
    private static function day(string $date): CarbonImmutable
    {
        return CarbonImmutable::createFromFormat('!Y-m-d', $date, 'UTC')
            ?? throw new InvalidArgumentException("Invalid date: {$date}");
    }
}
