<?php

namespace App\Enums;

enum NightKind: string
{
    case Base = 'base';
    case Weekend = 'weekend';
    case Holiday = 'holiday';
    case Custom = 'custom';

    public function isPeak(): bool
    {
        return $this === self::Weekend || $this === self::Holiday;
    }
}
