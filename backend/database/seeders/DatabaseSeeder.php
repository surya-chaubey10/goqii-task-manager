<?php

namespace Database\Seeders;

use App\Models\AuditLog;
use App\Models\Role;
use App\Models\Task;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call(RoleSeeder::class);

        $adminRole = Role::where('name', Role::ADMIN)->firstOrFail();
        $userRole = Role::where('name', Role::USER)->firstOrFail();

        $admin = User::firstOrCreate(
            ['email' => 'admin@goqii.test'],
            [
                'role_id' => $adminRole->id,
                'name' => 'Aarav Mehta (Admin)',
                'password' => Hash::make('Password@123'),
            ]
        );

        $userOne = User::firstOrCreate(
            ['email' => 'surya@goqii.test'],
            [
                'role_id' => $userRole->id,
                'name' => 'Surya Chaubey',
                'password' => Hash::make('Password@123'),
            ]
        );

        $userTwo = User::firstOrCreate(
            ['email' => 'priya@goqii.test'],
            [
                'role_id' => $userRole->id,
                'name' => 'Priya Nair',
                'password' => Hash::make('Password@123'),
            ]
        );

        if (Task::count() === 0) {
            $sampleTasks = [
                [$userOne->id, 'Design normalized MySQL schema', 'Define users, roles, tasks, and composite indexes.', 'done', 'high', now()->subDays(1)->toDateString()],
                [$userOne->id, 'Implement Sanctum token expiration', 'Configure 120-minute TTL and 401/403 error responses.', 'in-progress', 'high', now()->addDays(1)->toDateString()],
                [$userOne->id, 'Build React protected routes', 'Redirect unauthenticated users to /login and hide admin controls.', 'in-progress', 'medium', now()->addDays(2)->toDateString()],
                [$userOne->id, 'Add pagination & status filters', 'Ensure smooth client + server pagination on GET /api/tasks.', 'todo', 'medium', now()->addDays(3)->toDateString()],
                [$userOne->id, 'Run EXPLAIN on task listing queries', 'Document index cardinality and query cost in database/queries.md.', 'todo', 'low', now()->addDays(4)->toDateString()],
                [$userOne->id, 'Write PHPUnit RBAC feature tests', 'Cover login, 401 unauthenticated, 403 cross-user access, and CRUD.', 'done', 'high', now()->toDateString()],
                [$userTwo->id, 'Configure Docker Compose stack', 'Wire PHP, MySQL 8, React Nginx, and phpMyAdmin.', 'in-progress', 'medium', now()->addDays(2)->toDateString()],
                [$userTwo->id, 'Test Node/PostgreSQL GET /tasks port', 'Verify parameterized $1/$2 queries and pg.Pool.', 'todo', 'low', now()->addDays(5)->toDateString()],
                [$userTwo->id, 'Prepare AWS EC2 + RDS deployment notes', 'Document Parameter Store secrets and GitHub Actions CI/CD.', 'todo', 'medium', now()->addDays(6)->toDateString()],
                [$admin->id, 'Review team sprint deliverables', 'Audit cross-team task priorities and overdue items.', 'in-progress', 'high', now()->addDays(1)->toDateString()],
                [$admin->id, 'Audit admin override logs', 'Verify audit_logs captures all admin mutations.', 'todo', 'medium', now()->addDays(3)->toDateString()],
            ];

            foreach ($sampleTasks as [$uid, $title, $desc, $status, $priority, $dueDate]) {
                Task::create([
                    'user_id' => $uid,
                    'title' => $title,
                    'description' => $desc,
                    'status' => $status,
                    'priority' => $priority,
                    'due_date' => $dueDate,
                ]);
            }

            AuditLog::create([
                'actor_id' => $admin->id,
                'action' => 'system.seeded',
                'target_type' => 'task',
                'target_id' => null,
                'metadata' => ['note' => 'Initial demo dataset seeded'],
                'ip_address' => '127.0.0.1',
                'created_at' => now(),
            ]);
        }
    }
}
