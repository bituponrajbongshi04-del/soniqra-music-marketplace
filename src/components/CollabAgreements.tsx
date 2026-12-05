import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { CheckCircle2, Download, FileText, Handshake, LoaderCircle, ShieldCheck } from 'lucide-react'
import { supabase } from '../lib/supabase'
import ThemedSelect from './ThemedSelect'

type ProjectChoice = { id: string; title: string; owner_id: string; acceptedCount: number }
type Agreement = {
  id: string
  project_id: string
  created_by: string
  split_proposal: { owner_percent?: number; collaborator_percent?: number; collaborator_split?: string } | null
  terms: string
  all_parties_approved: boolean
  created_at: string
  collab_projects: { title?: string; owner_id?: string } | null
  collab_agreement_approvals: Array<{ user_id: string; approved_at: string }>
}

export default function CollabAgreements({ userId }: { userId: string }) {
  const [projects, setProjects] = useState<ProjectChoice[]>([])
  const [agreements, setAgreements] = useState<Agreement[]>([])
  const [selectedProject, setSelectedProject] = useState('')
  const [ownerShare, setOwnerShare] = useState('50')
  const [terms, setTerms] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    if (!supabase) { setLoading(false); return }
    setLoading(true)
    setError('')
    try {
    const { data: owned, error: ownedError } = await supabase
      .from('collab_projects').select('id,title,owner_id').eq('owner_id', userId)
    if (ownedError) { setError(ownedError.message); setLoading(false); return }

    const ownedRows = (owned ?? []) as Array<{ id: string; title: string; owner_id: string }>
    const ownedIds = ownedRows.map(project => project.id)
    let acceptedForOwned: Array<{ project_id: string; applicant_id: string }> = []
    if (ownedIds.length) {
      const { data, error: acceptedError } = await supabase
        .from('collab_applications').select('project_id,applicant_id')
        .in('project_id', ownedIds).eq('status', 'accepted')
      if (acceptedError) { setError(acceptedError.message); setLoading(false); return }
      acceptedForOwned = (data ?? []) as typeof acceptedForOwned
    }

    const { data: acceptedAsApplicant, error: applicantError } = await supabase
      .from('collab_applications').select('project_id')
      .eq('applicant_id', userId).eq('status', 'accepted')
    if (applicantError) { setError(applicantError.message); setLoading(false); return }

    const projectIds = [...new Set([
      ...acceptedForOwned.map(item => item.project_id),
      ...((acceptedAsApplicant ?? []) as Array<{ project_id: string }>).map(item => item.project_id),
    ])]
    const { data: agreementData, error: agreementError } = projectIds.length
      ? await supabase.from('collab_agreements')
          .select('id,project_id,created_by,split_proposal,terms,all_parties_approved,created_at,collab_projects!collab_agreements_project_id_fkey(title,owner_id),collab_agreement_approvals(user_id,approved_at)')
          .in('project_id', projectIds).order('created_at', { ascending: false })
      : { data: [], error: null }
    if (agreementError) { setError(agreementError.message); setLoading(false); return }

    const agreementRows = (agreementData ?? []) as unknown as Agreement[]
    const hasAgreement = new Set(agreementRows.map(item => item.project_id))
    setProjects(ownedRows
      .filter(project => acceptedForOwned.some(item => item.project_id === project.id) && !hasAgreement.has(project.id))
      .map(project => ({ ...project, acceptedCount: acceptedForOwned.filter(item => item.project_id === project.id).length })))
    setAgreements(agreementRows)
    setLoading(false)
    } catch (cause) {
      setProjects([]); setAgreements([])
      setError(cause instanceof Error ? cause.message : 'Network error while loading collaboration agreements.')
      setLoading(false)
    }
  }, [userId])

  useEffect(() => { void load() }, [load])

  const createAgreement = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!supabase) return
    const percent = Number(ownerShare)
    if (!selectedProject || !Number.isInteger(percent) || percent < 1 || percent > 99 || terms.trim().length < 20) {
      setError('Choose a project, set a valid split and write at least 20 characters of clear terms.')
      return
    }
    setBusy(true); setError(''); setNotice('')
    try {
      const { error: insertError } = await supabase.from('collab_agreements').insert({
        project_id: selectedProject,
        created_by: userId,
        split_proposal: { owner_percent: percent, collaborator_percent: 100 - percent, collaborator_split: 'equal' },
        terms: terms.trim(),
      })
      if (insertError) { setError(insertError.message); return }
      setNotice('Agreement proposal created. Every participant must approve it separately.')
      setSelectedProject(''); setTerms(''); setOwnerShare('50')
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Network error while creating the agreement.')
    } finally { setBusy(false) }
  }

  const approve = async (agreement: Agreement) => {
    if (!supabase) return
    setBusy(true); setError(''); setNotice('')
    try {
      const { error: approvalError } = await supabase.rpc('approve_collab_agreement', { p_agreement_id: agreement.id })
      if (approvalError) { setError(approvalError.message); return }
      setNotice('Your approval has been recorded securely.')
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Network error while recording your approval.')
    } finally { setBusy(false) }
  }


  const downloadRecord = (agreement: Agreement) => {
    const approvals = agreement.collab_agreement_approvals ?? []
    const split = agreement.split_proposal ?? {}
    const lines = [
      'SONIQRA · COLLABORATION AGREEMENT RECORD',
      'Record ID: ' + agreement.id,
      'Project: ' + (agreement.collab_projects?.title || 'Collaboration project'),
      'Created: ' + new Date(agreement.created_at).toISOString(),
      'Status: ' + (agreement.all_parties_approved ? 'APPROVED BY ALL PARTICIPANTS' : 'PENDING PARTICIPANT APPROVAL'),
      'Project owner share: ' + (split.owner_percent ?? 'Not specified') + '%',
      'Collaborators share: ' + (split.collaborator_percent ?? 'Not specified') + '%',
      'Terms:',
      agreement.terms,
      '',
      'APPROVAL LOG',
      ...approvals.map((item, index) => 'Participant ' + (index + 1) + ' approved at ' + new Date(item.approved_at).toISOString()),
      'Approvals recorded: ' + approvals.length,
      '',
      'This is an export of the SONIQRA platform record, not a cryptographic signature or independent legal certification.',
    ]
    const blob = new Blob([lines.join(String.fromCharCode(10))], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'soniqra-agreement-' + agreement.id.slice(0, 8) + '.txt'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const pendingAgreements = useMemo(() => agreements.filter(item => !item.all_parties_approved), [agreements])

  if (loading) return <div className="agreement-loading"><LoaderCircle className="spin" size={17} /> Loading agreement workspace…</div>
  return <section className="agreement-workspace">
    <div className="agreement-heading"><div><div className="eyebrow muted-eyebrow">CRYSTAL COLLAB · WRITTEN TERMS</div><h2>Collaboration agreements</h2><p>Agree on splits and terms before anyone releases or monetizes the work.</p></div><span className="agreement-secure"><ShieldCheck size={14} /> PARTICIPANT APPROVAL</span></div>
    {notice && <div className="creator-notice"><CheckCircle2 size={16} />{notice}</div>}
    {error && <div className="auth-message auth-error creator-error" role="alert">{error}</div>}

    {projects.length > 0 && <form className="agreement-create" onSubmit={createAgreement}>
      <div className="agreement-form-title"><Handshake size={18} /><div><strong>Propose an agreement</strong><small>Only project owners can create the first proposal.</small></div></div>
      <label>Project<ThemedSelect value={selectedProject} onChange={setSelectedProject} required placeholder="Choose an accepted collaboration" options={[{value:"",label:"Choose an accepted collaboration"},...projects.map(project=>({value:project.id,label:project.title+" · "+project.acceptedCount+" collaborator(s)"}))]}/></label>
      <div className="agreement-split-fields"><label>Project owner share (%)<input type="number" min="1" max="99" step="1" value={ownerShare} onChange={event => setOwnerShare(event.target.value)} /></label><div className="agreement-split-result"><span>Collaborators share</span><strong>{Math.max(0, 100 - (Number(ownerShare) || 0))}%</strong><small>Split equally between accepted collaborators</small></div></div>
      <label>Written terms<textarea rows={4} minLength={20} maxLength={5000} value={terms} onChange={event => setTerms(event.target.value)} placeholder="Describe ownership, credits, deliverables, deadlines, revenue split, release permissions and how disputes will be handled…" required /></label>
      <div className="agreement-form-foot"><span>Nothing transfers automatically. Each participant must approve this exact proposal.</span><button className="primary-btn" type="submit" disabled={busy}>{busy ? <LoaderCircle className="spin" size={15} /> : <FileText size={15} />} Create proposal</button></div>
    </form>}

    {agreements.length > 0 ? <div className="agreement-list">{agreements.map(agreement => {
      const approvals = agreement.collab_agreement_approvals ?? []
      const approvedByMe = approvals.some(item => item.user_id === userId)
      const split = agreement.split_proposal ?? {}
      const isOwner = agreement.collab_projects?.owner_id === userId
      return <article className="agreement-card" key={agreement.id}>
        <div className="agreement-card-top"><span className="agreement-project"><FileText size={15} />{agreement.collab_projects?.title || 'Collaboration project'}</span><span className={agreement.all_parties_approved ? 'agreement-state approved' : 'agreement-state'}>{agreement.all_parties_approved ? 'ALL APPROVED' : 'AWAITING APPROVAL'}</span></div>
        <div className="agreement-split-display"><div><small>PROJECT OWNER</small><strong>{split.owner_percent ?? '—'}%</strong></div><span>+</span><div><small>COLLABORATORS · EQUAL SPLIT</small><strong>{split.collaborator_percent ?? '—'}%</strong></div></div>
        <p className="agreement-terms">{agreement.terms}</p>
        <div className="agreement-card-foot"><span>{approvals.length} approval(s) recorded · {isOwner ? 'You are the project owner' : 'You are an accepted collaborator'}</span>{agreement.all_parties_approved ? <span className="agreement-approved-note"><CheckCircle2 size={14} /> Fully approved</span> : approvedByMe ? <span className="agreement-approved-note"><CheckCircle2 size={14} /> You approved</span> : <button className="review-accept" disabled={busy} onClick={() => void approve(agreement)}><CheckCircle2 size={14} /> Approve agreement</button>}<button className="outline-small" type="button" onClick={() => downloadRecord(agreement)}><Download size={13}/> Export record</button></div>
      </article>
    })}</div> : <div className="agreement-empty"><FileText size={22} /><strong>No agreement proposals yet.</strong><span>After an application is accepted, the project owner can write the split and terms here.</span></div>}
    {pendingAgreements.length > 0 && <p className="agreement-reminder">A proposal becomes final only after every accepted participant and the project owner approves it.</p>}
  </section>
}
