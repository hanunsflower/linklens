# LinkLens — Full-Stack URL Security Workspace

LinkLens is a full-stack security-awareness application for inspecting URL patterns. It combines a React dashboard, an Express API, PostgreSQL persistence, and private user workspaces.

## Product capabilities
- Account registration and sign-in with bcrypt password hashing and signed, HTTP-only session cookies.
- Private scan history: each account can access and delete only its own records.
- Server-side URL analysis with 12+ explainable checks, risk scoring, recommendations, and transparent limitations.
- Personal dashboard metrics for total scans, high-risk findings, moderate-risk findings, and unique domains.
- Searchable scan history and CSV export.
- Rate-limited API routes, Helmet security headers, JSON request limits, parameterized SQL, and database indexes.
- Five workspace views: dashboard, URL analyzer, scan history, security guide, and account settings.
- Password changes, personal scan deletion, CSV export, and risk-distribution metrics.
- Optional consent-based Gemini explanations. The full URL is not sent to Gemini; only summarized check findings are shared.

## Architecture
| Layer | Technology | Responsibility |
|---|---|---|
| Frontend | React 18, Vite, CSS | Workspace, analysis results, dashboard |
| Backend | Node.js, Express | Authentication, URL analysis, REST API |
| Database | PostgreSQL | Users and account-scoped scan records |
| Security | bcryptjs, JWT, HTTP-only cookies, Helmet, express-rate-limit | Password storage, sessions, request protection |
| Quality | Node test runner, GitHub Actions | Analyzer tests and production build verification |
| Hosting | Render web service + external PostgreSQL | Production deployment |

## Run locally
Requirements: Node.js 20+ and PostgreSQL.

1. Create a PostgreSQL database named `linklens`.
2. Copy `.env.example` to `.env` and set `DATABASE_URL` and a long random `JWT_SECRET`.
3. Install dependencies and start the backend:
   ```bash
   npm install
   npm start
   ```
4. In another terminal, run the Vite frontend:
   ```bash
   npm run dev
   ```
5. Open the Vite development URL. Vite proxies `/api` requests to the backend at `http://localhost:4000`.

The API creates the required tables and indexes at startup. The canonical SQL is in `database/schema.sql`. To run the complete stack locally with Docker, use `docker compose up --build` and open `http://localhost:4000`. The compose file uses sample local-only credentials; replace them before exposing any environment beyond your machine.

## API
| Method | Endpoint | Authentication | Purpose |
|---|---|---|---|
| POST | `/api/auth/register` | Public | Create an account |
| POST | `/api/auth/login` | Public | Sign in |
| POST | `/api/auth/change-password` | Required | Change password |
| GET | `/api/auth/me` | Required | Get current account |
| POST | `/api/auth/logout` | Session cookie | Sign out |
| POST | `/api/analyze` | Required | Analyze and save a URL |
| POST | `/api/ai/explain` | Required | Optional AI explanation of check findings |
| GET | `/api/scans` | Required | Get the account's recent scans |
| GET | `/api/dashboard` | Required | Get account analytics |
| DELETE | `/api/scans` | Required | Delete the account's scan history |
| GET | `/api/health` | Public | Service and database health |

## Database hosting and deployment
For local development, `docker compose up --build` starts the application and PostgreSQL together; open `http://localhost:4000`. The Compose credentials are for local development only.

The application does not depend on a Render-managed database. It accepts any reachable PostgreSQL connection string, so the database can be hosted separately (for example, on Neon) while the Node application runs on Render.

The repository's `render.yaml` creates the web service and asks for two environment variables:
- `DATABASE_URL`: paste the connection string from your external PostgreSQL provider.
- `JWT_SECRET`: generated automatically by Render's Blueprint configuration.

To deploy, create a Render Blueprint from this repository, provide the external database connection string when prompted, and deploy. The web service builds the Vite frontend and serves it from Express. To enable optional AI explanations, add `GEMINI_API_KEY` to the Render service environment variables. `GEMINI_MODEL` defaults to `gemini-2.5-flash` and can be overridden. The key stays on the server and must never be placed in frontend code or committed to GitHub. Users must explicitly consent before the app sends summarized findings (not the submitted URL) to Gemini. If no key is configured, all core features continue to work.

No database credentials or secrets belong in GitHub.

## Tests
Run the analyzer test suite and production build:
```bash
npm test
npm run build
```
A GitHub Actions workflow runs both checks for pushes and pull requests.

## Analysis methodology and limitations
The API parses the supplied URL and checks visible URL characteristics. It does not open, crawl, fetch, or verify the destination website. It does not currently query DNS, WHOIS, certificate transparency, malware feeds, or third-party reputation services. A Low result is not proof that a site is safe, and a High result is not proof of malicious intent. HTTPS only indicates encrypted transport. Pattern checks can produce false positives and false negatives.

Do not submit private URLs containing access tokens or other secrets. Do not enter passwords, payment information, or sensitive data into a site solely because LinkLens reports a low-risk score.

## Project structure
```
linklens/
├── .github/workflows/ci.yml
├── Dockerfile
├── docker-compose.yml
├── database/schema.sql
├── server/index.js
├── shared/analyzer.js
├── tests/analyzer.test.js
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
