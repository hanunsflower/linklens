import { useEffect, useState } from 'react'
import { Activity, AlertCircle, AlertTriangle, Download, Search, ArrowDownRight, ArrowRight, ArrowUpRight, BadgeCheck, BookOpen, Check, CheckCircle2, ChevronDown, CircleHelp, Clock3, Copy, ExternalLink, Fingerprint, Globe2, History, Link2, LockKeyhole, Radar, RotateCcw, ScanSearch, Shield, ShieldAlert, ShieldCheck, Sparkles, Trash2, X, Zap } from 'lucide-react'
import { SAMPLE_URLS } from './analyzer.js'

const riskTone = risk => risk === 'Low' ? 'low' : risk === 'Moderate' ? 'medium' : 'high'
const IconFor = ({ severity }) => severity === 'pass' ? <CheckCircle2 size={17}/> : severity === 'warning' ? <AlertTriangle size={17}/> : <ShieldAlert size={17}/>

function App() {
  const [value, setValue] = useState('')
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [scanning, setScanning] = useState(false)
  const [history, setHistory] = useState([])
  const [activeTab, setActiveTab] = useState('overview')
  const [copied, setCopied] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const [historyQuery, setHistoryQuery] = useState('')
  const [user, setUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [authMode, setAuthMode] = useState('login')
  const [authEmail, setAuthEmail] = useState('')
  const [authPassword, setAuthPassword] = useState('')
  const [authError, setAuthError] = useState('')
  const [authBusy, setAuthBusy] = useState(false)
  const [dashboardStats, setDashboardStats] = useState({ total_scans: 0, high_risk: 0, moderate_risk: 0, low_risk: 0, unique_domains: 0 })
  const [aiConsent, setAiConsent] = useState(false)
  const [aiBusy, setAiBusy] = useState(false)
  const [aiExplanation, setAiExplanation] = useState('')
  const [aiError, setAiError] = useState('')

  async function refreshWorkspace() {
    const [historyResponse, statsResponse] = await Promise.all([
      fetch('/api/scans?limit=20'),
      fetch('/api/dashboard')
    ])
    if (historyResponse.ok) {
      const data = await historyResponse.json()
      setHistory(data.scans.map(item => item.analysis))
    }
    if (statsResponse.ok) {
      const data = await statsResponse.json()
      setDashboardStats(data.stats)
    }
  }

  useEffect(() => {
    localStorage.removeItem('linklens-history-v1')
    fetch('/api/auth/me')
      .then(response => { if (!response.ok) throw new Error('No active session'); return response.json() })
      .then(data => { setUser(data.user); return refreshWorkspace() })
      .catch(() => setUser(null))
      .finally(() => setAuthLoading(false))
  }, [])

  async function submitAuth(event) {
    event.preventDefault()
    setAuthBusy(true)
    setAuthError('')
    try {
      const response = await fetch(`/api/auth/${authMode === 'login' ? 'login' : 'register'}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: authEmail, password: authPassword })
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Authentication failed.')
      setUser(data.user)
      setAuthPassword('')
      await refreshWorkspace()
    } catch (error) {
      setAuthError(error.message)
    } finally {
      setAuthBusy(false)
    }
  }

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' })
    setUser(null)
    setHistory([])
    setResult(null)
    setValue('')
    setAuthMode('login')
  }

  function saveHistory(item) {
    const next = [item, ...history.filter(old => old.normalized !== item.normalized)].slice(0, 8)
    setHistory(next)
  }
  async function scan(target = value) {
    setValue(target)
    setError('')
    setResult(null)
    setAiExplanation('')
    setAiError('')
    setScanning(true)
    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: target })
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'The analysis service could not process this URL.')
      setResult(data.analysis)
      setActiveTab('overview')
      saveHistory(data.analysis)
      refreshWorkspace().catch(() => {})
    } catch (requestError) {
      setError(requestError.message || 'Could not connect to the LinkLens API. Please try again.')
    } finally {
      setScanning(false)
    }
  }
  async function requestAiExplanation() {
    if (!result || !aiConsent) return
    setAiBusy(true)
    setAiError('')
    setAiExplanation('')
    try {
      const response = await fetch('/api/ai/explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ analysis: result })
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not generate an explanation.')
      setAiExplanation(data.explanation)
    } catch (error) {
      setAiError(error.message)
    } finally {
      setAiBusy(false)
    }
  }

  function clearHistory() {
    setHistory([])
    fetch('/api/scans', { method: 'DELETE' }).then(() => refreshWorkspace()).catch(() => {})
  }
  async function copyReport() {
    if (!result) return
    const report = [
      'LINKLENS URL ANALYSIS REPORT',
      '============================',
      `URL: ${result.normalized}`,
      `Risk: ${result.risk} | Indicator score: ${result.score}/100`,
      `Scanned: ${new Date(result.scannedAt).toLocaleString()}`,
      '',
      ...result.checks.map(c => `[${c.severity.toUpperCase()}] ${c.label}: ${c.detail}`),
      '',
      'Heuristic analysis only. Not a definitive safety verdict.'
    ].join('\n')
    try { await navigator.clipboard.writeText(report); setCopied(true); window.setTimeout(() => setCopied(false), 1800) }
    catch { setError('Clipboard access is unavailable in this browser.') }
  }
  const filteredHistory = history.filter(item => `${item.host} ${item.input} ${item.risk}`.toLowerCase().includes(historyQuery.toLowerCase()))
  const shownHistory = showAll ? filteredHistory : filteredHistory.slice(0, 4)

  function exportHistory() {
    const rows = [['URL', 'Domain', 'Risk', 'Score', 'Scanned at'], ...history.map(item => [item.normalized, item.host, item.risk, item.score, item.scannedAt])]
    const csv = rows.map(row => row.map(value => `"${String(value ?? '').replaceAll('"', '""')}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'linklens-scan-history.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  if (authLoading) return <div className="auth-loading"><div className="auth-loader"/><span>SECURE WORKSPACE INITIALIZING</span></div>

  if (!user) return <div className="auth-page">
    <div className="auth-orb auth-orb-one"/><div className="auth-orb auth-orb-two"/>
    <section className="auth-panel">
      <a className="brand auth-brand" href="#"><span className="brand-mark"><Radar size={21}/></span><span>link<span className="brand-light">lens</span><small>URL INTELLIGENCE</small></span></a>
      <div className="auth-eyebrow"><span className="status-dot"/> PRIVATE SECURITY WORKSPACE</div>
      <h1>{authMode === 'login' ? 'Welcome back.' : 'Your security desk.'}<br/><em>{authMode === 'login' ? 'Stay one step ahead.' : 'Start with a clear view.'}</em></h1>
      <p className="auth-intro">Analyze suspicious links, understand the signals, and keep your scan history in one secure workspace.</p>
      <form className="auth-form" onSubmit={submitAuth}>
        <label>Email address<input type="email" autoComplete="email" required value={authEmail} onChange={e=>setAuthEmail(e.target.value)} placeholder="you@example.com"/></label>
        <label>Password<input type="password" autoComplete={authMode==='login'?'current-password':'new-password'} minLength="8" required value={authPassword} onChange={e=>setAuthPassword(e.target.value)} placeholder="At least 8 characters"/></label>
        {authError && <div className="auth-error"><AlertCircle size={15}/>{authError}</div>}
        <button className="auth-submit" disabled={authBusy}>{authBusy ? 'Please wait…' : authMode==='login' ? 'Sign in to LinkLens' : 'Create secure account'} <ArrowRight size={17}/></button>
      </form>
      <div className="auth-switch">{authMode==='login' ? "New to LinkLens?" : 'Already have an account?'} <button onClick={()=>{setAuthMode(authMode==='login'?'register':'login');setAuthError('')}}>{authMode==='login'?'Create an account':'Sign in'}</button></div>
      <div className="auth-assurance"><LockKeyhole size={14}/> Passwords are securely hashed. Your scan history is private to your account.</div>
    </section>
    <aside className="auth-aside"><div className="auth-visual"><div className="auth-visual-ring ring-a"/><div className="auth-visual-ring ring-b"/><div className="auth-visual-core"><Radar size={48}/></div><span className="auth-signal signal-a"/><span className="auth-signal signal-b"/><span className="auth-signal signal-c"/></div><div className="auth-aside-copy"><span>CLARITY BEFORE CURIOSITY</span><h2>Every link tells<br/>a story.</h2><p>Read the signals. Question the patterns. Make more informed decisions online.</p></div><div className="auth-aside-foot">LINKLENS <i/> BUILT FOR A MORE AWARE WEB</div></aside>
  </div>

  return <div className="app-shell">
    <aside className="sidebar">
      <a className="brand" href="#" onClick={e => { e.preventDefault(); setResult(null); setValue(''); setError('') }}>
        <span className="brand-mark"><Radar size={21}/></span><span>link<span className="brand-light">lens</span><small>URL INTELLIGENCE</small></span>
      </a>
      <div className="side-label">WORKSPACE</div>
      <button className="side-link active"><ScanSearch size={17}/> URL Analyzer <span className="live-dot"/></button>
      <button className="side-link" onClick={() => document.getElementById('history')?.scrollIntoView({behavior:'smooth'})}><History size={17}/> Scan history</button>
      <div className="side-bottom">
        <div className="side-card"><div className="side-card-icon"><ShieldCheck size={18}/></div><div><strong>Privacy first</strong><p>Your private workspace stores scans in PostgreSQL. URL checks run on the server.</p></div></div>
        <div className="side-foot"><span className="status-dot"/> SYSTEM OPERATIONAL <span>v1.0.0</span></div>
      </div>
    </aside>

    <main className="main">
      <header className="topbar"><div className="breadcrumb">Security tools <span>/</span> <b>URL analyzer</b></div><div className="top-right"><span className="top-status"><span className="status-dot"/> API + PostgreSQL</span><div className="account-chip"><span className="avatar">{user.email.slice(0,1).toUpperCase()}</span><span>{user.email}</span><button onClick={logout} title="Sign out">Sign out</button></div></div></header>
      <div className="content">
        <section className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> THREAT AWARENESS TOOL</div><h1>See beyond the <em>link.</em></h1><p>Inspect a URL for suspicious patterns before you trust where it leads.</p></div><div className="heading-icon"><Fingerprint size={28}/><span/></div></section>

        <section className="metrics-grid"><article className="metric-card"><span>TOTAL SCANS</span><strong>{dashboardStats.total_scans}</strong><small><Activity size={13}/> Across your workspace</small></article><article className="metric-card"><span>HIGH RISK</span><strong className="metric-danger">{dashboardStats.high_risk}</strong><small><ShieldAlert size={13}/> Requires extra caution</small></article><article className="metric-card"><span>MODERATE RISK</span><strong className="metric-warn">{dashboardStats.moderate_risk}</strong><small><AlertTriangle size={13}/> Review before opening</small></article><article className="metric-card"><span>DOMAINS CHECKED</span><strong>{dashboardStats.unique_domains}</strong><small><Globe2 size={13}/> Unique destinations</small></article></section>

        <section className="risk-distribution"><div className="distribution-copy"><span>YOUR SECURITY SNAPSHOT</span><strong>Risk distribution</strong><small>Based on all scans in your account</small></div><div className="distribution-visual"><div className="distribution-bar"><i className="bar-low" style={{width: `${dashboardStats.total_scans ? dashboardStats.low_risk / dashboardStats.total_scans * 100 : 0}%`}}/><i className="bar-medium" style={{width: `${dashboardStats.total_scans ? dashboardStats.moderate_risk / dashboardStats.total_scans * 100 : 0}%`}}/><i className="bar-high" style={{width: `${dashboardStats.total_scans ? dashboardStats.high_risk / dashboardStats.total_scans * 100 : 0}%`}}/></div><div className="distribution-legend"><span><i className="legend-low"/>Low <b>{dashboardStats.low_risk}</b></span><span><i className="legend-mid"/>Moderate <b>{dashboardStats.moderate_risk}</b></span><span><i className="legend-high"/>High <b>{dashboardStats.high_risk}</b></span></div></div></section>

        <section className="scan-card">
          <div className="scan-card-top"><div className="scan-title"><span className="scan-icon"><Link2 size={18}/></span><div><h2>Analyze a URL</h2><p>Paste a web address to inspect its characteristics</p></div></div><span className="engine-tag"><Zap size={12}/> HEURISTIC ENGINE</span></div>
          <form className="url-form" onSubmit={e => { e.preventDefault(); if (value.trim()) scan() }}>
            <div className="input-wrap"><Globe2 size={18}/><input aria-label="URL to analyze" value={value} onChange={e => { setValue(e.target.value); setError('') }} placeholder="https://example.com" /><button type="button" className="clear-input" aria-label="Clear URL" onClick={() => {setValue('');setResult(null);setError('')}}><X size={16}/></button></div>
            <button className="analyze-btn" type="submit" disabled={!value.trim() || scanning}>{scanning ? <><span className="spinner"/> Inspecting</> : <>Analyze URL <ArrowRight size={17}/></>}</button>
          </form>
          {error && <div className="input-error"><AlertCircle size={15}/>{error}</div>}
          <div className="sample-row"><span>TRY A SAMPLE</span>{SAMPLE_URLS.map(s => <button key={s.label} onClick={() => scan(s.url)}>{s.label}<ArrowUpRight size={12}/></button>)}</div>
          {scanning && <div className="scan-progress"><span/></div>}
        </section>

        {result ? <section className="results-section">
          <div className="section-head"><div><div className="eyebrow">ANALYSIS COMPLETE</div><h2>Security report</h2></div><div className="result-actions"><button className="ghost-btn" onClick={() => {setResult(null);setValue('')}}><RotateCcw size={15}/> New scan</button><button className="ghost-btn" onClick={copyReport}><Copy size={15}/>{copied ? 'Copied' : 'Copy report'}</button></div></div>
          <div className="result-grid">
            <div className="risk-card">
              <div className="risk-card-head"><span>INDICATOR SCORE</span><span className={`risk-pill ${riskTone(result.risk)}`}>{result.risk} risk</span></div>
              <div className={`score-ring ${riskTone(result.risk)}`} style={{'--score': result.score * 3.6 + 'deg'}}><div><strong>{result.score}</strong><small>/ 100</small></div></div>
              <p className="risk-summary">{result.summary}</p>
              <div className="score-legend"><span><i className="legend-low"/>Low 80–100</span><span><i className="legend-mid"/>Moderate 55–79</span><span><i className="legend-high"/>High 0–54</span></div>
            </div>
            <div className="details-card">
              <div className="details-head"><div><span className="card-kicker">TARGET OVERVIEW</span><h3>{result.host}</h3></div><span className="domain-icon"><Globe2 size={20}/></span></div>
              <div className="target-url">{result.normalized}</div>
              <div className="overview-stats"><div><span>CHECKS RUN</span><strong>{result.checks.length}</strong></div><div><span>WARNINGS</span><strong className="warning-number">{result.checks.filter(c=>c.severity!=='pass').length}</strong></div><div><span>SCANNED</span><strong>{new Date(result.scannedAt).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}</strong></div></div>
              <div className="disclaimer-inline"><CircleHelp size={15}/> This score reflects URL patterns only, not website reputation or content.</div>
            </div>
          </div>
          <div className="checks-card">
            <div className="checks-head"><div><span className="card-kicker">SIGNAL BREAKDOWN</span><h3>Inspection results <span>{result.checks.length}</span></h3></div><div className="tabs"><button className={activeTab==='overview'?'selected':''} onClick={()=>setActiveTab('overview')}>All checks</button><button className={activeTab==='issues'?'selected':''} onClick={()=>setActiveTab('issues')}>Needs attention ({result.checks.filter(c=>c.severity!=='pass').length})</button></div></div>
            <div className="check-list">{result.checks.filter(c=>activeTab==='overview'||c.severity!=='pass').map(c=><article className={`check-row ${c.severity}`} key={c.id}><div className="check-status"><IconFor severity={c.severity}/></div><div className="check-copy"><div className="check-name">{c.label}<span className={`mini-tag ${c.severity}`}>{c.severity==='pass'?'PASS':c.severity==='warning'?'REVIEW':'ALERT'}</span></div><p>{c.detail}</p>{c.severity!=='pass'&&<div className="recommendation"><Sparkles size={13}/>{c.recommendation}</div>}</div><span className="points">{c.points ? '+'+c.points+' pts' : '—'}</span></article>)}</div>
            <div className="checks-foot"><Shield size={15}/> A passing check means no matching pattern was found; it does not establish that a URL is safe.</div>
          </div>
          <section className="ai-card">
            <div className="ai-card-heading"><span className="ai-icon"><Sparkles size={18}/></span><div><span className="card-kicker">OPTIONAL AI ASSISTANT</span><h3>Understand your findings</h3><p>Get a plain-language explanation of this report and practical next steps.</p></div></div>
            <label className="ai-consent"><input type="checkbox" checked={aiConsent} onChange={event => setAiConsent(event.target.checked)}/> I agree to send the analysis findings (not the full URL) to Google Gemini for an explanation.</label>
            <button className="ai-button" disabled={!aiConsent || aiBusy} onClick={requestAiExplanation}>{aiBusy ? 'Generating explanation…' : <><Sparkles size={15}/> Explain with AI</>}</button>
            {aiError && <div className="input-error"><AlertCircle size={15}/>{aiError}</div>}
            {aiExplanation && <div className="ai-explanation"><div className="ai-result-label"><BadgeCheck size={14}/> AI-generated educational explanation</div><p>{aiExplanation}</p></div>}
            <div className="ai-disclaimer">AI explanations can be inaccurate. They do not change the score or determine whether a website is safe. Configure GEMINI_API_KEY on the server to enable this feature.</div>
          </section>
        </section> : <section className="empty-state"><div className="empty-visual"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="empty-shield"><ShieldCheck size={36}/></div><span className="orbit-dot dot-one"/><span className="orbit-dot dot-two"/></div><h2>Your next link, <em>decoded.</em></h2><p>Run an analysis to reveal the signals hiding in a URL.<br/>No destination website is visited. Scan history is saved to your account-free workspace.</p><div className="empty-points"><span><LockKeyhole size={14}/> Local checks</span><span><Activity size={14}/> Persistent scan history</span><span><BadgeCheck size={14}/> Transparent results</span></div></section>}

        <section className="history-section" id="history"><div className="section-head history-heading"><div><div className="eyebrow">YOUR RECENT ACTIVITY</div><h2>Scan history <span className="history-count">{history.length}</span></h2></div>{history.length>0&&<div className="history-actions"><button className="text-btn" onClick={exportHistory}><Download size={14}/> Export CSV</button><button className="text-btn" onClick={clearHistory}><Trash2 size={14}/> Clear history</button></div>}</div>
          {history.length ? <div className="history-table"><label className="history-search"><Search size={15}/><input value={historyQuery} onChange={e=>setHistoryQuery(e.target.value)} placeholder="Search by domain or risk level…"/></label><div className="history-table-head"><span>DESTINATION</span><span>RISK LEVEL</span><span>INDICATOR SCORE</span><span>TIME</span></div>{shownHistory.map((item,i)=><button className="history-item" key={item.normalized+i} onClick={()=>{setValue(item.input);setResult(item);setError('');setActiveTab('overview');window.scrollTo({top:0,behavior:'smooth'})}}><span className="history-domain"><span className="history-globe"><Globe2 size={15}/></span><span><strong>{item.host}</strong><small>{item.input}</small></span></span><span><i className={`history-dot ${riskTone(item.risk)}`}/><b className={`history-risk ${riskTone(item.risk)}`}>{item.risk}</b></span><span className="history-score">{item.score}<small>/100</small></span><span className="history-time">{new Date(item.scannedAt).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}<ArrowUpRight size={13}/></span></button>)}{filteredHistory.length===0&&<div className="history-empty">No scans match that search.</div>}{filteredHistory.length>4&&<button className="show-history" onClick={()=>setShowAll(!showAll)}>{showAll?'Show less':'Show all scans'} <ChevronDown size={14}/></button>}</div> : <div className="history-empty"><Clock3 size={17}/><span>Your recent scans will appear here.</span></div>}
        </section>
        <footer className="footer"><span>LINKLENS <b>·</b> BUILT FOR A MORE AWARE WEB</span><span>Heuristic URL signals only <i/> No destination website is fetched</span></footer>
      </div>
    </main>
  </div>
}
export default App