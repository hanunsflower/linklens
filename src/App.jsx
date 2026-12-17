import { useEffect, useMemo, useState } from 'react'
import { Activity, AlertCircle, AlertTriangle, ArrowDownRight, ArrowRight, ArrowUpRight, BadgeCheck, BookOpen, Check, CheckCircle2, ChevronDown, CircleHelp, Clock3, Copy, ExternalLink, Fingerprint, Globe2, History, Link2, LockKeyhole, Radar, RotateCcw, ScanSearch, Shield, ShieldAlert, ShieldCheck, Sparkles, Trash2, X, Zap } from 'lucide-react'
import { SAMPLE_URLS } from './analyzer.js'

const HISTORY_KEY = 'linklens-history-v1'
const readHistory = () => { try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]') } catch { return [] } }
const riskTone = risk => risk === 'Low' ? 'low' : risk === 'Moderate' ? 'medium' : 'high'
const IconFor = ({ severity }) => severity === 'pass' ? <CheckCircle2 size={17}/> : severity === 'warning' ? <AlertTriangle size={17}/> : <ShieldAlert size={17}/>

function App() {
  const [value, setValue] = useState('')
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [scanning, setScanning] = useState(false)
  const [history, setHistory] = useState(readHistory)
  const [activeTab, setActiveTab] = useState('overview')
  const [copied, setCopied] = useState(false)
  const [showAll, setShowAll] = useState(false)

  useEffect(() => {
    fetch('/api/scans?limit=8')
      .then(response => { if (!response.ok) throw new Error('History unavailable'); return response.json() })
      .then(data => setHistory(data.scans.map(item => item.analysis)))
      .catch(() => {})
  }, [])

  const stats = useMemo(() => ({
    scans: history.length,
    flagged: history.filter(item => item.risk !== 'Low').length,
    clear: history.filter(item => item.risk === 'Low').length
  }), [history])

  function saveHistory(item) {
    const next = [item, ...readHistory().filter(old => old.normalized !== item.normalized)].slice(0, 8)
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next))
    setHistory(next)
  }
  async function scan(target = value) {
    setValue(target)
    setError('')
    setResult(null)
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
    } catch (requestError) {
      setError(requestError.message || 'Could not connect to the LinkLens API. Please try again.')
    } finally {
      setScanning(false)
    }
  }
  function clearHistory() {
    localStorage.removeItem(HISTORY_KEY)
    setHistory([])
    fetch('/api/scans', { method: 'DELETE' }).catch(() => {})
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
  const shownHistory = showAll ? history : history.slice(0, 4)

  return <div className="app-shell">
    <aside className="sidebar">
      <a className="brand" href="#" onClick={e => { e.preventDefault(); setResult(null); setValue(''); setError('') }}>
        <span className="brand-mark"><Radar size={21}/></span><span>link<span className="brand-light">lens</span><small>URL INTELLIGENCE</small></span>
      </a>
      <div className="side-label">WORKSPACE</div>
      <button className="side-link active"><ScanSearch size={17}/> URL Analyzer <span className="live-dot"/></button>
      <button className="side-link" onClick={() => document.getElementById('history')?.scrollIntoView({behavior:'smooth'})}><History size={17}/> Scan history</button>
      <div className="side-bottom">
        <div className="side-card"><div className="side-card-icon"><ShieldCheck size={18}/></div><div><strong>Privacy first</strong><p>Pattern checks run in your browser. Scan history is saved to PostgreSQL.</p></div></div>
        <div className="side-foot"><span className="status-dot"/> SYSTEM OPERATIONAL <span>v1.0.0</span></div>
      </div>
    </aside>

    <main className="main">
      <header className="topbar"><div className="breadcrumb">Security tools <span>/</span> <b>URL analyzer</b></div><div className="top-right"><span className="top-status"><span className="status-dot"/> API + PostgreSQL</span><div className="avatar">LL</div></div></header>
      <div className="content">
        <section className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> THREAT AWARENESS TOOL</div><h1>See beyond the <em>link.</em></h1><p>Inspect a URL for suspicious patterns before you trust where it leads.</p></div><div className="heading-icon"><Fingerprint size={28}/><span/></div></section>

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
        </section> : <section className="empty-state"><div className="empty-visual"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="empty-shield"><ShieldCheck size={36}/></div><span className="orbit-dot dot-one"/><span className="orbit-dot dot-two"/></div><h2>Your next link, <em>decoded.</em></h2><p>Run an analysis to reveal the signals hiding in a URL.<br/>No destination website is visited. Scan history is saved to your account-free workspace.</p><div className="empty-points"><span><LockKeyhole size={14}/> Local checks</span><span><Activity size={14}/> Persistent scan history</span><span><BadgeCheck size={14}/> Transparent results</span></div></section>}

        <section className="history-section" id="history"><div className="section-head history-heading"><div><div className="eyebrow">YOUR RECENT ACTIVITY</div><h2>Scan history <span className="history-count">{history.length}</span></h2></div>{history.length>0&&<button className="text-btn" onClick={clearHistory}><Trash2 size={14}/> Clear history</button>}</div>
          {history.length ? <div className="history-table"><div className="history-table-head"><span>DESTINATION</span><span>RISK LEVEL</span><span>INDICATOR SCORE</span><span>TIME</span></div>{shownHistory.map((item,i)=><button className="history-item" key={item.normalized+i} onClick={()=>{setValue(item.input);setResult(item);setError('');setActiveTab('overview');window.scrollTo({top:0,behavior:'smooth'})}}><span className="history-domain"><span className="history-globe"><Globe2 size={15}/></span><span><strong>{item.host}</strong><small>{item.input}</small></span></span><span><i className={`history-dot ${riskTone(item.risk)}`}/><b className={`history-risk ${riskTone(item.risk)}`}>{item.risk}</b></span><span className="history-score">{item.score}<small>/100</small></span><span className="history-time">{new Date(item.scannedAt).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}<ArrowUpRight size={13}/></span></button>)}{history.length>4&&<button className="show-history" onClick={()=>setShowAll(!showAll)}>{showAll?'Show less':'Show all scans'} <ChevronDown size={14}/></button>}</div> : <div className="history-empty"><Clock3 size={17}/><span>Your recent scans will appear here.</span></div>}
        </section>
        <footer className="footer"><span>LINKLENS <b>·</b> BUILT FOR A MORE AWARE WEB</span><span>Heuristic analysis only <i/> Pattern checks run locally</span></footer>
      </div>
    </main>
  </div>
}
export default App