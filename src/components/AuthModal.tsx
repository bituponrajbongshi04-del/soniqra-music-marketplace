import { useState, type FormEvent } from 'react'
import { AudioLines, Eye, EyeOff, X } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Props = { onClose: () => void; email?: string | null; onSignedOut: () => void }

export default function AuthModal({ onClose, email, onSignedOut }: Props) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [displayName, setDisplayName] = useState('')
  const [address, setAddress] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase) { setError('Supabase is not configured yet. Add the project URL and publishable key to the deployment environment.'); return }
    setBusy(true); setError(''); setNotice('')
    try {
      if (mode === 'signup') {
        const { data, error: authError } = await supabase.auth.signUp({
          email: address.trim(), password,
          options: { data: { display_name: displayName.trim() || address.split('@')[0] } },
        })
        if (authError) throw authError
        setNotice(data.session ? 'Your SONIQRA account is ready.' : 'Check your email to confirm your account, then sign in.')
        if (data.session) onClose()
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({ email: address.trim(), password })
        if (authError) throw authError
        onClose()
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Something went wrong. Please try again.') }
    finally { setBusy(false) }
  }

  const signOut = async () => {
    if (!supabase) return
    setBusy(true)
    const { error: authError } = await supabase.auth.signOut()
    setBusy(false)
    if (authError) setError(authError.message)
    else { onSignedOut(); onClose() }
  }

  return <div className="modal-backdrop auth-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title">
      <button className="modal-close" onClick={onClose} aria-label="Close"><X size={19} /></button>
      <div className="auth-brand"><span className="brand-mark"><AudioLines size={20} /></span><span>SONIQRA<span className="brand-dot">.</span></span></div>
      {email ? <><div className="eyebrow">YOUR ACCOUNT</div><h2 id="auth-title">You're signed in.</h2><p className="auth-subtitle">{email}</p><button className="primary-btn full-btn" disabled={busy} onClick={signOut}>{busy ? 'Please wait…' : 'Sign out'}</button></> : <>
        <div className="eyebrow">THE CREATOR MUSIC ECONOMY</div><h2 id="auth-title">{mode === 'signin' ? 'Welcome back.' : 'Create your account.'}</h2><p className="auth-subtitle">{mode === 'signin' ? 'Sign in and get back to your sound.' : 'Join independent creators building on SONIQRA.'}</p>
        <form onSubmit={submit} className="auth-form">
          {mode === 'signup' && <label>Your name<input autoComplete="name" value={displayName} onChange={event => setDisplayName(event.target.value)} placeholder="Display name" maxLength={60} /></label>}
          <label>Email address<input type="email" autoComplete="email" required value={address} onChange={event => setAddress(event.target.value)} placeholder="you@example.com" /></label>
          <label>Password<span className="password-wrap"><input type={showPassword ? 'text' : 'password'} autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} required minLength={6} value={password} onChange={event => setPassword(event.target.value)} placeholder="At least 6 characters" /><button type="button" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></span></label>
          {error && <div className="auth-message auth-error" role="alert">{error}</div>}{notice && <div className="auth-message auth-success" role="status">{notice}</div>}
          <button className="primary-btn full-btn" type="submit" disabled={busy}>{busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'}</button>
        </form>
        <p className="auth-switch">{mode === 'signin' ? 'New to SONIQRA?' : 'Already have an account?'} <button onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setError(''); setNotice('') }}>{mode === 'signin' ? 'Create account' : 'Sign in'}</button></p>
      </>}
    </section>
  </div>
}
