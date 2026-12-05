import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, LoaderCircle, RefreshCw } from 'lucide-react'
import ThemedSelect from './ThemedSelect'
import { supabase } from '../lib/supabase'

type AuditEvent = { id:number; summary:string; created_at:string; actor_id:string|null }
type Report = {
  id: string; track_id: string; reporter_id: string; rights_holder_name: string; contact_email: string | null
  claim_type: string; description: string; evidence_url: string | null; status: string
  created_at: string; review_notes: string | null; tracks?: { title?: string } | Array<{ title?: string }> | null
}

export default function CopyrightReviewQueue({ userId }: { userId: string }) {
  const [reports, setReports] = useState<Report[]>([])
  const [history, setHistory] = useState<Record<string, AuditEvent[]>>({})
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [status, setStatus] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [filter, setFilter] = useState('all')
  const [search, setSearch] = useState('')

  const load = useCallback(async () => {
    if (!supabase) { setLoading(false); return }
    setLoading(true); setError('')
    try {
    const { data, error: queryError } = await supabase.from('copyright_reports')
      .select('id,track_id,reporter_id,rights_holder_name,contact_email,claim_type,description,evidence_url,status,created_at,review_notes,tracks(title)')
      .order('created_at', { ascending: false }).limit(100)
    if (queryError) { setReports([]); setHistory({}); setError(queryError.message) }
    else {
      const rows = (data ?? []) as Report[]
      setReports(rows)
      const ids = rows.map(row => row.id)
      if (ids.length) {
        const { data: auditRows, error: auditError } = await supabase.from('platform_audit_events')
          .select('id,entity_id,summary,created_at,actor_id')
          .eq('entity_type', 'copyright_report').in('entity_id', ids)
          .order('created_at', { ascending: false }).limit(300)
        if (auditError) setError('Copyright reports loaded, but case history could not be loaded: ' + auditError.message)
        const grouped: Record<string, AuditEvent[]> = {}
        ;((auditRows ?? []) as (AuditEvent & { entity_id: string })[]).forEach(event => {
          grouped[event.entity_id] = [...(grouped[event.entity_id] ?? []), event]
        })
        setHistory(grouped)
      } else setHistory({})
      setNotes(Object.fromEntries(rows.map(row => [row.id, row.review_notes ?? ''])))
      setStatus(Object.fromEntries(rows.map(row => [row.id, row.status])))
    }
    setLoading(false)
    } catch (cause) {
      setReports([]); setHistory({})
      setError(cause instanceof Error ? cause.message : 'Network error while loading copyright reports.')
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  const decide = async (report: Report) => {
    if (!supabase) return
    setBusyId(report.id); setError(''); setNotice('')
    const nextStatus = status[report.id] || report.status
    const nextNotes = (notes[report.id] ?? '').trim()
    if (['resolved', 'rejected'].includes(nextStatus) && nextNotes.length < 10) { setBusyId(null); setError('Add at least 10 characters of internal notes before resolving or rejecting a case.'); return }
    try {
      const { error: updateError } = await supabase.from('copyright_reports').update({
        status: nextStatus, review_notes: nextNotes || null,
        reviewed_by: userId, reviewed_at: new Date().toISOString(),
      }).eq('id', report.id)
      if (updateError) { setError(updateError.message); return }
      setNotice('Copyright report updated.')
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Network error while saving the copyright case.')
    } finally { setBusyId(null) }
  }

  return <section className="copyright-queue">
    <div className="copyright-queue-heading"><div><div className="eyebrow muted-eyebrow">TRUST & SAFETY</div><h2><AlertTriangle size={18}/> Copyright reports</h2><p>Review rights claims privately. A report does not automatically remove a release.</p></div><button className="outline-small" onClick={() => void load()}><RefreshCw size={13}/> Refresh</button></div>
    {notice && <div className="creator-notice"><CheckCircle2 size={15}/>{notice}</div>}
    {error && <div className="auth-message auth-error creator-error" role="alert">{error}</div>}
    <div className="copyright-queue-filters"><label>Search cases<input value={search} onChange={event => setSearch(event.target.value)} placeholder="Track, rights holder or claim type" /></label><label>Case status<ThemedSelect value={filter} onChange={setFilter} options={[{value:'all',label:'All cases'},{value:'pending',label:'Pending'},{value:'reviewing',label:'Reviewing'},{value:'resolved',label:'Resolved'},{value:'rejected',label:'Rejected'}]} /></label><span>{reports.length} cases loaded</span></div>
    {loading ? <div className="creator-loading"><LoaderCircle className="spin" size={18}/> Loading reports…</div> : reports.length ? <div className="copyright-report-list">{reports.filter(report => (filter === 'all' || (status[report.id] || report.status) === filter) && [report.rights_holder_name, report.claim_type, report.description, Array.isArray(report.tracks) ? report.tracks[0]?.title : report.tracks?.title].some(value => (value || '').toLowerCase().includes(search.trim().toLowerCase()))).map(report => {
      const track = Array.isArray(report.tracks) ? report.tracks[0] : report.tracks
      return <article className="copyright-report-card" key={report.id}>
        <div className="copyright-report-top"><strong>{track?.title || 'Release'} · {report.claim_type.replace(/_/g,' ')}</strong><span>{new Date(report.created_at).toLocaleDateString()}</span></div>
        <p><b>Claimant:</b> {report.rights_holder_name}{report.contact_email ? ` · ${report.contact_email}` : ''}</p>
        <p>{report.description}</p>
        {report.evidence_url && <a href={report.evidence_url} target="_blank" rel="noreferrer">Open evidence link</a>}
        {report.reporter_id === userId && <div className="copyright-self-review-note">You submitted this report. Another authorized staff member must review it, so editing is disabled for your own case.</div>}
        <div className="copyright-case-history"><strong>Case activity</strong>
          {(history[report.id] ?? []).length ? (history[report.id] ?? []).map(event => <div className="copyright-history-event" key={event.id}><span className="copyright-history-dot"/><div><span>{event.summary}</span><small>{new Date(event.created_at).toLocaleString()}</small></div></div>) : <small>No activity history recorded yet.</small>}
        </div>
        <label>Review status<ThemedSelect disabled={report.reporter_id === userId} value={status[report.id] || report.status} onChange={value => setStatus(current => ({...current,[report.id]:value}))} options={[{value:"pending",label:"Pending"},{value:"reviewing",label:"Reviewing"},{value:"resolved",label:"Resolved"},{value:"rejected",label:"Rejected"}]}/></label>
        <label>Internal review notes<textarea disabled={report.reporter_id === userId} rows={2} maxLength={2000} value={notes[report.id] || ''} onChange={event => setNotes(current => ({...current,[report.id]:event.target.value}))} placeholder="Record the review decision and supporting reason…"/></label>
        <button className="primary-btn" disabled={report.reporter_id === userId || busyId === report.id} onClick={() => void decide(report)}>{busyId === report.id ? <LoaderCircle className="spin" size={14}/> : <CheckCircle2 size={14}/>} Save review</button>
      </article>
    })}</div> : <div className="creator-empty"><CheckCircle2 size={24}/><strong>{search || filter !== 'all' ? 'No matching copyright cases.' : 'No copyright reports.'}</strong><span>{search || filter !== 'all' ? 'Try a different search or status filter.' : 'New reports will appear here for authorized review.'}</span></div>}
  </section>
}
