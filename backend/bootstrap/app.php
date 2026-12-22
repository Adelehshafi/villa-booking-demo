<?php

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Symfony\Component\HttpKernel\Exception\HttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // Cookie session + CSRF for the first-party Next.js client.
        $middleware->statefulApi();
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(fn (Request $request) => $request->is('api/*'));

        // 419: the CSRF token is stale. The client refreshes it once and retries.
        $exceptions->render(fn (HttpException $e) => $e->getStatusCode() === 419
            ? response()->json(['code' => 'CSRF_TOKEN_EXPIRED', 'message' => 'توکن امنیتی منقضی شده است.'], 419)
            : null);
    })->create();
