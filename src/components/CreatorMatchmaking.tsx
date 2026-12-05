import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Compass, Filter, Globe2, LoaderCircle, MapPin, Search, Sparkles, Users } from 'lucide-react'
import { supabase } from '../lib/supabase'
import ThemedSelect from './ThemedSelect'

type DiscoveryProfile = {
  user_id: string; headline: string; about: string; creator_roles: string[]; genres: string[];
  languages: string[]; skills: string[]; availability: 'open' | 'selective' | 'unavailable';
  collaboration_mode: 'remote' | 'local' | 'either'; region: string; is_discoverable: boolean;
  profiles: { display_name?: string; username?: string; avatar_url?: string | null } | null
}
type Draft = Omit<DiscoveryProfile, 'user_id' | 'profiles' | 'updated_at'> & { user_id?: string }
const roles = ['Producer','Vocalist','Rapper','Singer','Songwriter','Mixing engineer','Mastering engineer','Instrumentalist','Composer','Sound designer']
const genres = ['Hip-hop','Trap','R&B','Drill','Afro','Pop','Electronic','Lo-fi','Rock','Acoustic','Other']
const languages = ['English','Hindi','Assamese','Bengali','Punjabi','Tamil','Telugu','Marathi','Other']
const emptyDraft: Draft = { headline:'', about:'', creator_roles:[], genres:[], languages:[], skills:[], availability:'open', collaboration_mode:'remote', region:'', is_discoverable:false }

function toggleValue(values: string[], value: string) { return values.includes(value) ? values.filter(item => item !== value) : [...values, value] }

