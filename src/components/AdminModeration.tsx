import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, LoaderCircle, Music2, RefreshCw, ShieldCheck, XCircle, Image as ImageIcon } from 'lucide-react'
import { supabase } from '../lib/supabase'
import CopyrightReviewQueue from './CopyrightReviewQueue'
import SampleReferenceAdmin from './SampleReferenceAdmin'
import AdminIntegrityAudit from './AdminIntegrityAudit'

type ReviewFinding = { id:string; track_id:string; finding_type:string; severity:string; confidence:number|null; matched_track_id:string|null; evidence:Record<string,unknown>; review_status:'open'|'confirmed'|'dismissed'|'resolved'; created_at:string }
type ReviewScreening = {
  track_id: string
  status: 'pending' | 'clear' | 'flagged' | 'error' | 'legacy_unscanned'
  ai_score: number | null
  detected_model: string | null
  updated_at: string
  result?: {
    models?: {
      orphea?: { ai_probability?: number | null; verdict?: string; model?: string }
      fakeprint?: { ai_probability?: number | null; duration_seconds?: number; model?: string; available?: boolean; reason?: string }
    }
  }
}
type ReviewTrack = {
  id: string
  title: string
  description: string | null
  genre: string | null
  bpm: number | null
  musical_key: string | null
  release_type?: 'beat' | 'song'
  cover_path: string | null
  created_at: string
  profiles: { display_name?: string; username?: string } | null
}

