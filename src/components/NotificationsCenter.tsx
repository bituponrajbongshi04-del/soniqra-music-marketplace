import { useCallback, useEffect, useState } from 'react'
import { Bell, CheckCheck, LoaderCircle, RefreshCw } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Notice = {
  id: string
  type: string
  title: string
  body: string
  href: string | null
  created_at: string
  read_at: string | null
}

export default function NotificationsCenter({ userId, onNavigate, onSignIn }: {
  userId: string | null
  onNavigate: (destination: string) => void
  onSignIn: () => void
}) {
  const [items, setItems] = useState<Notice[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    if (!supabase || !userId) { setItems([]); setLoading(false); return }
    setLoading(true); setError('')
    try {
      const { data, error: queryError } = await supabase
        .from('notifications')
        .select('id,type,title,body,href,created_at,read_at')
        .eq('recipient_id', userId)
        .order('created_at', { ascending: false })
        .limit(50)
      if (queryError) { setItems([]); setError('Notifications could not be loaded: ' + queryError.message) }
      else setItems((data ?? []) as Notice[])
    } catch (cause) {
      setItems([]); setError(cause instanceof Error ? cause.message : 'Network error while loading notifications.')
    } finally { setLoading(false) }
  }, [userId])

  useEffect(() => { void load() }, [load])

  const markRead = async (item: Notice) => {
    if (!supabase || !userId || item.read_at) return
    const readAt = new Date().toISOString()
    try {
      const { error: updateError } = await supabase.from('notifications')
        .update({ read_at: readAt }).eq('id', item.id).eq('recipient_id', userId).is('read_at', null)
      if (updateError) { setError(updateError.message); return }
      setItems(current => current.map(row => row.id === item.id ? { ...row, read_at: readAt } : row))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Network error while updating the notification.')
    }
  }

  const markAllRead = async () => {
    if (!supabase || !userId) return
    setBusy(true); setError(''); setNotice('')
    try {
      const readAt = new Date().toISOString()
      const { error: updateError } = await supabase.from('notifications')
        .update({ read_at: readAt }).eq('recipient_id', userId).is('read_at', null)
      if (updateError) { setError(updateError.message); return }
      setItems(current => current.map(item => item.read_at ? item : { ...item, read_at: readAt }))
      setNotice('All notifications marked as read.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Network error while marking notifications as read.')
    } finally { setBusy(false) }
  }

  const openNotice = async (item: Notice) => {
    await markRead(item)
    if (item.href === 'My dashboard' || item.href === 'Collab Exchange' || item.href === 'Your cart') onNavigate(item.href)
  }

  const unread = items.filter(item => !item.read_at).length

  if (!userId) return <section className="notifications-page"><div className="notifications-heading"><div><div className="eyebrow">YOUR ACTIVITY</div><h1>Notifications<em>.</em></h1><p>Sign in to see release updates, collaboration activity and purchase confirmations.</p></div></div><div className="creator-empty"><Bell size={25} /><strong>Your updates live here.</strong><span>Sign in to keep track of what happens across SONIQRA.</span><button onClick={onSignIn}>Sign in</button></div></section>

  return <section className="notifications-page">
    <div className="notifications-heading"><div><div className="eyebrow"><Bell size={13} /> YOUR ACTIVITY</div><h1>Notifications<em>.</em></h1><p>{unread ? `You have ${unread} unread update${unread === 1 ? '' : 's'}.` : 'You are all caught up.'}</p></div><div className="notifications-actions"><button className="outline-small" onClick={() => void load()} disabled={loading}><RefreshCw size={13} /> Refresh</button><button className="outline-small" onClick={() => void markAllRead()} disabled={!unread || busy}>{busy ? <LoaderCircle className="spin" size={13} /> : <CheckCheck size={13} />} Mark all read</button></div></div>
    {notice && <div className="creator-notice">{notice}</div>}
    {error && <div className="auth-message auth-error creator-error" role="alert">{error}</div>}
    {loading ? <div className="creator-loading"><LoaderCircle className="spin" size={20} /> Loading notifications…</div> : items.length ? <div className="notification-list">{items.map(item => <button key={item.id} className={item.read_at ? 'notification-card' : 'notification-card notification-unread'} onClick={() => void openNotice(item)}><span className="notification-icon"><Bell size={17} /></span><span className="notification-copy"><strong>{item.title}</strong><span>{item.body}</span><small>{new Date(item.created_at).toLocaleString()}</small></span>{!item.read_at && <i className="notification-dot" aria-label="Unread" />}</button>)}</div> : <div className="creator-empty"><Bell size={25} /><strong>No notifications yet.</strong><span>Real release, collaboration and verified purchase updates will appear here.</span></div>}
  </section>
}