export default function CreatorMatchmaking({ userId, onSignIn }: { userId: string | null; onSignIn: () => void }) {
  const [draft, setDraft] = useState<Draft>(emptyDraft)
  const [profiles, setProfiles] = useState<DiscoveryProfile[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState(false)
  const [query, setQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [genreFilter, setGenreFilter] = useState('')
  const [languageFilter, setLanguageFilter] = useState('')
  const [availabilityFilter, setAvailabilityFilter] = useState('open')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    if (!supabase) { setLoading(false); return }
    setLoading(true); setError('')
    try {
    const [{ data: publicCards, error: publicError }, ownResult] = await Promise.all([
      supabase.from('creator_discovery_profiles')
        .select('user_id,headline,about,creator_roles,genres,languages,skills,availability,collaboration_mode,region,is_discoverable,profiles!creator_discovery_profiles_user_id_fkey(display_name,username,avatar_url)')
        .eq('is_discoverable', true).order('updated_at', { ascending: false }).limit(100),
      userId ? supabase.from('creator_discovery_profiles')
        .select('user_id,headline,about,creator_roles,genres,languages,skills,availability,collaboration_mode,region,is_discoverable')
        .eq('user_id', userId).maybeSingle() : Promise.resolve({ data: null, error: null })
    ])
    if (publicError) setError(publicError.message)
    else setProfiles((publicCards ?? []) as unknown as DiscoveryProfile[])
    if (ownResult.error) setError(ownResult.error.message)
    if (ownResult.data) setDraft({ ...emptyDraft, ...ownResult.data } as Draft)
    else setDraft({ ...emptyDraft })
    setLoading(false)
    } catch (cause) {
      setProfiles([]); setDraft({ ...emptyDraft })
      setError(cause instanceof Error ? cause.message : 'Network error while loading creator matchmaking.')
      setLoading(false)
    }
  }, [userId])

  useEffect(() => { void load() }, [load])

  const filtered = useMemo(() => profiles.filter(profile => {
    if (profile.user_id === userId) return false
    if (availabilityFilter && profile.availability !== availabilityFilter) return false
    if (roleFilter && !profile.creator_roles.includes(roleFilter)) return false
    if (genreFilter && !profile.genres.includes(genreFilter)) return false
    if (languageFilter && !profile.languages.includes(languageFilter)) return false
    const text = [profile.headline, profile.about, profile.region, ...(profile.creator_roles || []), ...(profile.genres || []), ...(profile.languages || []), ...(profile.skills || []), profile.profiles?.display_name, profile.profiles?.username].join(' ').toLowerCase()
    return !query.trim() || text.includes(query.trim().toLowerCase())
  }), [profiles,userId,availabilityFilter,roleFilter,genreFilter,languageFilter,query])

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase || !userId) { onSignIn(); return }
    if (!draft.creator_roles.length) { setError('Choose at least one creator role.'); return }
    setSaving(true); setError(''); setNotice('')
    const payload = {
      user_id: userId, headline: draft.headline.trim(), about: draft.about.trim(),
      creator_roles: draft.creator_roles, genres: draft.genres, languages: draft.languages,
      skills: draft.skills, availability: draft.availability, collaboration_mode: draft.collaboration_mode,
      region: draft.region.trim(), is_discoverable: draft.is_discoverable,
    }
    try {
      const { error: saveError } = await supabase.from('creator_discovery_profiles').upsert(payload, { onConflict: 'user_id' })
      if (saveError) { setError(saveError.message); return }
      setEditing(false); setNotice(draft.is_discoverable ? 'Your creator card is discoverable.' : 'Your creator card is saved privately.')
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Network error while saving your creator card.')
    } finally { setSaving(false) }
  }

  const listInput = (label: string, values: string[], options: string[], key: 'creator_roles'|'genres'|'languages') =>
    <fieldset className="match-choice-group"><legend>{label}</legend><div>{options.map(option => <label key={option}><input type="checkbox" checked={values.includes(option)} onChange={() => setDraft(current => ({ ...current, [key]: toggleValue(current[key], option) }))}/>{option}</label>)}</div></fieldset>

  return <section className="matchmaking-section">
    <div className="matchmaking-heading"><div><div className="eyebrow muted-eyebrow">SONIQRA CREATOR NETWORK</div><h2><Sparkles size={21}/> Find your people</h2><p>Discover collaborators by role, sound, language and availability. Your card stays private until you opt in.</p></div><span className="matchmaking-count"><Users size={14}/>{profiles.length} creators</span></div>
    {notice && <div className="creator-notice">{notice}</div>}{error && <div className="auth-message auth-error creator-error" role="alert">{error}</div>}
    <div className="matchmaking-profile-bar"><div><strong>Your creator card</strong><small>{draft.is_discoverable ? 'Visible in Creator Matchmaking' : 'Private · only you can see your saved card'}</small></div><button className="outline-small" onClick={() => userId ? setEditing(value => !value) : onSignIn()}>{editing ? 'Close editor' : draft.user_id ? 'Edit my card' : 'Create my card'}</button></div>
    {editing && <form className="matchmaking-editor" onSubmit={save}>
      <label>Headline<input maxLength={120} value={draft.headline} onChange={event => setDraft(current => ({...current,headline:event.target.value}))} placeholder="e.g. Melodic trap producer looking for vocalists"/></label>
      <label>About your sound and what you want to create<textarea rows={3} maxLength={700} value={draft.about} onChange={event => setDraft(current => ({...current,about:event.target.value}))} placeholder="Share your style, experience and collaboration goals…"/></label>
      {listInput('Your role(s)',draft.creator_roles,roles,'creator_roles')}
      {listInput('Genres',draft.genres,genres,'genres')}
      {listInput('Languages',draft.languages,languages,'languages')}
      <label>Skills / tools (comma separated)<input value={draft.skills.join(', ')} onChange={event => setDraft(current => ({...current,skills:event.target.value.split(',').map(x=>x.trim()).filter(Boolean).slice(0,12)}))} placeholder="FL Studio, vocal editing, guitar"/></label>
      <div className="matchmaking-form-grid"><label>Availability<ThemedSelect value={draft.availability} onChange={value => setDraft(current => ({...current,availability:value as Draft['availability']}))} options={[{value:"open",label:"Open to collaborations"},{value:"selective",label:"Selective / limited"},{value:"unavailable",label:"Not available right now"}]}/></label><label>Collaboration mode<ThemedSelect value={draft.collaboration_mode} onChange={value => setDraft(current => ({...current,collaboration_mode:value as Draft['collaboration_mode']}))} options={[{value:"remote",label:"Remote"},{value:"local",label:"Local only"},{value:"either",label:"Remote or local"}]}/></label></div>
      <label>Region (city / area only, optional)<input maxLength={80} value={draft.region} onChange={event => setDraft(current => ({...current,region:event.target.value}))} placeholder="e.g. Guwahati, Assam"/></label>
      <label className="matchmaking-optin"><input type="checkbox" checked={draft.is_discoverable} onChange={event => setDraft(current => ({...current,is_discoverable:event.target.checked}))}/> <span><strong>Show my creator card publicly</strong><small>Only selected profile details are shown. Your email and private account data are never displayed here.</small></span></label>
      <div className="matchmaking-editor-actions"><span>Choose at least one role. You can hide your card any time.</span><button className="primary-btn" disabled={saving}>{saving ? <LoaderCircle className="spin" size={15}/> : 'Save creator card'}</button></div>
    </form>}
    <div className="matchmaking-filters"><div className="matchmaking-search"><Search size={16}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search creators, skills or sounds…"/></div><label><Filter size={13}/><ThemedSelect value={roleFilter} onChange={setRoleFilter} placeholder="All roles" options={[{value:"",label:"All roles"},...roles.map(item=>({value:item,label:item}))]}/></label><label><ThemedSelect value={genreFilter} onChange={setGenreFilter} placeholder="All genres" options={[{value:"",label:"All genres"},...genres.map(item=>({value:item,label:item}))]}/></label><label><ThemedSelect value={languageFilter} onChange={setLanguageFilter} placeholder="All languages" options={[{value:"",label:"All languages"},...languages.map(item=>({value:item,label:item}))]}/></label><label><ThemedSelect value={availabilityFilter} onChange={setAvailabilityFilter} placeholder="Any availability" options={[{value:"",label:"Any availability"},{value:"open",label:"Open now"},{value:"selective",label:"Selective"}]}/></label></div>
    {loading ? <div className="creator-loading"><LoaderCircle className="spin" size={18}/> Finding creators…</div> : filtered.length ? <div className="matchmaking-grid">{filtered.map(profile => <article className="matchmaking-card" key={profile.user_id}><div className="matchmaking-card-top"><div className="matchmaking-avatar">{profile.profiles?.avatar_url ? <img src={profile.profiles.avatar_url} alt=""/> : (profile.profiles?.display_name || 'C').slice(0,1).toUpperCase()}</div><span className={'matchmaking-availability availability-'+profile.availability}>{profile.availability === 'open' ? 'OPEN TO COLLAB' : 'SELECTIVE'}</span></div><h3>{profile.profiles?.display_name || profile.profiles?.username || 'Independent creator'}</h3><small>{profile.profiles?.username ? '@'+profile.profiles.username : 'SONIQRA creator'}</small>{profile.headline && <strong className="matchmaking-headline">{profile.headline}</strong>}{profile.about && <p>{profile.about}</p>}<div className="matchmaking-tags">{profile.creator_roles.map(item=><span key={item}>{item}</span>)}{profile.genres.slice(0,3).map(item=><span key={item}>{item}</span>)}</div><div className="matchmaking-meta">{profile.languages.length>0 && <span><Globe2 size={13}/>{profile.languages.join(', ')}</span>}{profile.region && <span><MapPin size={13}/>{profile.region}</span>}<span><Compass size={13}/>{profile.collaboration_mode === 'either' ? 'Remote or local' : profile.collaboration_mode}</span></div>{profile.skills.length>0 && <small className="matchmaking-skills">Skills: {profile.skills.join(' · ')}</small>}</article>)}</div> : <div className="creator-empty compact-empty"><Users size={24}/><strong>No matching creators yet.</strong><span>Try broadening filters, or create a discoverable card to help others find you.</span></div>}
  </section>
}