export default function AdminModeration({ userId }: { userId: string }) {
  const [role, setRole] = useState<string | null>(null)
  const [view, setView] = useState<'queue'|'references'|'audit'>('queue')
  const [tracks, setTracks] = useState<ReviewTrack[]>([])
  const [screenings, setScreenings] = useState<Record<string, ReviewScreening>>({})
  const [integrityFindings, setIntegrityFindings] = useState<Record<string, ReviewFinding[]>>({})
  const [matchedTitles, setMatchedTitles] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [rejectingTrack, setRejectingTrack] = useState<ReviewTrack | null>(null)
  const [rejectionReason, setRejectionReason] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    if (!supabase) { setLoading(false); return }
    setLoading(true); setError('')
    try {
    const { data: profile, error: profileError } = await supabase
      .from('profiles').select('role').eq('id', userId).maybeSingle()
    if (profileError) { setError(profileError.message); setLoading(false); return }
    const currentRole = (profile as { role?: string } | null)?.role ?? null
    setRole(currentRole)
    if (currentRole !== 'admin' && currentRole !== 'moderator') {
      setTracks([]); setLoading(false); return
    }
    const { data, error: queryError } = await supabase
      .from('tracks')
      .select('id,title,description,genre,bpm,musical_key,release_type,cover_path,created_at,profiles(display_name,username)')
      .eq('status', 'under_review')
      .order('created_at', { ascending: true })
      .limit(100)
    if (queryError) { setError(queryError.message); setTracks([]); setScreenings({}); setIntegrityFindings({}); setLoading(false); return }
    const rows = (data ?? []) as ReviewTrack[]
    setTracks(rows)
    if (rows.length) {
      const { data: screeningRows, error: screeningError } = await supabase
        .from('track_ai_screenings')
        .select('track_id,status,ai_score,detected_model,updated_at,result')
        .in('track_id', rows.map(track => track.id))
      if (screeningError) {
        setScreenings({})
        setError('Release queue loaded, but AI screening details could not be loaded: ' + screeningError.message)
      } else {
        const map: Record<string, ReviewScreening> = {}
        for (const screening of (screeningRows ?? []) as ReviewScreening[]) map[screening.track_id] = screening
        setScreenings(map)
      }
    } else setScreenings({})
    if (rows.length) {
      const { data: findingRows, error: findingError } = await supabase
        .from('track_integrity_findings')
        .select('id,track_id,finding_type,severity,confidence,matched_track_id,evidence,review_status,created_at')
        .in('track_id', rows.map(track => track.id))
        .order('created_at', { ascending: false })
      if (findingError) {
        setIntegrityFindings({})
        setError('Release queue loaded, but audio-integrity findings could not be loaded: ' + findingError.message)
      } else {
        const findingMap: Record<string, ReviewFinding[]> = {}
        const matches = (findingRows ?? []) as ReviewFinding[]
        for (const finding of matches) findingMap[finding.track_id] = [...(findingMap[finding.track_id] || []), finding]
        setIntegrityFindings(findingMap)
        const matchedIds = Array.from(new Set(matches.map(finding => finding.matched_track_id).filter((id): id is string => !!id)))
        if (matchedIds.length) {
          const { data: matchedRows } = await supabase.from('tracks').select('id,title').in('id', matchedIds)
          const titleMap: Record<string,string> = {}
          for (const matched of (matchedRows ?? []) as Array<{id:string;title:string}>) titleMap[matched.id] = matched.title
          setMatchedTitles(titleMap)
        } else setMatchedTitles({})
      }
    } else { setIntegrityFindings({}); setMatchedTitles({}) }
    setLoading(false)
    } catch (cause) {
      setTracks([]); setScreenings({}); setIntegrityFindings({})
      setError(cause instanceof Error ? cause.message : 'Network error while loading moderation.')
      setLoading(false)
    }
  }, [userId])

  useEffect(() => { void load() }, [load])

  const submitDecision = async (track: ReviewTrack, status: 'published' | 'rejected', reason: string | null) => {
    if (!supabase) return
    setBusyId(track.id); setError(''); setNotice('')
    try {
      const { error: decisionError } = await supabase.rpc('moderate_track', {
        p_track_id: track.id,
        p_decision: status,
        p_reason: reason,
      })
      if (decisionError) { setError(decisionError.message); return false }
      setNotice(status === 'published' ? 'Release approved and published.' : 'Release rejected. Your feedback is now visible in the creator studio.')
      setTracks(current => current.filter(item => item.id !== track.id))
      setRejectingTrack(null)
      setRejectionReason('')
      return true
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Network error while saving the moderation decision.')
      return false
    } finally { setBusyId(null) }
  }

  const reviewFinding = async (finding: ReviewFinding, status: 'confirmed' | 'dismissed') => {
    if (!supabase) return
    setBusyId(finding.track_id); setError(''); setNotice('')
    const { error: updateError } = await supabase.from('track_integrity_findings').update({
      review_status: status, reviewed_by: userId, reviewed_at: new Date().toISOString(),
      review_note: status === 'confirmed' ? 'Moderator confirmed this integrity concern for manual assessment.' : 'Moderator dismissed this automated match after review.',
    }).eq('id', finding.id)
    if (updateError) setError(updateError.message)
    else {
      setIntegrityFindings(current => ({...current,[finding.track_id]:(current[finding.track_id]||[]).map(item=>item.id===finding.id?{...item,review_status:status}:item)}))
      setNotice(status === 'confirmed' ? 'Integrity concern marked for follow-up.' : 'Automated match dismissed.')
    }
    setBusyId(null)
  }

  const decide = async (track: ReviewTrack, status: 'published' | 'rejected') => {
    if (status === 'rejected') {
      setError('')
      setRejectionReason('')
      setRejectingTrack(track)
      return
    }
    if (!window.confirm('Approve and publish this release?')) return
    await submitDecision(track, status, null)
  }

  const submitRejection = async () => {
    const reason = rejectionReason.trim()
    if (reason.length < 10 || reason.length > 1000) {
      setError('Please write a clear reason between 10 and 1000 characters.')
      return
    }
    if (rejectingTrack) await submitDecision(rejectingTrack, 'rejected', reason)
  }

  if (loading) return <section className="moderation-page"><div className="creator-loading"><LoaderCircle className="spin" size={20} /> Checking moderation access…</div></section>
  if (role !== 'admin' && role !== 'moderator') return <section className="moderation-page"><div className="moderation-denied"><ShieldCheck size={28} /><h1>Moderation is restricted.</h1><p>This workspace is available only to authorized SONIQRA moderators and administrators. Your account has not been granted that role.</p></div></section>

  if (view === 'references' && role === 'admin') return <section className="moderation-page">
    <div className="moderation-heading"><div><div className="eyebrow"><ShieldCheck size={13} /> TRUST & SAFETY</div><h1>Sample reference <em>index.</em></h1><p>Index rights-cleared reference samples for automatic catalogue checks.</p></div><button className="outline-small" onClick={() => setView('queue')}>Back to review queue</button></div>
    <div className="moderation-tabs"><button type="button" onClick={() => setView('queue')}>Review queue</button><button type="button" className="active">Sample reference index</button><button type="button" onClick={() => setView('audit')}>Catalogue audit</button></div>
    <SampleReferenceAdmin userId={userId}/>
  </section>

  if (view === 'audit' && role === 'admin') return <section className="moderation-page">
    <div className="moderation-heading"><div><div className="eyebrow"><ShieldCheck size={13} /> TRUST & SAFETY</div><h1>Catalogue <em>audit.</em></h1><p>Backfill integrity signatures and re-check existing releases.</p></div><button className="outline-small" onClick={() => setView('queue')}>Back to review queue</button></div>
    <div className="moderation-tabs"><button type="button" onClick={() => setView('queue')}>Review queue</button><button type="button" onClick={() => setView('references')}>Sample reference index</button><button type="button" className="active">Catalogue audit</button></div>
    <AdminIntegrityAudit/>
  </section>

  return <section className="moderation-page">
    <div className="moderation-heading"><div><div className="eyebrow"><ShieldCheck size={13} /> TRUST & SAFETY</div><h1>Release <em>moderation.</em></h1><p>Review creator submissions before they become visible in the public marketplace.</p></div><button className="outline-small" onClick={() => void load()}><RefreshCw size={13} /> Refresh queue</button></div>
    {role === 'admin' && <div className="moderation-tabs"><button type="button" className="active">Review queue</button><button type="button" onClick={() => setView('references')}>Sample reference index</button><button type="button" onClick={() => setView('audit')}>Catalogue audit</button></div>}
    <div className="moderator-welcome"><div><strong>Moderator workspace</strong><span>Review releases, inspect original artwork, and give creators clear, actionable feedback.</span></div><span className="moderator-role-chip">{role === 'admin' ? 'ADMIN ACCESS' : 'MODERATOR ACCESS'}</span></div>
    <div className="moderation-summary"><strong>{tracks.length}</strong><span>SUBMISSIONS WAITING FOR REVIEW</span><small>Only approved releases are published to the marketplace.</small></div>
    <div className="moderator-workload"><div><span>QUEUE SIZE</span><strong>{tracks.length}</strong><small>Releases awaiting a decision</small></div><div><span>REVIEW STANDARD</span><strong>Human-led</strong><small>AI results are advisory, never proof</small></div><div><span>ARTWORK CHECK</span><strong>3000 × 3000</strong><small>Inspect the original, not only thumbnail</small></div></div>
    <div className="moderator-checklist"><strong>Review checklist</strong><span>01 · Check title, genre, BPM and description</span><span>02 · Inspect full-resolution artwork and usage rights</span><span>03 · Treat AI screening as an experimental signal only</span><span>04 · Approve or give the creator a specific correction reason</span></div>
    {notice && <div className="creator-notice"><CheckCircle2 size={16} />{notice}</div>}
    {error && <div className="auth-message auth-error creator-error" role="alert">{error}</div>}
    {tracks.length ? <div className="moderation-list">{tracks.map(track => <article className="moderation-card" key={track.id}>
      <div className="moderation-card-icon">{track.cover_path ? <img className="moderation-cover" src={track.cover_path} alt="" /> : <Music2 size={20} />}</div>
      <div className="moderation-card-main">
        <div className="moderation-card-top"><strong>{track.title}</strong><span>{new Date(track.created_at).toLocaleDateString()}</span></div>
        <p>{track.description || 'No description supplied.'}</p>
        <div className="moderation-meta"><span>{track.profiles?.display_name || track.profiles?.username || 'Independent creator'}</span><span>{track.release_type === 'song' ? 'Song release' : 'Beat / instrumental'}</span><span>{track.genre || 'Other'}</span>{track.bpm ? <span>{track.bpm} BPM</span> : null}{track.musical_key ? <span>Key: {track.musical_key}</span> : null}</div>
        {(integrityFindings[track.id] || []).length > 0 && <div className="moderation-integrity-panel">
          <strong>Audio integrity signals</strong>
          {(integrityFindings[track.id] || []).map(finding => <div className="moderation-integrity-finding" key={finding.id}>
            <div><b>{finding.finding_type === 'exact_duplicate' ? 'Exact file duplicate' : finding.finding_type.replace(/_/g,' ')}</b><span className={'integrity-review-state state-' + finding.review_status}>{finding.review_status.toUpperCase()}</span></div>
            <p>{finding.finding_type === 'exact_duplicate'
              ? 'The uploaded original has the same SHA-256 file fingerprint as another release in SONIQRA.'
              : finding.finding_type === 'near_duplicate'
                ? 'A matching 2.56-second spectral sequence was found in another catalogue release. This can indicate a re-encoded copy or shared audio passage, but it is not proof of copying.'
                : finding.finding_type === 'sample_overlap'
                  ? 'Possible match in the curated sample reference index: ' + String(finding.evidence.reference_title || 'licensed reference') + ' · rights holder: ' + String(finding.evidence.rights_holder || 'not recorded') + '. Verify the license and context before making a decision.'
                  : 'An automated audio-integrity signal requires manual inspection.'}</p>
            {typeof finding.confidence === 'number' && <small>Match similarity: {(finding.confidence * 100).toFixed(1)}% · advisory evidence</small>}
            {finding.finding_type === 'sample_overlap' && typeof finding.evidence.source_note === 'string' && <small>Reference source / permission note: {String(finding.evidence.source_note)}</small>}
            {finding.matched_track_id && <small>Matched catalogue release: {matchedTitles[finding.matched_track_id] || finding.matched_track_id.slice(0,8)}</small>}
            {finding.review_status === 'open' && <div className="integrity-review-actions">
              <button type="button" disabled={busyId===track.id} onClick={()=>void reviewFinding(finding,'confirmed')}>Confirm concern</button>
              <button type="button" disabled={busyId===track.id} onClick={()=>void reviewFinding(finding,'dismissed')}>Dismiss match</button>
            </div>}
          </div>)}
          <small>Exact-file and spectral matches are similarity signals, not legal proof. Curated sample references are only as complete as the references administrators have permission to index; verify source rights before any decision.</small>
        </div>}
        <div className="moderation-ai-panel"><strong>Preliminary AI screening</strong>{screenings[track.id] ? <><span className={'moderation-ai-status moderation-ai-' + screenings[track.id].status}>{screenings[track.id].status === 'clear' ? 'No AI flag detected' : screenings[track.id].status === 'flagged' ? 'Possible AI signal detected' : screenings[track.id].status === 'pending' ? 'Scan processing' : screenings[track.id].status === 'error' ? 'Scan failed · retry needed' : 'Legacy release · not scanned'}</span>{screenings[track.id].ai_score !== null && <small>Experimental detector estimate: {(screenings[track.id].ai_score! * 100).toFixed(1)}% · not proof</small>}{screenings[track.id].detected_model && <small>Model set: {screenings[track.id].detected_model}</small>}
          {typeof screenings[track.id].result?.models?.orphea?.ai_probability === 'number' && <small>Orphea AI-origin probability: {(screenings[track.id].result!.models!.orphea!.ai_probability! * 100).toFixed(1)}%</small>}
          {typeof screenings[track.id].result?.models?.fakeprint?.ai_probability === 'number' && <small>Fakeprint AI-origin probability: {(screenings[track.id].result!.models!.fakeprint!.ai_probability! * 100).toFixed(1)}% · first {screenings[track.id].result!.models!.fakeprint!.duration_seconds || 30}s</small>}
          {screenings[track.id].result?.models?.fakeprint?.available === false && <small>Fakeprint second opinion unavailable: {String(screenings[track.id].result?.models?.fakeprint?.reason || 'model could not run')}</small>}
          </> : <span className="moderation-ai-status moderation-ai-legacy_unscanned">No screening result available</span>}<small>Orphea and fakeprint are open-source advisory models with limited generator coverage. AI probability is not proof of authorship. Check provenance and ask for project/source files.</small></div>
        <button type="button" className="moderation-details-toggle" onClick={() => setExpandedId(current => current === track.id ? null : track.id)}>{expandedId === track.id ? 'Hide submission details' : 'Review submission details'}</button>
        {expandedId === track.id && <div className="moderation-detail-panel"><div><span>RELEASE TYPE</span><strong>{track.release_type === 'song' ? 'Song / vocal release' : 'Beat / instrumental'}</strong></div><div><span>GENRE</span><strong>{track.genre || 'Not specified'}</strong></div><div><span>TEMPO</span><strong>{track.bpm ? track.bpm + ' BPM' : 'Not specified'}</strong></div><div><span>MUSICAL KEY</span><strong>{track.musical_key || 'Not specified'}</strong></div><div><span>SUBMITTED</span><strong>{new Date(track.created_at).toLocaleString()}</strong></div>{track.cover_path ? <div className="moderation-artwork-review"><span>FULL-RESOLUTION ARTWORK PREVIEW</span><a href={track.cover_path} target="_blank" rel="noopener noreferrer" aria-label={'Open full artwork for ' + track.title}><img src={track.cover_path} alt={track.title + ' cover artwork full preview'} /></a><a href={track.cover_path} target="_blank" rel="noopener noreferrer"><ImageIcon size={13} /> Open original artwork</a></div> : <span className="moderation-no-art">No cover artwork attached</span>}</div>}
      </div>
      <div className="moderation-actions"><button className="review-accept" disabled={busyId === track.id} onClick={() => void decide(track, 'published')}>{busyId === track.id ? <LoaderCircle className="spin" size={14} /> : <CheckCircle2 size={14} />} Approve</button><button className="review-decline" disabled={busyId === track.id} onClick={() => void decide(track, 'rejected')}><XCircle size={14} /> Reject</button></div>
    </article>)}</div> : <div className="creator-empty"><ShieldCheck size={25} /><strong>The review queue is clear.</strong><span>New creator submissions will appear here.</span></div>}
    {rejectingTrack && <div className="moderation-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !busyId) { setRejectingTrack(null); setRejectionReason('') } }}>
      <section className="moderation-reject-modal" role="dialog" aria-modal="true" aria-labelledby="moderation-reject-title">
        <div className="moderation-reject-icon"><XCircle size={20} /></div>
        <h2 id="moderation-reject-title">Request changes</h2>
        <p className="moderation-reject-track">You’re reviewing <strong>{rejectingTrack.title}</strong>. Give the creator specific, helpful instructions so they can correct and resubmit the release.</p>
        <label htmlFor="moderation-rejection-reason">Reason for rejection</label>
        <textarea id="moderation-rejection-reason" value={rejectionReason} onChange={event => setRejectionReason(event.target.value.slice(0, 1000))} placeholder="Example: Please upload artwork you own or have permission to use, and update the description…" rows={5} autoFocus />
        <div className="moderation-reject-hint"><span>Minimum 10 characters. Be clear and constructive.</span><span>{rejectionReason.trim().length}/1000</span></div>
        <div className="moderation-reject-actions">
          <button type="button" className="outline-small" disabled={!!busyId} onClick={() => { setRejectingTrack(null); setRejectionReason('') }}>Cancel</button>
          <button type="button" className="review-decline" disabled={!!busyId || rejectionReason.trim().length < 10} onClick={() => void submitRejection()}>{busyId === rejectingTrack.id ? <LoaderCircle className="spin" size={14} /> : <XCircle size={14} />} Confirm rejection</button>
        </div>
      </section>
    </div>}
    <CopyrightReviewQueue userId={userId} />
  </section>
}
