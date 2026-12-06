import { useEffect, useMemo, useRef, useState } from 'react'
import AuthModal from './components/AuthModal'
import ThemedSelect from './components/ThemedSelect'
import CopyrightReportModal from './components/CopyrightReportModal'
import LegalModal, { type LegalSection } from './components/LegalModal'
import CreatorDashboard from './components/CreatorDashboard'
import CollabExchange from './components/CollabExchange'
import StorefrontDirectory from './components/StorefrontDirectory'
import AdminModeration from './components/AdminModeration'
import NotificationsCenter from './components/NotificationsCenter'
import RightsCenter from './components/RightsCenter'
import Challenges from './components/Challenges'
import CreatorGrowthStudio from './components/CreatorGrowthStudio'
import AdminOperations from './components/AdminOperations'
import PublicProfile from './components/PublicProfile'
import PublicTrackPage from './components/PublicTrackPage'
import { shortCodeToTrackId } from './lib/shareLinks'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import {
  Activity, ArrowRight, AudioLines, BadgeCheck, Bell, ChartNoAxesCombined,
  ChevronDown, CircleHelp, Heart, LayoutDashboard, Music2, Trophy,
  Menu, Mic2, Play, Search, ShoppingBag, Settings2, Volume2,
  SlidersHorizontal, Sparkles, Store, Users, ShieldCheck, Flag
} from 'lucide-react'

type LicenseOption = { id: string; tier: string; price: number; terms?: string; isFreeNonProfit?: boolean }
type CartItem = { trackId: string | number; licenseId?: string; tier?: string; price?: number; title?: string; producer?: string }
type PlatformAnnouncement = { id:string; title:string; body:string; severity:'info'|'success'|'warning' }

type Track = {
  id: string | number
  title: string
  producer: string
  producerUsername?: string
  producerVerified?: boolean
  releaseType?: 'beat' | 'song'
  genre: string
  bpm: number
  key: string
  price: number
  image: string
  tag: string
  previewUrl?: string | null
  hasLicenses?: boolean
  hasFreeNonProfit?: boolean
  licenses?: LicenseOption[]
}

const demoTracks: Track[] = [
  { id: 1, title: 'MIDNIGHT RUN', producer: 'prod. by kxro', genre: 'Trap', bpm: 142, key: 'F min', price: 499, image: 'https://images.unsplash.com/photo-1519608487953-e999c86e7455?w=700&q=85', tag: 'DEMO', hasLicenses: true, licenses: [{ id: 'demo-1-mp3', tier: 'mp3', price: 499 }, { id: 'demo-1-wav', tier: 'wav', price: 899 }, { id: 'demo-1-trackout', tier: 'trackout', price: 1899 }] },
  { id: 2, title: 'NEON HEARTS', producer: 'Luca Saint', genre: 'R&B', bpm: 94, key: 'C min', price: 699, image: 'https://images.unsplash.com/photo-1519608487953-e999c86e7455?w=700&q=85&sat=-25', tag: 'DEMO', hasLicenses: true, licenses: [{ id: 'demo-2-mp3', tier: 'mp3', price: 699 }, { id: 'demo-2-wav', tier: 'wav', price: 1099 }, { id: 'demo-2-trackout', tier: 'trackout', price: 2099 }] },
  { id: 3, title: 'AFTER HOURS', producer: 'NØIR.wav', genre: 'Drill', bpm: 136, key: 'D min', price: 599, image: 'https://images.unsplash.com/photo-1519608487953-e999c86e7455?w=700&q=85&sat=20', tag: 'DEMO', hasLicenses: true, licenses: [{ id: 'demo-3-mp3', tier: 'mp3', price: 599 }, { id: 'demo-3-wav', tier: 'wav', price: 999 }, { id: 'demo-3-trackout', tier: 'trackout', price: 1999 }] },
  { id: 4, title: 'SLOW MOTION', producer: 'Mila Beats', genre: 'Afro', bpm: 108, key: 'A min', price: 799, image: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=700&q=85', tag: 'DEMO', hasLicenses: true, licenses: [{ id: 'demo-4-mp3', tier: 'mp3', price: 799 }, { id: 'demo-4-wav', tier: 'wav', price: 1199 }, { id: 'demo-4-trackout', tier: 'trackout', price: 2199 }] },
  { id: 5, title: 'BLUE LIGHTS', producer: 'Juno.wav', genre: 'R&B', bpm: 88, key: 'E♭ maj', price: 899, image: 'https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=700&q=85', tag: 'DEMO', hasLicenses: true, licenses: [{ id: 'demo-5-mp3', tier: 'mp3', price: 899 }, { id: 'demo-5-wav', tier: 'wav', price: 1299 }, { id: 'demo-5-trackout', tier: 'trackout', price: 2299 }] },
  { id: 6, title: 'NO SIGNAL', producer: '808Mason', genre: 'Trap', bpm: 150, key: 'G min', price: 549, image: 'https://images.unsplash.com/photo-1506157786151-b8491531f063?w=700&q=85', tag: 'DEMO', hasLicenses: true, licenses: [{ id: 'demo-6-mp3', tier: 'mp3', price: 549 }, { id: 'demo-6-wav', tier: 'wav', price: 949 }, { id: 'demo-6-trackout', tier: 'trackout', price: 1949 }] },
]

const isTrackUuid = (value: string | number): value is string => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)

const genres = ['All sounds', 'Trap', 'R&B', 'Drill', 'Afro', 'Pop', 'Lo-fi', 'Hip-hop', 'Electronic', 'Other']
const navItems = [
  { label: 'Discover', icon: Sparkles },
  { label: 'Beats', icon: AudioLines },
  { label: 'Songs', icon: Music2 },
  { label: 'Collab Exchange', icon: Users },
  { label: 'My dashboard', icon: LayoutDashboard },
  { label: 'Saved sounds', icon: Heart },
  { label: 'Notifications', icon: Bell },
  { label: 'Rights Center', icon: ShieldCheck },
  { label: 'Challenges', icon: Trophy },
  { label: 'Growth Studio', icon: ChartNoAxesCombined },
]

