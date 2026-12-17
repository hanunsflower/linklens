# LinkLens — Portfolio Case Study

## Problem

People receive links through messages, social platforms, email, and QR codes. A familiar display name or HTTPS padlock can create a false sense of trust. LinkLens is designed to teach users to inspect the visible structure of a URL and understand why certain patterns deserve caution.

## Product approach

Rather than presenting an opaque "safe / unsafe" verdict, LinkLens exposes the checks behind its indicator score. Every finding includes a status, explanation, and practical recommendation. The application clearly distinguishes heuristic signals from live reputation intelligence.

## Engineering highlights

- Designed a full-stack, single-origin React and Express application backed by PostgreSQL.
- Implemented account registration and login, bcrypt password hashing, signed HTTP-only cookies, protected API routes, and per-user data isolation.
- Built a server-side heuristic engine with 12+ explainable checks and unit tests.
- Persisted structured analysis reports in PostgreSQL JSONB and added indexed account-scoped history queries.
- Added dashboard analytics, search, CSV export, account settings, and password changes.
- Integrated optional Gemini explanations behind explicit consent, server-side API-key storage, and a rate-limited endpoint.
- Added Docker Compose for local full-stack development, a Render Blueprint, and GitHub Actions CI for tests and production builds.

## Technical decisions

### Why analyze the URL string without fetching it?

Fetching arbitrary user-submitted URLs creates SSRF, redirect, DNS-rebinding, and content-handling risks. The current analyzer deliberately evaluates only the supplied string. That keeps the attack surface smaller and makes the limitations understandable. Live reputation lookups can be added as a separate, consent-based integration.

### Why store scan reports as JSONB?

Each report contains a list of checks whose structure may evolve as the analyzer gains new indicators. PostgreSQL JSONB preserves the complete report while keeping important searchable fields—user, host, risk, score, and timestamp—in typed columns.

### Why optional AI?

The deterministic heuristic engine remains the source of the score. Gemini only explains the findings in plain language. The user opts in, the raw URL is not sent, and AI output cannot change the risk band.

## Current limitations

The project is a portfolio and educational tool, not a production security product. It does not inspect page contents or query live threat feeds, and it does not yet include email verification, password-reset email, or multi-factor authentication. The AI feature requires the owner to configure a Gemini API key.

## Future roadmap

- Add an opt-in Google Safe Browsing or other reputable threat-intelligence lookup.
- Add email verification and secure password-reset workflows.
- Add MFA and session revocation.
- Add richer scan trends and downloadable PDF reports.
- Add integration and end-to-end tests for authentication and account isolation.
