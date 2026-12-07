# GOQii Task Manager — Full-Stack Practical Assessment

A full-stack **Task Manager** built with **Laravel 12 (PHP 8.2, Sanctum)**, **MySQL / MariaDB**, and **React (Vite)**, featuring role-based access control (RBAC), admin audit logging, query optimization with `EXPLAIN`, Docker configuration, a Node.js/PostgreSQL endpoint port, cloud deployment docs, and an optional Google Gemini AI task assistant.

---

## Assessment Completion Matrix

| Task | Scope | Status | Location / Notes |
| :--- | :--- | :--- | :--- |
| **Task 1 (Core)** | Full-Stack CRUD Task Manager (`title`, `description`, `status`, `priority`, `due_date`, `user_id`, filtering, pagination, client + server validation) | **Completed & Tested** | `backend/`, `frontend/` |
| **Task 2 (Core)** | Auth & RBAC (`password_hash`/`password_verify`, Sanctum token auth with `120`-min expiry, `admin` vs `user`, `401`/`403`, React protected routes, hidden admin UI, logout) + **Admin Audit Log bonus** | **Completed & Tested** | `AuthController`, `TaskPolicy`, `EnsureAdmin`, `AuditLogger`, `ProtectedRoute` |
| **Task 3 (Core)** | Normalized DDL schema, ER diagram, 3 optimized queries, real `EXPLAIN` output & index justification | **Completed & Verified** | [`database/schema.sql`](./database/schema.sql), [`database/er-diagram.md`](./database/er-diagram.md), [`database/queries-and-explain.md`](./database/queries-and-explain.md) |
| **Task 4 (Bonus)** | Dockerfiles + `docker-compose.yml` (PHP, MySQL 8, React Nginx, phpMyAdmin) + `.env.example` | **Written (Not run locally)** | [`docker-compose.yml`](./docker-compose.yml), [`docker/`](./docker/) *(Docker Desktop omitted on 8 GB laptop; tested natively via XAMPP + Vite)* |
| **Task 5 (Bonus)** | Node.js / Express + PostgreSQL port of `GET /api/tasks` + porting notes | **Completed (Code + Notes)** | [`bonus-node-pg/`](./bonus-node-pg/) |
| **Task 6 (Bonus)** | Cloud Deployment Guide (AWS EC2/RDS/S3 + GCP Cloud Run/Cloud SQL, Secrets, CI/CD) | **Documented** | [`docs/cloud-deployment.md`](./docs/cloud-deployment.md) |
| **Task 7 (Bonus)** | Gemini AI natural-language "AI Draft Task" feature + prompt & parser docs | **Implemented & Documented** | [`AiAssistController.php`](./backend/app/Http/Controllers/Api/AiAssistController.php), [`GeminiTaskService.php`](./backend/app/Services/GeminiTaskService.php), [`docs/ai-feature.md`](./docs/ai-feature.md) |

---

## Demo Accounts (Seeded)

| Role | Email | Password | Capabilities |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin@goqii.test` | `Password@123` | View/create/edit/delete all users' tasks, filter by owner, view User Task Breakdown & Audit Logs |
| **User** | `surya@goqii.test` | `Password@123` | View/create/edit/delete own tasks only (`403` on others' tasks and `/api/admin/*`) |
| **User** | `priya@goqii.test` | `Password@123` | View/create/edit/delete own tasks only |

---

## Local Setup & Run Instructions (XAMPP / PHP 8.2 + MySQL + Node)

### 1. Database Setup
Ensure MySQL (e.g., XAMPP MySQL on port `3306`) is running and create the database:
```sql
CREATE DATABASE IF NOT EXISTS goqii_task_manager CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

### 2. Backend (Laravel API)
```bash
cd backend
cp .env.example .env
# Update DB_* credentials in .env if different from root / empty password
composer install
php artisan key:generate
php artisan migrate --seed
php artisan serve --host=127.0.0.1 --port=8000
```
API will run at `http://127.0.0.1:8000` (health check: `GET /api/health`).

### 3. Frontend (React + Vite)
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```
App will run at `http://localhost:5173`.

### 4. Running Automated Tests (Backend)
```bash
cd backend
php artisan test
```

---

## Docker Setup (Task 4)
```bash
cp .env.example .env
docker compose up --build
```
- **Frontend:** `http://localhost:5173`
- **Backend API:** `http://localhost:8000/api`
- **phpMyAdmin:** `http://localhost:8081`

---

## REST API Endpoints

| Method | Endpoint | Auth / Role | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | Register user (`user` role) and issue token |
| `POST` | `/api/auth/login` | Public | Verify password (`Hash::check`) and issue token with expiry |
| `GET` | `/api/auth/me` | `auth:sanctum` | Fetch authenticated user profile |
| `POST` | `/api/auth/logout` | `auth:sanctum` | Revoke current access token |
| `GET` | `/api/tasks` | `auth:sanctum` | List tasks (RBAC-scoped, `status`/`priority`/`search`/`user_id` filters, pagination) |
| `POST` | `/api/tasks` | `auth:sanctum` | Create task (`201`) |
| `GET` | `/api/tasks/{id}` | `auth:sanctum` + `TaskPolicy` | View single task (`403` if not owner/admin) |
| `PUT` | `/api/tasks/{id}` | `auth:sanctum` + `TaskPolicy` | Update task (`403` if not owner/admin; logs admin overrides) |
| `DELETE` | `/api/tasks/{id}` | `auth:sanctum` + `TaskPolicy` | Delete task (`403` if not owner/admin; logs admin overrides) |
| `POST` | `/api/ai/assist-task` | `auth:sanctum` | Gemini AI natural-language task parser (requires `GEMINI_API_KEY`) |
| `GET` | `/api/admin/users` | `auth:sanctum` + `admin` | Per-user task breakdown (`403` for regular users) |
| `GET` | `/api/admin/audit-logs` | `auth:sanctum` + `admin` | Paginated admin audit trail (`403` for regular users) |

---

## Key Design Decisions (Walkthrough Notes)
- **Authentication & Expiry:** Uses Laravel Sanctum personal access tokens with `SANCTUM_EXPIRATION=120` minutes configured in `config/sanctum.php` and explicit `expires_at` returned to the client. Unauthenticated or expired requests return JSON `401`.
- **RBAC Enforcement:** Two layers — `TaskPolicy` guards per-record task ownership (`user_id === $user->id || $user->isAdmin()`), while `EnsureAdmin` middleware protects `/api/admin/*` routes (`403` for non-admin). On the React side, `ProtectedRoute` redirects unauthenticated users and blocks `/admin` for regular users.
- **Database Indexing:** Composite index `(user_id, status, due_date)` acts as both a fast filter for user task lists and a covering index for per-user counts (`Using index` in `EXPLAIN`).

---

## Time Spent
- **Core Backend, Schema, Auth/RBAC & Tests (Tasks 1–3):** ~1.5 hours
- **React Frontend UI, Protected Routes & Integration:** ~1.0 hour
- **Bonus Deliverables (Tasks 4–7) & Documentation:** ~0.75 hours
- **Total:** ~3.25 hours
