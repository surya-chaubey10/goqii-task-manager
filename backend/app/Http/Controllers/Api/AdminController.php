<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\AuditLogResource;
use App\Models\AuditLog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AdminController extends Controller
{
    /**
     * Return all users with role and aggregated task counts in a single indexed JOIN query
     * (mirrors Query 3 in database/queries-and-explain.md).
     */
    public function users(): JsonResponse
    {
        $rows = DB::table('users as u')
            ->join('roles as r', 'r.id', '=', 'u.role_id')
            ->leftJoin('tasks as t', 't.user_id', '=', 'u.id')
            ->select([
                'u.id',
                'u.name',
                'u.email',
                'r.name as role',
                DB::raw('COUNT(t.id) as total_tasks'),
                DB::raw("COALESCE(SUM(CASE WHEN t.status = 'todo' THEN 1 ELSE 0 END), 0) as todo_tasks"),
                DB::raw("COALESCE(SUM(CASE WHEN t.status = 'in-progress' THEN 1 ELSE 0 END), 0) as in_progress_tasks"),
                DB::raw("COALESCE(SUM(CASE WHEN t.status = 'done' THEN 1 ELSE 0 END), 0) as done_tasks"),
            ])
            ->groupBy('u.id', 'u.name', 'u.email', 'r.name')
            ->orderBy('u.id')
            ->get()
            ->map(fn ($row) => [
                'id' => (int) $row->id,
                'name' => $row->name,
                'email' => $row->email,
                'role' => $row->role,
                'total_tasks' => (int) $row->total_tasks,
                'todo_tasks' => (int) $row->todo_tasks,
                'in_progress_tasks' => (int) $row->in_progress_tasks,
                'done_tasks' => (int) $row->done_tasks,
            ]);

        return response()->json(['data' => $rows], 200);
    }

    /**
     * Return paginated audit trail for admin visibility.
     */
    public function auditLogs(Request $request): JsonResponse
    {
        $perPage = min(50, max(1, (int) $request->integer('per_page', 15)));

        $logs = AuditLog::query()
            ->with('actor:id,name,email')
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate($perPage);

        return response()->json([
            'data' => AuditLogResource::collection($logs->items()),
            'meta' => [
                'current_page' => $logs->currentPage(),
                'per_page' => $logs->perPage(),
                'total' => $logs->total(),
                'last_page' => $logs->lastPage(),
            ],
        ], 200);
    }
}
