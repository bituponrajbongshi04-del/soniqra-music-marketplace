import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ArrowUpRight, CheckCircle2, LoaderCircle, MessageCircle, Plus, Users, XCircle } from 'lucide-react'
import type { User } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import CollabAgreements from './CollabAgreements'
import CollabWorkspace from './CollabWorkspace'
import CreatorMatchmaking from './CreatorMatchmaking'

type Project = { id: string; title: string; description: string; looking_for: string[]; created_at: string; owner_id: string; profiles: { display_name?: string; username?: string } | null }
type SentApplication = { id: string; project_id: string; message: string; status: 'pending' | 'accepted' | 'declined' | 'withdrawn'; created_at: string; collab_projects: { title?: string; owner_id?: string } | null }
type Application = {
  id: string
  project_id: string
  applicant_id: string
  message: string
  status: 'pending' | 'accepted' | 'declined' | 'withdrawn'
  created_at: string
  profiles: { display_name?: string; username?: string } | null
  collab_projects: { title?: string } | null
}

export default function CollabExchange({ onSignIn }: { onSignIn: () => void }) {
  const [user, setUser] = useState<User | null>(null)
  const [projects, setProjects] = useState<Project[]>([])
  const [applications, setApplications] = useState<Application[]>([])
  const [sentApplications, setSentApplications] = useState<SentApplication[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [lookingFor, setLookingFor] = useState('Vocalist, songwriter')
  const [messages, setMessages] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const loadProjects = useCallback(async () => {
    if (!supabase) return
    try {
      const { data, error: queryError } = await supabase.from('collab_projects').select('id,title,description,looking_for,created_at,owner_id,profiles(display_name,username)').eq('status', 'open').order('created_at', { ascending: false }).limit(30)
      if (queryError) { setError(queryError.message); setProjects([]) }
      else setProjects((data ?? []) as Project[])
    } catch (cause) {
      setProjects([]); setError(cause instanceof Error ? cause.message : 'Network error while loading collaboration opportunities.')
    }
  }, [])

  const loadApplications = useCallback(async (ownerId: string) => {
    if (!supabase) return
    try {
    const { data: ownedProjects, error: projectsError } = await supabase
      .from('collab_projects').select('id').eq('owner_id', ownerId)
    if (projectsError) { setError(projectsError.message); return }
    const projectIds = (ownedProjects ?? []).map(project => project.id as string)
    if (!projectIds.length) setApplications([])
    else {
      const { data, error: queryError } = await supabase
        .from('collab_applications')
        .select('id,project_id,applicant_id,message,status,created_at,profiles!collab_applications_applicant_id_fkey(display_name,username),collab_projects!collab_applications_project_id_fkey(title)')
        .in('project_id', projectIds)
        .order('created_at', { ascending: false })
        .limit(100)
      if (queryError) { setError(queryError.message); return }
      setApplications(((data ?? []) as Application[]).filter(application => application.status !== 'withdrawn'))
    }
    const { data: sent, error: sentError } = await supabase
      .from('collab_applications')
      .select('id,project_id,message,status,created_at,collab_projects!collab_applications_project_id_fkey(title,owner_id)')
      .eq('applicant_id', ownerId)
      .order('created_at', { ascending: false })
      .limit(100)
    if (sentError) { setError(sentError.message); return }
    setSentApplications((sent ?? []) as unknown as SentApplication[])
    } catch (cause) {
      setApplications([]); setSentApplications([])
      setError(cause instanceof Error ? cause.message : 'Network error while loading collaboration applications.')
    }
  }, [])

  useEffect(() => {
    if (!supabase) { setLoading(false); return }
    let alive = true
    const client = supabase
    void Promise.all([client.auth.getUser(), loadProjects()]).then(async ([auth]) => {
      if (!alive) return
      setUser(auth.data.user)
      if (auth.data.user) await loadApplications(auth.data.user.id)
      if (alive) setLoading(false)
    }).catch(cause => {
      if (!alive) return
      setError(cause instanceof Error ? cause.message : 'Could not initialize the collaboration workspace.')
      setLoading(false)
    })
    const { data: listener } = client.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null)
      if (session?.user) void loadApplications(session.user.id)
      else { setApplications([]); setSentApplications([]) }
    })
    return () => { alive = false; listener.subscription.unsubscribe() }
  }, [loadApplications, loadProjects])

  const createProject = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase || !user) { onSignIn(); return }
    if (!title.trim() || !description.trim()) { setError('Add a title and a short project description.'); return }
    setBusyId('create'); setError(''); setNotice('')
    try {
      const { error: insertError } = await supabase.from('collab_projects').insert({
        owner_id: user.id, title: title.trim(), description: description.trim(),
        looking_for: lookingFor.split(',').map(value => value.trim()).filter(Boolean), status: 'open',
      })
      if (insertError) { setError(insertError.message); return }
      setTitle(''); setDescription(''); setShowForm(false); setNotice('Your collaboration opportunity is now live.')
      await loadProjects()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Network error while publishing the collaboration.')
    } finally { setBusyId(null) }
  }

  const apply = async (project: Project) => {
    if (!supabase || !user) { onSignIn(); return }
    if (project.owner_id === user.id) return
    const message = (messages[project.id] ?? '').trim()
    if (message.length < 8) { setError('Write a short introduction (at least 8 characters) before applying.'); return }
    setBusyId(project.id); setError(''); setNotice('')
    try {
      const { error: insertError } = await supabase.from('collab_applications').insert({ project_id: project.id, applicant_id: user.id, message })
      if (insertError) { setError(insertError.code === '23505' ? 'You have already applied to this opportunity.' : insertError.message); return }
      setNotice('Application sent. The project owner can review it in their workspace.')
      setMessages(current => ({ ...current, [project.id]: '' }))
      await loadApplications(user.id)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Network error while sending your application.')
    } finally { setBusyId(null) }
  }

  const reviewApplication = async (application: Application, decision: 'accepted' | 'declined') => {
    if (!supabase || !user) { onSignIn(); return }
    setBusyId('review:' + application.id); setError(''); setNotice('')
    try {
      const { data, error: updateError } = await supabase.from('collab_applications')
        .update({ status: decision }).eq('id', application.id).eq('status', 'pending').select('id').maybeSingle()
      if (updateError) { setError(updateError.message); return }
      if (!data) { setError('This application has already been reviewed. Refresh your inbox.'); return }
      setNotice(decision === 'accepted' ? 'Collaborator accepted. You can now move on to a written agreement.' : 'Application declined.')
      await loadApplications(user.id)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Network error while reviewing this application.')
    } finally { setBusyId(null) }
  }

  return <section className="collab-page">
    <div className="collab-hero"><div className="eyebrow"><span className="pulse-dot" /> CRYSTAL COLLAB EXCHANGE</div><h1>Make something<br /><em>together.</em></h1><p>Find vocalists, producers, songwriters and creative partners. Start with a clear brief and build something worth releasing.</p><div className="collab-hero-actions"><button className="primary-btn" onClick={() => user ? setShowForm(value => !value) : onSignIn()}><Plus size={16} /> Post an opportunity</button><span><Users size={15} /> Open creator collaborations</span></div></div>
    <div className="collab-section-heading"><div><div className="eyebrow muted-eyebrow">OPEN CALLS FROM THE COMMUNITY</div><h2>Find your next collaborator</h2><p>Browse live projects and send a direct application.</p></div><span className="collab-count">{projects.length} OPEN</span></div>
    {notice && <div className="creator-notice"><MessageCircle size={16} />{notice}</div>}{error && <div className="auth-message auth-error creator-error">{error}</div>}
    {user && sentApplications.length > 0 && <section className="collab-inbox"><div className="collab-section-heading"><div><div className="eyebrow muted-eyebrow">YOUR OUTGOING APPLICATIONS</div><h2>Applications you've sent</h2><p>Track every collaboration request and its decision.</p></div><span className="collab-count">{sentApplications.filter(item => item.status === 'pending').length} PENDING</span></div><div className="collab-application-list">{sentApplications.map(application => <article className="collab-application-card" key={application.id}><div className="collab-application-main"><div className="avatar"><Users size={15} /></div><div><strong>{application.collab_projects?.title || 'Collaboration opportunity'}</strong><small>Sent {new Date(application.created_at).toLocaleDateString()}</small></div><span className={'application-status application-' + application.status}>{application.status}</span></div><p>{application.message}</p>{application.status === 'accepted' && <div className="own-project-note">You are accepted. Coordinate with the project owner and confirm written terms before release.</div>}</article>)}</div></section>}
    {user && applications.length > 0 && <section className="collab-inbox"><div className="collab-section-heading"><div><div className="eyebrow muted-eyebrow">YOUR PROJECT INBOX</div><h2>Incoming applications</h2><p>Review collaborators who applied to your opportunities.</p></div><span className="collab-count">{applications.filter(item => item.status === 'pending').length} PENDING</span></div><div className="collab-application-list">{applications.map(application => <article className="collab-application-card" key={application.id}><div className="collab-application-main"><div className="avatar">{(application.profiles?.display_name || 'C').slice(0,1).toUpperCase()}</div><div><strong>{application.profiles?.display_name || application.profiles?.username || 'SONIQRA creator'}</strong><small>Applied to: {application.collab_projects?.title || 'Your project'} · {new Date(application.created_at).toLocaleDateString()}</small></div><span className={'application-status application-' + application.status}>{application.status}</span></div><p>{application.message}</p>{application.status === 'pending' && <div className="collab-review-actions"><button className="review-accept" disabled={busyId === 'review:' + application.id} onClick={() => void reviewApplication(application, 'accepted')}><CheckCircle2 size={14} /> Accept</button><button className="review-decline" disabled={busyId === 'review:' + application.id} onClick={() => void reviewApplication(application, 'declined')}><XCircle size={14} /> Decline</button></div>}</article>)}</div></section>}
    <CreatorMatchmaking userId={user?.id ?? null} onSignIn={onSignIn} />
    {user && <CollabAgreements userId={user.id} />}
    {user && <CollabWorkspace userId={user.id} />}
    {showForm && <form className="collab-create-form" onSubmit={createProject}><div className="eyebrow">NEW COLLABORATION</div><h2>What are you creating?</h2><label>Project title<input value={title} onChange={event => setTitle(event.target.value)} maxLength={100} placeholder="e.g. Melodic trap single — looking for vocalist" required /></label><label>Project brief<textarea value={description} onChange={event => setDescription(event.target.value)} rows={4} maxLength={2000} placeholder="Describe the sound, direction, expectations and timeline…" required /></label><label>Looking for (comma separated)<input value={lookingFor} onChange={event => setLookingFor(event.target.value)} placeholder="Vocalist, producer, songwriter" /></label><div className="collab-form-actions"><span>Revenue splits and ownership terms must be agreed separately by all participants.</span><button className="primary-btn" type="submit" disabled={busyId === 'create'}>{busyId === 'create' ? <LoaderCircle className="spin" size={15} /> : <Plus size={15} />} Publish opportunity</button></div></form>}
    {loading ? <div className="creator-loading"><LoaderCircle className="spin" size={20} /> Loading opportunities…</div> : projects.length ? <div className="collab-project-grid">{projects.map(project => <article className="collab-project-card" key={project.id}><div className="collab-card-top"><span className="open-status">OPEN TO COLLAB</span><span>{new Date(project.created_at).toLocaleDateString()}</span></div><h3>{project.title}</h3><p>{project.description}</p><div className="collab-tags">{project.looking_for.map(tag => <span key={tag}>{tag}</span>)}</div><div className="collab-owner"><div className="avatar">{(project.profiles?.display_name || 'C').slice(0,1).toUpperCase()}</div><span><strong>{project.profiles?.display_name || project.profiles?.username || 'SONIQRA creator'}</strong><small>Project owner</small></span><ArrowUpRight size={16} /></div>{user && project.owner_id === user.id ? <div className="own-project-note">This is your opportunity.</div> : <div className="collab-apply"><textarea rows={2} value={messages[project.id] ?? ''} onChange={event => setMessages(current => ({ ...current, [project.id]: event.target.value }))} placeholder="Introduce yourself and your idea…" /><button className="primary-btn" disabled={busyId === project.id} onClick={() => void apply(project)}>{busyId === project.id ? <LoaderCircle className="spin" size={15} /> : 'Apply to collaborate'}</button></div>}</article>)}</div> : <div className="creator-empty"><Users size={25} /><strong>No open calls yet.</strong><span>Start the first collaboration opportunity.</span><button onClick={() => user ? setShowForm(true) : onSignIn()}>Post an opportunity <Plus size={14} /></button></div>}
  </section>
}
