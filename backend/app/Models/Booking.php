<?php

namespace App\Models;

use App\Enums\BookingStatus;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * @property int $id
 * @property int $property_id
 * @property string $code
 * @property string $check_in
 * @property string $check_out
 * @property int $adults
 * @property int $children
 * @property array<string, mixed> $quote
 * @property int $grand_total
 * @property BookingStatus $status
 * @property CarbonImmutable|null $expires_at
 * @property string $idempotency_key
 * @property string $request_hash
 */
class Booking extends Model
{
    protected $fillable = [
        'code', 'property_id', 'check_in', 'check_out', 'adults', 'children',
        'guest_name', 'guest_phone', 'quote', 'grand_total', 'status',
        'expires_at', 'idempotency_key', 'request_hash',
    ];

    protected function casts(): array
    {
        return [
            'quote' => 'array',
            'status' => BookingStatus::class,
            'expires_at' => 'immutable_datetime',
            'adults' => 'integer',
            'children' => 'integer',
            'grand_total' => 'integer',
        ];
    }

    public function getRouteKeyName(): string
    {
        return 'code';
    }

    /** @return BelongsTo<Property, $this> */
    public function property(): BelongsTo
    {
        return $this->belongsTo(Property::class);
    }

    /** @return HasMany<OccupiedNight, $this> */
    public function nights(): HasMany
    {
        return $this->hasMany(OccupiedNight::class);
    }
}
