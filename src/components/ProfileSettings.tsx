import { useEffect, useState } from 'react'
import { Bell, ChevronRight, CircleUserRound, Eye, KeyRound, LogOut, Monitor, Moon, Palette, Shield, SlidersHorizontal, Sun, UserRound, Volume2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import './ProfileSettings.css'

export type SoniqraTheme = 'dark' | 'light' | 'system'
type Props = { email: string | null; userId: string | null; role: string | null; theme: SoniqraTheme; onThemeChange: (theme: SoniqraTheme) => void; onSignOut: () => void; onCreatorStudio: () => void }

const sections = [
  { id: 'account', label: 'Account', icon: CircleUserRound, note: 'Your sign-in and identity' },
  { id: 'appearance', label: 'Appearance', icon: Palette, note: 'Make SONIQRA feel like yours' },
  { id: 'notifications', label: 'Notifications', icon: Bell, note: 'Choose what reaches you' },
  { id: 'privacy', label: 'Privacy', icon: Eye, note: 'Control your experience' },
  { id: 'security', label: 'Security', icon: Shield, note: 'Keep your account protected' },
]

function readPrefs() {
  try { return JSON.parse(localStorage.getItem('soniqra:preferences') || '{}') as Record<string, boolean> } catch { return {} }
}

export default function ProfileSettings({ email, userId, role, theme, onThemeChange, onSignOut, onCreatorStudio }: Props) {
  const [section, setSection] = useState('account')
  const [settingsExpanded, setSettingsExpanded] = useState(true)
  const [prefs, setPrefs] = useState<Record<string, boolean>>(readPrefs)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { localStorage.setItem('soniqra:preferences', JSON.stringify(prefs)); document.documentElement.dataset.motion = (prefs.motion ?? true) ? 'on' : 'off' }, [prefs])
  const toggle = (key: string) => setPrefs(current => ({ ...current, [key]: !(current[key] ?? true) }))
  const resetPassword = async () => {
    if (!supabase || !email) { setMessage('Password recovery is unavailable until you sign in.'); return }
    setBusy(true); setMessage('')
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + window.location.pathname })
    setBusy(false); setMessage(error ? error.message : 'Password reset link sent. Check your email inbox.')
  }
  const active = sections.find(item => item.id === section) ?? sections[0]
  const Icon = active.icon
  return <section className="profile-settings-page">
    <div className="ps-heading"><div><span className="ps-eyebrow">YOUR SONIQRA SPACE</span><h1>Profile <em>& settings.</em></h1><p>One place for your account, preferences and creative identity.</p></div><div className="ps-status"><span /> ACCOUNT CENTER</div></div>
    <div className="ps-layout">
      <nav className="ps-nav" aria-label="Profile settings">
        <button type="button" className="ps-user-card" aria-expanded={settingsExpanded} onClick={() => setSettingsExpanded(value => !value)}>
          <span className="ps-avatar">{email?.slice(0,1).toUpperCase() || 'S'}</span><span className="ps-user-meta"><strong>{email || 'Guest account'}</strong><small>{role ? role.replace(/^./, c => c.toUpperCase()) : 'Not signed in'}</small></span><ChevronRight className={settingsExpanded ? 'ps-user-chevron expanded' : 'ps-user-chevron'} size={16}/>
        </button>
        <div className="ps-quick-themes" aria-label="Quick theme switch">
          <button type="button" className={theme === 'light' ? 'ps-quick-theme active' : 'ps-quick-theme'} onClick={() => onThemeChange('light')} aria-label="Switch to light mode" title="Light mode"><Sun size={15}/></button>
          <button type="button" className={theme === 'dark' ? 'ps-quick-theme active' : 'ps-quick-theme'} onClick={() => onThemeChange('dark')} aria-label="Switch to dark mode" title="Dark mode"><Moon size={15}/></button>
          <button type="button" className={theme === 'system' ? 'ps-quick-theme active' : 'ps-quick-theme'} onClick={() => onThemeChange('system')} aria-label="Use system theme" title="System theme"><Monitor size={15}/></button>
        </div>
        {settingsExpanded && <>
          {sections.map(item => { const ItemIcon = item.icon; return <button key={item.id} className={section === item.id ? 'ps-nav-item active' : 'ps-nav-item'} onClick={() => { setSection(item.id); setMessage('') }}><ItemIcon size={17}/><span><strong>{item.label}</strong><small>{item.note}</small></span><ChevronRight size={15}/></button> })}
          <div className="ps-nav-divider"/>
          <button className="ps-nav-item" onClick={onCreatorStudio}><SlidersHorizontal size={17}/><span><strong>Creator studio</strong><small>Storefront and creator tools</small></span><ChevronRight size={15}/></button>
        </>}
      </nav>
      <div className="ps-content" key={section}>
        <div className="ps-content-title"><div className="ps-section-icon"><Icon size={20}/></div><div><h2>{active.label}</h2><p>{active.note}</p></div></div>
        {section === 'account' && <div className="ps-group">
          <div className="ps-row"><div><strong>Email address</strong><small>Your account's sign-in email</small></div><span className="ps-value">{email || 'Not signed in'}</span></div>
          <div className="ps-row"><div><strong>Account type</strong><small>Your current workspace access</small></div><span className="ps-value">{role || 'Guest'}</span></div>
          <div className="ps-row"><div><strong>Account ID</strong><small>Private identifier for support</small></div><span className="ps-value ps-id">{userId ? userId.slice(0,8) + '…' : '—'}</span></div>
          <div className="ps-callout">Your public creator profile is separate from these private account details. Edit your public identity and social links from Creator Studio.</div>
          <button className="ps-primary" onClick={onCreatorStudio}><UserRound size={16}/> Open creator studio</button>
        </div>}
        {section === 'appearance' && <div className="ps-group">
          <p className="ps-help">Choose the look that feels right. Your choice is saved on this device.</p>
          <div className="ps-theme-options">
            {([{id:'dark',name:'Dark',desc:'Deep black, low-glare surfaces',icon:Moon},{id:'light',name:'Light',desc:'Clean white and soft grey',icon:Sun},{id:'system',name:'System',desc:'Follow your device setting',icon:Monitor}] as const).map(option => { const OptionIcon = option.icon; return <button key={option.id} className={theme === option.id ? 'ps-theme-card selected' : 'ps-theme-card'} onClick={() => onThemeChange(option.id)}><div className={'ps-theme-preview ' + option.id}><span/><i/><b/></div><span className="ps-theme-label"><OptionIcon size={16}/><strong>{option.name}</strong></span><small>{option.desc}</small>{theme === option.id && <span className="ps-selected">SELECTED</span>}</button> })}
          </div>
          <div className="ps-row"><div><strong>Motion effects</strong><small>Subtle transitions and interface movement</small></div><button className={'ps-switch ' + ((prefs.motion ?? true) ? 'on' : '')} onClick={() => toggle('motion')} aria-label="Toggle motion effects"/></div>
        </div>}
        {section === 'notifications' && <div className="ps-group">
          <p className="ps-help">Manage local notification preferences. Email delivery depends on platform notification services.</p>
          {[['release','New releases and creator updates'],['collaboration','Collaboration requests'],['accountAlerts','Important account alerts'],['productNews','SONIQRA product news']].map(([key,label]) => <div className="ps-row" key={key}><div><strong>{label}</strong><small>Preference for this account on this device</small></div><button className={'ps-switch ' + ((prefs[key] ?? key !== 'productNews') ? 'on' : '')} onClick={() => toggle(key)} aria-label={'Toggle ' + label}/></div>)}
        </div>}
        {section === 'privacy' && <div className="ps-group">
          <div className="ps-row"><div><strong>Personalized discovery</strong><small>Use your activity to improve sound recommendations</small></div><button className={'ps-switch ' + ((prefs.personalized ?? true) ? 'on' : '')} onClick={() => toggle('personalized')} aria-label="Toggle personalized discovery"/></div>
          <div className="ps-row"><div><strong>Profile visibility</strong><small>Public creator pages are managed from Creator Studio</small></div><button className="ps-text-action" onClick={onCreatorStudio}>Manage profile <ChevronRight size={14}/></button></div>
          <div className="ps-callout">Your private account details, saved sounds and purchases are not displayed on your public creator page.</div>
        </div>}
        {section === 'security' && <div className="ps-group">
          <div className="ps-security-card"><div className="ps-security-icon"><KeyRound size={19}/></div><div><strong>Password recovery</strong><small>Send a secure password reset link to your sign-in email.</small></div><button disabled={busy || !userId} onClick={() => void resetPassword()}>{busy ? 'Sending…' : 'Send reset link'}</button></div>
          <div className="ps-row"><div><strong>Signed-in session</strong><small>{userId ? 'You are currently signed in.' : 'No active account session.'}</small></div><span className="ps-value">{userId ? 'Active' : 'Guest'}</span></div>
          {message && <p className="ps-message" role="status">{message}</p>}
          {userId && <button className="ps-danger" onClick={onSignOut}><LogOut size={16}/> Sign out of SONIQRA</button>}
        </div>}
        {section !== 'security' && message && <p className="ps-message" role="status">{message}</p>}
        <div className="ps-footnote"><Volume2 size={14}/> Your preferences are saved locally on this device.</div>
      </div>
    </div>
  </section>
}
