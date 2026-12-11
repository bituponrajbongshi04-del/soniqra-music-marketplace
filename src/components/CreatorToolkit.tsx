import { useEffect, useMemo, useState } from 'react'
import { Activity, Calculator, Check, ClipboardCheck, Copy, FileText, RotateCcw, Timer, WandSparkles } from 'lucide-react'
import './CreatorToolkit.css'
import SampleMatchCheck from './SampleMatchCheck'

type ToolTab = 'tempo' | 'splits' | 'release' | 'metadata' | 'sample'

const checklistItems = [
  'Final master exported and checked',
  'Preview audio prepared',
  '3000 × 3000 cover artwork ready',
  'Title, genre, BPM and musical key checked',
  'License terms and usage limits written clearly',
  'Producer, artist and collaborator credits confirmed',
  'Split agreement discussed and saved with collaborators',
  'Release link and promo assets prepared',
]

const money = (value: number) => '₹' + value.toLocaleString('en-IN', { maximumFractionDigits: 2 })

export default function CreatorToolkit() {
  const [tab, setTab] = useState<ToolTab>('tempo')
  const [tapTimes, setTapTimes] = useState<number[]>([])
  const [bpm, setBpm] = useState('120')
  const [total, setTotal] = useState('10000')
  const [shares, setShares] = useState([50, 50])
  const [names, setNames] = useState(['You', 'Collaborator'])
  const [checked, setChecked] = useState<boolean[]>(() => {
    try { const saved = JSON.parse(localStorage.getItem('soniqra:creator-checklist') || '[]'); return checklistItems.map((_, i) => saved[i] === true) }
    catch { return checklistItems.map(() => false) }
  })
  const [meta, setMeta] = useState({ title: '', artist: '', producer: '', genre: 'Hip-hop', bpm: '140', key: 'C minor', mood: 'Dark / atmospheric', tags: 'type beat, instrumental, original production' })
  const [copyMessage, setCopyMessage] = useState('')

  useEffect(() => { try { localStorage.setItem('soniqra:creator-checklist', JSON.stringify(checked)) } catch { /* Checklist remains available for this session. */ } }, [checked])

  const progress = checked.filter(Boolean).length
  const splitTotal = shares.reduce((sum, value) => sum + (Number.isFinite(value) ? value : 0), 0)
  const validSplit = Math.abs(splitTotal - 100) < 0.001 && shares.every(value => value >= 0 && value <= 100)
  const amount = Math.max(0, Number(total) || 0)
  const metadataText = useMemo(() => [
    meta.title.trim() && 'Title: ' + meta.title.trim(),
    meta.artist.trim() && 'Artist: ' + meta.artist.trim(),
    meta.producer.trim() && 'Produced by: ' + meta.producer.trim(),
    meta.genre && 'Genre: ' + meta.genre,
    meta.bpm && 'BPM: ' + meta.bpm,
    meta.key && 'Key: ' + meta.key,
    meta.mood && 'Mood: ' + meta.mood,
    meta.tags.trim() && 'Tags: ' + meta.tags.trim(),
  ].filter(Boolean).join('\n'), [meta])

  const tap = () => {
    const now = Date.now()
    const next = [...tapTimes.filter(time => now - time < 5000), now].slice(-9)
    setTapTimes(next)
    if (next.length >= 2) {
      const intervals = next.slice(1).map((time, index) => time - next[index]).filter(value => value > 0)
      const average = intervals.reduce((sum, value) => sum + value, 0) / intervals.length
      if (average > 0) setBpm(String(Math.max(30, Math.min(300, Math.round(60000 / average)))))
    }
  }
  const resetTaps = () => { setTapTimes([]); setBpm('120') }
  const updateShare = (index: number, value: number) => setShares(current => current.map((item, i) => i === index ? Math.max(0, Math.min(100, value)) : item))
  const copyText = async (value: string, label: string) => {
    if (!value.trim()) { setCopyMessage('Add some details first.'); return }
    try { await navigator.clipboard.writeText(value); setCopyMessage(label + ' copied.') }
    catch { setCopyMessage('Clipboard is unavailable in this browser. Select and copy the text manually.') }
  }

  return <section className="creator-toolkit page-toolkit">
    <header className="toolkit-heading">
      <div><div className="toolkit-eyebrow"><WandSparkles size={14}/> CREATOR WORKSPACE</div><h1>Creator <em>Toolkit</em></h1><p>Small, practical tools for planning releases and working with collaborators.</p></div>
      <div className="toolkit-progress"><span>Release checklist</span><strong>{progress}/{checklistItems.length}</strong><div><i style={{ width: (progress / checklistItems.length * 100) + '%' }}/></div></div>
    </header>

    <nav className="toolkit-tabs" aria-label="Creator tools">
      <button className={tab === 'tempo' ? 'active' : ''} onClick={() => setTab('tempo')}><Timer size={16}/> Tap tempo</button>
      <button className={tab === 'splits' ? 'active' : ''} onClick={() => setTab('splits')}><Calculator size={16}/> Split calculator</button>
      <button className={tab === 'release' ? 'active' : ''} onClick={() => setTab('release')}><ClipboardCheck size={16}/> Release checklist</button>
      <button className={tab === 'metadata' ? 'active' : ''} onClick={() => setTab('metadata')}><FileText size={16}/> Metadata builder</button>
      <button className={tab === 'sample' ? 'active' : ''} onClick={() => setTab('sample')}><Activity size={16}/> Sample self-check</button>
    </nav>

    {tab === 'tempo' && <div className="toolkit-card tempo-tool">
      <div className="toolkit-card-title"><div><span className="toolkit-kicker">RHYTHM UTILITY</span><h2>Tap tempo</h2><p>Tap along to a beat to estimate its BPM. This does not analyse an audio file.</p></div><Activity size={22}/></div>
      <div className="tempo-readout"><strong>{bpm}</strong><span>BPM</span></div>
      <button className="tempo-tap" onClick={tap}>TAP TO THE BEAT</button>
      <div className="tempo-footer"><span>{tapTimes.length ? tapTimes.length + ' taps · keep a steady rhythm' : 'Tap at least twice to calculate tempo'}</span><button onClick={resetTaps}><RotateCcw size={14}/> Reset</button></div>
      <label className="toolkit-field tempo-manual">Manual BPM<input type="number" min="30" max="300" value={bpm} onChange={event => setBpm(event.target.value)} /></label>
    </div>}

    {tab === 'splits' && <div className="toolkit-card">
      <div className="toolkit-card-title"><div><span className="toolkit-kicker">COLLABORATION MATH</span><h2>Revenue split calculator</h2><p>Estimate how a hypothetical amount would be divided between collaborators.</p></div><Calculator size={22}/></div>
      <label className="toolkit-field">Example amount (INR)<input type="number" min="0" value={total} onChange={event => setTotal(event.target.value)} /></label>
      <div className="split-people">{names.map((name, index) => <div className="split-person" key={index}><label className="toolkit-field">Participant {index + 1}<input value={name} onChange={event => setNames(current => current.map((item, i) => i === index ? event.target.value : item))}/></label><label className="toolkit-field">Share (%)<input type="number" min="0" max="100" value={shares[index]} onChange={event => updateShare(index, Number(event.target.value))}/></label><strong>{money(amount * shares[index] / 100)}</strong></div>)}</div>
      <div className={validSplit ? 'split-total valid' : 'split-total invalid'}><span>Total share</span><strong>{Number(splitTotal.toFixed(2))}%</strong><small>{validSplit ? 'Shares add up to 100%.' : 'Adjust the percentages so the total equals exactly 100%.'}</small></div>
      <p className="toolkit-disclaimer">Planning estimate only. This does not create a legal agreement, confirm ownership, deduct platform fees or represent a verified sale.</p>
    </div>}

    {tab === 'release' && <div className="toolkit-card">
      <div className="toolkit-card-title"><div><span className="toolkit-kicker">BEFORE YOU PUBLISH</span><h2>Release readiness</h2><p>Tick off the essentials before submitting your next beat or song.</p></div><ClipboardCheck size={22}/></div>
      <div className="release-progress"><div><span>{Math.round(progress / checklistItems.length * 100)}% complete</span><strong>{progress} of {checklistItems.length}</strong></div><i><b style={{ width: (progress / checklistItems.length * 100) + '%' }}/></i></div>
      <div className="release-checks">{checklistItems.map((item, index) => <label key={item} className={checked[index] ? 'done' : ''}><input type="checkbox" checked={checked[index]} onChange={event => setChecked(current => current.map((value, i) => i === index ? event.target.checked : value))}/><span>{item}</span>{checked[index] && <Check size={16}/>}</label>)}</div>
      <button className="toolkit-secondary" onClick={() => setChecked(checklistItems.map(() => false))}><RotateCcw size={14}/> Reset checklist</button>
    </div>}

    {tab === 'metadata' && <div className="toolkit-card">
      <div className="toolkit-card-title"><div><span className="toolkit-kicker">RELEASE DETAILS</span><h2>Metadata builder</h2><p>Prepare a clean information sheet for your upload and promo workflow.</p></div><FileText size={22}/></div>
      <div className="metadata-grid">
        <label className="toolkit-field">Release title<input value={meta.title} onChange={event => setMeta(current => ({...current,title:event.target.value}))} placeholder="e.g. Midnight Drive"/></label>
        <label className="toolkit-field">Artist name<input value={meta.artist} onChange={event => setMeta(current => ({...current,artist:event.target.value}))} placeholder="Artist name"/></label>
        <label className="toolkit-field">Producer<input value={meta.producer} onChange={event => setMeta(current => ({...current,producer:event.target.value}))} placeholder="Producer name"/></label>
        <label className="toolkit-field">Genre<input value={meta.genre} onChange={event => setMeta(current => ({...current,genre:event.target.value}))} placeholder="Genre"/></label>
        <label className="toolkit-field">BPM<input type="number" min="30" max="300" value={meta.bpm} onChange={event => setMeta(current => ({...current,bpm:event.target.value}))}/></label>
        <label className="toolkit-field">Musical key<input value={meta.key} onChange={event => setMeta(current => ({...current,key:event.target.value}))} placeholder="e.g. F# minor"/></label>
        <label className="toolkit-field">Mood<input value={meta.mood} onChange={event => setMeta(current => ({...current,mood:event.target.value}))} placeholder="Mood / vibe"/></label>
        <label className="toolkit-field metadata-wide">Tags<input value={meta.tags} onChange={event => setMeta(current => ({...current,tags:event.target.value}))} placeholder="Comma-separated tags"/></label>
      </div>
      <div className="metadata-output"><pre>{metadataText || 'Your release metadata will appear here…'}</pre><button className="toolkit-primary" onClick={() => void copyText(metadataText, 'Metadata')}><Copy size={15}/> Copy metadata</button></div>
    </div>}

    {tab === 'sample' && <SampleMatchCheck />}

    {copyMessage && <p className="toolkit-feedback" role="status">{copyMessage}</p>}
    <p className="toolkit-footnote">These tools run in your browser. Checklist progress is saved on this device. No financial, ownership or audio-analysis result is treated as official.</p>
  </section>
}
