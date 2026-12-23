<?php

namespace App\Exceptions;

use Illuminate\Http\JsonResponse;
use RuntimeException;

/**
 * A business-rule failure with a stable machine-readable code, so the client
 * can react to `code` and never has to parse a translated message.
 */
class ApiException extends RuntimeException
{
    /** @param array<string, mixed> $context */
    public function __construct(
        public readonly string $errorCode,
        string $message,
        public readonly int $status,
        public readonly array $context = [],
    ) {
        parent::__construct($message);
    }

    /** @param list<string> $nights */
    public static function datesUnavailable(array $nights): self
    {
        return new self('DATES_UNAVAILABLE', __('Another guest booked these dates a moment ago.'), 409, ['conflicting_nights' => $nights]);
    }

    public static function priceChanged(int $current): self
    {
        return new self('PRICE_CHANGED', __('The price for these dates has changed. Please review the new total.'), 409, ['current_total' => $current]);
    }

    public static function idempotencyMismatch(): self
    {
        return new self('IDEMPOTENCY_KEY_REUSED', __('This request key has already been used for another booking.'), 422);
    }

    public static function holdExpired(): self
    {
        return new self('HOLD_EXPIRED', __('The 15-minute payment window has ended.'), 410);
    }

    public static function nightsOccupied(): self
    {
        return new self('NIGHT_BOOKED', __('This night is booked by a guest and can’t be changed.'), 409);
    }

    public function render(): JsonResponse
    {
        return response()->json(['code' => $this->errorCode, 'message' => $this->getMessage(), ...$this->context], $this->status);
    }

    /** Expected outcomes are answers, not incidents: keep them out of the error log. */
    public function report(): bool
    {
        return true;
    }
}
