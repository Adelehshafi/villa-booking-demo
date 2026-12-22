<?php

namespace App\Models;

use App\Enums\NightKind;
use Illuminate\Database\Eloquent\Model;

/**
 * @property string $night
 * @property int $price
 * @property NightKind $kind
 * @property string|null $label
 */
class NightlyRate extends Model
{
    public $timestamps = false;

    protected $fillable = ['property_id', 'night', 'price', 'kind', 'label'];

    protected function casts(): array
    {
        return ['price' => 'integer', 'kind' => NightKind::class];
    }
}
