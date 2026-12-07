<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\LoginRequest;
use App\Http\Requests\Auth\RegisterRequest;
use App\Http\Resources\UserResource;
use App\Models\Role;
use App\Models\User;
use App\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class AuthController extends Controller
{
    public function __construct(private readonly AuditLogger $auditLogger)
    {
    }

    /**
     * Register a new regular user and return a Sanctum token with expiry.
     */
    public function register(RegisterRequest $request): JsonResponse
    {
        $userRole = Role::where('name', Role::USER)->firstOrFail();

        $user = User::create([
            'role_id' => $userRole->id,
            'name' => $request->string('name')->trim()->toString(),
            'email' => $request->string('email')->lower()->trim()->toString(),
            'password' => Hash::make($request->string('password')->toString()),
        ]);

        $user->load('role');
        [$plainTextToken, $expiresAt] = $this->issueToken($user, 'auth-token');

        $this->auditLogger->record($user, 'auth.register', 'user', $user->id, [], $request);

        return response()->json([
            'message' => 'Registration successful.',
            'user' => new UserResource($user),
            'token' => $plainTextToken,
            'expires_at' => $expiresAt->toISOString(),
        ], 201);
    }

    /**
     * Authenticate user credentials using password_verify (Hash::check) and issue token.
     */
    public function login(LoginRequest $request): JsonResponse
    {
        $email = $request->string('email')->lower()->trim()->toString();
        $user = User::with('role')->where('email', $email)->first();

        if (!$user || !Hash::check($request->string('password')->toString(), $user->password)) {
            return response()->json([
                'message' => 'Invalid email or password.',
            ], 401);
        }

        [$plainTextToken, $expiresAt] = $this->issueToken($user, 'auth-token');

        $this->auditLogger->record($user, 'auth.login', 'user', $user->id, [], $request);

        return response()->json([
            'message' => 'Login successful.',
            'user' => new UserResource($user),
            'token' => $plainTextToken,
            'expires_at' => $expiresAt->toISOString(),
        ], 200);
    }

    /**
     * Return the currently authenticated user profile.
     */
    public function me(Request $request): JsonResponse
    {
        $user = $request->user()->load('role');

        return response()->json([
            'user' => new UserResource($user),
        ], 200);
    }

    /**
     * Revoke the active Sanctum token.
     */
    public function logout(Request $request): JsonResponse
    {
        $user = $request->user();
        $user->currentAccessToken()?->delete();

        $this->auditLogger->record($user, 'auth.logout', 'user', $user->id, [], $request);

        return response()->json([
            'message' => 'Logged out successfully.',
        ], 200);
    }

    private function issueToken(User $user, string $name): array
    {
        $ttlMinutes = max(1, (int) config('sanctum.expiration', 120));
        $expiresAt = now()->addMinutes($ttlMinutes);
        $token = $user->createToken($name, ['*'], $expiresAt);

        return [$token->plainTextToken, $expiresAt];
    }
}
