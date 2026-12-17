import express from 'express'
import helmet from 'helmet'
import rateLimit from 'express-rate-limit'
import pg from 'pg'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { analyzeUrl } from '../shared/analyzer.js'

const { Pool } = pg
const app = express()
const port = Number(process.env.PORT) || 4000
const here = path.dirname(fileURLToPath(import.meta.url))
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ...(process.env.DATABASE_URL && process.env.NODE_ENV === 'production'
    ? { ssl: { rejectUnauthorized: false } }
    : {})
})

app.disable('x-powered-by')
app.use(helmet({ contentSecurityPolicy: false }))
app.use(express.json({ limit: '100kb' }))
app.use('/api', rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: 'draft-7', legacyHeaders: false }))

async function initializeDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS scans (
      id BIGSERIAL PRIMARY KEY,
      normalized_url TEXT NOT NULL,
      host TEXT NOT NULL,
      risk VARCHAR(16) NOT NULL CHECK (risk IN ('Low', 'Moderate', 'High')),
      score SMALLINT NOT NULL CHECK (score BETWEEN 0 AND 100),
      analysis JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS scans_created_at_idx ON scans (created_at DESC);
  `)
}

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1')
    res.json({ status: 'ok', database: 'connected' })
  } catch {
    res.status(503).json({ status: 'error', database: 'unavailable' })
  }
})

app.post('/api/analyze', async (req, res) => {
  const input = req.body?.url
  if (typeof input !== 'string' || input.trim().length === 0 || input.length > 2048) {
    return res.status(400).json({ error: 'Enter a URL containing between 1 and 2048 characters.' })
  }
  const analysis = analyzeUrl(input)
  if (!analysis.valid) return res.status(400).json({ error: analysis.error })

  try {
    const { rows } = await pool.query(
      `INSERT INTO scans (normalized_url, host, risk, score, analysis)
       VALUES ($1, $2, $3, $4, $5::jsonb)
       RETURNING id, created_at`,
      [analysis.normalized, analysis.host, analysis.risk, analysis.score, JSON.stringify(analysis)]
    )
    res.status(201).json({ analysis, scan: rows[0] })
  } catch (error) {
    console.error('Could not save analysis:', error.message)
    res.status(500).json({ error: 'The analysis completed, but it could not be saved.' })
  }
})

app.get('/api/scans', async (req, res) => {
  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 8, 1), 50)
  try {
    const { rows } = await pool.query(
      'SELECT id, analysis, created_at FROM scans ORDER BY created_at DESC LIMIT $1',
      [limit]
    )
    res.json({ scans: rows })
  } catch (error) {
    console.error('Could not load scans:', error.message)
    res.status(500).json({ error: 'Could not load scan history.' })
  }
})

app.post('/api/scans', async (req, res) => {
  const analysis = req.body?.analysis
  if (!analysis || typeof analysis !== 'object' ||
      typeof analysis.normalized !== 'string' ||
      typeof analysis.host !== 'string' ||
      !['Low', 'Moderate', 'High'].includes(analysis.risk) ||
      !Number.isInteger(analysis.score) || analysis.score < 0 || analysis.score > 100 ||
      !Array.isArray(analysis.checks)) {
    return res.status(400).json({ error: 'A valid LinkLens analysis result is required.' })
  }

  let parsed
  try {
    parsed = new URL(analysis.normalized)
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.hostname !== analysis.host &&
        parsed.hostname.replace(/^www\./, '') !== analysis.host) throw new Error('Invalid URL')
  } catch {
    return res.status(400).json({ error: 'The analyzed URL is invalid.' })
  }

  try {
    const { rows } = await pool.query(
      `INSERT INTO scans (normalized_url, host, risk, score, analysis)
       VALUES ($1, $2, $3, $4, $5::jsonb)
       RETURNING id, created_at`,
      [analysis.normalized, analysis.host, analysis.risk, analysis.score, JSON.stringify(analysis)]
    )
    res.status(201).json({ scan: { ...rows[0], analysis } })
  } catch (error) {
    console.error('Could not save scan:', error.message)
    res.status(500).json({ error: 'Could not save this scan.' })
  }
})

app.delete('/api/scans', async (_req, res) => {
  try {
    await pool.query('DELETE FROM scans')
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
  .then(() => {
    app.listen(port, () => console.log(`LinkLens server listening on port ${port}`))
  })
  .catch(error => {
    console.error('Database initialization failed:', error)
    process.exit(1)
  })

process.on('SIGTERM', async () => {
  await pool.end()
  process.exit(0)
})
