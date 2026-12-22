<?php

use Illuminate\Support\Facades\Route;

Route::get('/', fn () => response()->json(['name' => 'Villa booking API (demo)', 'docs' => '/up']));
