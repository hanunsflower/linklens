# LinkLens Architecture

## Overview

LinkLens is a single-origin full-stack application. Vite builds the React client into static assets; Express serves those assets and exposes the JSON API; PostgreSQL stores user accounts and account-scoped scan records.

```mermaid
flowchart TD
  Browser[React workspace] -->|HTTPS / same-origin JSON| API[Express API]
  API --> Auth[JWT session middleware]
  API --> Engine[URL heuristic engine]
  API --> DB[(PostgreSQL)]
  Engine --> API
  API -->|Optional, consent-based findings only| Gemini[Google Gemini API]
  API -->|Static production assets| Browser
```

## Main modules

| Path | Responsibility |
|---|---|
| `src/App.jsx` | Authentication UI, dashboard, analyzer, history, guide, and settings views |
| `src/analyzer.js` | Exposes sample URLs to the frontend |
| `shared/analyzer.js` | Server-side URL parsing, heuristic checks, score bands, and recommendations |
| `server/index.js` | Express routes, authentication, validation, persistence, and static hosting |
| `database/schema.sql` | PostgreSQL tables and indexes |
| `tests/analyzer.test.js` | Unit tests for URL parsing and risk indicators |
| `render.yaml` | Render web-service blueprint |
| `Dockerfile` / `docker-compose.yml` | Container build and local PostgreSQL stack |

## Data model

```mermaid
erDiagram
  USERS ||--o{ SCANS : owns
  USERS {
    bigint id PK
    varchar email UK
    text password_hash
    timestamptz created_at
  }
  SCANS {
    bigint id PK
    bigint user_id FK
    text normalized_url
    text host
    varchar risk
    smallint score
    jsonb analysis
    text ai_explanation
    varchar ai_model
    timestamptz ai_generated_at
    timestamptz created_at
  }
```

## Analysis request flow

1. The signed-in browser sends a URL string to `POST /api/analyze`.
2. The API validates the input length and protocol.
3. The shared analyzer evaluates visible URL characteristics without opening the destination.
4. The API saves the report under the authenticated user's ID using parameterized SQL and returns its database ID.
5. The browser refreshes account-scoped history and dashboard aggregates from PostgreSQL.
6. On reload, the latest saved report is restored from the history response.

## Authentication and data isolation

- Registration hashes passwords with bcryptjs before persistence.
- The API issues a signed JWT in an HTTP-only, SameSite=Lax cookie.
- Production cookies are marked Secure.
- Protected endpoints derive the account ID from the verified session, not from a client-supplied user ID.
- Scan queries and deletion operations are scoped to the authenticated account.
- Login and registration have a dedicated rate limit; API routes have a general rate limit.

## Optional AI explanation

The AI endpoint is disabled unless `GEMINI_API_KEY` is configured. The user must explicitly opt in. LinkLens sends summarized check labels, statuses, findings, and recommendations—not the submitted URL—to the server-side Gemini API. The server verifies scan ownership and persists the explanation, model, and generation timestamp on the scan record. Reopening a report retrieves its saved explanation. AI output is educational and never changes the heuristic score or safety band.

## Security boundaries and limitations

LinkLens does not fetch submitted destinations. This avoids turning the analyzer into an arbitrary URL fetcher and reduces server-side request forgery risk. It also means the application does not inspect page content, redirects, DNS records, TLS certificates, or live malware reputation. Its score is an explainable heuristic indicator, not a probability or a definitive verdict.

The current account system does not include email verification, password-reset email, MFA, or administrator controls. Those features require additional identity and email-delivery workflows before this should be used as a production security service.
