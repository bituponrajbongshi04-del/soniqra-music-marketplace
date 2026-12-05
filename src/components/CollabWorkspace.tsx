import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { CalendarClock, Download, FileAudio, FileUp, Flag, LoaderCircle, MessageCircle, Send, ShieldCheck } from 'lucide-react'
import { supabase } from '../lib/supabase'
import ThemedSelect from './ThemedSelect'

type Project = { id: string; title: string; owner_id: string }
type Message = { id: string; project_id: string; sender_id: string; body: string; created_at: string }
type ProjectFile = { id: string; project_id: string; object_path: string; file_name: string; mime_type: string | null; file_size: number; created_at: string; revision_group_id: string; revision_number: number; revision_notes: string | null }
type Milestone = { id: string; project_id: string; title: string; description: string; due_at: string | null; status: 'todo' | 'in_progress' | 'review' | 'completed'; created_at: string; completed_at: string | null }

const statusLabels: Record<Milestone['status'], string> = { todo: 'To do', in_progress: 'In progress', review: 'Ready for review', completed: 'Completed' }

export default function CollabWorkspace({ userId }: { userId: string }) {
  const [projects, setProjects] = useState<Project[]>([])
  const [selected, setSelected] = useState('')
  const [messages, setMessages] = useState<Message[]>([])
  const [draft, setDraft] = useState('')
  const [files, setFiles] = useState<ProjectFile[]>([])
  const [milestones, setMilestones] = useState<Milestone[]>([])
  const [milestoneTitle, setMilestoneTitle] = useState('')
  const [milestoneDescription, setMilestoneDescription] = useState('')
  const [milestoneDue, setMilestoneDue] = useState('')
  const [revisionTarget, setRevisionTarget] = useState<ProjectFile | null>(null)
  const [revisionNotes, setRevisionNotes] = useState('')
  const [uploading, setUploading] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const selectedProject = projects.find(project => project.id === selected)
  const isOwner = selectedProject?.owner_id === userId

  const loadProjects = useCallback(async () => {
    if (!supabase) return
    try {
    const [{ data: owned, error: ownedError }, { data: accepted, error: acceptedError }] = await Promise.all([
      supabase.from('collab_projects').select('id,title,owner_id').eq('owner_id', userId).in('status', ['open','in_progress','completed']),
      supabase.from('collab_applications').select('project_id').eq('applicant_id', userId).eq('status', 'accepted'),
    ])
    if (ownedError || acceptedError) { setError(ownedError?.message || acceptedError?.message || 'Workspace could not load.'); setLoading(false); return }
    const ids = [...new Set([...(owned ?? []).map(p => p.id as string), ...(accepted ?? []).map(a => a.project_id as string)])]
    if (!ids.length) { setProjects([]); setSelected(''); setLoading(false); return }
    const { data, error: projectError } = await supabase.from('collab_projects').select('id,title,owner_id').in('id', ids).order('created_at', { ascending: false })
    if (projectError) setError(projectError.message)
    else {
      const rows = (data ?? []) as Project[]
      setProjects(rows)
      setSelected(current => rows.some(row => row.id === current) ? current : rows[0]?.id ?? '')
    }
    setLoading(false)
    } catch (cause) {
      setProjects([]); setSelected('')
      setError(cause instanceof Error ? cause.message : 'Network error while loading private project rooms.')
      setLoading(false)
    }
  }, [userId])

  const loadMessages = useCallback(async () => {
    if (!supabase || !selected) { setMessages([]); return }
    const { data, error: queryError } = await supabase.from('collab_messages')
      .select('id,project_id,sender_id,body,created_at').eq('project_id', selected)
      .order('created_at', { ascending: true }).limit(200)
    if (queryError) setError(queryError.message)
    else setMessages((data ?? []) as Message[])
  }, [selected])

  const loadFiles = useCallback(async () => {
    if (!supabase || !selected) { setFiles([]); return }
    const { data, error: queryError } = await supabase.from('collab_files')
      .select('id,project_id,object_path,file_name,mime_type,file_size,created_at,revision_group_id,revision_number,revision_notes')
      .eq('project_id', selected).order('created_at', { ascending: false }).limit(100)
    if (queryError) setError(queryError.message)
    else setFiles((data ?? []) as ProjectFile[])
  }, [selected])

  const loadMilestones = useCallback(async () => {
    if (!supabase || !selected) { setMilestones([]); return }
    const { data, error: queryError } = await supabase.from('collab_milestones')
      .select('id,project_id,title,description,due_at,status,created_at,completed_at')
      .eq('project_id', selected).order('due_at', { ascending: true, nullsFirst: false }).order('created_at', { ascending: true })
    if (queryError) setError(queryError.message)
    else setMilestones((data ?? []) as Milestone[])
  }, [selected])

  const createMilestone = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase || !selected || !isOwner || milestoneTitle.trim().length < 3) return
    setBusy(true); setError('')
    try {
      const { error: insertError } = await supabase.from('collab_milestones').insert({
        project_id: selected, created_by: userId, title: milestoneTitle.trim(),
        description: milestoneDescription.trim(),
        due_at: milestoneDue ? new Date(milestoneDue + 'T23:59:59').toISOString() : null,
      })
      if (insertError) { setError(insertError.message); return }
      setMilestoneTitle(''); setMilestoneDescription(''); setMilestoneDue('')
      await loadMilestones()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Network error while creating the milestone.')
    } finally { setBusy(false) }
  }

  const updateMilestone = async (milestone: Milestone, status: Milestone['status']) => {
    if (!supabase || milestone.status === status) return
    setBusy(true); setError('')
    try {
      const { error: updateError } = await supabase.from('collab_milestones').update({ status }).eq('id', milestone.id)
      if (updateError) { setError(updateError.message); return }
      await loadMilestones()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Network error while updating the milestone.')
    } finally { setBusy(false) }
  }

  const uploadFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || !supabase || !selected) return
    if (file.size > 50 * 1024 * 1024) { setError('Files must be 50 MB or smaller.'); return }
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-180) || 'project-file'
    const allowedTypes = ['audio/mpeg','audio/wav','audio/x-wav','audio/mp4','audio/aac','audio/flac','application/pdf','image/jpeg','image/png','image/webp','text/plain','application/zip']
    const extension = safeName.split('.').pop()?.toLowerCase()
    const inferredMime: Record<string, string> = { mp3:'audio/mpeg',wav:'audio/wav',flac:'audio/flac',m4a:'audio/mp4',aac:'audio/aac',pdf:'application/pdf',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',txt:'text/plain',zip:'application/zip' }
    const contentType = file.type || inferredMime[extension || '']
    if (!contentType || !allowedTypes.includes(contentType)) { setError('This file type is not supported. Use MP3/WAV/FLAC, M4A/AAC, PDF, JPG/PNG/WebP, TXT or ZIP.'); return }
    const path = selected + '/' + userId + '/' + crypto.randomUUID() + '-' + safeName
    setUploading(true); setError('')
    let uploaded = false
    try {
      const { error: uploadError } = await supabase.storage.from('collab-files').upload(path, file, { contentType, upsert: false })
      if (uploadError) { setError(uploadError.message); return }
      uploaded = true
      const { error: recordError } = await supabase.from('collab_files').insert({
        project_id: selected, uploaded_by: userId, object_path: path, file_name: file.name,
        mime_type: contentType, file_size: file.size,
        ...(revisionTarget ? { revision_group_id: revisionTarget.revision_group_id } : {}),
        revision_notes: revisionNotes.trim() || null,
      })
      if (recordError) {
        await supabase.storage.from('collab-files').remove([path])
        uploaded = false
        setError(recordError.message); return
      }
      setRevisionTarget(null); setRevisionNotes('')
      await loadFiles()
    } catch (cause) {
      if (uploaded) await supabase.storage.from('collab-files').remove([path]).catch(() => undefined)
      setError(cause instanceof Error ? cause.message : 'Network error while uploading the project file.')
    } finally { setUploading(false) }
  }

  const downloadFile = async (file: ProjectFile) => {
    if (!supabase) return
    try {
      const { data, error: signedError } = await supabase.storage.from('collab-files').createSignedUrl(file.object_path, 60)
      if (signedError || !data?.signedUrl) { setError(signedError?.message || 'Could not create a secure download link.'); return }
      const link = document.createElement('a')
      link.href = data.signedUrl
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      link.click()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Network error while preparing the secure download.')
    }
  }

  useEffect(() => { void loadProjects() }, [loadProjects])
  useEffect(() => { void loadMessages(); void loadFiles(); void loadMilestones() }, [loadMessages, loadFiles, loadMilestones])

  const send = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase || !selected || !draft.trim()) return
    setBusy(true); setError('')
    try {
      const { error: sendError } = await supabase.from('collab_messages').insert({ project_id: selected, sender_id: userId, body: draft.trim() })
      if (sendError) { setError(sendError.message); return }
      setDraft('')
      await loadMessages()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Network error while sending your message.')
    } finally { setBusy(false) }
  }

  if (loading) return <section className="agreement-workspace"><div className="agreement-loading"><LoaderCircle className="spin" size={17} /> Loading private workspaces…</div></section>
  return <section className="agreement-workspace">
    <div className="agreement-heading"><div><div className="eyebrow muted-eyebrow">CRYSTAL COLLAB · PRIVATE ROOM</div><h2>Project workspace</h2><p>Private messages, files and milestones are available only to the project owner and accepted collaborators.</p></div><span className="agreement-secure"><ShieldCheck size={14} /> PRIVATE</span></div>
    {error && <div className="auth-message auth-error creator-error" role="alert">{error}</div>}
    {!projects.length ? <div className="agreement-empty"><MessageCircle size={22}/><strong>No active collaboration rooms yet.</strong><span>When an owner accepts your application, the private project room appears here.</span></div> : <>
      <label className="workspace-project-select">Project<ThemedSelect value={selected} onChange={setSelected} options={projects.map(project=>({value:project.id,label:project.title}))}/></label>
      <div className="workspace-milestones">
        <div className="workspace-milestones-heading"><span><Flag size={16}/> <strong>Project milestones</strong></span><small>{milestones.filter(item => item.status === 'completed').length}/{milestones.length} completed</small></div>
        {milestones.length > 0 && <div className="milestone-progress"><span style={{ width: (milestones.length ? milestones.filter(item => item.status === 'completed').length / milestones.length * 100 : 0) + '%' }} /></div>}
        {isOwner && <form className="milestone-create" onSubmit={createMilestone}>
          <input value={milestoneTitle} onChange={event => setMilestoneTitle(event.target.value)} minLength={3} maxLength={120} placeholder="Milestone title (e.g. First demo)" required/>
          <input value={milestoneDescription} onChange={event => setMilestoneDescription(event.target.value)} maxLength={1000} placeholder="Deliverable or acceptance criteria (optional)"/>
          <div className="milestone-create-foot"><label><CalendarClock size={14}/> <input type="date" value={milestoneDue} onChange={event => setMilestoneDue(event.target.value)} min={new Date().toISOString().slice(0,10)}/></label><button className="primary-btn" type="submit" disabled={busy || milestoneTitle.trim().length < 3}>Add milestone</button></div>
        </form>}
        {milestones.length ? <div className="milestone-list">{milestones.map(milestone => <article className="milestone-card" key={milestone.id}>
          <div className="milestone-card-copy"><strong>{milestone.title}</strong>{milestone.description && <p>{milestone.description}</p>}<small>{milestone.due_at ? 'Due ' + new Date(milestone.due_at).toLocaleDateString() : 'No deadline'}{milestone.completed_at ? ' · Completed ' + new Date(milestone.completed_at).toLocaleDateString() : ''}</small></div>
          <ThemedSelect ariaLabel={'Update status for ' + milestone.title} value={milestone.status} disabled={busy} onChange={value => void updateMilestone(milestone, value as Milestone['status'])} options={Object.entries(statusLabels).map(([value,label])=>({value,label}))}/>
        </article>)}</div> : <div className="workspace-file-empty">{isOwner ? 'Create the first milestone to give everyone a clear next step.' : 'The project owner has not added milestones yet.'}</div>}
      </div>
      <div className="workspace-files">
        <div className="workspace-files-heading"><strong><FileAudio size={15}/> Project files & revisions</strong><label className="outline-small"><FileUp size={13}/> {uploading ? 'Uploading…' : 'Share file'}<input type="file" accept="audio/mpeg,audio/wav,audio/x-wav,audio/mp4,audio/aac,audio/flac,application/pdf,image/jpeg,image/png,image/webp,application/zip,text/plain" onClick={() => { setRevisionTarget(null); setRevisionNotes('') }} onChange={uploadFile} disabled={uploading} /></label></div>
        <small>Private to accepted participants · maximum 50 MB per file · older revisions are preserved</small>
        {revisionTarget && <div className="workspace-revision-note"><span>New revision for <strong>{revisionTarget.file_name}</strong></span><input value={revisionNotes} onChange={event => setRevisionNotes(event.target.value)} maxLength={500} placeholder="What changed in this revision? (optional)" /></div>}
        {files.length ? <div className="workspace-file-list">{files.map(file => <div className="workspace-file" key={file.id}>
          <span><strong>{file.file_name} <i>v{file.revision_number}</i></strong><small>{(file.file_size / (1024 * 1024)).toFixed(2)} MB · {new Date(file.created_at).toLocaleDateString()}{file.revision_notes ? ' · ' + file.revision_notes : ''}</small></span>
          <div className="workspace-file-actions"><label className="outline-small">Upload revision<input type="file" accept="audio/mpeg,audio/wav,audio/x-wav,audio/mp4,audio/aac,audio/flac,application/pdf,image/jpeg,image/png,image/webp,application/zip,text/plain" onClick={() => { setRevisionTarget(file); setRevisionNotes('') }} onChange={uploadFile} disabled={uploading} /></label><button className="outline-small" onClick={() => void downloadFile(file)}><Download size={13}/> Download</button></div>
        </div>)}</div> : <div className="workspace-file-empty">No files shared yet.</div>}
      </div>
      <div className="workspace-message-list">{messages.length ? messages.map(message => <article className={message.sender_id === userId ? 'workspace-message own-message' : 'workspace-message'} key={message.id}><p>{message.body}</p><small>{message.sender_id === userId ? 'You' : 'Collaborator'} · {new Date(message.created_at).toLocaleString()}</small></article>) : <div className="agreement-empty"><MessageCircle size={20}/><strong>Start the conversation.</strong><span>Share project updates, questions and next steps.</span></div>}</div>
      <form className="workspace-compose" onSubmit={send}><textarea rows={2} maxLength={4000} value={draft} onChange={event => setDraft(event.target.value)} placeholder="Write a private project message…" required/><button className="primary-btn" disabled={busy || !draft.trim()}>{busy ? <LoaderCircle className="spin" size={14}/> : <Send size={14}/>} Send</button></form>
      <button className="outline-small" type="button" onClick={() => { void loadMessages(); void loadFiles(); void loadMilestones() }}>Refresh workspace</button>
    </>}
  </section>
}