function formatAudioTime(value: number) {
  if (!Number.isFinite(value) || value < 0) return '0:00'
  const minutes = Math.floor(value / 60)
  const seconds = Math.floor(value % 60)
  return minutes + ':' + String(seconds).padStart(2, '0')
}

function waveformBars(seed: string | number) {
  const source = String(seed)
  let hash = 2166136261
  for (let i = 0; i < source.length; i++) hash = Math.imul(hash ^ source.charCodeAt(i), 16777619)
  return Array.from({ length: 52 }, (_, index) => {
    hash = Math.imul(hash ^ (index + 1), 16777619)
    const value = (hash >>> 0) / 4294967295
    return 18 + Math.round(value * 82)
  })
}

function App() {
  const initialParams = new URLSearchParams(window.location.search)
  const initialTrackId = initialParams.get('track') || shortCodeToTrackId(initialParams.get('s'))
  const [activeNav, setActiveNav] = useState(() => (initialParams.has('profile') || initialTrackId) ? 'Public Profile' : window.location.pathname.includes('/store/') ? 'Storefronts' : 'Discover')
  const [marketTracks, setMarketTracks] = useState<Track[]>(isSupabaseConfigured ? [] : demoTracks)
  const [userEmail, setUserEmail] = useState<string | null>(null)
  const [profileUsername, setProfileUsername] = useState<string | null>(() => new URLSearchParams(window.location.search).get('profile'))
  const [publicTrackId, setPublicTrackId] = useState<string | null>(() => initialTrackId)
  const [userId, setUserId] = useState<string | null>(null)
  const [userRole, setUserRole] = useState<string | null>(null)
  const [platformAnnouncement, setPlatformAnnouncement] = useState<PlatformAnnouncement | null>(null)
  const [reportTrack, setReportTrack] = useState<{ id: string; title: string } | null>(null)
  const [legalSection, setLegalSection] = useState<LegalSection | null>(null)
  const [passwordRecovery, setPasswordRecovery] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('type') === 'recovery')
  const [authOpen, setAuthOpen] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('type') === 'recovery')
  const [catalogueMessage, setCatalogueMessage] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [genre, setGenre] = useState('All sounds')
  const [search, setSearch] = useState('')
  const [playing, setPlaying] = useState<string | number | null>(null)
  const [activeTrack, setActiveTrack] = useState<Track | null>(null)
  const [playbackTime, setPlaybackTime] = useState(0)
  const [playbackDuration, setPlaybackDuration] = useState(0)
  const [playbackVolume, setPlaybackVolume] = useState(0.85)
  const [saved, setSaved] = useState<Array<string | number>>(() => { try { return JSON.parse(window.localStorage.getItem('soniqra:saved') || '[]') as Array<string | number> } catch { return [] } })
  const [cart, setCart] = useState<CartItem[]>([])
  const [cartLoadedFor, setCartLoadedFor] = useState<string | null>(null)
  const cartOwnerKey = userId || 'guest'

  const [mobileMenu, setMobileMenu] = useState(false)
  useEffect(() => {
    if (!userId && ['Admin Operations', 'Moderation'].includes(activeNav)) setActiveNav('Discover')
    else if (userRole === 'admin' && !['Admin Operations', 'Moderation', 'Challenges', 'Notifications'].includes(activeNav)) setActiveNav('Admin Operations')
    else if (userRole === 'moderator' && !['Moderation', 'Challenges', 'Notifications'].includes(activeNav)) setActiveNav('Moderation')
    else if (userRole === 'listener' && ['My dashboard', 'Growth Studio', 'Rights Center'].includes(activeNav)) setActiveNav('Discover')
  }, [userId, userRole, activeNav])

  const [mobileSearchOpen, setMobileSearchOpen] = useState(false)
  const [showFilters, setShowFilters] = useState(false)
  const [sortBy, setSortBy] = useState('newest')
  const [tempoRange, setTempoRange] = useState('any')
  const [musicalKey, setMusicalKey] = useState('any')
  const [licenseFilter, setLicenseFilter] = useState('any')
  const [minPriceFilter, setMinPriceFilter] = useState('any')

  useEffect(() => {
    if (!supabase) return
    const client = supabase
    let alive = true
    const loadMarketplace = async () => {
      const { data, error } = await client
        .from('tracks')
        .select('id,title,genre,bpm,musical_key,release_type,preview_path,cover_path,profiles(display_name,username,is_verified),track_licenses(id,price_cents,tier,terms,is_available,is_free_nonprofit,usage_limits,revenue_split,license_name)')
        .eq('status', 'published')
        .order('created_at', { ascending: false })
        .limit(24)
      if (!alive) return
      if (error) { setMarketTracks([]); setCatalogueMessage('Could not load the live catalogue. Please refresh in a moment.'); return }
      const rows = (data ?? []) as Array<Record<string, unknown>>
      const liveTracks: Track[] = rows.map((row, index) => {
        const profileValue = row.profiles as { display_name?: string; username?: string; is_verified?: boolean } | null
        const licenses = (row.track_licenses ?? []) as Array<{ id?: string; price_cents?: number; is_available?: boolean; tier?: string; terms?: string; is_free_nonprofit?: boolean; license_name?: string | null }>
        const availableLicenses: LicenseOption[] = licenses
          .filter(license => license.is_available !== false && (license.is_free_nonprofit === true || license.tier === 'free_nonprofit' || (typeof license.price_cents === 'number' && license.price_cents >= 0)))
          .map(license => ({ id: String(license.id), tier: license.license_name || String(license.tier), price: license.is_free_nonprofit || license.tier === 'free_nonprofit' ? 0 : (license.price_cents ?? 0) / 100, terms: license.terms, isFreeNonProfit: license.is_free_nonprofit === true || license.tier === 'free_nonprofit' }))
        const availablePrices = availableLicenses.map(license => license.price)
        const coverPath = typeof row.cover_path === 'string' ? row.cover_path : ''
        const previewPath = typeof row.preview_path === 'string' ? row.preview_path : ''
        return {
          id: String(row.id), title: String(row.title ?? 'Untitled sound'),
          producer: profileValue?.display_name || profileValue?.username || 'Independent creator', producerUsername: profileValue?.username || undefined, producerVerified: profileValue?.is_verified === true, releaseType: row.release_type === 'song' ? 'song' : 'beat',
          genre: String(row.genre ?? 'Other'), bpm: Number(row.bpm ?? 0),
          key: String(row.musical_key ?? '—'), price: availablePrices.length ? Math.min(...availablePrices) : 0,
          hasLicenses: availableLicenses.length > 0, hasFreeNonProfit: availableLicenses.some(license => license.isFreeNonProfit), licenses: availableLicenses,
          image: coverPath.startsWith('http') ? coverPath : demoTracks[index % demoTracks.length].image,
          tag: row.release_type === 'song' ? 'SONG RELEASE' : index === 0 ? 'LATEST BEAT' : 'BEAT UPLOAD',
          previewUrl: previewPath.startsWith('http') ? previewPath : null,
        }
      })
      setMarketTracks(liveTracks)
      setCatalogueMessage(liveTracks.length ? '' : 'No published sounds yet. Be the first creator to upload.')
    }
    void loadMarketplace()
    return () => { alive = false; audioRef.current?.pause() }
  }, [refreshKey])

  // Restore the same authenticated session for every account role after reload.
  // Supabase stores a refreshable session in this tab's sessionStorage and refreshes tokens automatically.
  useEffect(() => {
    if (!supabase) return
    let alive = true
    const client = supabase
    const applySession = (session: Awaited<ReturnType<typeof client.auth.getSession>>['data']['session']) => {
      if (!alive) return
      setUserEmail(session?.user.email ?? null)
      setUserId(session?.user.id ?? null)
    }
    const { data: listener } = client.auth.onAuthStateChange((event, session) => {
      applySession(session)
      if (event === 'PASSWORD_RECOVERY') { setPasswordRecovery(true); setAuthOpen(true) }
    })
    void client.auth.getSession().then(({ data, error }) => {
      if (error) console.error('Could not restore SONIQRA session:', error)
      applySession(data.session)
    })
    return () => { alive = false; listener.subscription.unsubscribe() }
  }, [])

  useEffect(() => {
    if (!supabase) { setPlatformAnnouncement(null); return }
    let alive = true
    void (async () => {
      try {
        const { data, error } = await supabase.from('platform_announcements').select('id,title,body,severity').eq('is_active', true).order('starts_at', { ascending: false }).limit(10)
        if (!alive) return
        if (error) { console.error('Could not load platform announcements:', error); return }
        setPlatformAnnouncement(((data ?? []) as PlatformAnnouncement[])[0] ?? null)
      } catch (cause) {
        if (alive) console.error('Could not load platform announcements:', cause)
      }
    })()
    return () => { alive = false }
  }, [refreshKey])

  useEffect(() => {
    if (!supabase || !userId) { setUserRole(null); return }
    let alive = true
    void (async () => {
      try {
        const { data, error } = await supabase.from('profiles').select('role').eq('id', userId).maybeSingle()
        if (!alive) return
        if (error) { console.error('Could not verify account workspace role:', error); setUserRole(null); return }
        setUserRole((data as { role?: string } | null)?.role ?? null)
      } catch (cause) {
        if (!alive) return
        console.error('Could not verify account workspace role:', cause)
        setUserRole(null)
      }
    })()
    return () => { alive = false }
  }, [userId])

  useEffect(() => {
    if (!supabase || !userId) return
    const client = supabase
    let alive = true
    const syncSavedTracks = async () => {
      const guestTrackIds = saved.filter(isTrackUuid)
      if (guestTrackIds.length) {
        const { error: mergeError } = await client.from('saved_tracks').upsert(
          guestTrackIds.map(track_id => ({ user_id: userId, track_id })),
          { onConflict: 'user_id,track_id', ignoreDuplicates: true },
        )
        if (mergeError) {
          if (alive) setCatalogueMessage('Your saved sounds could not be synced yet. Please try again.')
          return
        }
      }
      const { data, error } = await client.from('saved_tracks').select('track_id').eq('user_id', userId)
      if (!alive) return
      if (error) {
        setCatalogueMessage('Your account saved sounds could not be loaded. Please refresh.')
        return
      }
      const cloudIds = (data ?? []).map(row => String(row.track_id))
      setSaved(current => Array.from(new Set([...current, ...cloudIds])))
    }
    void syncSavedTracks()
    return () => { alive = false }
  }, [userId])

  useEffect(() => { window.localStorage.setItem('soniqra:saved', JSON.stringify(saved)) }, [saved])
  useEffect(() => {
    const key = cartOwnerKey
    try {
      const raw = window.localStorage.getItem('soniqra:cart:' + key)
      const legacyGuestCart = key === 'guest' ? window.localStorage.getItem('soniqra:cart') : null
      const stored = JSON.parse(raw || legacyGuestCart || '[]') as unknown[]
      setCart(stored.map(item => typeof item === 'object' && item !== null && 'trackId' in item
        ? item as CartItem
        : { trackId: item as string | number }))
    } catch { setCart([]) }
    setCartLoadedFor(key)
  }, [cartOwnerKey])
  useEffect(() => {
    if (cartLoadedFor !== cartOwnerKey) return
    window.localStorage.setItem('soniqra:cart:' + cartOwnerKey, JSON.stringify(cart))
    if (cartOwnerKey === 'guest') window.localStorage.removeItem('soniqra:cart')
  }, [cart, cartOwnerKey, cartLoadedFor])

  const filtered = useMemo(() => {
    const result = marketTracks.filter(track => {
      const matchesSaved = activeNav !== 'Saved sounds' || saved.includes(track.id)
      const matchesReleaseType = activeNav === 'Songs' ? track.releaseType === 'song' : activeNav === 'Beats' ? track.releaseType !== 'song' : true
      const matchesGenre = genre === 'All sounds' || track.genre === genre
      const q = search.toLowerCase()
      const matchesSearch = !q || [track.title, track.producer, track.genre].some(value => value.toLowerCase().includes(q))
      const matchesTempo = tempoRange === 'any' || (tempoRange === 'slow' && track.bpm > 0 && track.bpm <= 100) || (tempoRange === 'mid' && track.bpm > 100 && track.bpm <= 130) || (tempoRange === 'fast' && track.bpm > 130)
      const matchesKey = musicalKey === 'any' || track.key.trim().toLowerCase() === musicalKey.toLowerCase()
      const matchesLicense = licenseFilter === 'any' || (licenseFilter === 'nonprofit' ? track.hasFreeNonProfit === true : track.licenses?.some(license => license.price > 0) === true)
      const matchesPrice = minPriceFilter === 'any' || (minPriceFilter === 'under500' ? track.price <= 500 : minPriceFilter === '500to1000' ? track.price > 500 && track.price <= 1000 : track.price > 1000)
      return matchesSaved && matchesReleaseType && matchesGenre && matchesSearch && matchesTempo && matchesKey && matchesLicense && matchesPrice
    })
    if (sortBy === 'price-low') result.sort((a, b) => a.price - b.price)
    if (sortBy === 'price-high') result.sort((a, b) => b.price - a.price)
    if (sortBy === 'tempo') result.sort((a, b) => a.bpm - b.bpm)
    return result
  }, [marketTracks, genre, search, sortBy, tempoRange, musicalKey, activeNav, saved, licenseFilter, minPriceFilter])

  const toggleSaved = (id: string | number) => {
    const removing = saved.includes(id)
    setSaved(current => removing ? current.filter(item => item !== id) : [...current, id])
    if (!supabase || !userId || !isTrackUuid(id)) return
    const request = removing
      ? supabase.from('saved_tracks').delete().eq('user_id', userId).eq('track_id', id)
      : supabase.from('saved_tracks').upsert({ user_id: userId, track_id: id }, { onConflict: 'user_id,track_id', ignoreDuplicates: true })
    void request.then(({ error }) => {
      if (error) setCatalogueMessage('A saved sound could not sync. Please try again.')
    })
  }

  const clearSavedTracks = () => {
    setSaved([])
    if (supabase && userId) {
      void supabase.from('saved_tracks').delete().eq('user_id', userId).then(({ error }) => {
        if (error) setCatalogueMessage('Your account saved list could not be cleared. Please try again.')
      })
    }
  }
  const addPublicTrackToCart = (trackId: string, license: { id: string; tier: string; price: number }, meta: { title: string; producer: string }) => { setCart(current => current.some(item => item.trackId === trackId && item.licenseId === license.id) ? current : [...current, { trackId, licenseId: license.id, tier: license.tier, price: license.price, title: meta.title, producer: meta.producer }]); setCatalogueMessage('License added to your cart.') }
  const addToCart = (track: Track, chosenLicense?: LicenseOption) => {
    const license = chosenLicense || track.licenses?.[0]
    if (!license) return
    setCart(current => current.some(item => item.trackId === track.id && item.licenseId === license.id)
      ? current
      : [...current, { trackId: track.id, licenseId: license.id, tier: license.tier, price: license.price, title: track.title, producer: track.producer }])
    setCatalogueMessage(license.isFreeNonProfit ? 'Free for Non-Profit license added to your cart.' : 'License added to your cart.')
  }
  const openPublicTrack = (trackId: string | number) => { const id=String(trackId); setPublicTrackId(id); setProfileUsername(null); setActiveNav('Public Profile'); window.history.pushState({}, '', `${window.location.pathname}?track=${encodeURIComponent(id)}`); window.scrollTo({top:0,behavior:'smooth'}) }
  const openMyProfile = async () => { if (!supabase || !userId) { setAuthOpen(true); return } const { data } = await supabase.from('profiles').select('username').eq('id', userId).maybeSingle(); const username = (data as {username?:string}|null)?.username; if (username) openPublicProfile(username); else setCatalogueMessage('Set a public username in your profile before sharing it.') }

  const openPublicProfile = (username: string) => { setPublicTrackId(null); const clean = username.trim().toLowerCase(); if (!clean) return; setProfileUsername(clean); setActiveNav('Public Profile'); window.history.pushState({}, '', `${window.location.pathname}?profile=${encodeURIComponent(clean)}`); window.scrollTo({ top: 0, behavior: 'smooth' }) }

  useEffect(() => { const onPopState = () => { const params=new URLSearchParams(window.location.search); const name=params.get('profile'); const track=params.get('track') || shortCodeToTrackId(params.get('s')); setProfileUsername(name); setPublicTrackId(track); if (name||track) setActiveNav('Public Profile'); else setActiveNav('Discover') }; window.addEventListener('popstate', onPopState); return () => window.removeEventListener('popstate', onPopState) }, [])

  const togglePreview = (track: Track) => {
    if (!track.previewUrl) { setCatalogueMessage('A preview is not available for this sound yet.'); return }
    if (playing === track.id) { audioRef.current?.pause(); setPlaying(null); return }
    audioRef.current?.pause()
    const audio = new Audio(track.previewUrl)
    audioRef.current = audio
    audio.volume = playbackVolume
    audio.preload = 'metadata'
    audio.ontimeupdate = () => setPlaybackTime(audio.currentTime)
    audio.onloadedmetadata = () => setPlaybackDuration(Number.isFinite(audio.duration) ? audio.duration : 0)
    audio.onended = () => { setPlaying(null); setPlaybackTime(0) }
    audio.onerror = () => { setPlaying(null); setCatalogueMessage('This preview could not be played. Please try again later.') }
    setActiveTrack(track)
    setPlaybackTime(0)
    setPlaybackDuration(0)
    setPlaying(track.id)
    void audio.play().then(() => { if (supabase && userId && isTrackUuid(track.id)) void supabase.from('track_plays').insert({ user_id: userId, track_id: track.id, listened_seconds: 0 }) }).catch(() => { setPlaying(null); setCatalogueMessage('This preview could not be played. Please try again later.') })
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileMenu ? 'sidebar-open' : ''}`}>
        <a className="brand" href="#" onClick={() => setActiveNav('Discover')}>
          <span className="brand-mark"><AudioLines size={21} strokeWidth={2.5} /></span>
          <span>SONIQRA<span className="brand-dot">.</span><small>CREATOR MUSIC ECONOMY</small></span>
        </a>
        <div className="side-label">WORKSPACE</div>
        <nav className="side-nav">
          {(userRole === 'admin'
            ? [{ label: 'Challenges', icon: Trophy }, { label: 'Notifications', icon: Bell }, { label: 'Moderation', icon: ShieldCheck }, { label: 'Admin Operations', icon: Settings2 }]
            : userRole === 'moderator'
              ? [{ label: 'Challenges', icon: Trophy }, { label: 'Notifications', icon: Bell }, { label: 'Moderation', icon: ShieldCheck }]
              : navItems.filter(item => userRole === 'creator' || !['My dashboard', 'Growth Studio', 'Rights Center'].includes(item.label))).map(item => {
            const Icon = item.icon
            return <button key={item.label} className={`nav-link ${activeNav === item.label ? 'active' : ''}`} onClick={() => { setActiveNav(item.label); setMobileMenu(false) }}>
              <Icon size={18} /><span>{item.label}</span>{item.label === 'Collab Exchange' && <span className="nav-new">NEW</span>}
            </button>
          })}
        </nav>
        {!['admin', 'moderator'].includes(userRole || '') && <>
          <div className="side-label explore-label">EXPLORE</div>
          <nav className="side-nav">
            <button className="nav-link" onClick={() => { setGenre('All sounds'); setActiveNav('Beats') }}><AudioLines size={18} /><span>Browse beats</span></button>
            <button className="nav-link" onClick={() => setActiveNav('Storefronts')}><Mic2 size={18} /><span>Creators</span></button>
            <button className="nav-link" onClick={() => setActiveNav('Storefronts')}><Store size={18} /><span>Storefronts</span></button>
          </nav>
        </>}
        <div className="sidebar-bottom">
          {!['admin', 'moderator', 'listener'].includes(userRole || '') && <div className="upgrade-card">
                      <div className="upgrade-icon"><Sparkles size={17} /></div>
                      <strong>Make it yours.</strong>
                      <p>Launch your own creator storefront and grow your sound.</p>
                      <button onClick={() => setActiveNav('My dashboard')}>Open creator studio <ArrowRight size={14} /></button>
                    </div> }
          <button className="nav-link" onClick={() => setAuthOpen(true)}><CircleHelp size={18} /><span>{userEmail ? 'Account settings' : 'Sign in / Sign up'}</span></button>
          <div className="profile-mini">
            <div className="avatar">{userEmail ? userEmail.slice(0, 1).toUpperCase() : 'IZ'}</div><div><strong>{userEmail || 'Iced Zeno'}</strong><small>{userEmail ? 'Signed-in account' : 'Preview profile'}</small></div><ChevronDown size={15} />
          </div>
        </div>
      </aside>

      {mobileMenu && <button className="mobile-scrim" aria-label="Close menu" onClick={() => setMobileMenu(false)} />}

      <main className="main-area">
        {platformAnnouncement && <aside className={'platform-announcement announcement-' + platformAnnouncement.severity} role="status"><div><strong>{platformAnnouncement.title}</strong><span>{platformAnnouncement.body}</span></div><button type="button" aria-label="Dismiss announcement" onClick={() => setPlatformAnnouncement(null)}>×</button></aside>}
        <header className="topbar">
          <button className="mobile-menu-btn icon-button" onClick={() => setMobileMenu(true)} aria-label="Open menu"><Menu size={20} /></button>
          <div className="breadcrumb">Marketplace <span>/</span> <strong>{activeNav}</strong></div>
          <div className="top-actions">
            {!['admin', 'moderator'].includes(userRole || '') && <label className={`top-search ${mobileSearchOpen ? 'mobile-search-open' : ''}`} onClick={() => setMobileSearchOpen(true)}><Search size={17} /><input value={search} onFocus={() => setMobileSearchOpen(true)} onBlur={() => setMobileSearchOpen(false)} onChange={e => setSearch(e.target.value)} placeholder="Search beats, creators..." /></label>}
            {!['admin', 'moderator'].includes(userRole || '') && <button className="cart-button" onClick={() => setActiveNav('Your cart')}><ShoppingBag size={17} /><span>Cart</span><b>{cart.length}</b></button>}
            <button className="user-pill" onClick={() => userId ? void openMyProfile() : setAuthOpen(true)} aria-label={userId ? 'Open public profile' : 'Account'}><div className="avatar small-avatar">{userEmail ? userEmail.slice(0, 1).toUpperCase() : 'IZ'}</div><ChevronDown size={14} /></button>
          </div>
        </header>

        {activeNav === 'Public Profile' && publicTrackId ? <PublicTrackPage trackId={publicTrackId} onBack={() => { setPublicTrackId(null); setActiveNav('Discover'); window.history.pushState({}, '', window.location.pathname) }} onCreator={username => openPublicProfile(username)} onAddToCart={addPublicTrackToCart} /> : activeNav === 'Public Profile' && profileUsername ? <PublicProfile username={profileUsername} currentUserId={userId} onBack={() => { setProfileUsername(null); setActiveNav('Discover'); window.history.pushState({}, '', window.location.pathname) }} onOpenTrack={trackId => openPublicTrack(trackId)} onOpenProfile={username => openPublicProfile(username)} /> : activeNav === 'Discover' || activeNav === 'Beats' || activeNav === 'Songs' || activeNav === 'Saved sounds' ? <>
          <section className="hero-panel">
            <div className="hero-copy">
              <div className="eyebrow"><span className="pulse-dot" /> THE SOUND OF WHAT'S NEXT</div>
              <h1>Your next sound<br />starts <em>here.</em></h1>
              <p>Discover original beats, connect with creators, and find the sound that moves your next project.</p>
              <div className="hero-actions">
                <button className="primary-btn" onClick={() => setActiveNav('Beats')}>Explore marketplace <ArrowRight size={16} /></button>
                <button className="ghost-btn" onClick={() => setActiveNav('Collab Exchange')}><Users size={16} /> Find collaborators</button>
              </div>
              <div className="hero-proof"><div className="proof-avatars"><span>J</span><span>M</span><span>K</span><span>+</span></div><span><strong>Creators build here.</strong> Join the movement.</span></div>
            </div>
            <div className="hero-art">
              <div className="orbit orbit-one" /><div className="orbit orbit-two" />
              <div className="hero-disc"><div className="disc-grooves" /><div className="disc-center"><AudioLines size={34} /></div></div>
              <div className="floating-note note-top"><AudioLines size={15} /><span>FUTURE SOUND</span></div>
              <div className="floating-note note-bottom"><span className="equalizer"><i /><i /><i /><i /><i /></span><span>PLAY YOUR NEXT</span></div>
              <div className="art-glow" />
            </div>
            <div className="hero-index"><span>01</span> / 04</div>
          </section>

          <section className="stats-strip">
            <div><strong>{isSupabaseConfigured ? marketTracks.length : 'Preview'}</strong><small>{isSupabaseConfigured ? 'Published sounds' : 'Sample catalogue'}</small></div>
            <div><strong>Creator-first</strong><small>Built for independent music</small></div>
            <div><strong>Clear</strong><small>Tiered license options</small></div>
            <div className="stats-note"><Activity size={17} /><span>Original sound.<br /><b>Built to collaborate.</b></span></div>
          </section>

          <section className="market-section">
            <div className="section-heading">
              <div><div className="eyebrow muted-eyebrow">CURATED FOR YOUR CREATIVE FLOW</div><h2>{activeNav === 'Saved sounds' ? 'Your saved sounds' : activeNav === 'Beats' ? 'Explore beats' : 'Sounds worth discovering'}</h2><p>{activeNav === 'Saved sounds' ? (userId ? 'Your saved sounds sync with your account.' : 'Your personal shortlist is saved on this device. Sign in to sync across devices.') : 'Fresh production. Original energy. Your next favorite is here.'}</p>{!isSupabaseConfigured && <small className="demo-notice">Preview catalogue · connect the Supabase environment to load real creator uploads.</small>}</div>
              {activeNav === 'Saved sounds' ? <button className="text-link" onClick={() => { clearSavedTracks(); setActiveNav('Discover') }}>Clear saved list <ArrowRight size={15} /></button> : <button className="text-link" onClick={() => setActiveNav('Beats')}>View all sounds <ArrowRight size={15} /></button>}
            </div>
            <div className="filter-row">
              <div className="genre-pills">{genres.map(item => <button key={item} className={genre === item ? 'genre-pill selected' : 'genre-pill'} onClick={() => setGenre(item)}>{item}</button>)}</div>
              <button className={showFilters ? 'filter-button filter-active' : 'filter-button'} onClick={() => setShowFilters(!showFilters)}><SlidersHorizontal size={15} /> Filters</button>
            </div>
            {showFilters && <div className="filter-panel"><label>Sort by<ThemedSelect value={sortBy} onChange={setSortBy} options={[{value:"newest",label:"Newest"},{value:"price-low",label:"Price: low to high"},{value:"price-high",label:"Price: high to low"},{value:"tempo",label:"Tempo"}]}/></label><label>Tempo<ThemedSelect value={tempoRange} onChange={setTempoRange} options={[{value:"any",label:"Any BPM"},{value:"slow",label:"Slow · 30–100"},{value:"mid",label:"Mid · 101–130"},{value:"fast",label:"Fast · 131+"}]}/></label><label>Musical key<ThemedSelect value={musicalKey} onChange={setMusicalKey} options={[{value:"any",label:"Any key"}, ...Array.from(new Set(marketTracks.map(track => track.key.trim()).filter(key => key && key !== '—'))).sort().map(key => ({value:key,label:key}))]}/></label><label>License type<ThemedSelect value={licenseFilter} onChange={setLicenseFilter} options={[{value:"any",label:"All licenses"},{value:"nonprofit",label:"Free for Non-Profit"},{value:"paid",label:"Paid licenses"}]}/></label><label>Price range<ThemedSelect value={minPriceFilter} onChange={setMinPriceFilter} options={[{value:"any",label:"Any price"},{value:"under500",label:"Up to ₹500"},{value:"500to1000",label:"₹501–₹1,000"},{value:"over1000",label:"Above ₹1,000"}]}/></label></div>}
            {catalogueMessage && <div className="market-notice" role="status">{catalogueMessage}</div>}
            <div className="track-grid">
              {filtered.map(track => <article className="track-card" key={track.id}>
                <div className="track-cover" style={{ backgroundImage: `linear-gradient(180deg,rgba(5,5,12,.02),rgba(5,5,12,.55)),url(${track.image})` }}>
                  <span className="track-tag">{track.tag}</span>
                  <button className={playing === track.id ? 'play-cover playing' : 'play-cover'} onClick={event => { event.preventDefault(); event.stopPropagation(); togglePreview(track) }} aria-label={playing === track.id ? 'Pause preview' : 'Play preview'} title={track.previewUrl ? 'Play audio preview' : 'Preview not uploaded yet'}>{playing === track.id ? <AudioLines size={20} /> : <Play size={19} fill="currentColor" />}</button>
                  <button className={saved.includes(track.id) ? 'save-track saved' : 'save-track'} onClick={() => toggleSaved(track.id)} aria-label="Save track"><Heart size={17} fill={saved.includes(track.id) ? 'currentColor' : 'none'} /></button>
                  <span className="cover-duration">{playing === track.id ? 'PREVIEWING' : track.previewUrl ? 'AUDIO PREVIEW' : 'PREVIEW PENDING'}</span>
                </div>
                <div className="track-info"><div className="track-title-line"><div><h3><button type="button" className="track-title-open" onClick={() => openPublicTrack(track.id)}>{track.title}</button></h3><p><button type="button" className="creator-name-link" onClick={() => { const producerName = track.producerUsername || track.producer.toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, ''); openPublicProfile(producerName) }}>{track.producer}</button> {track.producerVerified&&<BadgeCheck size={12} />}</p></div><strong>{track.hasLicenses ? (track.price===0?'FREE':'₹'+track.price) : track.releaseType === 'song' ? 'LISTEN' : 'Ask'}<small>{track.hasLicenses ? '+' : ''}</small></strong></div>
                  {track.hasLicenses ? <div className="discovery-license-options"><div className="discovery-license-heading"><label>AVAILABLE LICENSES</label><small>{track.licenses?.length || 0} options · select any license</small></div>{(track.licenses || []).map(license => <div className="discovery-license-option" key={license.id}><div><strong>{license.tier.replace(/_/g,' ').toUpperCase()}</strong>{license.isFreeNonProfit && <span className="discovery-free-tag">FREE · NON-PROFIT</span>}<small>{license.terms || (license.isFreeNonProfit ? 'Non-commercial use only' : 'License terms on release page')}</small></div><b>{license.price === 0 ? 'FREE' : '₹' + license.price.toLocaleString('en-IN')}</b><button type="button" onClick={() => addToCart(track, license)}>{cart.some(item => item.trackId === track.id && item.licenseId === license.id) ? 'Added ✓' : 'Add'}</button></div>)}</div> : <div className="license-select-row"><label>{track.releaseType === 'song' ? 'MUSIC' : 'LICENSING'}</label><span className="profile-muted">{track.releaseType === 'song' ? 'Preview available · no license listed' : 'No license listed'}</span></div>}
                  <div className="track-meta"><span>{track.genre}</span><span>{track.bpm ? `${track.bpm} BPM` : 'BPM —'}</span><span>{track.key}</span><button disabled={!track.hasLicenses && track.releaseType !== 'song'} onClick={() => track.hasLicenses ? addToCart(track) : openPublicTrack(track.id)}>{!track.hasLicenses ? (track.releaseType === 'song' ? 'View song' : 'No license') : cart.some(item => item.trackId === track.id && item.licenseId === (selectedLicenses[String(track.id)] || track.licenses?.[0]?.id)) ? 'Added ✓' : 'Add to cart'}</button>{isTrackUuid(track.id) && <button className="report-track-btn" onClick={() => userId ? setReportTrack({ id: String(track.id), title: track.title }) : setAuthOpen(true)} title="Report copyright or licensing issue"><Flag size={12}/> Report</button>}</div>
                </div>
              </article>)}
              {filtered.length === 0 && <div className="empty-state"><Search size={25} /><strong>{activeNav === 'Saved sounds' ? 'No saved sounds yet' : activeNav === 'Songs' ? 'No songs released yet' : catalogueMessage || 'No sounds found'}</strong><span>{activeNav === 'Saved sounds' ? 'Tap the heart on any sound to save it here.' : isSupabaseConfigured ? 'Published creator uploads will appear here.' : 'Connect the SONIQRA backend to load the live catalogue.'}</span><button onClick={() => { setSearch(''); setGenre('All sounds'); setTempoRange('any'); setMusicalKey('any'); setLicenseFilter('any'); setMinPriceFilter('any'); setSortBy('newest') }}>Clear filters</button></div>}
            </div>
          </section>
        </> : activeNav === 'Notifications' ? <NotificationsCenter userId={userId} onNavigate={setActiveNav} onSignIn={() => setAuthOpen(true)} /> : activeNav === 'Collab Exchange' ? <CollabExchange onSignIn={() => setAuthOpen(true)} /> : activeNav === 'My dashboard' ? <CreatorDashboard onUploaded={() => setRefreshKey(value => value + 1)} onSignIn={() => setAuthOpen(true)} /> : activeNav === 'Your cart' ? <section className="placeholder-page compact-page cart-page"><div className="eyebrow">YOUR SELECTION</div><h1>Your <em>cart.</em></h1><p>{cart.length ? `${cart.length} license(s) selected. Review the license and price before checkout.` : 'Your cart is waiting for its first sound.'}</p>{cart.length > 0 && <div className="cart-summary"><span>Subtotal</span><strong>₹{cart.reduce((sum, item) => sum + (Number(item.price) || 0), 0).toLocaleString('en-IN')}</strong></div>}{cart.map((item, index) => { const t = marketTracks.find(x => x.id === item.trackId) ?? demoTracks.find(x => x.id === item.trackId); if (!t && !item.title) return null; const license = t?.licenses?.find(x => x.id === item.licenseId); const price = item.price ?? license?.price ?? t?.price ?? 0; return <div className="cart-line" key={`${item.trackId}-${item.licenseId || index}`}><span>{t?.title || item.title} <small>by {t?.producer || item.producer || 'Independent creator'} · {(item.tier || license?.tier || 'License').toUpperCase()} license</small></span><strong>₹{price.toLocaleString('en-IN')}</strong><button onClick={() => setCart(current => current.filter((_, i) => i !== index))}>Remove</button></div> })}<div className="cart-checkout-note"><strong>Secure checkout is being built.</strong><span>No payment is taken and no download is issued from this preview cart.</span></div></section> : activeNav === 'Storefronts' ? <StorefrontDirectory onOpenTrack={openPublicTrack} /> : activeNav === 'Rights Center' ? <RightsCenter userId={userId} onSignIn={() => setAuthOpen(true)} /> : activeNav === 'Challenges' ? <Challenges userId={userId} userRole={userRole} onSignIn={() => setAuthOpen(true)} /> : activeNav === 'Growth Studio' ? <CreatorGrowthStudio userId={userId} onSignIn={() => setAuthOpen(true)} /> : activeNav === 'Admin Operations' ? <AdminOperations userId={userId || ''} onNavigate={setActiveNav} /> : activeNav === 'Moderation' ? <AdminModeration userId={userId || ''} /> : <section className="placeholder-page compact-page"><div className="eyebrow">SONIQRA WORKSPACE</div><h1>{activeNav}<em>.</em></h1><p>This workspace section is being prepared for the next release.</p></section>}

        <footer className="footer"><span>© 2026 SONIQRA. Built for the ones who create.</span><span><button type="button" onClick={() => setLegalSection('terms')}>Terms</button><button type="button" onClick={() => setLegalSection('privacy')}>Privacy</button><button type="button" onClick={() => setLegalSection('copyright')}>Copyright</button></span></footer>
      </main>

      {activeTrack && <section className="soniqra-now-playing" aria-label="Audio preview player">
        <div className="soniqra-now-track"><img src={activeTrack.image} alt="" /><div><strong>{activeTrack.title}</strong><span>{activeTrack.producer} · PREVIEW</span></div></div>
        <div className="soniqra-now-controls">
          <button type="button" className="soniqra-now-play" onClick={event => { event.preventDefault(); event.stopPropagation(); const audio = audioRef.current; if (!audio) return; if (audio.paused) { void audio.play().then(() => setPlaying(activeTrack.id)).catch(() => setCatalogueMessage('This preview could not be played. Please try again later.')) } else { audio.pause(); setPlaying(null) } }} aria-label={playing === activeTrack.id ? 'Pause preview' : 'Resume preview'}>{playing === activeTrack.id ? <AudioLines size={17}/> : <Play size={16} fill="currentColor"/>}</button>
          <span className="soniqra-time">{formatAudioTime(playbackTime)}</span>
          <div className="soniqra-waveform" style={{ '--soniqra-wave-progress': (playbackDuration > 0 ? Math.min(100, playbackTime / playbackDuration * 100) : 0) + '%' } as React.CSSProperties} aria-label="Audio waveform-style progress">
            {waveformBars(activeTrack.id).map((height, index) => <span key={index} className={index / 52 * 100 <= (playbackDuration > 0 ? playbackTime / playbackDuration * 100 : 0) ? 'soniqra-wave-bar is-played' : 'soniqra-wave-bar'} style={{ height: height + '%' }} />)}
            <input className="soniqra-wave-seek" type="range" min="0" max={playbackDuration || 100} step="0.1" value={Math.min(playbackTime, playbackDuration || 100)} onChange={event => { const value = Number(event.target.value); if (audioRef.current) { audioRef.current.currentTime = value; setPlaybackTime(value) } }} aria-label="Seek through audio preview" />
          </div>
          <span className="soniqra-time">{formatAudioTime(playbackDuration)}</span>
        </div>
        <div className="soniqra-now-volume"><Volume2 size={15}/><input type="range" min="0" max="1" step="0.05" value={playbackVolume} onChange={event => { const value = Number(event.target.value); setPlaybackVolume(value); if (audioRef.current) audioRef.current.volume = value }} aria-label="Preview volume"/></div>
        <button type="button" className="soniqra-now-close" onClick={() => { audioRef.current?.pause(); audioRef.current = null; setPlaying(null); setActiveTrack(null); setPlaybackTime(0); setPlaybackDuration(0) }} aria-label="Close player">×</button>
      </section>}
      {legalSection && <LegalModal section={legalSection} onClose={() => setLegalSection(null)} />}
      {reportTrack && userId && <CopyrightReportModal trackId={reportTrack.id} trackTitle={reportTrack.title} userId={userId} onClose={() => setReportTrack(null)} />}
      {authOpen && <AuthModal onClose={() => setAuthOpen(false)} email={userEmail} onSignedOut={() => setUserEmail(null)} passwordRecovery={passwordRecovery} onPasswordUpdated={() => { setPasswordRecovery(false); setAuthOpen(false); window.history.replaceState({}, document.title, window.location.pathname) }} />}
    </div>
  )
}

export default App
