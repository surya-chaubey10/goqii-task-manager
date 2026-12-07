import express from 'express';
import jwt from 'jsonwebtoken';
import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pg;
const app = express();
app.use(express.json());

// PostgreSQL connection pool (persistent worker pool vs PHP per-request PDO)
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30000,
});

/**
 * JWT Authentication Middleware (equivalent to Laravel auth:sanctum).
 */
function authenticateJwt(req, res, next) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Unauthenticated. Missing Bearer token.' });
  }

  const token = authHeader.slice(7);
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    // Expected payload: { sub: userId, role: 'admin' | 'user', email: '...' }
    req.user = payload;
    return next();
  } catch {
    return res.status(401).json({ message: 'Unauthenticated. Invalid or expired token.' });
  }
}

/**
 * GET /api/tasks
 * Task 5: Re-implemented authenticated task listing with RBAC, status filter, and pagination.
 */
app.get('/api/tasks', authenticateJwt, async (req, res) => {
  try {
    const allowedStatuses = ['todo', 'in-progress', 'done'];
    const status = req.query.status;
    if (status && !allowedStatuses.includes(status)) {
      return res.status(422).json({
        message: 'Validation failed.',
        errors: { status: ['Status must be one of: todo, in-progress, done.'] },
      });
    }

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const perPage = Math.min(50, Math.max(1, parseInt(req.query.per_page, 10) || 10));
    const offset = (page - 1) * perPage;

    const conditions = [];
    const params = [];

    // RBAC: regular users only see their own tasks; admins see all users' tasks
    if (req.user.role !== 'admin') {
      params.push(req.user.sub);
      conditions.push(`t.user_id = $${params.length}`);
    }

    if (status) {
      params.push(status);
      conditions.push(`t.status = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // Total count for pagination metadata
    const countQuery = `SELECT COUNT(*)::int AS total FROM tasks t ${whereClause}`;
    const countResult = await pool.query(countQuery, params);
    const total = countResult.rows[0]?.total ?? 0;

    // Parameterized paginated query with owner join
    const dataParams = [...params, perPage, offset];
    const limitIdx = dataParams.length - 1;
    const offsetIdx = dataParams.length;

    const listQuery = `
      SELECT
        t.id,
        t.user_id,
        t.title,
        t.description,
        t.status,
        t.priority,
        t.due_date,
        t.created_at,
        t.updated_at,
        u.name AS owner_name,
        u.email AS owner_email
      FROM tasks t
      INNER JOIN users u ON u.id = t.user_id
      ${whereClause}
      ORDER BY t.due_date ASC NULLS LAST, t.id DESC
      LIMIT $${limitIdx} OFFSET $${offsetIdx}
    `;

    const { rows } = await pool.query(listQuery, dataParams);

    return res.status(200).json({
      data: rows,
      meta: {
        current_page: page,
        per_page: perPage,
        total,
        last_page: Math.max(1, Math.ceil(total / perPage)),
      },
    });
  } catch (err) {
    console.error('Failed to list tasks:', err);
    return res.status(500).json({ message: 'Internal server error.' });
  }
});

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', runtime: 'node-express-postgres' });
  } catch {
    res.status(500).json({ status: 'error' });
  }
});

const port = process.env.PORT || 4000;
app.listen(port, () => {
  console.log(`Node/PostgreSQL Task API listening on port ${port}`);
});
