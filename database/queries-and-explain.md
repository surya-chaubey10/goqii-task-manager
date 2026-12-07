# Task 3 — Optimized Queries & Real `EXPLAIN` Analysis

All `EXPLAIN` outputs below were captured directly against the local MariaDB `10.4.32` (`goqii_task_manager`) database after running migrations and seeders.

---

## Index Strategy Summary (`tasks` & `users`)

| Table | Index Name | Columns | Purpose |
| :--- | :--- | :--- | :--- |
| `users` | `PRIMARY` | `(id)` | Primary lookup & join key |
| `users` | `users_email_unique` | `(email)` | O(log n) lookup during login & uniqueness check |
| `users` | `idx_users_role_id` | `(role_id)` | Foreign key join to `roles` |
| `tasks` | `idx_tasks_user_status_due` | `(user_id, status, due_date)` | **Leftmost-prefix composite index**: accelerates regular user listing (`WHERE user_id = ? AND status = ?`) and user task counts (`GROUP BY user_id, status`) as a covering index |
| `tasks` | `idx_tasks_status_priority_due` | `(status, priority, due_date)` | Accelerates admin global task view when filtered by `status` and/or `priority` |
| `tasks` | `idx_tasks_due_date` | `(due_date)` | Supports overdue & deadline sorting queries |

---

## Query 1 — Regular User's Tasks Filtered by Status (Paginated)

**Used in:** `GET /api/tasks?status=in-progress&page=1` (non-admin user)

```sql
EXPLAIN
SELECT id, user_id, title, status, priority, due_date
FROM tasks
WHERE user_id = 2 AND status = 'in-progress'
ORDER BY due_date ASC, id DESC
LIMIT 10 OFFSET 0;
```

**Observed `EXPLAIN` Output:**

```text
+------+-------------+-------+------+---------------------------------------------------------+---------------------------+---------+-------------+------+----------------------------------------------------+
| id   | select_type | table | type | possible_keys                                           | key                       | key_len | ref         | rows | Extra                                              |
+------+-------------+-------+------+---------------------------------------------------------+---------------------------+---------+-------------+------+----------------------------------------------------+
|    1 | SIMPLE      | tasks | ref  | idx_tasks_user_status_due,idx_tasks_status_priority_due | idx_tasks_user_status_due | 9       | const,const | 2    | Using index condition; Using where; Using filesort |
+------+-------------+-------+------+---------------------------------------------------------+---------------------------+---------+-------------+------+----------------------------------------------------+
```

**Justification:**
- `key = idx_tasks_user_status_due` with `type = ref` and `ref = const,const` confirms MySQL matches both `user_id` (`8 bytes`) and `status` (`1 byte` ENUM) directly via the composite index (`key_len = 9`), scanning only `2` matching rows instead of a full table scan.
- Note on `Using filesort`: because the query orders by `(due_date ASC, id DESC)` (mixed sort direction), MySQL sorts the 2 pre-filtered rows in memory. If ordering purely by `due_date ASC, id ASC`, the `due_date` index suffix eliminates filesort completely.

---

## Query 2 — Admin's Global Task View with Owner Info

**Used in:** `GET /api/tasks?status=todo&page=1` (admin user)

```sql
EXPLAIN
SELECT t.id, t.title, t.status, t.priority, t.due_date, u.name AS owner_name, u.email AS owner_email
FROM tasks t
INNER JOIN users u ON u.id = t.user_id
WHERE t.status = 'todo'
ORDER BY t.due_date ASC, t.id DESC
LIMIT 10 OFFSET 0;
```

**Observed `EXPLAIN` Output:**

```text
+------+-------------+-------+-------+---------------------------------------------------------+-------------------------------+---------+------+------+------------------------------------------------------------------------+
| id   | select_type | table | type  | possible_keys                                           | key                           | key_len | ref  | rows | Extra                                                                  |
+------+-------------+-------+-------+---------------------------------------------------------+-------------------------------+---------+------+------+------------------------------------------------------------------------+
|    1 | SIMPLE      | u     | ALL   | PRIMARY                                                 | NULL                          | NULL    | NULL | 3    | Using temporary; Using filesort                                        |
|    1 | SIMPLE      | t     | range | idx_tasks_user_status_due,idx_tasks_status_priority_due | idx_tasks_status_priority_due | 1       | NULL | 5    | Using index condition; Using where; Using join buffer (flat, BNL join) |
+------+-------------+-------+-------+---------------------------------------------------------+-------------------------------+---------+------+------+------------------------------------------------------------------------+
```

**Justification:**
- On `tasks`, the optimizer selects `idx_tasks_status_priority_due` (`key_len = 1` for `status`) with `Using index condition` (Index Condition Pushdown), filtering directly at the storage engine level before joining.
- On the small seeded dataset (3 users), the optimizer chooses to scan `users` first with a Block Nested Loop join; as `tasks` grows larger (`10k+` rows) and `users` remains smaller or selective, `idx_tasks_status_priority_due` keeps `status` filtering bounded while `PRIMARY` on `users(id)` resolves owner details in O(log n).

---

## Query 3 — Task Counts per User (Admin Summary)

**Used in:** `GET /api/admin/users` (aggregated breakdown per user)

```sql
EXPLAIN
SELECT u.id, u.name, u.email, r.name AS role_name,
       COUNT(t.id) AS total_tasks,
       SUM(CASE WHEN t.status = 'todo' THEN 1 ELSE 0 END) AS todo_tasks,
       SUM(CASE WHEN t.status = 'in-progress' THEN 1 ELSE 0 END) AS in_progress_tasks,
       SUM(CASE WHEN t.status = 'done' THEN 1 ELSE 0 END) AS done_tasks
FROM users u
INNER JOIN roles r ON r.id = u.role_id
LEFT JOIN tasks t ON t.user_id = u.id
GROUP BY u.id, u.name, u.email, r.name
ORDER BY u.id ASC;
```

**Observed `EXPLAIN` Output:**

```text
+------+-------------+-------+--------+---------------------------+---------------------------+---------+------------------------------+------+---------------------------------+
| id   | select_type | table | type   | possible_keys             | key                       | key_len | ref                          | rows | Extra                           |
+------+-------------+-------+--------+---------------------------+---------------------------+---------+------------------------------+------+---------------------------------+
|    1 | SIMPLE      | u     | ALL    | idx_users_role_id         | NULL                      | NULL    | NULL                         | 3    | Using temporary; Using filesort |
|    1 | SIMPLE      | r     | eq_ref | PRIMARY                   | PRIMARY                   | 8       | goqii_task_manager.u.role_id | 1    |                                 |
|    1 | SIMPLE      | t     | ref    | idx_tasks_user_status_due | idx_tasks_user_status_due | 8       | goqii_task_manager.u.id      | 1    | Using index                     |
+------+-------------+-------+--------+---------------------------+---------------------------+---------+------------------------------+------+---------------------------------+
```

**Justification:**
- **`Using index` (Covering Index Scan) on `tasks`:** Both `t.user_id` and `t.status` live inside `idx_tasks_user_status_due`, and `t.id` is implicitly present as the InnoDB clustered primary key suffix in secondary indexes. MySQL computes all 4 aggregations (`COUNT(t.id)` and conditional `SUM`s) **without touching the `tasks` data pages at all**!
- **`eq_ref` on `roles`:** Every user resolves its role in a single primary-key lookup.
- **Avoids N+1 queries:** Computes all user task breakdowns in a single SQL round-trip rather than running `3 * N` separate `COUNT(*)` queries per user.
