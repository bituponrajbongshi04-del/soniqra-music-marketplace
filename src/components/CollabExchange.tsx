import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { ArrowUpRight, LoaderCircle, MessageCircle, Plus, Users } from 'lucide-react'
import type { User } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'

type Project = { id: string; title: string; description: string; looking_for: string[]; created_at: string; owner_id: string; profiles: { display_name?: string; username?: string } | null }

export default function CollabExchange({ onSignIn }: { onSignIn: () => void }) {
  const [user, setUser] = useState<User | null>(null)
  const [projects, setProjects] = useState<Project[]>([])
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
    const { data, error: queryError } = await supabase.from('collab_projects').select('id,title,description,looking_for,created_at,owner_id,profiles(display_name,username)').eq('status', 'open').order('created_at', { ascending: false }).limit(30)
    if (queryError) setError(queryError.message)
    else setProjects((data ?? []) as Project[])
  }, [])

  useEffect(() => {
    if (!supabase) { setLoading(false); return }
    let alive = true
    const client = supabase
    void Promise.all([client.auth.getUser(), loadProjects()]).then(([auth]) => { if (alive) { setUser(auth.data.user); setLoading(false) } })
    const { data: listener } = client.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null))
    return () => { alive = false; listener.subscription.unsubscribe() }
  }, [loadProjects])

  const createProject = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase || !user) { onSignIn(); return }
    if (!title.trim() || !description.trim()) { setError('Add a title and a short project description.'); return }
    setBusyId('create'); setError(''); setNotice('')
    const { error: insertError } = await supabase.from('collab_projects').insert({
      owner_id: user.id, title: title.trim(), description: description.trim(),
      looking_for: lookingFor.split(',').map(value => value.trim()).filter(Boolean), status: 'open',
    })
    setBusyId(null)
    if (insertError) { setError(insertError.message); return }
    setTitle(''); setDescription(''); setShowForm(false); setNotice('Your collaboration opportunity is now live.')
    await loadProjects()
  }

  const apply = async (project: Project) => {
    if (!supabase || !user) { onSignIn(); return }
    if (project.owner_id === user.id) return
    const message = (messages[project.id] ?? '').trim()
    if (message.length < 8) { setError('Write a short introduction (at least 8 characters) before applying.'); return }
    setBusyId(project.id); setError(''); setNotice('')
    const { error: insertError } = await supabase.from('collab_applications').insert({ project_id: project.id, applicant_id: user.id, message })
    setBusyId(null)
    if (insertError) { setError(insertError.code === '23505' ? 'You have already applied to this opportunity.' : insertError.message); return }
    setNotice('Application sent. The project owner can review it in their workspace.')
    setMessages(current => ({ ...current, [project.id]: '' }))
  }

  return <section className="collab-page">
    <div className="collab-hero"><div className="eyebrow"><span className="pulse-dot" /> CRYSTAL COLLAB EXCHANGE</div><h1>Make something<br /><em>together.</em></h1><p>Find vocalists, producers, songwriters and creative partners. Start with a clear brief and build something worth releasing.</p><div className="collab-hero-actions"><button className="primary-btn" onClick={() => user ? setShowForm(value => !value) : onSignIn()}><Plus size={16} /> Post an opportunity</button><span><Users size={15} /> Open creator collaborations</span></div></div>
    <div className="collab-section-heading"><div><div className="eyebrow muted-eyebrow">OPEN CALLS FROM THE COMMUNITY</div><h2>Find your next collaborator</h2><p>Browse live projects and send a direct application.</p></div><span className="collab-count">{projects.length} OPEN</span></div>
    {notice && <div className="creator-notice"><MessageCircle size={16} />{notice}</div>}{error && <div className="auth-message auth-error creator-error">{error}</div>}
    {showForm && <form className="collab-create-form" onSubmit={createProject}><div className="eyebrow">NEW COLLABORATION</div><h2>What are you creating?</h2><label>Project title<input value={title} onChange={event => setTitle(event.target.value)} maxLength={100} placeholder="e.g. Melodic trap single — looking for vocalist" required /></label><label>Project brief<textarea value={description} onChange={event => setDescription(event.target.value)} rows={4} maxLength={2000} placeholder="Describe the sound, direction, expectations and timeline…" required /></label><label>Looking for (comma separated)<input value={lookingFor} onChange={event => setLookingFor(event.target.value)} placeholder="Vocalist, producer, songwriter" /></label><div className="collab-form-actions"><span>Revenue splits and ownership terms must be agreed separately by all participants.</span><button className="primary-btn" type="submit" disabled={busyId === 'create'}>{busyId === 'create' ? <LoaderCircle className="spin" size={15} /> : <Plus size={15} />} Publish opportunity</button></div></form>}
    {loading ? <div className="creator-loading"><LoaderCircle className="spin" size={20} /> Loading opportunities…</div> : projects.length ? <div className="collab-project-grid">{projects.map(project => <article className="collab-project-card" key={project.id}><div className="collab-card-top"><span className="open-status">OPEN TO COLLAB</span><span>{new Date(project.created_at).toLocaleDateString()}</span></div><h3>{project.title}</h3><p>{project.description}</p><div className="collab-tags">{project.looking_for.map(tag => <span key={tag}>{tag}</span>)}</div><div className="collab-owner"><div className="avatar">{(project.profiles?.display_name || 'C').slice(0,1).toUpperCase()}</div><span><strong>{project.profiles?.display_name || project.profiles?.username || 'SONIQRA creator'}</strong><small>Project owner</small></span><ArrowUpRight size={16} /></div>{user && project.owner_id === user.id ? <div className="own-project-note">This is your opportunity.</div> : <div className="collab-apply"><textarea rows={2} value={messages[project.id] ?? ''} onChange={event => setMessages(current => ({ ...current, [project.id]: event.target.value }))} placeholder="Introduce yourself and your idea…" /><button className="primary-btn" disabled={busyId === project.id} onClick={() => void apply(project)}>{busyId === project.id ? <LoaderCircle className="spin" size={15} /> : 'Apply to collaborate'}</button></div>}</article>)}</div> : <div className="creator-empty"><Users size={25} /><strong>No open calls yet.</strong><span>Start the first collaboration opportunity.</span><button onClick={() => user ? setShowForm(true) : onSignIn()}>Post an opportunity <Plus size={14} /></button></div>}
  </section>
}
