<?php

namespace App\Http\Resources;

use App\Models\Property;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Property */
class PropertyResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return $this->resource->only([
            'code', 'title', 'city', 'base_capacity', 'max_extra_guests', 'base_price',
            'weekend_price', 'extra_guest_fee', 'cleaning_fee', 'damage_deposit',
        ]);
    }
}
