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
                $validator->errors()->add('adults', "ظرفیت این ویلا حداکثر {$property->maxGuests()} نفر است.");
            }

            if ($stay->length() > config('booking.max_nights')) {
                $validator->errors()->add('check_out', 'مدت اقامت بیش از حد مجاز است.');

                return;
            }

            $minimum = app(PricingService::class)->minimumNights($property, $stay->nights());

            if ($stay->length() < $minimum) {
                $validator->errors()->add('check_out', "در آخر هفته و تعطیلات حداقل اقامت {$minimum} شب است.");
            }

            if ($this->filled('voucher') && $this->voucher() === null) {
                $validator->errors()->add('voucher', 'کد تخفیف نامعتبر یا منقضی است.');
            }
        }];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'property_code.*' => 'ویلا پیدا نشد.',
            'check_in.required' => 'تاریخ ورود را انتخاب کنید.',
            'check_in.date_format' => 'تاریخ ورود معتبر نیست.',
            'check_in.after_or_equal' => 'تاریخ ورود نمی‌تواند در گذشته باشد.',
            'check_out.required' => 'تاریخ خروج را انتخاب کنید.',
            'check_out.date_format' => 'تاریخ خروج معتبر نیست.',
            'check_out.after' => 'تاریخ خروج باید بعد از تاریخ ورود باشد.',
            'check_out.before_or_equal' => 'رزرو برای این تاریخ هنوز باز نشده است.',
            'adults.*' => 'تعداد بزرگسال معتبر نیست.',
            'children.*' => 'تعداد کودک معتبر نیست.',
            'voucher.*' => 'کد تخفیف معتبر نیست.',
            'guest_name.*' => 'نام و نام خانوادگی را کامل وارد کنید.',
            'guest_phone.*' => 'شمارهٔ موبایل باید مثل ۰۹۱۲۳۴۵۶۷۸۹ باشد.',
            'expected_total.*' => 'مبلغ نهایی ارسال نشده است.',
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
    }
}
