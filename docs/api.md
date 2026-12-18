# LinkLens API Reference

All API routes use the same origin as the React application. Protected routes require the signed `linklens_session` HTTP-only cookie issued during registration or login. JSON request bodies use `Content-Type: application/json`.

## Authentication

### `POST /api/auth/register`
Create an account and start a session.

```json
{ "email": "person@example.com", "password": "a-unique-password" }
```

Returns `201` with `{ "user": { "id", "email", "created_at" } }`. Passwords must be 8–72 UTF-8 bytes. Duplicate email returns `409`.

### `POST /api/auth/login`
Authenticate with the same email and password fields. Returns the user profile and sets the session cookie. Invalid credentials return a generic `401`.

### `GET /api/auth/me`
Return the signed-in user's profile.

### `POST /api/auth/change-password`
Requires the current password and a new password:

```json
{ "currentPassword": "old-password", "newPassword": "new-unique-password" }
```

### `POST /api/auth/logout`
Clear the current browser's session cookie. Returns `204`.

## Analysis and workspace

### `POST /api/analyze`
Analyze a URL string and persist the result to the authenticated account.

```json
{ "url": "https://example.com" }
```

Returns `201` with the saved scan ID in both `scan.id` and `analysis.scanId`. The analysis object includes the normalized URL, host, score, risk band, summary, timestamp, and individual checks.

### `GET /api/scans?limit=20`
Return the most recent scans for the current account, including each saved analysis and any persisted AI explanation metadata. The limit is clamped to 1–100.

### `GET /api/dashboard`
Return per-account aggregate counts: total scans, high-risk scans, moderate-risk scans, low-risk scans, and distinct domains.

### `DELETE /api/scans`
Delete all scan records belonging to the current account. Returns `204`.

## Optional AI explanation

### `POST /api/ai/explain`
Requires authentication, explicit user consent in the UI, and server-side `GEMINI_API_KEY` configuration.

Request body: `{ "scanId": 123 }`. The server verifies that the scan belongs to the signed-in account, loads the stored report, and sends only summarized check findings to Gemini—not the submitted URL. A successful explanation is saved to that scan in PostgreSQL and returned with its model and generation timestamp. Repeated requests return the saved explanation rather than generating another one. If AI is not configured, the endpoint returns `503` and the rest of LinkLens remains available.

## Health

### `GET /api/health`
Returns service and PostgreSQL availability. This endpoint is intended for deployment health checks.

## Common errors

API errors use a JSON object with an `error` string. Protected routes return `401` when the session is missing or invalid. Invalid request bodies return `400`; rate limits return `429`; unavailable optional AI returns `503`.
