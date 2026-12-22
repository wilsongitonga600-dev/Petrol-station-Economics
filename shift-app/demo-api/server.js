'use strict';

const crypto = require('node:crypto');
const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { Pool } = require('pg');

const app = express();
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 8,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
  ssl: process.env.PGSSL === 'true' ? { rejectUnauthorized: true } : undefined,
});

const PORT = Number(process.env.PORT || 4200);
const HOST = process.env.HOST || '127.0.0.1';
const SESSION_DAYS = Math.max(1, Math.min(30, Number(process.env.DEMO_SESSION_DAYS || 30)));
const COOKIE_NAME = process.env.DEMO_COOKIE_NAME || 'petrol_demo_sid';
const COOKIE_SECURE = process.env.NODE_ENV === 'production';
const SESSION_MS = SESSION_DAYS * 24 * 60 * 60 * 1000;

app.disable('x-powered-by');
if (process.env.DEMO_TRUST_PROXY === '1') app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '128kb', strict: true }));
app.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 180,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many demo requests. Please wait a little and try again.' },
});
app.use('/api/petrol-demo', apiLimiter);

function tokenHash(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}
function cookieOptions(maxAge) {
  return {
    httpOnly: true,
    secure: COOKIE_SECURE,
    sameSite: 'lax',
    path: '/',
    maxAge,
  };
}
function readCookie(req) {
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const at = part.indexOf('=');
    if (at < 0) continue;
    if (part.slice(0, at).trim() === COOKIE_NAME) {
      try { return decodeURIComponent(part.slice(at + 1).trim()); } catch { return null; }
    }
  }
  return null;
}
function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
function validUuid(value) {
  return typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function numeric(value) {
  return Number.isFinite(Number(value));
}
function fail(res, status, message) {
  return res.status(status).json({ error: message });
}

async function requireDemoSession(req, res, next) {
  try {
    const token = readCookie(req);
    if (!token || token.length < 40 || token.length > 100) {
      return fail(res, 401, 'Demo session unavailable. Refresh the page to start a new demo session.');
    }
    const result = await pool.query(
      'UPDATE demo_sessions SET last_seen_at = now(), expires_at = now() + ($2::int * interval \'1 day\') WHERE token_hash = $1 AND expires_at > now() RETURNING id',
      [tokenHash(token), SESSION_DAYS]
    );
    if (!result.rowCount) {
      res.clearCookie(COOKIE_NAME, cookieOptions(0));
      return fail(res, 401, 'Your demo session has expired. Refresh the page to start a new one.');
    }
    req.demoSessionId = result.rows[0].id;
    // Refresh the browser cookie as well as the database expiry (sliding 30-day session).
    res.cookie(COOKIE_NAME, token, cookieOptions(SESSION_MS));
    next();
  } catch (err) {
    next(err);
  }
}

const sessionLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 12,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
});

