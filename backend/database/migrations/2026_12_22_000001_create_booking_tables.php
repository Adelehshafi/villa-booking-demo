<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('properties', function (Blueprint $table) {
            $table->id();
            $table->foreignId('host_id')->constrained('users');
            $table->string('code', 20)->unique();
            $table->string('title');
            $table->string('city');
            $table->unsignedTinyInteger('base_capacity');
            $table->unsignedTinyInteger('max_extra_guests');
            // All money is stored as whole Toman. No floats anywhere.
            $table->unsignedBigInteger('base_price');
            $table->unsignedBigInteger('weekend_price');
            $table->unsignedBigInteger('extra_guest_fee');
            $table->unsignedBigInteger('cleaning_fee');
            $table->unsignedBigInteger('damage_deposit');
            $table->timestamps();
        });

        Schema::create('nightly_rates', function (Blueprint $table) {
            $table->id();
            $table->foreignId('property_id')->constrained()->cascadeOnDelete();
            $table->date('night');
            $table->unsignedBigInteger('price');
            $table->string('kind', 10);
            $table->string('label')->nullable();
            $table->unique(['property_id', 'night']);
        });

        Schema::create('vouchers', function (Blueprint $table) {
            $table->id();
            $table->string('code', 30)->unique();
            $table->unsignedTinyInteger('percent');
            $table->unsignedBigInteger('max_discount');
            $table->date('valid_until');
        });

        Schema::create('bookings', function (Blueprint $table) {
            $table->id();
            $table->string('code', 20)->unique();
            $table->foreignId('property_id')->constrained();
            $table->date('check_in');
            $table->date('check_out');
            $table->unsignedTinyInteger('adults');
            $table->unsignedTinyInteger('children');
            $table->string('guest_name');
            $table->string('guest_phone', 16);
            $table->json('quote');
            $table->unsignedBigInteger('grand_total');
            $table->string('status', 10)->index();
            $table->timestamp('expires_at')->nullable();
            $table->string('idempotency_key', 64)->unique();
            $table->char('request_hash', 64);
            $table->timestamps();
        });

        // One row per night that cannot be sold. The unique index is the final
        // guarantee against double booking: it holds even if application code
        // is wrong, and it covers guest bookings and host blocks alike.
        Schema::create('occupied_nights', function (Blueprint $table) {
            $table->id();
            $table->foreignId('property_id')->constrained()->cascadeOnDelete();
            $table->foreignId('booking_id')->nullable()->constrained()->cascadeOnDelete();
            $table->date('night');
            $table->unique(['property_id', 'night']);
        });
    }

    public function down(): void
    {
        foreach (['occupied_nights', 'bookings', 'vouchers', 'nightly_rates', 'properties'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
