import test from 'node:test'
import assert from 'node:assert/strict'
import { analyzeUrl } from '../shared/analyzer.js'

test('accepts a normal HTTPS URL', () => {
  const result = analyzeUrl('https://example.com')
  assert.equal(result.valid, true)
  assert.equal(result.host, 'example.com')
  assert.equal(result.risk, 'Low')
  assert.ok(result.checks.length >= 12)
})

test('adds HTTPS warning for HTTP URLs', () => {
  const result = analyzeUrl('http://example.com')
  assert.equal(result.checks.find(check => check.id === 'https').severity, 'warning')
})

test('flags raw IP hosts', () => {
  const result = analyzeUrl('http://192.0.2.1')
  assert.equal(result.checks.find(check => check.id === 'ip').severity, 'danger')
})

test('flags embedded URL credentials', () => {
  const result = analyzeUrl('https://user:secret@example.com/login')
  assert.equal(result.checks.find(check => check.id === 'credentials').severity, 'danger')
})

test('flags suspicious brand bait in an unrelated registered domain', () => {
  const result = analyzeUrl('https://paypal.example.net/signin')
  assert.equal(result.checks.find(check => check.id === 'brand').severity, 'warning')
})

test('does not flag a recognized brand root in its own domain label', () => {
  const result = analyzeUrl('https://www.paypal.com')
  assert.equal(result.checks.find(check => check.id === 'brand').severity, 'pass')
})

test('flags a non-standard port', () => {
  const result = analyzeUrl('https://example.com:8443')
  assert.equal(result.checks.find(check => check.id === 'port').severity, 'warning')
})

test('flags known URL shorteners', () => {
  const result = analyzeUrl('https://bit.ly/abc')
  assert.equal(result.checks.find(check => check.id === 'shortener').severity, 'warning')
})

test('rejects unsupported protocols', () => {
  const result = analyzeUrl('ftp://example.com/file')
  assert.equal(result.valid, false)
})

test('rejects malformed and empty input', () => {
  assert.equal(analyzeUrl('').valid, false)
  assert.equal(analyzeUrl('not a url').valid, false)
  assert.equal(analyzeUrl(null).valid, false)
})

test('returns deterministic score bands for the same input shape', () => {
  const result = analyzeUrl('http://192.0.2.1/login/verify')
  assert.equal(result.risk, 'High')
  assert.ok(result.score >= 0 && result.score <= 100)
})

test('flags deeply nested subdomains', () => {
  const result = analyzeUrl('https://a.b.c.d.example.com')
  assert.equal(result.checks.find(check => check.id === 'subdomains').severity, 'warning')
})

test('flags Punycode hostnames for careful review', () => {
  const result = analyzeUrl('https://xn--pple-43d.com')
  assert.equal(result.checks.find(check => check.id === 'punycode').severity, 'warning')
})

test('identifies percent-encoded path characters', () => {
  const result = analyzeUrl('https://example.com/%2Faccount%3Fnext')
  assert.equal(result.checks.find(check => check.id === 'encoding').severity, 'warning')
})

test('rejects URLs longer than the supported input limit', () => {
  const result = analyzeUrl('https://example.com/' + 'a'.repeat(2050))
  assert.equal(result.valid, false)
})

test('a plain HTTPS example scores better than a pattern-heavy HTTP URL', () => {
  const normal = analyzeUrl('https://example.com')
  const suspicious = analyzeUrl('http://192.0.2.1/login/verify')
  assert.ok(normal.score > suspicious.score)
})
