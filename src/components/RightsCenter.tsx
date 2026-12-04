import { useEffect, useState } from 'react'
import { BadgeCheck, FileText, LoaderCircle, Music2, ShieldCheck } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Track = { id: string; title: string; genre: string | null; status: string; created_at: string }
type Agreement = {
  id: string; project_id: string; terms: string; split_proposal: { owner_percent?: number; collaborator_percent?: number } | null
  all_parties_approved: boolean; created_at: string
  collab_projects: { title?: string; owner_id?: string } | null
  collab_agreement_approvals: Array<{ user_id: string; approved_at: string }>
}

export default function RightsCenter({ userId, onSignIn }: { userId: string | null; onSignIn: () => void }) {
  const [tracks, setTracks] = useState<Track[]>([])
  const [agreements, setAgreements] = useState<Agreement[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!supabase || !userId) { setLoading(false); return }
    let alive = true
    const load = async () => {
      setLoading(true); setError('')
      const [trackResult, agreementResult] = await Promise.all([
        supabase.from('tracks').select('id,title,genre,status,created_at').eq('creator_id', userId).order('created_at', { ascending: false }).limit(100),
        supabase.from('collab_agreements')
          .select('id,project_id,terms,split_proposal,all_parties_approved,created_at,collab_projects!collab_agreements_project_id_fkey(title,owner_id),collab_agreement_approvals(user_id,approved_at)')
          .order('created_at', { ascending: false }).limit(100),
      ])
      if (!alive) return
      if (trackResult.error || agreementResult.error) setError(trackResult.error?.message || agreementResult.error?.message || 'Rights records could not be loaded.')
      else {
        setTracks((trackResult.data ?? []) as Track[])
        setAgreements((agreementResult.data ?? []) as unknown as Agreement[])
      }
      setLoading(false)
    }
    void load()
    return () => { alive = false }
  }, [userId])

  if (!userId) return <section className="placeholder-page compact-page"><div className="eyebrow">SONIQRA · CREATOR PROTECTION</div><h1>Your rights,<br /><em>in focus.</em></h1><p>Sign in to review your uploaded works and collaboration rights records.</p><button className="primary-btn" onClick={onSignIn}>Sign in to continue</button></section>

  return <section className="agreement-workspace rights-center">
    <div className="agreement-heading"><div><div className="eyebrow muted-eyebrow">SONIQRA · CREATOR PROTECTION</div><h2>Rights Center</h2><p>A clear record of your uploaded works, collaboration terms and participant approvals.</p></div><span className="agreement-secure"><ShieldCheck size={14} /> PRIVATE RECORDS</span></div>
    <div className="stats-strip rights-stats"><div><strong>{tracks.length}</strong><small>Your uploaded works</small></div><div><strong>{agreements.length}</strong><small>Visible agreements</small></div><div><strong>{agreements.filter(item => item.all_parties_approved).length}</strong><small>Fully approved</small></div><div><strong>{agreements.filter(item => !item.all_parties_approved).length}</strong><small>Awaiting approval</small></div></div>
    {error && <div className="auth-message auth-error creator-error" role="alert">{error}</div>}
    {loading ? <div className="agreement-loading"><LoaderCircle className="spin" size={17} /> Loading your rights records…</div> : <>
      <div className="collab-section-heading"><div><div className="eyebrow muted-eyebrow">YOUR CATALOGUE</div><h2>Works you've uploaded</h2><p>Upload ownership is shown from your authenticated creator account.</p></div></div>
      {tracks.length ? <div className="agreement-list">{tracks.map(track => <article className="agreement-card" key={track.id}><div className="agreement-card-top"><span className="agreement-project"><Music2 size={15} />{track.title}</span><span className="application-status">{track.status.replaceAll('_',' ')}</span></div><div className="agreement-card-foot"><span>{track.genre || 'Genre not specified'} · Added {new Date(track.created_at).toLocaleDateString()}</span><span className="agreement-approved-note"><BadgeCheck size={14} /> Uploaded by your account</span></div></article>)}</div> : <div className="agreement-empty"><Music2 size={22} /><strong>No uploaded works yet.</strong><span>Your creator uploads will appear here when submitted.</span></div>}
      <div className="collab-section-heading rights-subheading"><div><div className="eyebrow muted-eyebrow">COLLABORATION RIGHTS</div><h2>Agreements & split records</h2><p>Only agreements visible to your account through project participation are shown.</p></div></div>
      {agreements.length ? <div className="agreement-list">{agreements.map(item => { const split=item.split_proposal ?? {}; const approvals=item.collab_agreement_approvals ?? []; return <article className="agreement-card" key={item.id}><div className="agreement-card-top"><span className="agreement-project"><FileText size={15} />{item.collab_projects?.title || 'Collaboration project'}</span><span className={item.all_parties_approved ? 'agreement-state approved' : 'agreement-state'}>{item.all_parties_approved ? 'ALL APPROVED' : 'AWAITING APPROVAL'}</span></div><div className="agreement-split-display"><div><small>PROJECT OWNER</small><strong>{split.owner_percent ?? '—'}%</strong></div><span>+</span><div><small>COLLABORATORS</small><strong>{split.collaborator_percent ?? '—'}%</strong></div></div><p className="agreement-terms">{item.terms}</p><div className="agreement-card-foot"><span>{approvals.length} participant approval(s) · {new Date(item.created_at).toLocaleDateString()}</span><span className="agreement-approved-note"><ShieldCheck size={14} /> {item.all_parties_approved ? 'Recorded as approved' : 'Proposal only — not final'}</span></div></article> })}</div> : <div className="agreement-empty"><FileText size={22} /><strong>No collaboration agreements visible yet.</strong><span>Create or join a collaboration and review its written terms here.</span></div>}
      <p className="agreement-reminder">Important: an upload record is not proof of exclusive copyright ownership. Split proposals are not final until every required participant approves. SONIQRA does not transfer rights automatically.</p>
    </>}
  </section>
}
