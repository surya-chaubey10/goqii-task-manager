<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Task\StoreTaskRequest;
use App\Http\Requests\Task\UpdateTaskRequest;
use App\Http\Resources\TaskResource;
use App\Models\Task;
use App\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

class TaskController extends Controller
{
    public function __construct(private readonly AuditLogger $auditLogger)
    {
    }

    /**
     * List tasks with RBAC scope, optional status/priority/search filters, and pagination.
     */
    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'status' => ['nullable', 'string', Rule::in(Task::STATUSES)],
            'priority' => ['nullable', 'string', Rule::in(Task::PRIORITIES)],
            'user_id' => ['nullable', 'integer', 'exists:users,id'],
            'search' => ['nullable', 'string', 'max:100'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
        ]);

        $user = $request->user()->loadMissing('role');
        $query = Task::query()->with('owner:id,name,email');

        // RBAC: regular users only see their own tasks; admins can see all or filter by user_id
        if (!$user->isAdmin()) {
            $query->where('user_id', $user->id);
        } elseif (!empty($validated['user_id'])) {
            $query->where('user_id', (int) $validated['user_id']);
        }

        if (!empty($validated['status'])) {
            $query->where('status', $validated['status']);
        }

        if (!empty($validated['priority'])) {
            $query->where('priority', $validated['priority']);
        }

        if (!empty($validated['search'])) {
            $term = trim($validated['search']);
            $query->where(function ($sub) use ($term): void {
                $sub->where('title', 'like', "%{$term}%")
                    ->orWhere('description', 'like', "%{$term}%");
            });
        }

        $perPage = (int) ($validated['per_page'] ?? 10);

        $paginator = $query
            ->orderByRaw('due_date IS NULL ASC, due_date ASC')
            ->orderByDesc('id')
            ->paginate($perPage);

        // Compute status summary for current RBAC scope
        $summaryQuery = Task::query();
        if (!$user->isAdmin()) {
            $summaryQuery->where('user_id', $user->id);
        } elseif (!empty($validated['user_id'])) {
            $summaryQuery->where('user_id', (int) $validated['user_id']);
        }

        $statusCounts = $summaryQuery
            ->selectRaw('status, COUNT(*) as total')
            ->groupBy('status')
            ->pluck('total', 'status');

        return response()->json([
            'data' => TaskResource::collection($paginator->items()),
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
                'last_page' => $paginator->lastPage(),
            ],
            'summary' => [
                'todo' => (int) ($statusCounts['todo'] ?? 0),
                'in-progress' => (int) ($statusCounts['in-progress'] ?? 0),
                'done' => (int) ($statusCounts['done'] ?? 0),
            ],
        ], 200);
    }

    /**
     * Create a new task for the authenticated user (or target user if admin).
     */
    public function store(StoreTaskRequest $request): JsonResponse
    {
        $user = $request->user()->loadMissing('role');
        $validated = $request->validated();

        $ownerId = $user->isAdmin() && isset($validated['user_id'])
            ? (int) $validated['user_id']
            : $user->id;

        $task = Task::create([
            'user_id' => $ownerId,
            'title' => $validated['title'],
            'description' => $validated['description'] ?? null,
            'status' => $validated['status'] ?? 'todo',
            'priority' => $validated['priority'] ?? 'medium',
            'due_date' => $validated['due_date'] ?? null,
        ]);

        $task->load('owner:id,name,email');

        if ($user->isAdmin() && $ownerId !== $user->id) {
            $this->auditLogger->record($user, 'task.admin_assigned', 'task', $task->id, [
                'assigned_user_id' => $ownerId,
                'title' => $task->title,
            ], $request);
        }

        return response()->json([
            'message' => 'Task created successfully.',
            'data' => new TaskResource($task),
        ], 201);
    }

    /**
     * Retrieve a single task (403 if non-owner non-admin).
     */
    public function show(Request $request, Task $task): JsonResponse
    {
        Gate::authorize('view', $task);
        $task->load('owner:id,name,email');

        return response()->json([
            'data' => new TaskResource($task),
        ], 200);
    }

    /**
     * Update a task (403 if non-owner non-admin). Logs admin overrides.
     */
    public function update(UpdateTaskRequest $request, Task $task): JsonResponse
    {
        Gate::authorize('update', $task);

        $user = $request->user()->loadMissing('role');
        $before = $task->only(['title', 'status', 'priority', 'due_date', 'user_id']);

        $task->fill($request->validated());
        $task->save();
        $task->load('owner:id,name,email');

        if ($user->isAdmin() && $task->user_id !== $user->id) {
            $this->auditLogger->record($user, 'task.admin_updated', 'task', $task->id, [
                'owner_id' => $task->user_id,
                'before' => $before,
                'after' => $task->only(['title', 'status', 'priority', 'due_date', 'user_id']),
            ], $request);
        }

        return response()->json([
            'message' => 'Task updated successfully.',
            'data' => new TaskResource($task),
        ], 200);
    }

    /**
     * Delete a task (403 if non-owner non-admin). Logs admin overrides.
     */
    public function destroy(Request $request, Task $task): JsonResponse
    {
        Gate::authorize('delete', $task);

        $user = $request->user()->loadMissing('role');

        if ($user->isAdmin() && $task->user_id !== $user->id) {
            $this->auditLogger->record($user, 'task.admin_deleted', 'task', $task->id, [
                'owner_id' => $task->user_id,
                'title' => $task->title,
            ], $request);
        }

        $task->delete();

        return response()->json([
            'message' => 'Task deleted successfully.',
        ], 200);
    }
}
