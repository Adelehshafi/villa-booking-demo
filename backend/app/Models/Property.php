<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * @property int $id
 * @property int $host_id
 * @property string $code
 * @property string $title
 * @property string $city
 * @property int $base_capacity
 * @property int $max_extra_guests
 * @property int $base_price
 * @property int $weekend_price
 * @property int $extra_guest_fee
 * @property int $cleaning_fee
 * @property int $damage_deposit
 */
class Property extends Model
{
    protected $fillable = [
        'host_id', 'code', 'title', 'city', 'base_capacity', 'max_extra_guests',
        'base_price', 'weekend_price', 'extra_guest_fee', 'cleaning_fee', 'damage_deposit',
    ];

    protected function casts(): array
    {
        return array_fill_keys([
            'host_id', 'base_capacity', 'max_extra_guests', 'base_price',
            'weekend_price', 'extra_guest_fee', 'cleaning_fee', 'damage_deposit',
        ], 'integer');
    }

    public function getRouteKeyName(): string
    {
        return 'code';
    }

    public function maxGuests(): int
    {
        return $this->base_capacity + $this->max_extra_guests;
    }

    /** @return BelongsTo<User, $this> */
    public function host(): BelongsTo
    {
        return $this->belongsTo(User::class, 'host_id');
    }

    /** @return HasMany<NightlyRate, $this> */
    public function rates(): HasMany
    {
        return $this->hasMany(NightlyRate::class);
    }

    /** @return HasMany<OccupiedNight, $this> */
    public function occupiedNights(): HasMany
    {
        return $this->hasMany(OccupiedNight::class);
    }
}