app.get('/api/petrol-demo/session', sessionLimiter, async (req, res, next) => {
  try {
    // Purge expired identities and their records on every new page/session handshake.
    await pool.query('DELETE FROM demo_sessions WHERE expires_at <= now()');
    const existing = readCookie(req);
    if (existing && existing.length >= 40 && existing.length <= 100) {
      const check = await pool.query(
        'SELECT id FROM demo_sessions WHERE token_hash = $1 AND expires_at > now()',
        [tokenHash(existing)]
      );
      if (check.rowCount) {
        await pool.query(
          'UPDATE demo_sessions SET last_seen_at = now(), expires_at = now() + ($2::int * interval \'1 day\') WHERE id = $1',
          [check.rows[0].id, SESSION_DAYS]
        );
        res.cookie(COOKIE_NAME, existing, cookieOptions(SESSION_MS));
        return res.json({ data: { expiresInDays: SESSION_DAYS } });
      }
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('DELETE FROM demo_sessions WHERE expires_at <= now()');
      const id = crypto.randomUUID();
      const token = crypto.randomBytes(32).toString('base64url');
      await client.query(
        'INSERT INTO demo_sessions (id, token_hash, expires_at) VALUES ($1, $2, now() + ($3::int * interval \'1 day\'))',
        [id, tokenHash(token), SESSION_DAYS]
      );
      await client.query('COMMIT');
      res.cookie(COOKIE_NAME, token, cookieOptions(SESSION_MS));
      return res.status(201).json({ data: { expiresInDays: SESSION_DAYS } });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    next(err);
  }
});

app.use('/api/petrol-demo', requireDemoSession);

app.get('/api/petrol-demo/shifts', async (req, res, next) => {
  try {
    const limit = Math.max(1, Math.min(200, Number(req.query.limit) || 200));
    const result = await pool.query(
      'SELECT * FROM demo_shift_reconciliations WHERE session_id = $1 ORDER BY shift_date DESC, created_at DESC LIMIT $2',
      [req.demoSessionId, limit]
    );
    res.json({ data: result.rows });
  } catch (err) { next(err); }
});

app.post('/api/petrol-demo/shifts', async (req, res, next) => {
  try {
    const b = req.body || {};
    if (!validDate(b.shift_date) || !['Morning', 'Afternoon', 'Night'].includes(b.shift_name) ||
        !isObject(b.fuels) || !isObject(b.money) ||
        !numeric(b.total_fuel_sales) || !numeric(b.total_money) || !numeric(b.variance)) {
      return fail(res, 400, 'Invalid shift reconciliation data.');
    }
    const result = await pool.query(
      `INSERT INTO demo_shift_reconciliations
       (session_id, shift_date, shift_name, fuels, money, total_fuel_sales, total_money, variance, is_checkpoint)
       VALUES ($1,$2,$3,$4::jsonb,$5::jsonb,$6,$7,$8,$9) RETURNING *`,
      [req.demoSessionId, b.shift_date, b.shift_name, JSON.stringify(b.fuels), JSON.stringify(b.money),
       Number(b.total_fuel_sales), Number(b.total_money), Number(b.variance), !!b.is_checkpoint]
    );
    res.status(201).json({ data: result.rows[0] });
  } catch (err) { next(err); }
});

app.patch('/api/petrol-demo/shifts/:id', async (req, res, next) => {
  try {
    if (!validUuid(req.params.id)) return fail(res, 400, 'Invalid shift ID.');
    const b = req.body || {};
    if (!validDate(b.shift_date) || !['Morning', 'Afternoon', 'Night'].includes(b.shift_name) ||
        !isObject(b.fuels) || !isObject(b.money) ||
        !numeric(b.total_fuel_sales) || !numeric(b.total_money) || !numeric(b.variance)) {
      return fail(res, 400, 'Invalid shift reconciliation data.');
    }
    const result = await pool.query(
      `UPDATE demo_shift_reconciliations
       SET shift_date=$3, shift_name=$4, fuels=$5::jsonb, money=$6::jsonb,
           total_fuel_sales=$7, total_money=$8, variance=$9, is_checkpoint=$10
       WHERE id=$1 AND session_id=$2 RETURNING *`,
      [req.params.id, req.demoSessionId, b.shift_date, b.shift_name, JSON.stringify(b.fuels), JSON.stringify(b.money),
       Number(b.total_fuel_sales), Number(b.total_money), Number(b.variance), !!b.is_checkpoint]
    );
    if (!result.rowCount) return fail(res, 404, 'Shift not found in this demo session.');
    res.json({ data: result.rows[0] });
  } catch (err) { next(err); }
});

app.delete('/api/petrol-demo/shifts/:id', async (req, res, next) => {
  try {
    if (!validUuid(req.params.id)) return fail(res, 400, 'Invalid shift ID.');
    const result = await pool.query(
      'DELETE FROM demo_shift_reconciliations WHERE id=$1 AND session_id=$2',
      [req.params.id, req.demoSessionId]
    );
    if (!result.rowCount) return fail(res, 404, 'Shift not found in this demo session.');
    res.json({ data: true });
  } catch (err) { next(err); }
});

app.get('/api/petrol-demo/lubes-lpg', async (req, res, next) => {
  try {
    const { date, from, to } = req.query;
    if (date !== undefined) {
      if (!validDate(date)) return fail(res, 400, 'Invalid date.');
      const result = await pool.query(
        'SELECT * FROM demo_lubes_lpg_sales WHERE session_id=$1 AND sale_date=$2 LIMIT 1',
        [req.demoSessionId, date]
      );
      return res.json({ data: result.rows[0] || null });
    }
    if (from !== undefined || to !== undefined) {
      if (!validDate(from) || !validDate(to) || from > to) return fail(res, 400, 'Invalid date range.');
      const result = await pool.query(
        'SELECT * FROM demo_lubes_lpg_sales WHERE session_id=$1 AND sale_date BETWEEN $2 AND $3 AND is_checkpoint=false ORDER BY sale_date DESC',
        [req.demoSessionId, from, to]
      );
      return res.json({ data: result.rows });
    }
    const limit = Math.max(1, Math.min(200, Number(req.query.limit) || 200));
    const result = await pool.query(
      'SELECT * FROM demo_lubes_lpg_sales WHERE session_id=$1 ORDER BY sale_date DESC LIMIT $2',
      [req.demoSessionId, limit]
    );
    res.json({ data: result.rows });
  } catch (err) { next(err); }
});

app.post('/api/petrol-demo/lubes-lpg', async (req, res, next) => {
  try {
    const b = req.body || {};
    if (!validDate(b.sale_date) || !isObject(b.lubes) || !isObject(b.lpg) ||
        !numeric(b.lubes_total) || !numeric(b.lpg_total) || !numeric(b.grand_total)) {
      return fail(res, 400, 'Invalid Lubes & LPG data.');
    }
    const result = await pool.query(
      `INSERT INTO demo_lubes_lpg_sales
       (session_id, sale_date, lubes, lpg, lubes_total, lpg_total, grand_total, is_checkpoint)
       VALUES ($1,$2,$3::jsonb,$4::jsonb,$5,$6,$7,$8) RETURNING *`,
      [req.demoSessionId, b.sale_date, JSON.stringify(b.lubes), JSON.stringify(b.lpg),
       Number(b.lubes_total), Number(b.lpg_total), Number(b.grand_total), !!b.is_checkpoint]
    );
    res.status(201).json({ data: result.rows[0] });
  } catch (err) {
    if (err.code === '23505') return fail(res, 409, 'A Lubes & LPG entry already exists for this date in this demo session. Reload the date and edit the existing entry.');
    next(err);
  }
});

app.patch('/api/petrol-demo/lubes-lpg/:id', async (req, res, next) => {
  try {
    if (!validUuid(req.params.id)) return fail(res, 400, 'Invalid Lubes & LPG entry ID.');
    const b = req.body || {};
    if (!validDate(b.sale_date) || !isObject(b.lubes) || !isObject(b.lpg) ||
        !numeric(b.lubes_total) || !numeric(b.lpg_total) || !numeric(b.grand_total)) {
      return fail(res, 400, 'Invalid Lubes & LPG data.');
    }
    const result = await pool.query(
      `UPDATE demo_lubes_lpg_sales
       SET sale_date=$3, lubes=$4::jsonb, lpg=$5::jsonb, lubes_total=$6,
           lpg_total=$7, grand_total=$8, is_checkpoint=$9
       WHERE id=$1 AND session_id=$2 RETURNING *`,
      [req.params.id, req.demoSessionId, b.sale_date, JSON.stringify(b.lubes), JSON.stringify(b.lpg),
       Number(b.lubes_total), Number(b.lpg_total), Number(b.grand_total), !!b.is_checkpoint]
    );
    if (!result.rowCount) return fail(res, 404, 'Lubes & LPG entry not found in this demo session.');
    res.json({ data: result.rows[0] });
  } catch (err) {
    if (err.code === '23505') return fail(res, 409, 'An entry already exists for this date in this demo session.');
    next(err);
  }
});

app.delete('/api/petrol-demo/lubes-lpg/:id', async (req, res, next) => {
  try {
    if (!validUuid(req.params.id)) return fail(res, 400, 'Invalid Lubes & LPG entry ID.');
    const result = await pool.query(
      'DELETE FROM demo_lubes_lpg_sales WHERE id=$1 AND session_id=$2',
      [req.params.id, req.demoSessionId]
    );
    if (!result.rowCount) return fail(res, 404, 'Lubes & LPG entry not found in this demo session.');
    res.json({ data: true });
  } catch (err) { next(err); }
});

app.use((err, req, res, next) => {
  console.error('Petrol demo API error:', err.message);
  if (res.headersSent) return next(err);
  res.status(500).json({ error: 'The demo service encountered an error. Please try again.' });
});

app.listen(PORT, HOST, () => {
  console.log(`Petrol Economics demo API listening on http://${HOST}:${PORT}`);
});
