# Task 3 — Entity Relationship Diagram & Schema Overview

The full DDL is available in [`schema.sql`](./schema.sql) and mirrors the Laravel migrations in `backend/database/migrations/`.

```mermaid
erDiagram
    ROLES ||--o{ USERS : "assigns role"
    USERS ||--o{ TASKS : "owns"
    USERS ||--o{ PERSONAL_ACCESS_TOKENS : "authenticates via"
    USERS ||--o{ AUDIT_LOGS : "records actor"

    ROLES {
        bigint id PK
        varchar name UK "admin | user"
        varchar description
        timestamp created_at
        timestamp updated_at
    }

    USERS {
        bigint id PK
        bigint role_id FK
        varchar name
        varchar email UK
        timestamp email_verified_at
        varchar password "bcrypt password_hash"
        varchar remember_token
        timestamp created_at
        timestamp updated_at
    }

    TASKS {
        bigint id PK
        bigint user_id FK
        varchar title
        text description
        enum status "todo | in-progress | done"
        enum priority "low | medium | high"
        date due_date
        timestamp created_at
        timestamp updated_at
    }

    PERSONAL_ACCESS_TOKENS {
        bigint id PK
        varchar tokenable_type
        bigint tokenable_id
        text name
        varchar token UK
        text abilities
        timestamp last_used_at
        timestamp expires_at
    }

    AUDIT_LOGS {
        bigint id PK
        bigint actor_id FK
        varchar action
        varchar target_type
        bigint target_id
        json metadata
        varchar ip_address
        timestamp created_at
    }
```

## Relationships & Integrity Constraints
1. **`users.role_id -> roles.id`** (`ON UPDATE CASCADE ON DELETE RESTRICT`): Prevents deleting a role while users still reference it.
2. **`tasks.user_id -> users.id`** (`ON UPDATE CASCADE ON DELETE CASCADE`): Guarantees every task belongs to a valid owner and cleans up orphaned tasks if a user is removed.
3. **`audit_logs.actor_id -> users.id`** (`ON UPDATE CASCADE ON DELETE CASCADE`): Preserves referential integrity for audit trails.
4. **Domain constraints**: `tasks.status` (`todo`, `in-progress`, `done`) and `tasks.priority` (`low`, `medium`, `high`) are constrained at both database (`ENUM`) and application (`FormRequest` `Rule::in`) layers.
