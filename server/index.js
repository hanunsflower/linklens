import express from 'express'
import helmet from 'helmet'
import rateLimit from 'express-rate-limit'
import cookieParser from 'cookie-parser'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import pg from 'pg'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { analyzeUrl } from '../shared/analyzer.js'

const { Pool } = pg
const app = express()
const port = Number(process.env.PORT) || 4000
const here = path.dirname(fileURLToPath(import.meta.url))
const isProduction = process.env.NODE_ENV === 'production'
const jwtSecret = process.env.JWT_SECRET
if (!process.env.DATABASE_URL || !jwtSecret) {
  console.error('DATABASE_URL and JWT_SECRET environment variables are required.')
  process.exit(1)
}
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ...(isProduction ? { ssl: { rejectUnauthorized: false } } : {}),
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000
})

app.disable('x-powered-by')
app.use(helmet({ contentSecurityPolicy: false }))
app.use(express.json({ limit: '100kb' }))
app.use(cookieParser())
app.use('/api', rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: 'draft-7', legacyHeaders: false }))
const authLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 12, standardHeaders: 'draft-7', legacyHeaders: false })

const cookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: 'lax',
  path: '/',
  maxAge: 7 * 24 * 60 * 60 * 1000
}
function createToken(user) {
  return jwt.sign({ sub: String(user.id), email: user.email }, jwtSecret, { expiresIn: '7d' })
}
function setSession(res, user) {
  res.cookie('linklens_session', createToken(user), cookieOptions)
}
function clearSession(res) {
  res.clearCookie('linklens_session', { httpOnly: true, secure: isProduction, sameSite: 'lax', path: '/' })
}
function requireAuth(req, res, next) {
  const token = req.cookies?.linklens_session
  if (!token) return res.status(401).json({ error: 'Please sign in to continue.' })
  try {
    req.user = jwt.verify(token, jwtSecret)
    next()
  } catch {
    clearSession(res)
    return res.status(401).json({ error: 'Your session has expired. Please sign in again.' })
  }
}

