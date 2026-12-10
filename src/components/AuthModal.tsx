import { useEffect, useState, type FormEvent } from 'react'
import { AudioLines, Eye, EyeOff, X, Check } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Props = { onClose: () => void; email?: string | null; onSignedOut: () => void; passwordRecovery?: boolean; onPasswordUpdated?: () => void }

function GoogleMark() { return <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.46 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.76 7.18l7.73 6C44.42 37.97 46.98 31.84 46.98 24.55z"/><path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.87.93 7.55 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.15 1.45-4.92 2.3-8.18 2.3-6.26 0-11.55-4.22-13.46-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg> }

export default function AuthModal({ onClose, email, onSignedOut, passwordRecovery = false, onPasswordUpdated }: Props) {
  const [mode, setMode] = useState<'signin' | 'signup' | 'forgot' | 'reset' | 'magic'>('signin')
  const [displayName, setDisplayName] = useState('')
  const [accountType, setAccountType] = useState<'listener' | 'creator'>('listener')
  const [creatorType, setCreatorType] = useState<'producer' | 'artist'>('producer')
  const [address, setAddress] = useState(() => { try { return localStorage.getItem('soniqra:saved-email') || '' } catch { return '' } })
  const [rememberEmail, setRememberEmail] = useState(() => { try { return Boolean(localStorage.getItem('soniqra:saved-email')) } catch { return false } })
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  useEffect(() => {
    if (passwordRecovery) { setMode('reset'); setError(''); setNotice(''); return }
    const callback = new URLSearchParams(window.location.hash.replace(/^#/, ''))
    const query = new URLSearchParams(window.location.search)
    const oauthError = callback.get('error_description') || callback.get('error') || query.get('error_description') || query.get('error')
    if (oauthError) {
      const readable = oauthError.replace(/\+/g, ' ')
      const lower = readable.toLowerCase()
      if (lower.includes('invalid_client') || lower.includes('client secret is invalid') || lower.includes('unable to exchange external code')) {
        setError('Google sign-in reached Supabase, but its Google Client Secret is invalid or outdated. The project owner must create a new Web OAuth Client Secret in Google Cloud and replace the secret in Supabase → Authentication → Providers → Google. Do not share the secret in chat.')
      } else if (lower.includes('provider is not enabled')) {
        setError('Google sign-in is not enabled in Supabase yet. Enable Google and add its Web Client ID and Client Secret in Authentication → Providers.')
      } else {
        setError('Google sign-in could not be completed: ' + readable)
      }
      window.history.replaceState({}, document.title, window.location.pathname)
    }
  }, [passwordRecovery])
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const signInWithProvider = async (provider: 'google' | 'github' | 'discord' | 'apple') => {
    if (!supabase) { setError('Social sign-in is unavailable until Supabase is configured.'); return }
    setBusy(true); setError(''); setNotice('')
    try {
      const { error: authError } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo: window.location.origin + window.location.pathname, queryParams: provider === 'google' ? { prompt: 'select_account' } : undefined }
      })
      if (authError) {
        if (/provider is not enabled/i.test(authError.message)) {
          throw new Error(provider === 'google'
            ? 'Google sign-in is currently disabled in Supabase. Add the Google OAuth Client ID and Client Secret in Supabase Dashboard → Authentication → Providers, then retry.'
            : provider.toUpperCase() + ' sign-in is not enabled in Supabase yet. Use email/password until its provider credentials are configured.')
        }
        throw authError
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Social sign-in could not start. Please try again.'); setBusy(false) }
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase) { setError('Supabase is not configured yet. Add the project URL and publishable key to the deployment environment.'); return }
    setBusy(true); setError(''); setNotice('')
    try { if (rememberEmail && mode !== 'reset') localStorage.setItem('soniqra:saved-email', address.trim()); else if (!rememberEmail) localStorage.removeItem('soniqra:saved-email') } catch { /* Private browsing may block local storage. */ }
    try {
      if (mode === 'magic') {
        const { error: authError } = await supabase.auth.signInWithOtp({
          email: address.trim(),
          options: { emailRedirectTo: `${window.location.origin}${window.location.pathname}`, shouldCreateUser: true },
        })
        if (authError) throw authError
        setNotice('Secure sign-in link sent. Check your email inbox and spam folder.')
      } else if (mode === 'forgot') {
        const { error: authError } = await supabase.auth.resetPasswordForEmail(address.trim(), {
          redirectTo: `${window.location.origin}${window.location.pathname}`,
        })
        if (authError) throw authError
        setNotice('If an account exists for this email, a password reset link will arrive shortly. Check your inbox.')
      } else if (mode === 'reset') {
        if (password.length < 8) throw new Error('Choose a password with at least 8 characters.')
        if (password !== confirmPassword) throw new Error('Your passwords do not match.')
        const { error: authError } = await supabase.auth.updateUser({ password })
        if (authError) throw authError
        onPasswordUpdated?.()
        onClose()
      } else if (mode === 'signup') {
        const { data, error: authError } = await supabase.auth.signUp({
          email: address.trim(), password,
          options: {
            data: { display_name: displayName.trim() || address.split('@')[0], requested_role: accountType, requested_creator_type: creatorType },
            // Always return to the exact app origin/path that initiated signup.
            // This prevents Supabase falling back to its default localhost:3000 Site URL.
            emailRedirectTo: `${window.location.origin}${window.location.pathname}`,
          },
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
    // Each tab owns its own session, so sign out only this tab's session.
    const { error: authError } = await supabase.auth.signOut({ scope: 'local' })
    setBusy(false)
    if (authError) setError(authError.message)
    else { onSignedOut(); onClose() }
  }

  return <div className="modal-backdrop auth-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title">
      <button className="modal-close" onClick={onClose} aria-label="Close"><X size={19} /></button>
      <div className="auth-brand"><span className="brand-mark"><AudioLines size={20} /></span><span>SONIQRA<span className="brand-dot">.</span></span></div>
      {passwordRecovery || mode === 'reset' ? <>
        <div className="eyebrow">ACCOUNT SECURITY</div><h2 id="auth-title">Choose a new password.</h2><p className="auth-subtitle">Create a new password to secure your SONIQRA account.</p>
        <form onSubmit={submit} className="auth-form">
          <label>New password<span className="password-wrap"><input type={showPassword ? 'text' : 'password'} autoComplete="new-password" required minLength={8} value={password} onChange={event => setPassword(event.target.value)} placeholder="At least 8 characters" /><button type="button" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></span></label>
          <label>Confirm new password<input type="password" autoComplete="new-password" required minLength={8} value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} placeholder="Enter the password again" /></label>
          {error && <div className="auth-message auth-error" role="alert">{error}</div>}
          <button className="primary-btn full-btn" type="submit" disabled={busy}>{busy ? 'Updating…' : 'Update password'}</button>
        </form>
      </> : email ? <><div className="eyebrow">YOUR ACCOUNT</div><h2 id="auth-title">You're signed in.</h2><p className="auth-subtitle">{email}</p><button className="primary-btn full-btn" disabled={busy} onClick={signOut}>{busy ? 'Please wait…' : 'Sign out'}</button></> : <>
        <div className="eyebrow">THE CREATOR MUSIC ECONOMY</div><h2 id="auth-title">{mode === 'signup' ? 'Create your account.' : mode === 'forgot' ? 'Reset your password.' : mode === 'magic' ? 'Sign in with a secure link.' : 'Welcome back.'}</h2><p className="auth-subtitle">{mode === 'signup' ? 'Join independent creators building on SONIQRA.' : mode === 'forgot' ? 'We’ll email you a secure link to choose a new password.' : mode === 'magic' ? 'We’ll email you a one-time sign-in link. No password needed.' : 'Sign in and get back to your sound.'}</p><div className="auth-free-note"><Check size={14}/> Free account · No card required</div>
        <form onSubmit={submit} className="auth-form">
          {mode === 'signup' && <>
            <label>Your name<input autoComplete="name" value={displayName} onChange={event => setDisplayName(event.target.value)} placeholder="Display name" maxLength={60} /></label>
            <label>Account type<select className="auth-account-type" value={accountType} onChange={event => setAccountType(event.target.value as 'listener' | 'creator')}><option value="listener">Listener / Buyer</option><option value="creator">Creator / Artist / Producer</option></select></label>
            {accountType === 'creator' && <label>Creator profile type<select className="auth-account-type" value={creatorType} onChange={event => setCreatorType(event.target.value as 'producer' | 'artist')}><option value="producer">Beat Producer</option><option value="artist">Recording Artist / Singer</option></select><small>Your public profile and upload studio will be tailored to this role.</small></label>}
          </>}
          <label>Email address<input type="email" autoComplete="email" required value={address} onChange={event => setAddress(event.target.value)} placeholder="you@example.com" /></label>
          {mode !== 'forgot' && mode !== 'magic' && <label>Password<span className="password-wrap"><input type={showPassword ? 'text' : 'password'} autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} required minLength={mode === 'signup' ? 8 : 6} value={password} onChange={event => setPassword(event.target.value)} placeholder={mode === 'signup' ? 'At least 8 characters' : 'Your password'} /><button type="button" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></span></label>}
          {error && <div className="auth-message auth-error" role="alert">{error}</div>}{notice && <div className="auth-message auth-success" role="status">{notice}</div>}
          <button className="primary-btn full-btn" type="submit" disabled={busy}>{busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : mode === 'magic' ? 'Send secure sign-in link' : 'Send reset link'}</button>
        </form>
        {mode !== 'forgot' && mode !== 'magic' && <div className="auth-divider"><span>OR CONTINUE WITH</span></div>}
        {mode !== 'forgot' && mode !== 'magic' && <div className="auth-social-grid auth-google-only">
          <button type="button" disabled={busy} onClick={() => void signInWithProvider('google')}><GoogleMark/> Continue with Google</button>
        </div>}
        {mode === 'signin' && <button className="auth-email-link" type="button" disabled={busy} onClick={() => { setMode('magic'); setError(''); setNotice('') }}>Continue with email link</button>}
        {mode === 'signin' && <label className="auth-remember"><input type="checkbox" checked={rememberEmail} onChange={event => setRememberEmail(event.target.checked)}/><span>Remember my email on this device</span><Check size={14}/></label>}
        {mode === 'signin' && <p className="auth-switch"><button onClick={() => { setMode('forgot'); setError(''); setNotice('') }}>Forgot password?</button></p>}
        <p className="auth-switch">{mode === 'signup' ? 'Already have an account?' : mode === 'forgot' || mode === 'magic' ? 'Back to sign in?' : 'New to SONIQRA?'} <button onClick={() => { setMode(mode === 'signup' || mode === 'forgot' || mode === 'magic' ? 'signin' : 'signup'); setError(''); setNotice(''); setPassword('') }}>{mode === 'signup' || mode === 'forgot' || mode === 'magic' ? 'Sign in' : 'Create account'}</button></p>
      </>}
    </section>
  </div>
}
