<?php

return [

    // Nights that carry the weekend rate, as Carbon dayOfWeek values.
    // Iranian resort weekends are the nights of Wednesday (3) and Thursday (4),
    // which is why Carbon::isWeekend() (Saturday/Sunday) must never be used here.
    'weekend_nights' => [3, 4],

    // Minimum stay when the range touches a weekend or holiday night.
    'peak_min_nights' => 2,

    // Upper limit of one stay and how far ahead a stay may be booked.
    'max_nights' => 30,
    'max_advance_days' => 180,

    // How long unpaid nights stay reserved for one guest.
    'hold_minutes' => 15,

    // Share of the stay total that is paid online to confirm the booking.
    'upfront_percent' => 50,

    // Password of the seeded sample host; a random one is printed when empty.
    'demo_host_password' => env('DEMO_HOST_PASSWORD'),
];
