import 'dotenv/config'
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
if (!process.env.DATABASE_URL || !jwtSecret || jwtSecret.length < 32) {
  console.error('DATABASE_URL and a JWT_SECRET of at least 32 characters are required.')
  process.exit(1)
}
const databaseUrl = new URL(process.env.DATABASE_URL)
// TLS is enabled by default in production. Set DATABASE_SSL=false only when
// connecting to a PostgreSQL server on the same trusted host/network that
// does not offer TLS (for example, a cPanel localhost database).
const databaseSsl = process.env.DATABASE_SSL === 'true' ||
  (process.env.DATABASE_SSL !== 'false' && isProduction)
databaseUrl.searchParams.delete('sslmode')
const pool = new Pool({
  connectionString: databaseUrl.toString(),
  ssl: databaseSsl ? { rejectUnauthorized: true } : false,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000
})

app.disable('x-powered-by')
app.set('trust proxy', 1)
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      baseUri: ["'self'"],
      connectSrc: ["'self'"],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
      imgSrc: ["'self'", 'data:'],
      objectSrc: ["'none'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com']
    }
  }
}))
app.use(express.json({ limit: '100kb' }))
app.use(cookieParser())
// API responses contain account-specific, frequently changing data. Never let
// browsers or intermediary caches serve stale scan counts or history.
app.use('/api', (_req, res, next) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private')
  res.set('Pragma', 'no-cache')
  next()
})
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
      user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      normalized_url TEXT NOT NULL,
      host TEXT NOT NULL,
      risk VARCHAR(16) NOT NULL CHECK (risk IN ('Low', 'Moderate', 'High')),
      score SMALLINT NOT NULL CHECK (score BETWEEN 0 AND 100),
      analysis JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    ALTER TABLE scans ADD COLUMN IF NOT EXISTS user_id BIGINT REFERENCES users(id) ON DELETE CASCADE;
    ALTER TABLE scans ADD COLUMN IF NOT EXISTS ai_explanation TEXT;
    ALTER TABLE scans ADD COLUMN IF NOT EXISTS ai_model VARCHAR(100);
    ALTER TABLE scans ADD COLUMN IF NOT EXISTS ai_generated_at TIMESTAMPTZ;
    CREATE INDEX IF NOT EXISTS scans_user_created_idx ON scans (user_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS scans_host_idx ON scans (host);
  `)
}

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1')
    res.json({ status: 'ok', database: 'connected', service: 'LinkLens API', geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()) })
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
  if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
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
  if (!email || typeof password !== 'string' || Buffer.byteLength(password, 'utf8') > 72) return res.status(400).json({ error: 'Enter your email and a valid password.' })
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

app.post('/api/auth/change-password', requireAuth, authLimiter, async (req, res) => {
  const currentPassword = req.body?.currentPassword
  const newPassword = req.body?.newPassword
  if (typeof currentPassword !== 'string' || Buffer.byteLength(currentPassword, 'utf8') > 72 ||
      typeof newPassword !== 'string' || newPassword.length < 8 || Buffer.byteLength(newPassword, 'utf8') > 72) {
    return res.status(400).json({ error: 'Enter your current password and a new password between 8 and 72 characters.' })
  }
  try {
    const { rows } = await pool.query('SELECT id, email, password_hash FROM users WHERE id = $1', [req.user.sub])
    const user = rows[0]
    if (!user || !(await bcrypt.compare(currentPassword, user.password_hash))) {
      return res.status(401).json({ error: 'Your current password is incorrect.' })
    }
    const passwordHash = await bcrypt.hash(newPassword, 12)
    await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [passwordHash, user.id])
    setSession(res, user)
    res.json({ message: 'Your password has been updated.' })
  } catch (error) {
    console.error('Password change failed:', error.message)
    res.status(500).json({ error: 'Could not update your password. Please try again.' })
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
    const stats = await pool.query(`
      SELECT COUNT(*)::int AS total_scans,
        COUNT(*) FILTER (WHERE risk = 'High')::int AS high_risk,
        COUNT(*) FILTER (WHERE risk = 'Moderate')::int AS moderate_risk,
        COUNT(*) FILTER (WHERE risk = 'Low')::int AS low_risk,
        COUNT(DISTINCT host)::int AS unique_domains
      FROM scans WHERE user_id = $1
    `, [req.user.sub])
    res.status(201).json({
      analysis: { ...analysis, scanId: rows[0].id },
      scan: rows[0],
      stats: stats.rows[0]
    })
  } catch (error) {
    console.error('Could not save analysis:', error.message)
    res.status(500).json({ error: 'The analysis completed, but it could not be saved.' })
  }
})

const aiLimiter = rateLimit({ windowMs: 60 * 60_000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false })

app.post('/api/ai/explain', requireAuth, aiLimiter, async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({ error: 'AI explanations are not configured yet. The core LinkLens analyzer works without AI.' })
  }

  const scanId = Number(req.body?.scanId)
  if (!Number.isSafeInteger(scanId) || scanId < 1) {
    return res.status(400).json({ error: 'A valid saved scan ID is required.' })
  }

  try {
    // Explain only a report owned by the authenticated account. The server
    // loads the saved findings instead of trusting client-supplied analysis.
    const saved = await pool.query(
      'SELECT analysis, ai_explanation, ai_model, ai_generated_at FROM scans WHERE id = $1 AND user_id = $2',
      [scanId, req.user.sub]
    )
    const scan = saved.rows[0]
    if (!scan) return res.status(404).json({ error: 'That saved scan could not be found.' })
    if (scan.ai_explanation) {
      return res.json({
        explanation: scan.ai_explanation,
        model: scan.ai_model,
        generatedAt: scan.ai_generated_at,
        cached: true
      })
    }

    const analysis = scan.analysis
    if (!analysis || !['Low', 'Moderate', 'High'].includes(analysis.risk) ||
        !Number.isInteger(analysis.score) || !Array.isArray(analysis.checks) ||
        analysis.checks.length > 20) {
      return res.status(400).json({ error: 'The saved analysis report is invalid.' })
    }

    const signals = analysis.checks.map(check => ({
      check: String(check.label || '').slice(0, 100),
      status: String(check.severity || '').slice(0, 20),
      finding: String(check.detail || '').slice(0, 400),
      recommendation: String(check.recommendation || '').slice(0, 300)
    }))
    const prompt = [
      'You are an educational cybersecurity assistant explaining a URL-pattern report.',
      'Explain the provided findings in plain, calm language for a non-expert.',
      'Do not claim the website is safe or malicious. Do not infer facts not present in the checks.',
      'Explain that this is heuristic URL-string analysis, not a reputation scan or malware test.',
      'Give 3 practical next steps. Keep the response under 220 words.',
      'Do not ask the user to open the URL or enter credentials.',
      JSON.stringify({ indicatorScore: analysis.score, riskBand: analysis.risk, checks: signals })
    ].join('\n')

    const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash'
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 500 }
        }),
        signal: AbortSignal.timeout(20000)
      }
    )
    const data = await response.json()
    if (!response.ok) {
      console.error('Gemini explanation request failed:', response.status, data?.error?.message || 'Unknown provider error')
      return res.status(502).json({ error: 'The AI explanation service is temporarily unavailable.' })
    }
    const explanation = data?.candidates?.[0]?.content?.parts?.map(part => part.text || '').join('\n').trim()
    if (!explanation) return res.status(502).json({ error: 'The AI service returned an empty explanation. Please try again.' })

    const persisted = await pool.query(
      'UPDATE scans SET ai_explanation = $1, ai_model = $2, ai_generated_at = NOW() WHERE id = $3 AND user_id = $4 RETURNING ai_generated_at',
      [explanation, model, scanId, req.user.sub]
    )
    res.json({ explanation, model, generatedAt: persisted.rows[0].ai_generated_at, cached: false })
  } catch (error) {
    console.error('AI explanation request failed:', error.message)
    res.status(504).json({ error: 'The AI explanation service is temporarily unavailable. Please try again.' })
  }
})

app.get('/api/scans', requireAuth, async (req, res) => {
  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 20, 1), 100)
  try {
    const { rows } = await pool.query(
      'SELECT id, analysis, ai_explanation, ai_model, ai_generated_at, created_at FROM scans WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2',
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
