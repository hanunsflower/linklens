# LinkLens — URL Security Analyzer

LinkLens is a privacy-first, client-side URL inspection tool. It evaluates visible URL characteristics and explains signals that may warrant caution.

## Features
- Transparent heuristic checks for HTTPS, IP-address hosts, deep subdomains, suspicious terms, long URLs, @ symbols, common shorteners, brand-like strings, Punycode, and encoded characters.
- Risk indicator score with Low, Moderate, and High bands.
- Plain-language explanations and practical recommendations for each check.
- Recent scan history stored locally in the browser.
- Copyable text report, sample URLs, responsive dashboard, and no account required.

## Tech stack
React 18, Vite, JavaScript, CSS, and Lucide React.

## Run locally
```bash
npm install
npm run dev
```
Open the local URL printed by Vite. Create a production build with `npm run build` and preview it with `npm run preview`.

## How the analysis works
The `src/analyzer.js` module parses the supplied URL with the browser URL API, applies a set of explainable pattern checks, assigns heuristic penalty points, and converts the remaining points into an indicator score from 0 to 100. A score of 80–100 is labeled Low, 55–79 Moderate, and 0–54 High. The app stores up to eight recent results in localStorage.

## Important limitations
- This is a heuristic educational tool, not a threat-intelligence service or malware scanner.
- It does not visit, fetch, crawl, or verify the destination website.
- It does not query DNS, certificate transparency, WHOIS, blocklists, or reputation APIs.
- A low-risk result does **not** mean a site is safe. A high-risk result is not proof of malicious intent.
- HTTPS only indicates encrypted transport; phishing sites can use HTTPS.
- Keyword and brand-pattern checks can produce false positives and false negatives.
- Scan history is stored in the current browser's localStorage and can be cleared in the interface.

Never enter passwords, payment information, or sensitive data into a site solely because LinkLens reports a low risk score.

## Project structure
```
linklens/
├── index.html
├── package.json
├── vite.config.js
└── src/
    ├── App.jsx
    ├── analyzer.js
    ├── main.jsx
    └── styles.css
```

## Deploy
Import this repository into Vercel or Netlify. Use `npm run build` as the build command and `dist` as the output directory. No environment variables are required.

## License
MIT
