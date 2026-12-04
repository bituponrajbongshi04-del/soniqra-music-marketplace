import { useState, type FormEvent } from 'react'
import { AlertTriangle, LoaderCircle, X } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Props = { trackId: string; trackTitle: string; userId: string; onClose: () => void }

export default function CopyrightReportModal({ trackId, trackTitle, userId, onClose }: Props) {
  const [rightsHolder, setRightsHolder] = useState('')
  const [email, setEmail] = useState('')
  const [claimType, setClaimType] = useState('unauthorized_upload')
  const [description, setDescription] = useState('')
  const [evidenceUrl, setEvidenceUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase) return
    if (description.trim().length < 30) { setError('Please explain the issue in at least 30 characters.'); return }
    if (evidenceUrl.trim() && !/^https:\/\//i.test(evidenceUrl.trim())) { setError('Evidence link must start with https://'); return }
    setBusy(true); setError('')
    const { error: insertError } = await supabase.from('copyright_reports').insert({
      reporter_id: userId, track_id: trackId, rights_holder_name: rightsHolder.trim(),
      contact_email: email.trim() || null, claim_type: claimType,
      description: description.trim(), evidence_url: evidenceUrl.trim() || null,
    })
    setBusy(false)
    if (insertError) { setError(insertError.message); return }
    setSuccess(true)
  }

  return <div className="modal-backdrop copyright-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="upload-modal copyright-modal" role="dialog" aria-modal="true" aria-labelledby="copyright-title">
      <button className="modal-close" onClick={onClose} aria-label="Close report"><X size={18}/></button>
      <div className="modal-icon"><AlertTriangle size={20}/></div>
      {success ? <>
        <h2 id="copyright-title">Report received.</h2>
        <p>Your report for <strong>{trackTitle}</strong> has been securely submitted to the SONIQRA trust and safety queue. A moderator will review it.</p>
        <button className="primary-btn full-btn" onClick={onClose}>Close</button>
      </> : <>
        <h2 id="copyright-title">Report a rights issue.</h2>
        <p>Use this form only for genuine copyright, licensing or impersonation concerns about <strong>{trackTitle}</strong>.</p>
        {error && <div className="auth-message auth-error" role="alert">{error}</div>}
        <form className="auth-form copyright-form" onSubmit={submit}>
          <label>Rights holder / claimant<input value={rightsHolder} onChange={event => setRightsHolder(event.target.value)} minLength={2} maxLength={160} required placeholder="Your legal name or organization"/></label>
          <label>Contact email (optional)<input type="email" value={email} onChange={event => setEmail(event.target.value)} maxLength={254} placeholder="you@example.com"/></label>
          <label>Type of concern<select value={claimType} onChange={event => setClaimType(event.target.value)}><option value="unauthorized_upload">Unauthorized upload</option><option value="sample_or_interpolation">Uncleared sample / interpolation</option><option value="license_violation">License violation</option><option value="impersonation">Impersonation</option><option value="other">Other rights issue</option></select></label>
          <label>Explain the issue<textarea value={description} onChange={event => setDescription(event.target.value)} minLength={30} maxLength={4000} rows={4} required placeholder="Describe the work you own or represent and why this release infringes your rights…"/></label>
          <label>Evidence link (optional)<input type="url" value={evidenceUrl} onChange={event => setEvidenceUrl(event.target.value)} placeholder="https://…"/></label>
          <button className="primary-btn full-btn" disabled={busy}>{busy ? <LoaderCircle className="spin" size={15}/> : <AlertTriangle size={15}/>} Submit report</button>
        </form>
        <small className="copyright-disclaimer">False or abusive reports may lead to account restrictions. Your report is visible only to you and authorized moderators.</small>
      </>}
    </section>
  </div>
}
