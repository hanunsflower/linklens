# Security Policy

## Scope

LinkLens is an educational URL-awareness project. It evaluates URL-string characteristics and stores account-scoped scan reports. It is not a malware scanner or a production threat-intelligence service.

## Reporting a vulnerability

Please do not publish exploitable details in a public issue. Contact the repository owner privately through GitHub to coordinate a responsible disclosure.

## Data and secrets

- Never commit `.env`, database credentials, JWT secrets, or provider API keys.
- Keep `GEMINI_API_KEY` server-side only.
- Do not submit URLs containing passwords, session tokens, reset tokens, or other secrets.
- AI explanations are optional and require explicit consent; only summarized findings are sent to the AI provider.

## Known limitations

The current version does not include email verification, password-reset email, multi-factor authentication, or live website/reputation scanning. A low-risk result does not establish that a website is safe.
