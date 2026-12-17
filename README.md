# LinkLens — Full-Stack URL Security Analyzer

LinkLens is a full-stack URL inspection application. Its React interface performs transparent heuristic checks on a URL string, while an Express API stores scan history in PostgreSQL.

## Features
- Ten explainable URL-pattern checks (HTTPS, IP hosts, deep subdomains, suspicious terms, long URLs, @ symbols, common shorteners, brand-like strings, Punycode, and encoded characters).
- Indicator score with Low, Moderate, and High bands, explanations, and recommendations.
- Persistent scan history backed by PostgreSQL, plus a copyable report.
- REST API for health checks, creating/listing scans, and clearing scan history.
- Responsive React dashboard served by the same Express application.

## Tech stack
- Frontend: React 18, Vite, JavaScript, CSS, Lucide React.
- Backend: Node.js, Express, Helmet, express-rate-limit.
- Database: PostgreSQL with JSONB scan-result storage.
- Deployment: Render Blueprint (one web service and one PostgreSQL database).

## Run locally
Requirements: Node.js 18+ and PostgreSQL.

1. Create a PostgreSQL database named `linklens`.
2. Copy `.env.example` to `.env` and set `DATABASE_URL` to your local PostgreSQL connection string.
3. Install and start the API:
   ```bash
   npm install
   npm start
   ```
4. In another terminal, run the Vite frontend:
   ```bash
   npm run dev
   ```
   Open the Vite URL. Its development server proxies `/api` requests to `http://localhost:4000`.

The API creates the `scans` table and index automatically at startup. The SQL definition is also provided in `database/schema.sql`.

## API
| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | API and database health |
| GET | `/api/scans?limit=8` | Most recent scans (maximum 50) |
| POST | `/api/analyze` | Analyze a URL on the server and persist the result |
| DELETE | `/api/scans` | Clear stored scan history |

The POST `/api/analyze` endpoint validates the submitted URL, runs the heuristic engine on the server, and stores the result using parameterized SQL. Requests are JSON-limited and API-rate-limited.

## Deploy to Render
The repository includes `render.yaml`. In Render, choose **New → Blueprint**, connect this repository, and approve creation of:
- `linklens` — Node web service that builds the Vite app and serves it through Express.
- `linklens-db` — PostgreSQL database connected through Render's generated `DATABASE_URL`.

The web service uses `npm install && npm run build`, starts with `npm start`, and exposes `/api/health` as its health check. No manual database URL or secret needs to be committed to GitHub.

## How the analysis works and limitations
The Express API parses the submitted URL and applies explainable pattern checks. It does **not** visit, fetch, crawl, or verify the destination website, and it does not query DNS, WHOIS, certificate transparency, blocklists, malware feeds, or reputation services. A low score is not proof that a site is safe; a high score is not proof of malicious intent. HTTPS only indicates encrypted transport. Keyword and brand checks can produce false positives and false negatives.

Scan history is stored in the shared PostgreSQL database. This version does not include user accounts, so scans are shared by everyone using this deployment. Do not submit private URLs containing access tokens or other secrets.

Never enter passwords, payment information, or sensitive data into a site solely because LinkLens reports a low risk score.

## Project structure
```
linklens/
├── shared/analyzer.js
├── database/schema.sql
├── server/index.js
├── src/
│   ├── analyzer.js
│   ├── App.jsx
│   ├── main.jsx
│   └── styles.css
├── render.yaml
├── package.json
└── vite.config.js
```

## License
MIT
