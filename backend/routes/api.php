<?php

use App\Http\Controllers\Api\AdminController;
use App\Http\Controllers\Api\AiAssistController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\TaskController;
use Illuminate\Support\Facades\Route;

Route::get('/health', fn () => response()->json(['status' => 'ok', 'service' => 'goqii-task-manager-api']));

// Public authentication routes
Route::prefix('auth')->group(function (): void {
    Route::post('/register', [AuthController::class, 'register']);
    Route::post('/login', [AuthController::class, 'login']);
});

// Protected API routes (Sanctum token + configured expiration)
Route::middleware('auth:sanctum')->group(function (): void {
    Route::prefix('auth')->group(function (): void {
        Route::get('/me', [AuthController::class, 'me']);
        Route::post('/logout', [AuthController::class, 'logout']);
    });

    Route::apiResource('tasks', TaskController::class);

    // Task 7 Bonus: Gemini AI smart task assistant
    Route::post('/ai/assist-task', [AiAssistController::class, 'assist']);

    // Admin-only routes (403 for regular users)
    Route::prefix('admin')->middleware('admin')->group(function (): void {
        Route::get('/users', [AdminController::class, 'users']);
        Route::get('/audit-logs', [AdminController::class, 'auditLogs']);
    });
});
