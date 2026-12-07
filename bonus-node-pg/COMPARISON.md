# Task 5 — Node.js / Express + PostgreSQL Porting Notes

This folder re-implements the authenticated `GET /api/tasks` endpoint (with RBAC, status filtering, and pagination) in **Node.js (Express)** and **PostgreSQL (`pg`)**.

## Key Architectural & Technical Differences

| Area | PHP (Laravel 12) + MySQL | Node.js (Express) + PostgreSQL |
| :--- | :--- | :--- |
| **Execution Model** | Request-lifecycle (FPM/Apache spawns isolated PHP execution per request). | Long-lived event loop process handling concurrent async I/O. |
| **DB Connection Handling** | Typically opens/reuses a PDO connection per request unless using Octane/persistent PDO. | Uses a persistent `pg.Pool` (`max: 10`) shared across all incoming HTTP requests. |
| **Query Placeholders** | Positional `?` or named `:user_id` via PDO / Query Builder. | Positional `$1`, `$2`, `$3` in `node-postgres` (`pg`). |
| **Pagination & Null Sorting** | `ORDER BY due_date IS NULL, due_date ASC LIMIT ? OFFSET ?` | Native `ORDER BY due_date ASC NULLS LAST LIMIT $1 OFFSET $2`. |
| **Type Casting (`COUNT`)** | MySQL `COUNT(*)` returns integer/numeric string depending on PDO stringify setting. | PostgreSQL `COUNT(*)` returns `bigint` (string in JS), so we cast `COUNT(*)::int`. |
| **Auth Middleware** | Laravel Sanctum validates bearer tokens against `personal_access_tokens` table with stateful revocation + `expires_at`. | Stateless `jsonwebtoken` (`jwt.verify`) middleware checks signature and `exp` claim in memory (revocation requires a Redis blacklist or token table). |
| **Schema Differences** | `BIGINT UNSIGNED AUTO_INCREMENT`, MySQL `ENUM(...)`. | `BIGSERIAL` / `GENERATED ALWAYS AS IDENTITY`, `VARCHAR` + `CHECK` constraint (or PostgreSQL `CREATE TYPE` enum). |

## What Would Change to Port the Full Backend
1. **Schema Migration**: Convert MySQL `AUTO_INCREMENT` and `ENUM` columns to PostgreSQL `BIGSERIAL` and `CHECK` constraints (or custom enum types).
2. **Password Hashing**: Replace PHP `password_hash`/`password_verify` with `bcrypt` or `argon2` npm packages (note: `$2y$` hashes from PHP are compatible with Node's `bcrypt` if prefix normalized).
3. **Validation & Policies**: Replace Laravel `FormRequest` and `TaskPolicy` with `zod`/`joi` validation middleware and Express RBAC route guards.
4. **Transactions & Audit Logging**: Use `const client = await pool.connect(); await client.query('BEGIN') ...` for atomic task mutations + `audit_logs` inserts.
