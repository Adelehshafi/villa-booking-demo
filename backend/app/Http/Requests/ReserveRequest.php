<?php

namespace App\Http\Requests;

use Illuminate\Validation\ValidationException;

class ReserveRequest extends StayRequest
{
    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        return [
            ...parent::rules(),
            'guest_name' => ['required', 'string', 'min:3', 'max:80'],
            'guest_phone' => ['required', 'string', 'regex:/^(09\d{9}|\+[1-9]\d{7,14})$/'],
            'expected_total' => ['required', 'integer', 'min:0'],
        ];
    }

    public function idempotencyKey(): string
    {
        $key = (string) $this->header('Idempotency-Key');

        if (! preg_match('/^[A-Za-z0-9_-]{16,64}$/', $key)) {
            throw ValidationException::withMessages(['idempotency_key' => __('The Idempotency-Key header is missing or not valid.')]);
        }

        return $key;
    }

    /** @return array{check_in: string, check_out: string, adults: int, children: int, guest_name: string, guest_phone: string, voucher: string|null, expected_total: int} */
    public function bookingData(): array
    {
        return [
            'check_in' => (string) $this->string('check_in'),
            'check_out' => (string) $this->string('check_out'),
            'adults' => $this->integer('adults'),
            'children' => $this->integer('children'),
            'guest_name' => (string) $this->string('guest_name')->trim(),
            'guest_phone' => (string) $this->string('guest_phone'),
            'voucher' => $this->voucher()?->code,
            'expected_total' => $this->integer('expected_total'),
        ];
    }
}
