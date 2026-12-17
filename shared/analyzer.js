const SHORTENERS = new Set(['bit.ly','tinyurl.com','t.co','ow.ly','is.gd','buff.ly','rebrand.ly','cutt.ly','shorturl.at','rb.gy'])
const SUSPICIOUS_WORDS = ['login','log-in','signin','sign-in','verify','verification','update','secure','account','password','wallet',' ಬ್ಯಾಂk','banking','confirm','authentication','billing','invoice','recover','suspended','unlock','limited','gift','prize']
const BRAND_BAIT = ['paypal','appleid','microsoft','google','amazon','netflix','facebook','instagram','whatsapp','binance']

function getHost(url) {
  return url.hostname.toLowerCase().replace(/^www\./, '')
}
function isIp(host) {
  return /^(\d{1,3}\.){3}\d{1,3}$/.test(host) || /^\[[\da-f:]+\]$/i.test(host)
}
/**
 * Transparent heuristic URL inspection. This does not fetch the target or
 * consult reputation feeds; it only evaluates the URL string supplied.
 */
export function analyzeUrl(input) {
  if (typeof input !== 'string' || input.trim().length === 0 || input.length > 2048) {
    return { valid: false, error: 'Enter a web address containing between 1 and 2048 characters.' }
  }
  const raw = input.trim()
  let url
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw)
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Unsupported protocol')
    if (!url.hostname || !url.hostname.includes('.') && !isIp(url.hostname)) throw new Error('Invalid host')
  } catch {
    return { valid: false, error: 'Enter a valid web address, such as example.com or https://example.com.' }
  }

  const host = getHost(url)
  const full = (url.hostname + url.pathname + url.search).toLowerCase()
  const checks = []
  const add = (id, label, severity, detail, points, recommendation) => checks.push({ id, label, severity, detail, points, recommendation })

  add('https', 'Encrypted connection', url.protocol === 'https:' ? 'pass' : 'warning',
    url.protocol === 'https:' ? 'The URL uses HTTPS. This encrypts traffic in transit but does not prove the site is legitimate.' : 'The URL uses HTTP, so traffic may be exposed to interception.',
    url.protocol === 'https:' ? 0 : 12, 'Prefer HTTPS, but still verify the domain independently.')
  const ip = isIp(url.hostname)
  add('ip', 'IP-address host', ip ? 'danger' : 'pass',
    ip ? 'The host is an IP address rather than a conventional domain. This can be used to disguise a destination.' : 'The host is a named domain rather than a raw IP address.',
    ip ? 22 : 0, 'Be cautious with links that use raw IP addresses.')
  const labels = host.split('.')
  const subdomains = Math.max(0, labels.length - 2)
  add('subdomains', 'Subdomain structure', subdomains >= 4 ? 'warning' : 'pass',
    subdomains >= 4 ? `This address contains ${subdomains} subdomain levels, which can make the real domain harder to recognize.` : `The address contains ${subdomains} subdomain level(s); no unusually deep structure was detected.`,
    subdomains >= 4 ? 12 : 0, 'Read the registered domain from right to left; do not trust brand names in subdomains.')
  const hits = SUSPICIOUS_WORDS.filter(word => full.includes(word))
  add('keywords', 'High-pressure / account keywords', hits.length >= 2 ? 'warning' : hits.length === 1 ? 'warning' : 'pass',
    hits.length ? `Found keyword(s): ${hits.join(', ')}. These words can appear in legitimate URLs too, but are common in deceptive prompts.` : 'No common account-pressure keywords were found in the URL.',
    Math.min(18, hits.length * 6), 'Avoid entering credentials after following unsolicited account or verification links.')
  add('length', 'URL length', raw.length > 120 ? 'warning' : 'pass',
    raw.length > 120 ? `The URL is unusually long (${raw.length} characters), which can obscure its destination.` : `URL length is ${raw.length} characters.`,
    raw.length > 120 ? 10 : 0, 'Expand shortened links cautiously and inspect the destination before opening.')
  const at = Boolean(url.username || url.password)
  add('at-symbol', 'Misleading @ symbol', at ? 'danger' : 'pass',
    at ? 'An @ symbol appears in the URL. Text before it may be interpreted as user information, not the destination host.' : 'No @ symbol was detected in the URL.',
    at ? 18 : 0, 'Inspect the actual hostname shown by the browser before proceeding.')
  const shortened = SHORTENERS.has(host)
  add('shortener', 'Known URL shortener', shortened ? 'warning' : 'pass',
    shortened ? 'This host belongs to a commonly used URL-shortening service, which hides the final destination.' : 'The host is not in this tool’s small list of common URL shorteners.',
    shortened ? 10 : 0, 'Use a trusted link-expansion service or verify the destination with the sender.')
  const domainLabel = labels.length > 1 ? labels[labels.length - 2] : host
  const brand = BRAND_BAIT.find(b => full.includes(b) && !domainLabel.includes(b))
  add('brand', 'Brand impersonation clues', brand ? 'warning' : 'pass',
    brand ? `The URL contains the brand-like term “${brand}” outside an obvious matching brand domain. This may be impersonation bait.` : 'No obvious brand-name mismatch was detected by this simple pattern check.',
    brand ? 14 : 0, 'Check the exact registered domain; a brand name elsewhere in the URL is not proof of affiliation.')
  const hasCredentials = Boolean(url.username || url.password)
  add('credentials', 'Embedded URL credentials', hasCredentials ? 'danger' : 'pass',
    hasCredentials ? 'The URL embeds a username or password before the hostname. This can disguise the real destination.' : 'No embedded username or password was detected.',
    hasCredentials ? 20 : 0, 'Do not trust links that place text before the @ symbol; inspect the hostname carefully.')
  const nonstandardPort = Boolean(url.port && !['80', '443'].includes(url.port))
  add('port', 'Non-standard network port', nonstandardPort ? 'warning' : 'pass',
    nonstandardPort ? `The URL specifies port ${url.port}, which is less common for ordinary public websites.` : 'No unusual explicit network port was detected.',
    nonstandardPort ? 8 : 0, 'Only continue if you recognize why the destination uses a custom port.')
  const punycode = host.includes('xn--')
  add('punycode', 'Internationalized domain encoding', punycode ? 'warning' : 'pass',
    punycode ? 'The hostname contains Punycode. Some internationalized domains can visually resemble other domains.' : 'No Punycode label was detected.',
    punycode ? 14 : 0, 'Compare the domain carefully and navigate to known sites using bookmarks.')
  const encoded = /%[0-9a-f]{2}/i.test(url.pathname + url.search)
  add('encoding', 'Encoded URL characters', encoded ? 'warning' : 'pass',
    encoded ? 'Encoded characters appear in the path or query. Encoding is normal on the web but can make a URL harder to read.' : 'No percent-encoded characters were detected in the path or query.',
    encoded ? 4 : 0, 'Be extra careful when a long encoded URL arrives unexpectedly.')

  const points = checks.reduce((sum, check) => sum + check.points, 0)
  const score = Math.max(0, 100 - points)
  const risk = score >= 80 ? 'Low' : score >= 55 ? 'Moderate' : 'High'
  return {
    valid: true, input: raw, normalized: url.href, host, score, risk, checks,
    summary: risk === 'Low' ? 'Few common warning signs were found. This is not proof that the site is safe.' :
      risk === 'Moderate' ? 'Some characteristics deserve a closer look before you interact with this link.' :
      'Several warning signs were found. Avoid entering personal information unless you independently verify the destination.',
    scannedAt: new Date().toISOString()
  }
}

export const SAMPLE_URLS = [
  { label: 'Example site', url: 'https://example.com', note: 'A simple baseline URL' },
  { label: 'HTTP page', url: 'http://example.org/account/verify', note: 'Demonstrates multiple warning indicators' },
  { label: 'Long URL', url: 'https://secure.example.com/login/verify-account?session=temporary-confirmation-required', note: 'Demonstrates URL structure checks' }
]