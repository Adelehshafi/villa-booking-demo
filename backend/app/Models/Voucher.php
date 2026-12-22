<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * @property string $code
 * @property int $percent
 * @property int $max_discount
 * @property string $valid_until
 */
class Voucher extends Model
{
    public $timestamps = false;

    protected $fillable = ['code', 'percent', 'max_discount', 'valid_until'];

    protected function casts(): array
    {
        return ['percent' => 'integer', 'max_discount' => 'integer'];
    }

    public static function findValid(string $code): ?self
    {
        return self::query()
            ->where('code', mb_strtoupper(trim($code)))
            ->where('valid_until', '>=', today()->toDateString())
            ->first();
    }
}
