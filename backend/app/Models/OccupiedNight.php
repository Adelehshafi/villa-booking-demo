<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * @property int $property_id
 * @property int|null $booking_id null means the host blocked the night
 * @property string $night
 */
class OccupiedNight extends Model
{
    public $timestamps = false;

    protected $fillable = ['property_id', 'booking_id', 'night'];

    /** @return BelongsTo<Booking, $this> */
    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class);
    }
}
