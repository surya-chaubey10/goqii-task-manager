<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Role;
use App\Models\Task;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class TaskManagerApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
    }

    public function test_user_can_register_login_and_logout(): void
    {
        $registerResponse = $this->postJson('/api/auth/register', [
            'name' => 'Test User',
            'email' => 'testuser@example.com',
            'password' => 'Secret@123',
            'password_confirmation' => 'Secret@123',
        ]);

        $registerResponse->assertStatus(201)
            ->assertJsonPath('user.role', 'user')
            ->assertJsonStructure(['token', 'expires_at', 'user']);

        $loginResponse = $this->postJson('/api/auth/login', [
            'email' => 'testuser@example.com',
            'password' => 'Secret@123',
        ]);

        $loginResponse->assertStatus(200)
            ->assertJsonStructure(['token', 'expires_at', 'user']);

        $token = $loginResponse->json('token');

        $this->withToken($token)
            ->getJson('/api/auth/me')
            ->assertStatus(200)
            ->assertJsonPath('user.email', 'testuser@example.com');

        $this->withToken($token)
            ->postJson('/api/auth/logout')
            ->assertStatus(200);
    }

    public function test_unauthenticated_requests_return_401(): void
    {
        $this->getJson('/api/tasks')->assertStatus(401);
        $this->postJson('/api/tasks', ['title' => 'Blocked'])->assertStatus(401);
        $this->getJson('/api/admin/users')->assertStatus(401);
    }

    public function test_expired_token_returns_401(): void
    {
        $userRole = Role::where('name', Role::USER)->firstOrFail();
        $user = User::create([
            'role_id' => $userRole->id,
            'name' => 'Expired User',
            'email' => 'expired@example.com',
            'password' => Hash::make('Secret@123'),
        ]);

        $token = $user->createToken('expired', ['*'], now()->subMinute())->plainTextToken;

        $this->withToken($token)
            ->getJson('/api/tasks')
            ->assertStatus(401);
    }

    public function test_regular_user_can_crud_own_tasks_with_filtering_and_pagination(): void
    {
        $userRole = Role::where('name', Role::USER)->firstOrFail();
        $user = User::create([
            'role_id' => $userRole->id,
            'name' => 'Alice',
            'email' => 'alice@example.com',
            'password' => Hash::make('Secret@123'),
        ]);

        $token = $user->createToken('auth')->plainTextToken;

        // Validation failure returns 422
        $this->withToken($token)
            ->postJson('/api/tasks', ['title' => 'A', 'status' => 'invalid'])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['title', 'status']);

        $createRes = $this->withToken($token)->postJson('/api/tasks', [
            'title' => 'Build REST API',
            'description' => 'With pagination and status filters',
            'status' => 'in-progress',
            'priority' => 'high',
            'due_date' => '2026-12-15',
        ]);
        $createRes->assertStatus(201)->assertJsonPath('data.title', 'Build REST API');
        $taskId = $createRes->json('data.id');

        Task::create(['user_id' => $user->id, 'title' => 'Second todo', 'status' => 'todo', 'priority' => 'low']);
        Task::create(['user_id' => $user->id, 'title' => 'Third done', 'status' => 'done', 'priority' => 'medium']);

        $this->withToken($token)
            ->getJson('/api/tasks?status=in-progress&per_page=2')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('meta.total', 1);

        $this->withToken($token)
            ->putJson("/api/tasks/{$taskId}", ['status' => 'done'])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'done');

        $this->withToken($token)
            ->deleteJson("/api/tasks/{$taskId}")
            ->assertStatus(200);

        $this->assertDatabaseMissing('tasks', ['id' => $taskId]);
    }

    public function test_rbac_blocks_cross_user_access_and_allows_admin_with_audit_log(): void
    {
        $adminRole = Role::where('name', Role::ADMIN)->firstOrFail();
        $userRole = Role::where('name', Role::USER)->firstOrFail();

        $admin = User::create([
            'role_id' => $adminRole->id,
            'name' => 'Admin',
            'email' => 'admin@example.com',
            'password' => Hash::make('Secret@123'),
        ]);
        $userA = User::create([
            'role_id' => $userRole->id,
            'name' => 'User A',
            'email' => 'usera@example.com',
            'password' => Hash::make('Secret@123'),
        ]);
        $userB = User::create([
            'role_id' => $userRole->id,
            'name' => 'User B',
            'email' => 'userb@example.com',
            'password' => Hash::make('Secret@123'),
        ]);

        $taskB = Task::create([
            'user_id' => $userB->id,
            'title' => 'Private User B task',
            'status' => 'todo',
            'priority' => 'medium',
        ]);

        $tokenA = $userA->createToken('auth')->plainTextToken;
        $tokenAdmin = $admin->createToken('auth')->plainTextToken;

        // Regular user A cannot view/edit/delete User B's task or call admin endpoints
        $this->withToken($tokenA)->getJson("/api/tasks/{$taskB->id}")->assertStatus(403);
        $this->withToken($tokenA)->putJson("/api/tasks/{$taskB->id}", ['status' => 'done'])->assertStatus(403);
        $this->withToken($tokenA)->deleteJson("/api/tasks/{$taskB->id}")->assertStatus(403);
        $this->withToken($tokenA)->getJson('/api/admin/users')->assertStatus(403);
        $this->withToken($tokenA)->getJson('/api/admin/audit-logs')->assertStatus(403);

        // Switch from User A token to Admin token (reset cached guard between simulated requests)
        Auth::forgetGuards();

        // Admin sees User B's task, updates it, and triggers audit log
        $this->withToken($tokenAdmin)
            ->getJson('/api/tasks')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data');

        $this->withToken($tokenAdmin)
            ->putJson("/api/tasks/{$taskB->id}", ['status' => 'done'])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'done');

        $this->assertDatabaseHas('audit_logs', [
            'actor_id' => $admin->id,
            'action' => 'task.admin_updated',
            'target_id' => $taskB->id,
        ]);

        $this->withToken($tokenAdmin)->getJson('/api/admin/users')->assertStatus(200);
        $this->withToken($tokenAdmin)->getJson('/api/admin/audit-logs')->assertStatus(200);
        $this->assertGreaterThanOrEqual(1, AuditLog::count());
    }
}
