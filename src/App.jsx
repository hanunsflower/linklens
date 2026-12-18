import { useEffect, useState } from 'react'
import { Activity, AlertCircle, AlertTriangle, Download, Search, ArrowRight, ArrowUpRight, BadgeCheck, BookOpen, CheckCircle2, ChevronDown, CircleHelp, Clock3, Copy, Fingerprint, Globe2, History, Link2, LockKeyhole, Radar, RotateCcw, ScanSearch, Shield, ShieldAlert, ShieldCheck, Sparkles, Trash2, X, Zap } from 'lucide-react'
import { SAMPLE_URLS } from './analyzer.js'

const riskTone = risk => risk === 'Low' ? 'low' : risk === 'Moderate' ? 'medium' : 'high'
const IconFor = ({ severity }) => severity === 'pass' ? <CheckCircle2 size={17}/> : severity === 'warning' ? <AlertTriangle size={17}/> : <ShieldAlert size={17}/>

const PAGE_PATHS = { dashboard: '/dashboard', analyzer: '/analyzer', history: '/history', learn: '/learn', settings: '/settings' }
const pageFromPath = () => Object.keys(PAGE_PATHS).find(page => PAGE_PATHS[page] === window.location.pathname) || 'dashboard'

function App() {
  const [value, setValue] = useState('')
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [workspaceError, setWorkspaceError] = useState('')
  const [scanning, setScanning] = useState(false)
  const [history, setHistory] = useState([])
  const [activeTab, setActiveTab] = useState('overview')
  const [copied, setCopied] = useState(false)
  const [historyQuery, setHistoryQuery] = useState('')
  const [currentPage, setCurrentPageState] = useState(pageFromPath)
  const [user, setUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [authMode, setAuthMode] = useState('login')
  const [authEmail, setAuthEmail] = useState('')
  const [authPassword, setAuthPassword] = useState('')
  const [authConfirmPassword, setAuthConfirmPassword] = useState('')
  const [authError, setAuthError] = useState('')
  const [authBusy, setAuthBusy] = useState(false)
  const [dashboardStats, setDashboardStats] = useState({ total_scans: 0, high_risk: 0, moderate_risk: 0, low_risk: 0, unique_domains: 0 })
  const [aiConsent, setAiConsent] = useState(false)
  const [aiBusy, setAiBusy] = useState(false)
  const [aiExplanation, setAiExplanation] = useState('')
  const [aiError, setAiError] = useState('')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [passwordBusy, setPasswordBusy] = useState(false)
  const [passwordMessage, setPasswordMessage] = useState('')
  const [passwordError, setPasswordError] = useState('')

  function navigateTo(page) {
    setCurrentPageState(page)
    const nextPath = PAGE_PATHS[page] || PAGE_PATHS.dashboard
    if (window.location.pathname !== nextPath) window.history.pushState({}, '', nextPath)
  }

  useEffect(() => {
    const syncPage = () => setCurrentPageState(pageFromPath())
    if (window.location.pathname === '/') window.history.replaceState({}, '', PAGE_PATHS.dashboard)
    window.addEventListener('popstate', syncPage)
    return () => window.removeEventListener('popstate', syncPage)
  }, [])

  async function refreshWorkspace({ restoreLatest = false } = {}) {
    const [historyResponse, statsResponse] = await Promise.all([
      fetch('/api/scans?limit=100', { cache: 'no-store' }),
      fetch('/api/dashboard', { cache: 'no-store' })
    ])
    const historyData = await historyResponse.json().catch(() => ({}))
    const statsData = await statsResponse.json().catch(() => ({}))
    if (!historyResponse.ok) throw new Error(historyData.error || 'Could not load your saved scans.')
    if (!statsResponse.ok) throw new Error(statsData.error || 'Could not load dashboard statistics.')

    const savedScans = (historyData.scans || []).map(item => ({
      ...item.analysis,
      scanId: item.id,
      aiExplanation: item.ai_explanation || '',
      aiModel: item.ai_model || '',
      aiGeneratedAt: item.ai_generated_at || null
    }))
    setHistory(savedScans)
    setDashboardStats(statsData.stats || { total_scans: 0, high_risk: 0, moderate_risk: 0, low_risk: 0, unique_domains: 0 })

    // Rehydrate the most recent report from PostgreSQL after a page reload.
    if (restoreLatest && savedScans.length > 0) {
      setResult(savedScans[0])
      setValue(savedScans[0].input || savedScans[0].normalized || '')
      setAiExplanation(savedScans[0].aiExplanation)
      setAiError('')
      setAiConsent(false)
    }
    return savedScans
  }

  useEffect(() => {
    let active = true
    async function initializeWorkspace() {
      localStorage.removeItem('linklens-history-v1')
      try {
        const response = await fetch('/api/auth/me')
        if (!response.ok) return
        const data = await response.json()
        if (!active) return
        setUser(data.user)
        try {
          await refreshWorkspace({ restoreLatest: true })
          if (active) setWorkspaceError('')
        } catch (workspaceLoadError) {
          if (active) setWorkspaceError(workspaceLoadError.message)
        }
      } catch {
        if (active) setUser(null)
      } finally {
        if (active) setAuthLoading(false)
      }
    }
    initializeWorkspace()
    return () => { active = false }
  }, [])

  async function submitAuth(event) {
    event.preventDefault()
    if (authMode === 'register' && authPassword !== authConfirmPassword) {
      setAuthError('Your passwords do not match.')
      return
    }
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
      setAuthConfirmPassword('')
      setWorkspaceError('')
      await refreshWorkspace({ restoreLatest: true })
    } catch (error) {
      setAuthError(error.message)
    } finally {
      setAuthBusy(false)
    }
  }

  async function changePassword(event) {
    event.preventDefault()
    setPasswordBusy(true)
    setPasswordMessage('')
    setPasswordError('')
    try {
      const response = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword })
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not update password.')
      setCurrentPassword('')
      setNewPassword('')
      setPasswordMessage(data.message)
    } catch (error) {
      setPasswordError(error.message)
    } finally {
      setPasswordBusy(false)
    }
  }

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' })
    setUser(null)
    setHistory([])
    setResult(null)
    setAiExplanation('')
    setWorkspaceError('')
    setValue('')
    setAuthMode('login')
    navigateTo('dashboard')
  }

  async function scan(target = value) {
    setValue(target)
    setError('')
    setResult(null)
    setAiExplanation('')
    setAiError('')
    setAiConsent(false)
    setScanning(true)
    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: target })
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'The analysis service could not process this URL.')
      const savedAnalysis = { ...data.analysis, scanId: data.scan.id }
      setResult(savedAnalysis)
      // Use the count calculated by the server after this INSERT so the metric
      // updates immediately instead of waiting for a second dashboard request.
      if (data.stats) setDashboardStats(data.stats)
      setAiExplanation('')
      setActiveTab('overview')
      setWorkspaceError('')
      try {
        await refreshWorkspace()
      } catch (workspaceLoadError) {
        setWorkspaceError(workspaceLoadError.message)
      }
    } catch (requestError) {
      setError(requestError.message || 'Could not connect to the LinkLens API. Please try again.')
    } finally {
      setScanning(false)
    }
  }
  async function requestAiExplanation() {
    if (!result?.scanId || !aiConsent) return
    setAiBusy(true)
    setAiError('')
    try {
      const response = await fetch('/api/ai/explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scanId: result.scanId })
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Could not generate an explanation.')
      setAiExplanation(data.explanation)
      setResult(current => current ? { ...current, aiExplanation: data.explanation, aiModel: data.model, aiGeneratedAt: data.generatedAt } : current)
      setHistory(current => current.map(item => item.scanId === result.scanId
        ? { ...item, aiExplanation: data.explanation, aiModel: data.model, aiGeneratedAt: data.generatedAt }
        : item))
      setAiConsent(false)
    } catch (error) {
      setAiError(error.message)
    } finally {
      setAiBusy(false)
    }
  }

  function clearHistory() {
    if (!window.confirm('Delete all scan history from your LinkLens account? This cannot be undone.')) return
    fetch('/api/scans', { method: 'DELETE' })
      .then(async response => {
        if (!response.ok) throw new Error('Could not delete your scan history.')
        setHistory([])
        setResult(null)
        setAiExplanation('')
        await refreshWorkspace()
      })
      .catch(error => setWorkspaceError(error.message))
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
  const shownHistory = filteredHistory.slice(0, 4)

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
        {authMode==='register' && <label>Confirm password<input type="password" autoComplete="new-password" minLength="8" required value={authConfirmPassword} onChange={e=>setAuthConfirmPassword(e.target.value)} placeholder="Enter your password again"/></label>}
        {authError && <div className="auth-error"><AlertCircle size={15}/>{authError}</div>}
        <button className="auth-submit" disabled={authBusy}>{authBusy ? 'Please wait…' : authMode==='login' ? 'Sign in to LinkLens' : 'Create secure account'} <ArrowRight size={17}/></button>
      </form>
      <div className="auth-switch">{authMode==='login' ? "New to LinkLens?" : 'Already have an account?'} <button onClick={()=>{setAuthMode(authMode==='login'?'register':'login');setAuthError('');setAuthConfirmPassword('')}}>{authMode==='login'?'Create an account':'Sign in'}</button></div>
      <div className="auth-assurance"><LockKeyhole size={14}/> Passwords are securely hashed. Your scan history is private to your account.</div>
    </section>
    <aside className="auth-aside"><div className="auth-visual"><div className="auth-visual-ring ring-a"/><div className="auth-visual-ring ring-b"/><div className="auth-visual-core"><Radar size={48}/></div><span className="auth-signal signal-a"/><span className="auth-signal signal-b"/><span className="auth-signal signal-c"/></div><div className="auth-aside-copy"><span>CLARITY BEFORE CURIOSITY</span><h2>Every link tells<br/>a story.</h2><p>Read the signals. Question the patterns. Make more informed decisions online.</p></div><div className="auth-aside-foot">LINKLENS <i/> BUILT FOR A MORE AWARE WEB</div></aside>
  </div>

  return <div className="app-shell">
    <aside className="sidebar">
      <a className="brand" href="/dashboard" onClick={e => { e.preventDefault(); navigateTo('dashboard'); setResult(null); setValue(''); setError('') }}>
        <span className="brand-mark"><Radar size={21}/></span><span>link<span className="brand-light">lens</span><small>URL INTELLIGENCE</small></span>
      </a>
      <div className="side-label">WORKSPACE</div>
      <button className={`side-link ${currentPage==='dashboard'?'active':''}`} onClick={()=>navigateTo('dashboard')}><Activity size={17}/> Dashboard</button>
      <button className={`side-link ${currentPage==='analyzer'?'active':''}`} onClick={()=>navigateTo('analyzer')}><ScanSearch size={17}/> URL Analyzer</button>
      <button className={`side-link ${currentPage==='history'?'active':''}`} onClick={()=>navigateTo('history')}><History size={17}/> Scan history</button>
      <div className="side-label side-label-secondary">RESOURCES</div>
      <button className={`side-link ${currentPage==='learn'?'active':''}`} onClick={()=>navigateTo('learn')}><BookOpen size={17}/> Safety guide</button>
      <button className={`side-link ${currentPage==='settings'?'active':''}`} onClick={()=>navigateTo('settings')}><Fingerprint size={17}/> Account settings</button>
      <div className="side-bottom">
        <div className="side-card"><div className="side-card-icon"><ShieldCheck size={18}/></div><div><strong>Privacy first</strong><p>Your private workspace stores scans in PostgreSQL. URL checks run on the server.</p></div></div>
        <div className="side-foot"><span className="status-dot"/> SYSTEM OPERATIONAL <span>v1.0.0</span></div>
      </div>
    </aside>

    <main className="main">
      <header className="topbar"><div className="breadcrumb">LinkLens <span>/</span> <b>{({dashboard:'Dashboard',analyzer:'URL analyzer',history:'Scan history',learn:'Safety guide',settings:'Account settings'})[currentPage]}</b></div><div className="top-right"><span className="top-status"><span className="status-dot"/> API + PostgreSQL</span><div className="account-chip"><span className="avatar">{user.email.slice(0,1).toUpperCase()}</span><span>{user.email}</span><button onClick={logout} title="Sign out">Sign out</button></div></div></header>
      <div className="content">
        <section className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> {({dashboard:'YOUR SECURITY OVERVIEW',analyzer:'THREAT AWARENESS TOOL',history:'YOUR ACTIVITY',learn:'SECURITY KNOWLEDGE',settings:'WORKSPACE PREFERENCES'})[currentPage]}</div><h1>{currentPage==='dashboard'?<>Your security <em>overview.</em></>:currentPage==='analyzer'?<>See beyond the <em>link.</em></>:currentPage==='history'?<>Every scan, <em>in one place.</em></>:currentPage==='learn'?<>Think before you <em>click.</em></>:<>Your account, <em>your control.</em></>}</h1><p>{({dashboard:'A clear view of your link-inspection activity.',analyzer:'Inspect a URL for suspicious patterns before you trust where it leads.',history:'Search, review, and export your personal scan history.',learn:'Practical guidance for recognizing suspicious links and protecting your accounts.',settings:'Manage your profile, data, and workspace security.'})[currentPage]}</p></div><div className="heading-icon"><Fingerprint size={28}/><span/></div></section>

        {workspaceError && <div className="input-error"><AlertCircle size={15}/>{workspaceError}</div>}
        {(currentPage==='dashboard' || currentPage==='analyzer') && <section className="metrics-grid"><article className="metric-card"><span>TOTAL SCANS</span><strong>{dashboardStats.total_scans}</strong><small><Activity size={13}/> Across your workspace</small></article><article className="metric-card"><span>HIGH RISK</span><strong className="metric-danger">{dashboardStats.high_risk}</strong><small><ShieldAlert size={13}/> Requires extra caution</small></article><article className="metric-card"><span>MODERATE RISK</span><strong className="metric-warn">{dashboardStats.moderate_risk}</strong><small><AlertTriangle size={13}/> Review before opening</small></article><article className="metric-card"><span>DOMAINS CHECKED</span><strong>{dashboardStats.unique_domains}</strong><small><Globe2 size={13}/> Unique destinations</small></article></section>}

        {currentPage==='dashboard' && <section className="risk-distribution"><div className="distribution-copy"><span>YOUR SECURITY SNAPSHOT</span><strong>Risk distribution</strong><small>Based on all scans in your account</small></div><div className="distribution-visual"><div className="distribution-bar"><i className="bar-low" style={{width: `${dashboardStats.total_scans ? dashboardStats.low_risk / dashboardStats.total_scans * 100 : 0}%`}}/><i className="bar-medium" style={{width: `${dashboardStats.total_scans ? dashboardStats.moderate_risk / dashboardStats.total_scans * 100 : 0}%`}}/><i className="bar-high" style={{width: `${dashboardStats.total_scans ? dashboardStats.high_risk / dashboardStats.total_scans * 100 : 0}%`}}/></div><div className="distribution-legend"><span><i className="legend-low"/>Low <b>{dashboardStats.low_risk}</b></span><span><i className="legend-mid"/>Moderate <b>{dashboardStats.moderate_risk}</b></span><span><i className="legend-high"/>High <b>{dashboardStats.high_risk}</b></span></div></div></section>}

        {(currentPage==='dashboard' || currentPage==='analyzer') && <section className="scan-card">
          <div className="scan-card-top"><div className="scan-title"><span className="scan-icon"><Link2 size={18}/></span><div><h2>Analyze a URL</h2><p>Paste a web address to inspect its characteristics</p></div></div><span className="engine-tag"><Zap size={12}/> HEURISTIC ENGINE</span></div>
          <form className="url-form" onSubmit={e => { e.preventDefault(); if (value.trim()) scan() }}>
            <div className="input-wrap"><Globe2 size={18}/><input aria-label="URL to analyze" value={value} onChange={e => { setValue(e.target.value); setError('') }} placeholder="https://example.com" /><button type="button" className="clear-input" aria-label="Clear URL" onClick={() => {setValue('');setResult(null);setError('')}}><X size={16}/></button></div>
            <button className="analyze-btn" type="submit" disabled={!value.trim() || scanning}>{scanning ? <><span className="spinner"/> Inspecting</> : <>Analyze URL <ArrowRight size={17}/></>}</button>
          </form>
          {error && <div className="input-error"><AlertCircle size={15}/>{error}</div>}
          <div className="sample-row"><span>TRY A SAMPLE</span>{SAMPLE_URLS.map(s => <button key={s.label} onClick={() => scan(s.url)}>{s.label}<ArrowUpRight size={12}/></button>)}</div>
          {scanning && <div className="scan-progress"><span/></div>}
        </section>}

        {(currentPage==='dashboard' || currentPage==='analyzer') && (result ? <section className="results-section">
          <div className="section-head"><div><div className="eyebrow">ANALYSIS COMPLETE</div><h2>Security report</h2></div><div className="result-actions"><button className="ghost-btn" onClick={() => {setResult(null);setValue('');setAiExplanation('');setAiError('')}}><RotateCcw size={15}/> New scan</button><button className="ghost-btn" onClick={copyReport}><Copy size={15}/>{copied ? 'Copied' : 'Copy report'}</button></div></div>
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
            {!aiExplanation && <label className="ai-consent"><input type="checkbox" checked={aiConsent} onChange={event => setAiConsent(event.target.checked)}/> I agree to send the analysis findings (not the full URL) to Google Gemini for an explanation.</label>}
            {!aiExplanation && <button className="ai-button" disabled={!aiConsent || aiBusy || !result.scanId} onClick={requestAiExplanation}>{aiBusy ? 'Generating explanation…' : <><Sparkles size={15}/> Explain with AI</>}</button>}
            {aiError && <div className="input-error"><AlertCircle size={15}/>{aiError}</div>}
            {aiExplanation && <div className="ai-explanation"><div className="ai-result-label"><BadgeCheck size={14}/> AI-generated educational explanation</div><p>{aiExplanation}</p><small>Saved to this scan · Available when you reopen this report.</small></div>}
            <div className="ai-disclaimer">AI explanations are optional and educational. They do not change the heuristic score or establish whether a website is safe. Configure GEMINI_API_KEY on the server to enable new explanations.</div>
          </section>
        </section> : <section className="empty-state"><div className="empty-visual"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="empty-shield"><ShieldCheck size={36}/></div><span className="orbit-dot dot-one"/><span className="orbit-dot dot-two"/></div><h2>Your next link, <em>decoded.</em></h2><p>Run an analysis to reveal the signals hiding in a URL.<br/>No destination website is visited. Scan history is saved to your private workspace.</p><div className="empty-points"><span><LockKeyhole size={14}/> Local checks</span><span><Activity size={14}/> Persistent scan history</span><span><BadgeCheck size={14}/> Transparent results</span></div></section>)}

        {(currentPage==='dashboard' || currentPage==='history') && <section className="history-section" id="history"><div className="section-head history-heading"><div><div className="eyebrow">YOUR RECENT ACTIVITY</div><h2>Scan history <span className="history-count">{history.length}</span></h2></div>{history.length>0&&<div className="history-actions"><button className="text-btn" onClick={exportHistory}><Download size={14}/> Export CSV</button><button className="text-btn" onClick={clearHistory}><Trash2 size={14}/> Clear history</button></div>}</div>
          {history.length ? <div className="history-table"><label className="history-search"><Search size={15}/><input value={historyQuery} onChange={e=>setHistoryQuery(e.target.value)} placeholder="Search by domain or risk level…"/></label><div className="history-table-head"><span>DESTINATION</span><span>RISK LEVEL</span><span>INDICATOR SCORE</span><span>TIME</span></div>{(currentPage==='history'?filteredHistory:shownHistory).map((item,i)=><button className="history-item" key={item.normalized+i} onClick={()=>{setValue(item.input || item.normalized);setResult(item);setAiExplanation(item.aiExplanation || '');setAiError('');setAiConsent(false);setError('');setActiveTab('overview');navigateTo('analyzer');window.scrollTo({top:0,behavior:'smooth'})}}><span className="history-domain"><span className="history-globe"><Globe2 size={15}/></span><span><strong>{item.host}</strong><small>{item.input}</small></span></span><span><i className={`history-dot ${riskTone(item.risk)}`}/><b className={`history-risk ${riskTone(item.risk)}`}>{item.risk}</b></span><span className="history-score">{item.score}<small>/100</small></span><span className="history-time">{new Date(item.scannedAt).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}<ArrowUpRight size={13}/></span></button>)}{filteredHistory.length===0&&<div className="history-empty">No scans match that search.</div>}{currentPage==='dashboard'&&filteredHistory.length>4&&<button className="show-history" onClick={()=>navigateTo('history')}>View full history <ChevronDown size={14}/></button>}</div> : <div className="history-empty"><Clock3 size={17}/><span>Your recent scans will appear here.</span></div>}
        </section>}
        {currentPage==='learn' && <section className="learning-grid">
          <article className="learning-card learning-feature"><span className="learning-number">01 / VERIFY THE DESTINATION</span><h2>Read the domain, not the display name.</h2><p>Attackers can place a familiar brand in a subdomain, path, or query string. Focus on the registered domain immediately before the final suffix, and compare it with the organization's official address.</p><div className="learning-example"><span>Suspicious pattern</span><code>paypal.account-check.example.net</code><small>The actual registered domain is example.net, not PayPal.</small></div></article>
          <article className="learning-card"><span className="learning-number">02 / SLOW DOWN</span><h2>Be wary of urgency.</h2><p>Unexpected warnings about account suspension, delivery problems, invoices, or prizes are common social-engineering themes. Open the official app or type the known website address yourself.</p></article>
          <article className="learning-card"><span className="learning-number">03 / HTTPS IS NOT A TRUST BADGE</span><h2>Encryption does not prove legitimacy.</h2><p>HTTPS protects data in transit between your browser and a site. Phishing websites can also use HTTPS. Always verify the destination independently.</p></article>
          <article className="learning-card"><span className="learning-number">04 / PROTECT YOUR ACCOUNTS</span><h2>Never share one-time codes.</h2><p>Do not enter passwords, payment details, recovery codes, or one-time passcodes after following an unsolicited link. Use a password manager and enable multi-factor authentication.</p></article>
          <article className="learning-card"><span className="learning-number">05 / WHEN IN DOUBT</span><h2>Verify through another channel.</h2><p>Contact the sender using a phone number or email address you already trust. Do not rely on contact details supplied inside the suspicious message.</p></article>
          <article className="learning-card learning-note"><span className="learning-number">ABOUT LINKLENS</span><h2>Signals, not verdicts.</h2><p>LinkLens evaluates visible URL patterns. It does not browse the destination, inspect page content, query malware feeds, or guarantee safety. A low-risk result is not proof that a link is safe.</p><button className="ai-button" onClick={()=>navigateTo('analyzer')}><ScanSearch size={15}/> Analyze a URL</button></article>
        </section>}
        {currentPage==='settings' && <section className="settings-grid">
          <article className="settings-card"><span className="card-kicker">PROFILE</span><div className="settings-profile"><span className="settings-avatar">{user.email.slice(0,1).toUpperCase()}</span><div><h2>{user.email}</h2><p>Personal LinkLens workspace</p></div></div><div className="settings-row"><span>Account email</span><strong>{user.email}</strong></div><div className="settings-row"><span>Account ID</span><strong>#{user.id}</strong></div><div className="settings-row"><span>Member since</span><strong>{new Date(user.created_at).toLocaleDateString()}</strong></div></article>
          <article className="settings-card"><span className="card-kicker">DATA & PRIVACY</span><h2>Your data stays scoped to your account.</h2><p className="settings-description">Your scan history is stored in PostgreSQL and is only returned to your signed-in account. You can export it from Scan history or delete it below.</p><div className="settings-row"><span>Saved scan records</span><strong>{dashboardStats.total_scans}</strong></div><button className="text-btn settings-action" onClick={()=>navigateTo('history')}><History size={14}/> View scan history</button><button className="text-btn settings-action" onClick={exportHistory}><Download size={14}/> Export available scans</button><button className="danger-action" onClick={clearHistory}><Trash2 size={15}/> Delete all my scan history</button></article>
          <article className="settings-card settings-security"><span className="card-kicker">SESSION SECURITY</span><h2>Change your password</h2><p className="settings-description">Use a unique password that you do not use on other websites. Passwords are stored as one-way bcrypt hashes.</p><form className="settings-password-form" onSubmit={changePassword}><label>Current password<input type="password" autoComplete="current-password" required value={currentPassword} onChange={event=>setCurrentPassword(event.target.value)}/></label><label>New password<input type="password" autoComplete="new-password" minLength="8" maxLength="72" required value={newPassword} onChange={event=>setNewPassword(event.target.value)} placeholder="At least 8 characters"/></label>{passwordError&&<div className="auth-error"><AlertCircle size={14}/>{passwordError}</div>}{passwordMessage&&<div className="password-success"><CheckCircle2 size={14}/>{passwordMessage}</div>}<button className="ai-button" disabled={passwordBusy}>{passwordBusy?'Updating…':'Update password'}</button></form><button className="danger-action" onClick={logout}><LockKeyhole size={15}/> Sign out of this device</button></article>
        </section>}
        <footer className="footer"><span>LINKLENS <b>·</b> BUILT FOR A MORE AWARE WEB</span><span>Heuristic URL signals only <i/> No destination website is fetched</span></footer>
      </div>
    </main>
  </div>
}
export default App