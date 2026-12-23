<?php

namespace App\Http\Requests;

use App\Models\Property;
use App\Models\Voucher;
use App\Services\PricingService;
use App\Support\Digits;
use App\Support\StayRange;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

/** Rules shared by the price quote and the reservation. */
class StayRequest extends FormRequest
{
    private ?Property $property = null;

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        $last = today()->addDays(config('booking.max_advance_days'))->toDateString();

        return [
            'property_code' => ['bail', 'required', 'string', 'exists:properties,code'],
            'check_in' => ['bail', 'required', 'date_format:Y-m-d', 'after_or_equal:today'],
            'check_out' => ['bail', 'required', 'date_format:Y-m-d', 'after:check_in', "before_or_equal:{$last}"],
            'adults' => ['required', 'integer', 'min:1', 'max:50'],
            'children' => ['required', 'integer', 'min:0', 'max:50'],
            'voucher' => ['nullable', 'string', 'max:30'],
        ];
    }

    /** @return list<callable> */
    public function after(): array
    {
        return [function (Validator $validator): void {
            // The checks below need valid dates and a real villa.
            if ($validator->errors()->isNotEmpty()) {
                return;
            }

            $property = $this->property();
            $stay = $this->stay();

            if ($this->guests() > $property->maxGuests()) {
                $validator->errors()->add('adults', __('This villa sleeps up to :count guests.', ['count' => $property->maxGuests()]));
            }

            if ($stay->length() > config('booking.max_nights')) {
                $validator->errors()->add('check_out', __('The stay is longer than allowed.'));

                return;
            }

            $minimum = app(PricingService::class)->minimumNights($property, $stay->nights());

            if ($stay->length() < $minimum) {
                $validator->errors()->add('check_out', __('Weekend and holiday stays have a :count-night minimum.', ['count' => $minimum]));
            }

            if ($this->filled('voucher') && $this->voucher() === null) {
                $validator->errors()->add('voucher', __('This discount code is invalid or has expired.'));
            }
        }];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'property_code.*' => __('Villa not found.'),
            'check_in.required' => __('Choose a check-in date.'),
            'check_in.date_format' => __('The check-in date is not valid.'),
            'check_in.after_or_equal' => __('The check-in date can’t be in the past.'),
            'check_out.required' => __('Choose a check-out date.'),
            'check_out.date_format' => __('The check-out date is not valid.'),
            'check_out.after' => __('The check-out date must be after the check-in date.'),
            'check_out.before_or_equal' => __('Bookings are not open for this date yet.'),
            'adults.*' => __('The number of adults is not valid.'),
            'children.*' => __('The number of children is not valid.'),
            'voucher.*' => __('The discount code is not valid.'),
            'guest_name.*' => __('Enter your full name.'),
            'guest_phone.*' => __('Enter a mobile number with its country code, such as +1 202 555 0123.'),
            'expected_total.*' => __('The total price is missing.'),
        ];
    }

    public function property(): Property
    {
        return $this->property ??= Property::query()->where('code', $this->string('property_code'))->firstOrFail();
    }

    public function stay(): StayRange
    {
        return new StayRange($this->string('check_in'), $this->string('check_out'));
    }

    public function guests(): int
    {
        return $this->integer('adults') + $this->integer('children');
    }

    public function voucher(): ?Voucher
    {
        return $this->filled('voucher') ? Voucher::findValid($this->string('voucher')) : null;
    }

    protected function prepareForValidation(): void
    {
        foreach (['check_in', 'check_out', 'guest_phone', 'voucher'] as $field) {
            if (is_string($this->input($field))) {
                $this->merge([$field => Digits::toLatin(trim($this->input($field)))]);
            }
        }

        if (is_string($this->input('guest_phone'))) {
            $this->merge(['guest_phone' => preg_replace('/[\s()-]/', '', $this->input('guest_phone'))]);
        }
    }
}