async function initializeDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id BIGSERIAL PRIMARY KEY,
      email VARCHAR(254) NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS scans (
      id BIGSERIAL PRIMARY KEY,
      user_id BIGINT REFERENCES users(id) ON DELETE CASCADE,
      normalized_url TEXT NOT NULL,
      host TEXT NOT NULL,
      risk VARCHAR(16) NOT NULL CHECK (risk IN ('Low', 'Moderate', 'High')),
      score SMALLINT NOT NULL CHECK (score BETWEEN 0 AND 100),
      analysis JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    ALTER TABLE scans ADD COLUMN IF NOT EXISTS user_id BIGINT REFERENCES users(id) ON DELETE CASCADE;
    CREATE INDEX IF NOT EXISTS scans_user_created_idx ON scans (user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS scans_host_idx ON scans (host);
  `)
}

app.get('/api/health', async (_req, res) => {
  try {
    const { rows } = await pool.query('SELECT COUNT(*)::int AS users FROM users')
    res.json({ status: 'ok', database: 'connected', service: 'LinkLens API', users: rows[0].users })
  } catch {
    res.status(503).json({ status: 'error', database: 'unavailable' })
  }
})

app.post('/api/auth/register', authLimiter, async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : ''
  const password = req.body?.password
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return res.status(400).json({ error: 'Enter a valid email address.' })
  }
  if (typeof password !== 'string' || password.length < 8 || password.length > 72) {
    return res.status(400).json({ error: 'Password must be between 8 and 72 characters.' })
  }
  try {
    const passwordHash = await bcrypt.hash(password, 12)
    const { rows } = await pool.query(
      'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id, email, created_at',
      [email, passwordHash]
    )
    setSession(res, rows[0])
    res.status(201).json({ user: rows[0] })
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'An account with this email already exists.' })
    console.error('Registration failed:', error.message)
    res.status(500).json({ error: 'Could not create your account. Please try again.' })
  }
})

app.post('/api/auth/login', authLimiter, async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : ''
  const password = req.body?.password
  if (!email || typeof password !== 'string') return res.status(400).json({ error: 'Enter your email and password.' })
  try {
    const { rows } = await pool.query('SELECT id, email, password_hash, created_at FROM users WHERE email = $1', [email])
    const user = rows[0]
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: 'Email or password is incorrect.' })
    }
    setSession(res, user)
    res.json({ user: { id: user.id, email: user.email, created_at: user.created_at } })
  } catch (error) {
    console.error('Login failed:', error.message)
    res.status(500).json({ error: 'Could not sign in. Please try again.' })
  }
})

app.get('/api/auth/me', requireAuth, async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT id, email, created_at FROM users WHERE id = $1', [req.user.sub])
    if (!rows[0]) { clearSession(res); return res.status(401).json({ error: 'Account not found.' }) }
    res.json({ user: rows[0] })
  } catch (error) {
    console.error('Session lookup failed:', error.message)
    res.status(500).json({ error: 'Could not verify your session.' })
  }
})

app.post('/api/auth/logout', (_req, res) => {
  clearSession(res)
  res.status(204).end()
})

app.post('/api/analyze', requireAuth, async (req, res) => {
  const input = req.body?.url
  if (typeof input !== 'string' || input.trim().length === 0 || input.length > 2048) {
    return res.status(400).json({ error: 'Enter a URL containing between 1 and 2048 characters.' })
  }
  const analysis = analyzeUrl(input)
  if (!analysis.valid) return res.status(400).json({ error: analysis.error })
  try {
    const { rows } = await pool.query(
      `INSERT INTO scans (user_id, normalized_url, host, risk, score, analysis)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb)
       RETURNING id, created_at`,
      [req.user.sub, analysis.normalized, analysis.host, analysis.risk, analysis.score, JSON.stringify(analysis)]
    )
    res.status(201).json({ analysis, scan: rows[0] })
  } catch (error) {
    console.error('Could not save analysis:', error.message)
    res.status(500).json({ error: 'The analysis completed, but it could not be saved.' })
  }
})

app.get('/api/scans', requireAuth, async (req, res) => {
  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 20, 1), 100)
  try {
    const { rows } = await pool.query(
      'SELECT id, analysis, created_at FROM scans WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2',
      [req.user.sub, limit]
    )
    res.json({ scans: rows })
  } catch (error) {
    console.error('Could not load scans:', error.message)
    res.status(500).json({ error: 'Could not load scan history.' })
  }
})

app.get('/api/dashboard', requireAuth, async (req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT COUNT(*)::int AS total_scans,
        COUNT(*) FILTER (WHERE risk = 'High')::int AS high_risk,
        COUNT(*) FILTER (WHERE risk = 'Moderate')::int AS moderate_risk,
        COUNT(*) FILTER (WHERE risk = 'Low')::int AS low_risk,
        COUNT(DISTINCT host)::int AS unique_domains
      FROM scans WHERE user_id = $1
    `, [req.user.sub])
    res.json({ stats: rows[0] })
  } catch (error) {
    console.error('Could not load dashboard:', error.message)
    res.status(500).json({ error: 'Could not load dashboard statistics.' })
  }
})

app.delete('/api/scans', requireAuth, async (req, res) => {
  try {
    await pool.query('DELETE FROM scans WHERE user_id = $1', [req.user.sub])
    res.status(204).end()
  } catch (error) {
    console.error('Could not clear scans:', error.message)
    res.status(500).json({ error: 'Could not clear scan history.' })
  }
})

const distPath = path.resolve(here, '../dist')
app.use(express.static(distPath))
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next()
  res.sendFile(path.join(distPath, 'index.html'))
})
app.use((error, _req, res, _next) => {
  console.error('Unexpected server error:', error.message)
  res.status(500).json({ error: 'An unexpected server error occurred.' })
})

initializeDatabase()
  .then(() => app.listen(port, () => console.log(`LinkLens server listening on port ${port}`)))
  .catch(error => { console.error('Database initialization failed:', error); process.exit(1) })

process.on('SIGTERM', async () => { await pool.end(); process.exit(0) })
