# LinkLens — Full-Stack URL Security Workspace

LinkLens is a full-stack security-awareness application for inspecting suspicious URL patterns. It combines a responsive React workspace, an authenticated Express API, PostgreSQL persistence, personal analytics, and optional AI-assisted explanations.

## Product features
- Account registration, sign-in, sign-out, and password changes.
- bcrypt password hashing and signed HTTP-only session cookies.
- Private scan history scoped to the authenticated account, with saved reports restored after reload.
- Persistent AI explanations attached to their original scan records.
- Server-side URL analysis with 12 explainable checks, indicator scoring, signal breakdowns, and recommendations.
- Personal dashboard with scan totals, risk distribution, and unique-domain metrics.
- Searchable history, CSV export, and personal history deletion.
- Security learning guide with practical phishing-awareness examples.
- Optional consent-based Gemini explanations. Only summarized findings are sent to Gemini; the submitted URL is not included in the AI request.
- Rate-limited API endpoints, Helmet security headers, bounded JSON requests, parameterized SQL, and database indexes.
- Dockerfile and Docker Compose for a repeatable local full-stack environment.
- Automated analyzer tests and a GitHub Actions build pipeline.

## Workspace pages

- `/dashboard` — personal scan metrics and recent activity.
- `/analyzer` — URL inspection, detailed findings, and optional AI explanation.
- `/history` — searchable personal scan history and CSV export.
- `/learn` — phishing-awareness and safe-link guidance.
- `/settings` — profile details, password changes, data controls, and sign-out.

## Technology stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, JavaScript, CSS, Lucide React |
| Backend | Node.js 20+, Express |
| Database | PostgreSQL, JSONB |
| Authentication | bcryptjs, JWT, HTTP-only cookies |
| Security | Helmet, express-rate-limit, parameterized SQL |
| Optional AI | Google Gemini API |
| Testing / CI | ESLint, Node.js test runner, GitHub Actions |
| Deployment | Render web service + external PostgreSQL provider |

## Architecture

See [the architecture notes](docs/architecture.md), [API reference](docs/api.md), and [portfolio case study](docs/portfolio-case-study.md) for the system diagrams, data model, endpoint contracts, and engineering decisions.


1. The user signs in and receives a signed HTTP-only session cookie.
2. The frontend sends the submitted URL to the authenticated Express API.
3. The backend validates and analyzes the URL string using the shared heuristic engine.
4. The result is stored in PostgreSQL under the current user's ID.
5. The dashboard retrieves only that user's scan history and analytics.
6. If the user explicitly consents, LinkLens can send the analysis findings (without the full URL) to Gemini for an educational explanation.

## Run locally

Requirements: Node.js 20+ and PostgreSQL.

1. Create a PostgreSQL database named `linklens`.
2. Copy `.env.example` to `.env` and set `DATABASE_URL` and a random `JWT_SECRET` of at least 32 characters.
3. Install dependencies:
   ```bash
   npm install
   ```
4. Start the backend:
   ```bash
   npm start
   ```
5. In a second terminal, start the Vite development server:
   ```bash
   npm run dev
   ```
6. Open the local Vite URL printed in the terminal. Vite proxies `/api` requests to `http://localhost:4000`.

The API creates the required tables and indexes at startup. The canonical SQL schema is in `database/schema.sql`.

### Run the complete stack with Docker

With Docker Desktop running, execute:

```bash
docker compose up --build
```

Then open `http://localhost:4000`. The compose file uses sample local-only credentials. Replace them before exposing the stack outside your own machine.

## Environment variables

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `JWT_SECRET` | Yes | Random secret, minimum 32 characters |
| `PORT` | No | Server port; defaults to 4000 |
| `NODE_ENV` | No | Set to `production` when deployed |
| `DATABASE_SSL` | No | Defaults to TLS in production; set to `false` only for a trusted localhost PostgreSQL service without TLS |
| `GEMINI_API_KEY` | No | Enables optional AI explanations |
| `GEMINI_MODEL` | No | Gemini model name; defaults to `gemini-2.5-flash` |

Never commit real environment values or API keys to GitHub. Keep `GEMINI_API_KEY` on the server only.

## REST API

| Method | Endpoint | Authentication | Purpose |
|---|---|---|---|
| GET | `/api/health` | Public | API and database health |
| POST | `/api/auth/register` | Public | Create an account |
| POST | `/api/auth/login` | Public | Sign in |
| GET | `/api/auth/me` | Required | Get current account |
| POST | `/api/auth/logout` | Session cookie | Sign out |
| POST | `/api/auth/change-password` | Required | Change account password |
| POST | `/api/analyze` | Required | Analyze and save a URL |
| POST | `/api/ai/explain` | Required + user consent | Generate and persist an optional AI explanation for a saved scan |
| GET | `/api/scans` | Required | Get the account's recent scans |
| GET | `/api/dashboard` | Required | Get account analytics |
| DELETE | `/api/scans` | Required | Delete the account's scan history |

## Database and deployment

LinkLens does not require a Render-managed database. The backend accepts any reachable PostgreSQL connection string, allowing the database to be hosted separately (for example, on Neon) while the Node.js web service runs on Render. PostgreSQL TLS is enabled by default in production. For a trusted cPanel PostgreSQL service on the same host that does not support TLS, set `DATABASE_SSL=false` in the Node.js application's environment variables. Do not disable TLS for a remote database connection over an untrusted network.

The repository includes a Render Blueprint configuration in `render.yaml`. Create a Blueprint from this repository and provide:
- `DATABASE_URL`: the connection string from your external PostgreSQL provider.
- `JWT_SECRET`: generated automatically by the Blueprint.

After the service is created, optionally add `GEMINI_API_KEY` in the Render environment settings to enable the consent-based AI explanation feature. Do not put secrets in GitHub.

## Tests and quality checks

Run the analyzer tests and production build:

```bash
npm run check:server
npm run lint
npm test
npm run build
```

GitHub Actions runs these checks for pushes and pull requests to `main`.

## Analysis methodology and limitations

The analyzer evaluates the URL string and checks visible characteristics. It does not open, crawl, fetch, or verify the destination website. It does not currently query DNS, WHOIS, certificate transparency, malware feeds, or third-party reputation services.

The indicator score is heuristic, not a probability. A Low result is not proof that a site is safe, and a High result is not proof of malicious intent. The account workflow does not yet include email verification, password-reset email, or multi-factor authentication. HTTPS only indicates encrypted transport. Pattern checks can produce false positives and false negatives. AI explanations are educational and can also be inaccurate; they do not change the score.

Do not submit private URLs containing access tokens or other secrets. Never enter passwords, payment information, or sensitive data into a site solely because LinkLens reports a low-risk score.

## Project structure

```
linklens/
├── .github/workflows/ci.yml
├── docs/
│   ├── api.md
│   ├── architecture.md
│   └── portfolio-case-study.md
├── SECURITY.md
├── database/schema.sql
├── server/index.js
├── shared/analyzer.js
├── tests/analyzer.test.js
├── src/
│   ├── analyzer.js
│   ├── App.jsx
│   ├── main.jsx
│   └── styles.css
├── Dockerfile
├── docker-compose.yml
├── render.yaml
├── package.json
└── vite.config.js
```

## License

MIT
