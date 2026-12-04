import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { LoaderCircle, MessageCircle, Send, ShieldCheck } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Project = { id: string; title: string }
type Message = { id: string; project_id: string; sender_id: string; body: string; created_at: string }

export default function CollabWorkspace({ userId }: { userId: string }) {
  const [projects, setProjects] = useState<Project[]>([])
  const [selected, setSelected] = useState('')
  const [messages, setMessages] = useState<Message[]>([])
  const [draft, setDraft] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const loadProjects = useCallback(async () => {
    if (!supabase) return
    const [{ data: owned, error: ownedError }, { data: accepted, error: acceptedError }] = await Promise.all([
      supabase.from('collab_projects').select('id,title').eq('owner_id', userId).in('status', ['open','in_progress','completed']),
      supabase.from('collab_applications').select('project_id').eq('applicant_id', userId).eq('status', 'accepted'),
    ])
    if (ownedError || acceptedError) { setError(ownedError?.message || acceptedError?.message || 'Workspace could not load.'); setLoading(false); return }
    const ids = [...new Set([...(owned ?? []).map(p => p.id as string), ...(accepted ?? []).map(a => a.project_id as string)])]
    if (!ids.length) { setProjects([]); setSelected(''); setLoading(false); return }
    const { data, error: projectError } = await supabase.from('collab_projects').select('id,title').in('id', ids).order('created_at', { ascending: false })
    if (projectError) setError(projectError.message)
    else {
      const rows = (data ?? []) as Project[]
      setProjects(rows)
      setSelected(current => rows.some(row => row.id === current) ? current : rows[0]?.id ?? '')
    }
    setLoading(false)
  }, [userId])

  const loadMessages = useCallback(async () => {
    if (!supabase || !selected) { setMessages([]); return }
    const { data, error: queryError } = await supabase.from('collab_messages')
      .select('id,project_id,sender_id,body,created_at').eq('project_id', selected)
      .order('created_at', { ascending: true }).limit(200)
    if (queryError) setError(queryError.message)
    else setMessages((data ?? []) as Message[])
  }, [selected])

  useEffect(() => { void loadProjects() }, [loadProjects])
  useEffect(() => { void loadMessages() }, [loadMessages])

  const send = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase || !selected || !draft.trim()) return
    setBusy(true); setError(''); setNotice('')
    const { error: sendError } = await supabase.from('collab_messages').insert({
      project_id: selected, sender_id: userId, body: draft.trim(),
    })
    setBusy(false)
    if (sendError) { setError(sendError.message); return }
    setDraft('')
    await loadMessages()
  }

  if (loading) return <section className="agreement-workspace"><div className="agreement-loading"><LoaderCircle className="spin" size={17} /> Loading private workspaces…</div></section>
  return <section className="agreement-workspace">
    <div className="agreement-heading"><div><div className="eyebrow muted-eyebrow">CRYSTAL COLLAB · PRIVATE ROOM</div><h2>Project workspace</h2><p>Private messages are available only to the project owner and accepted collaborators.</p></div><span className="agreement-secure"><ShieldCheck size={14} /> PRIVATE</span></div>
    {error && <div className="auth-message auth-error creator-error" role="alert">{error}</div>}
    {!projects.length ? <div className="agreement-empty"><MessageCircle size={22}/><strong>No active collaboration rooms yet.</strong><span>When an owner accepts your application, the private project room appears here.</span></div> : <>
      <label className="workspace-project-select">Project<select value={selected} onChange={event => setSelected(event.target.value)}>{projects.map(project => <option key={project.id} value={project.id}>{project.title}</option>)}</select></label>
      <div className="workspace-message-list">{messages.length ? messages.map(message => <article className={message.sender_id === userId ? 'workspace-message own-message' : 'workspace-message'} key={message.id}><p>{message.body}</p><small>{message.sender_id === userId ? 'You' : 'Collaborator'} · {new Date(message.created_at).toLocaleString()}</small></article>) : <div className="agreement-empty"><MessageCircle size={20}/><strong>Start the conversation.</strong><span>Share project updates, questions and next steps.</span></div>}</div>
      <form className="workspace-compose" onSubmit={send}><textarea rows={2} maxLength={4000} value={draft} onChange={event => setDraft(event.target.value)} placeholder="Write a private project message…" required/><button className="primary-btn" disabled={busy || !draft.trim()}>{busy ? <LoaderCircle className="spin" size={14}/> : <Send size={14}/>} Send</button></form>
      <button className="outline-small" type="button" onClick={() => void loadMessages()}>Refresh messages</button>
    </>}
  </section>
}
