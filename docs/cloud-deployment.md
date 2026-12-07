# Task 6 — Cloud Deployment Guide (AWS & GCP)

This document outlines how to deploy the **GOQii Task Manager** stack (`backend` Laravel API, `frontend` React SPA, and `MySQL 8`) using **AWS** or **GCP** free-tier / low-cost services, including secret management and CI/CD.

---

## 1. Option A: AWS Architecture (Free-Tier Friendly)

| Layer | AWS Service | Notes |
| :--- | :--- | :--- |
| **Frontend (React Vite SPA)** | **Amazon S3 + CloudFront** | Build `npm run build` into `dist/`, sync static assets to a private S3 bucket, serve via CloudFront with SPA fallback (`404 -> /index.html`). |
| **Backend (Laravel 12 API)** | **Amazon EC2 (`t2.micro` / `t3.micro`)** *(Dockerized)* | Run the Dockerized PHP-FPM + Nginx container (or Docker Compose with backend + nginx) behind an HTTPS Application Load Balancer / Nginx reverse proxy with Let's Encrypt. |
| **Database (MySQL 8)** | **Amazon RDS for MySQL (`db.t3.micro` / `db.t4g.micro`)** | Managed automated backups, private subnet placement, security group allowing port `3306` only from the EC2 security group. |
| **Secrets & Env Vars** | **AWS Systems Manager Parameter Store** (Standard tier is free) or **AWS Secrets Manager** | Store `DB_PASSWORD`, `APP_KEY`, `GEMINI_API_KEY`, and `SANCTUM_TOKEN_EXPIRATION` outside the repo; inject at deploy time via `.env` generation or ECS/EC2 startup script. |

---

## 2. Option B: GCP Architecture (Cloud Run + Cloud SQL)

| Layer | GCP Service | Notes |
| :--- | :--- | :--- |
| **Frontend (React Vite SPA)** | **Firebase Hosting** or **Cloud Storage + Cloud CDN** | Free SSL, atomic rollbacks, automatic SPA rewrites. |
| **Backend (Laravel 12 API)** | **Google Cloud Run** | Deploy `docker/backend.Dockerfile` directly to Cloud Run (scales to zero, free-tier monthly requests, HTTPS included). |
| **Database (MySQL 8)** | **Cloud SQL for MySQL** (`db-f1-micro`) | Connected to Cloud Run via the built-in Cloud SQL Auth Proxy Unix socket. |
| **Secrets & Env Vars** | **GCP Secret Manager** | Mount `APP_KEY`, `DB_PASSWORD`, and `GEMINI_API_KEY` securely as environment variables in Cloud Run revisions. |

---

## 3. Secrets & Environment Variable Management
- **Never commit `.env` or API keys** to Git (`.gitignore` excludes `.env`).
- Only `.env.example` files with placeholder values are committed.
- Production secrets (`APP_KEY`, `DB_PASSWORD`, `GEMINI_API_KEY`) live in **GitHub Actions Encrypted Secrets** (for CI/CD) and **AWS Parameter Store / GCP Secret Manager** (at runtime).
- CORS (`SANCTUM_STATEFUL_DOMAINS` & `CORS_ALLOWED_ORIGINS`) is restricted strictly to the production frontend domain.

---

## 4. CI/CD Pipeline (GitHub Actions)
A typical `.github/workflows/ci-cd.yml` workflow for this repository:
1. **On Pull Request / Push to `main`:**
   - **Backend Job**: Install PHP 8.2 + Composer dependencies, run `php artisan test` (Feature & Unit tests for Auth, RBAC, CRUD, Validation).
   - **Frontend Job**: Install Node dependencies, run `npm run lint` and `npm run build` to verify zero compile errors.
2. **On Merge to `main` (CD):**
   - Build and push Docker images (`backend`, `frontend`) to Amazon ECR / Google Artifact Registry tagged with `${{ github.sha }}`.
   - Run database migrations (`php artisan migrate --force`) before switching traffic.
   - Deploy updated container revision (`docker compose pull && docker compose up -d` on EC2, or `gcloud run deploy` on GCP).
