import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import AuthModal from './components/AuthModal'
import ThemedSelect from './components/ThemedSelect'
const CopyrightReportModal = lazy(() => import('./components/CopyrightReportModal'))
import type { LegalSection } from './components/LegalModal'
const LegalModal = lazy(() => import('./components/LegalModal'))
const CreatorDashboard = lazy(() => import('./components/CreatorDashboard'))
const CollabExchange = lazy(() => import('./components/CollabExchange'))
const StorefrontDirectory = lazy(() => import('./components/StorefrontDirectory'))
const AdminModeration = lazy(() => import('./components/AdminModeration'))
const NotificationsCenter = lazy(() => import('./components/NotificationsCenter'))
const RightsCenter = lazy(() => import('./components/RightsCenter'))
const Challenges = lazy(() => import('./components/Challenges'))
const CreatorGrowthStudio = lazy(() => import('./components/CreatorGrowthStudio'))
const CreatorToolkit = lazy(() => import('./components/CreatorToolkit'))
const HowItWorks = lazy(() => import('./components/HowItWorks'))
const AdminOperations = lazy(() => import('./components/AdminOperations'))
const PublicProfile = lazy(() => import('./components/PublicProfile'))
const PublicTrackPage = lazy(() => import('./components/PublicTrackPage'))
const ManualCheckout = lazy(() => import('./components/ManualCheckout'))
const MyPurchases = lazy(() => import('./components/MyPurchases'))
import type { SoniqraTheme } from './components/ProfileSettings'
const ProfileSettings = lazy(() => import('./components/ProfileSettings'))
import { shortCodeToTrackId } from './lib/shareLinks'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import {
  Activity, ArrowRight, AudioLines, BadgeCheck, Bell, ChartNoAxesCombined,
  ChevronDown, CircleHelp, Heart, LayoutDashboard, Music2, Trophy,
  Menu, Mic2, Play, Search, ShoppingBag, Settings2, Volume2,
  SlidersHorizontal, Sparkles, Store, Users, ShieldCheck, Sun, Moon, Wrench, BookOpen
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


const isTrackUuid = (value: string | number): value is string => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)

const genres = ['All sounds', 'Trap', 'R&B', 'Drill', 'Afro', 'Pop', 'Lo-fi', 'Hip-hop', 'Electronic', 'Other']
const navItems = [
  { label: 'Discover', icon: Sparkles },
  { label: 'How it works', icon: BookOpen },
  { label: 'Beats', icon: AudioLines },
  { label: 'Songs', icon: Music2 },
  { label: 'Collab Exchange', icon: Users },
  { label: 'My dashboard', icon: LayoutDashboard },
  { label: 'Saved sounds', icon: Heart },
  { label: 'Notifications', icon: Bell },
  { label: 'Rights Center', icon: ShieldCheck },
  { label: 'Challenges', icon: Trophy },
  { label: 'Growth Studio', icon: ChartNoAxesCombined },
  { label: 'Creator Toolkit', icon: Wrench },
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
  const [activeNav, setActiveNav] = useState(() => initialParams.has('settings') ? 'Profile & settings' : (initialParams.has('profile') || initialTrackId) ? 'Public Profile' : window.location.pathname.includes('/store/') ? 'Storefronts' : 'Discover')
  const [marketTracks, setMarketTracks] = useState<Track[]>([])
  const [userEmail, setUserEmail] = useState<string | null>(null)
  const [profileUsername, setProfileUsername] = useState<string | null>(() => new URLSearchParams(window.location.search).get('profile'))
  const [publicTrackId, setPublicTrackId] = useState<string | null>(() => initialTrackId)
  const [userId, setUserId] = useState<string | null>(null)
  const [userRole, setUserRole] = useState<string | null>(null)
  const [platformAnnouncement, setPlatformAnnouncement] = useState<PlatformAnnouncement | null>(null)
  const [reportTrack, setReportTrack] = useState<{ id: string; title: string } | null>(null)
  const [legalSection, setLegalSection] = useState<LegalSection | null>(null)
  const [passwordRecovery, setPasswordRecovery] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('type') === 'recovery')
  const [authOpen, setAuthOpen] = useState(() => { const callback = new URLSearchParams(window.location.hash.slice(1)); const query = new URLSearchParams(window.location.search); return callback.get('type') === 'recovery' || Boolean(callback.get('error') || callback.get('error_description') || query.get('error') || query.get('error_description')) })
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
  const [manualCheckoutItem, setManualCheckoutItem] = useState<{ item: CartItem; title: string; tier: string; amount: number } | null>(null)
  const [cartLoadedFor, setCartLoadedFor] = useState<string | null>(null)
  const cartOwnerKey = userId || 'guest'

  const [siteSettings, setSiteSettings] = useState({hero_eyebrow:'INDEPENDENT MUSIC · CLEAR RIGHTS',hero_title:'Find your next',hero_highlight:'record-ready sound.',hero_subtitle:'Discover original beats and songs, compare usage rights, and license directly from independent creators.',hero_image_url:null as string|null,brand_logo_url:null as string|null,announcement_badge:null as string|null,accent_color:'#2855d9'})
  useEffect(() => {
    if (!supabase) return
    let alive = true
    void supabase.from('platform_site_settings').select('hero_eyebrow,hero_title,hero_highlight,hero_subtitle,hero_image_url,brand_logo_url,announcement_badge,accent_color').eq('singleton', true).maybeSingle().then(({data}) => {
      if (alive && data) setSiteSettings(current => ({
        ...current, ...data,
        hero_eyebrow: data.hero_eyebrow === "THE SOUND OF WHAT'S NEXT" ? 'INDEPENDENT MUSIC · CLEAR RIGHTS' : data.hero_eyebrow,
        hero_title: data.hero_title === 'Your next sound' ? 'Find your next' : data.hero_title,
        hero_highlight: data.hero_highlight === 'starts here.' ? 'record-ready sound.' : data.hero_highlight,
        hero_subtitle: data.hero_subtitle === 'Discover original beats, connect with creators, and find the sound that moves your next project.' ? 'Discover original beats and songs, compare usage rights, and license directly from independent creators.' : data.hero_subtitle,
        accent_color: data.accent_color === '#9b7cff' ? '#2855d9' : data.accent_color,
      }))
    })
    return () => { alive = false }
  }, [])
  const [mobileMenu, setMobileMenu] = useState(false)
  const [theme, setTheme] = useState<SoniqraTheme>(() => {
    try {
      const saved = window.localStorage.getItem('soniqra:theme')
      return saved === 'light' || saved === 'system' || saved === 'dark' ? saved : 'dark'
    } catch { return 'dark' }
  })
  useEffect(() => {
    const root = document.documentElement
    const media = window.matchMedia('(prefers-color-scheme: light)')
    const apply = () => {
      const resolved = theme === 'system' ? (media.matches ? 'light' : 'dark') : theme
      root.dataset.theme = resolved
      root.dataset.themePreference = theme
      root.style.colorScheme = resolved
      const themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
      themeColor?.setAttribute('content', resolved === 'light' ? '#f5f6fa' : '#0b0b12')
    }
    apply()
    media.addEventListener?.('change', apply)
    try { window.localStorage.setItem('soniqra:theme', theme) } catch { /* Theme still works for this session if storage is unavailable. */ }
    return () => media.removeEventListener?.('change', apply)
  }, [theme])
  const isLightTheme = theme === 'light' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: light)').matches)
  useEffect(() => {
    if (!userId && ['Admin Operations', 'Moderation'].includes(activeNav)) setActiveNav('Discover')
    else if (userRole === 'admin' && !['Admin Operations', 'Moderation', 'Challenges', 'Notifications', 'Profile & settings'].includes(activeNav)) setActiveNav('Admin Operations')
    else if (userRole === 'moderator' && !['Moderation', 'Challenges', 'Notifications', 'Profile & settings'].includes(activeNav)) setActiveNav('Moderation')
    else if (userRole === 'listener' && ['My dashboard', 'Growth Studio', 'Rights Center'].includes(activeNav)) setActiveNav('Discover')
  }, [userId, userRole, activeNav])

  const [mobileSearchOpen, setMobileSearchOpen] = useState(false)
  const [showFilters, setShowFilters] = useState(false)
  const [sortBy, setSortBy] = useState('newest')
  const [priceRange, setPriceRange] = useState('any')
  const [tempoRange, setTempoRange] = useState('any')
  const [musicalKey, setMusicalKey] = useState('any')
  const [nonProfitOnly, setNonProfitOnly] = useState(false)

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
          image: coverPath.startsWith('http') ? coverPath : coverPath ? (supabase?.storage.from('track-covers').getPublicUrl(coverPath.replace(/^track-covers\//, '')).data.publicUrl || '') : '',
          tag: row.release_type === 'song' ? 'SONG RELEASE' : index === 0 ? 'LATEST BEAT' : 'BEAT UPLOAD',
          previewUrl: previewPath.startsWith('http') ? previewPath : previewPath ? (supabase?.storage.from('track-previews').getPublicUrl(previewPath.replace(/^track-previews\//, '')).data.publicUrl || null) : null,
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
    // Never migrate the old unscoped cart: it may contain another account's selections.
    // Each signed-in user and the guest session have a strictly separate namespace.
    setCartLoadedFor(null)
    setCart([])
    try {
      const raw = window.localStorage.getItem('soniqra:cart:' + key)
      const stored = JSON.parse(raw || '[]') as unknown[]
      setCart(stored.filter(item => typeof item === 'object' && item !== null && 'trackId' in item) as CartItem[])
    } catch { setCart([]) }
    window.localStorage.removeItem('soniqra:cart')
    setCartLoadedFor(key)
  }, [cartOwnerKey])
  useEffect(() => {
    if (cartLoadedFor !== cartOwnerKey) return
    window.localStorage.setItem('soniqra:cart:' + cartOwnerKey, JSON.stringify(cart))
  }, [cart, cartOwnerKey, cartLoadedFor])
  const visibleCart = cartLoadedFor === cartOwnerKey ? cart : [];


  const filtered = useMemo(() => {
    const result = marketTracks.filter(track => {
      const matchesSaved = activeNav !== 'Saved sounds' || saved.includes(track.id)
      const matchesReleaseType = activeNav === 'Songs' ? track.releaseType === 'song' : activeNav === 'Beats' ? track.releaseType !== 'song' : true
      const matchesGenre = genre === 'All sounds' || track.genre === genre
      const q = search.toLowerCase()
      const matchesSearch = !q || [track.title, track.producer, track.genre].some(value => value.toLowerCase().includes(q))
      const matchesPrice = priceRange === 'any' || (priceRange === 'under500' && track.hasLicenses && track.price < 500) || (priceRange === '500-999' && track.price >= 500 && track.price < 1000) || (priceRange === '1000+' && track.price >= 1000)
      const matchesTempo = tempoRange === 'any' || (tempoRange === 'slow' && track.bpm > 0 && track.bpm <= 100) || (tempoRange === 'mid' && track.bpm > 100 && track.bpm <= 130) || (tempoRange === 'fast' && track.bpm > 130)
      const matchesKey = musicalKey === 'any' || track.key.trim().toLowerCase() === musicalKey.toLowerCase()
      const matchesNonProfit = !nonProfitOnly || track.hasFreeNonProfit === true
      return matchesSaved && matchesReleaseType && matchesGenre && matchesSearch && matchesPrice && matchesTempo && matchesKey && matchesNonProfit
    })
    if (sortBy === 'tempo') result.sort((a, b) => a.bpm - b.bpm)
    if (sortBy === 'price-low') result.sort((a, b) => a.price - b.price)
    if (sortBy === 'price-high') result.sort((a, b) => b.price - a.price)
    return result
  }, [marketTracks, genre, search, sortBy, priceRange, tempoRange, musicalKey, nonProfitOnly, activeNav, saved])

  const hasActiveFilters = genre !== 'All sounds' || priceRange !== 'any' || tempoRange !== 'any' || musicalKey !== 'any' || nonProfitOnly || sortBy !== 'newest' || search.trim().length > 0
  const clearMarketplaceFilters = () => { setGenre('All sounds'); setPriceRange('any'); setTempoRange('any'); setMusicalKey('any'); setNonProfitOnly(false); setSortBy('newest'); setSearch('') }

  const toggleSaved = (id: string | number) => {
    const removing = saved.includes(id)
    setSaved(current => removing ? current.filter(item => item !== id) : [...current, id])
    if (!supabase || !userId || !isTrackUuid(id)) return
    const request = removing
      ? supabase.from('saved_tracks').delete().eq('user_id', userId).eq('track_id', id)
      : supabase.from('saved_tracks').upsert({ user_id: userId, track_id: id }, { onConflict: 'user_id,track_id', ignoreDuplicates: true })
    void request.then(({ error }) => {
      if (error) {
        setSaved(current => removing ? [...new Set([...current, id])] : current.filter(item => item !== id))
        setCatalogueMessage('Your saved sound could not sync. The previous saved state has been restored. Please try again.')
      }
    }, () => {
      setSaved(current => removing ? [...new Set([...current, id])] : current.filter(item => item !== id))
      setCatalogueMessage('Network issue while saving this sound. Your previous saved state has been restored.')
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
  const openPublicTrack = (trackId: string | number) => { const id=String(trackId); setPublicTrackId(id); setProfileUsername(null); setActiveNav('Public Profile'); window.history.pushState({}, '', `${window.location.pathname}?track=${encodeURIComponent(id)}`); window.scrollTo({top:0,behavior:'smooth'}) }
  const openMyProfile = () => { setActiveNav('Profile & settings'); setMobileMenu(false); window.history.pushState({}, '', window.location.pathname + '?settings=profile'); window.scrollTo({ top: 0, behavior: 'smooth' }) }

  const openPublicProfile = (username: string) => { setPublicTrackId(null); const clean = username.trim().toLowerCase(); if (!clean) return; setProfileUsername(clean); setActiveNav('Public Profile'); window.history.pushState({}, '', `${window.location.pathname}?profile=${encodeURIComponent(clean)}`); window.scrollTo({ top: 0, behavior: 'smooth' }) }

  useEffect(() => { const onPopState = () => { const params=new URLSearchParams(window.location.search); const name=params.get('profile'); const track=params.get('track') || shortCodeToTrackId(params.get('s')); setProfileUsername(name); setPublicTrackId(track); if (params.has('settings')) setActiveNav('Profile & settings'); else if (name||track) setActiveNav('Public Profile'); else setActiveNav('Discover') }; window.addEventListener('popstate', onPopState); return () => window.removeEventListener('popstate', onPopState) }, [])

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
    <div className="app-shell" style={{ "--brand-accent": siteSettings.accent_color } as React.CSSProperties}>
      <aside className={`sidebar ${mobileMenu ? 'sidebar-open' : ''}`}>
        <a className="brand" href="#" onClick={() => setActiveNav('Discover')}>
          {siteSettings.brand_logo_url ? <img className="brand-custom-logo" src={siteSettings.brand_logo_url} alt="SONIQRA logo" onError={() => setSiteSettings(current => ({ ...current, brand_logo_url: null }))} /> : <img className="brand-vector-logo" src={`${import.meta.env.BASE_URL}soniqra-logo.svg`} alt="SONIQRA" />}
          <span className="brand-caption">CREATOR MUSIC ECONOMY</span>
        </a>
        <div className="side-label">WORKSPACE</div>
        <nav className="side-nav">
          {(userRole === 'admin'
            ? [{ label: 'Challenges', icon: Trophy }, { label: 'Notifications', icon: Bell }, { label: 'Moderation', icon: ShieldCheck }, { label: 'Admin Operations', icon: Settings2 }]
            : userRole === 'moderator'
              ? [{ label: 'Challenges', icon: Trophy }, { label: 'Notifications', icon: Bell }, { label: 'Moderation', icon: ShieldCheck }]
              : navItems.filter(item => userRole === 'creator' || !['My dashboard', 'Growth Studio', 'Rights Center', 'Creator Toolkit'].includes(item.label))).map(item => {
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
          <button className="nav-link" onClick={() => userId ? openMyProfile() : setAuthOpen(true)}><CircleHelp size={18} /><span>{userEmail ? 'Profile & settings' : 'Sign in / Sign up'}</span></button>
          <button className="profile-mini profile-mini-button" onClick={() => userId ? openMyProfile() : setAuthOpen(true)} aria-label="Open profile and settings">
            <div className="avatar">{userEmail ? userEmail.slice(0, 1).toUpperCase() : 'IZ'}</div><div><strong>{userEmail || 'Iced Zeno'}</strong><small>{userEmail ? 'Profile & settings' : 'Preview profile'}</small></div><ChevronDown size={15} />
          </button>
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
            {!['admin', 'moderator'].includes(userRole || '') && <button className="cart-button" onClick={() => setActiveNav('Your cart')}><ShoppingBag size={17} /><span>Cart</span><b>{visibleCart.length}</b></button>}
            <button type="button" className="icon-button theme-shortcut" onClick={() => setTheme(isLightTheme ? 'dark' : 'light')} aria-label={isLightTheme ? 'Switch to dark theme' : 'Switch to light theme'} title={isLightTheme ? 'Dark mode' : 'Light mode'}>{isLightTheme ? <Moon size={17}/> : <Sun size={17}/>}</button>
            {userId ? <button className="user-pill" onClick={openMyProfile} aria-label="Open profile and settings"><div className="avatar small-avatar">{userEmail ? userEmail.slice(0, 1).toUpperCase() : 'S'}</div><ChevronDown size={14} /></button> : <button type="button" className="auth-entry-button" onClick={() => setAuthOpen(true)}>Sign in <span>·</span> Join free</button>}
          </div>
        </header>

        <div key={activeNav} className="route-transition-stage">\n        <Suspense fallback={<section className="page-loading" role="status"><span className="loading-orbit" /><strong>Opening your workspace</strong><small>Preparing your music tools…</small></section>}>
        {activeNav === 'How it works' ? <HowItWorks signedIn={!!userId} onNavigate={setActiveNav} onSignIn={() => setAuthOpen(true)} /> : activeNav === 'Profile & settings' ? <ProfileSettings email={userEmail} userId={userId} role={userRole} theme={theme} onThemeChange={setTheme} onSignOut={() => { void supabase?.auth.signOut() }} onCreatorStudio={() => setActiveNav('My dashboard')} /> : activeNav === 'Public Profile' && publicTrackId ? <PublicTrackPage trackId={publicTrackId} onBack={() => { setPublicTrackId(null); setActiveNav('Discover'); window.history.pushState({}, '', window.location.pathname) }} onCreator={username => openPublicProfile(username)} onAddToCart={addPublicTrackToCart} /> : activeNav === 'Public Profile' && profileUsername ? <PublicProfile username={profileUsername} currentUserId={userId} onBack={() => { setProfileUsername(null); setActiveNav('Discover'); window.history.pushState({}, '', window.location.pathname) }} onOpenTrack={trackId => openPublicTrack(trackId)} onOpenProfile={username => openPublicProfile(username)} /> : activeNav === 'Discover' || activeNav === 'Beats' || activeNav === 'Songs' || activeNav === 'Saved sounds' ? <>
          <section className="hero-panel">
            <div className="hero-copy">
              <div className="eyebrow"><span className="pulse-dot" /> {siteSettings.hero_eyebrow}</div>
              <h1>{siteSettings.hero_title}<br /><em>{siteSettings.hero_highlight}</em></h1>
              <p>{siteSettings.hero_subtitle}</p>
              <div className="hero-actions">
                <button className="primary-btn" onClick={() => setActiveNav('Beats')}>Explore marketplace <ArrowRight size={16} /></button>
                <button className="ghost-btn" onClick={() => userId ? setActiveNav('Collab Exchange') : setAuthOpen(true)}>{userId ? <Users size={16} /> : <Sparkles size={16} />}{userId ? 'Find collaborators' : 'Create free account'}</button>
                <button className="guide-quick-link" onClick={() => setActiveNav('How it works')}><BookOpen size={15}/> New here? Start here</button>
              </div>
              <div className="hero-proof" aria-label="SONIQRA platform features"><span className="hero-proof-chip">Original beats</span><span className="hero-proof-chip">Artist releases</span><span className="hero-proof-chip">Creator collabs</span></div>
            </div>
            <div className="hero-art">
              {siteSettings.hero_image_url ? <img className="hero-custom-image" src={siteSettings.hero_image_url} alt="SONIQRA featured artwork" onError={() => setSiteSettings(current => ({ ...current, hero_image_url: null }))} /> : <><div className="orbit orbit-one" /><div className="orbit orbit-two" />
              <div className="hero-disc"><div className="disc-grooves" /><div className="disc-center"><AudioLines size={34} /></div></div>
              <div className="floating-note note-top"><AudioLines size={15} /><span>FUTURE SOUND</span></div>
              <div className="floating-note note-bottom"><span className="equalizer"><i /><i /><i /><i /><i /></span><span>PLAY YOUR NEXT</span></div>
              <div className="art-glow" /></>}
            </div>
          </section>

          <section className="stats-strip">
            <div><strong>{marketTracks.length}</strong><small>Published sounds</small></div>
            <div><strong>Creator-first</strong><small>Built for independent music</small></div>
            <div><strong>Clear</strong><small>Tiered license options</small></div>
            <div className="stats-note"><Activity size={17} /><span>Original sound.<br /><b>Built to collaborate.</b></span></div>
          </section>

          <section className="market-section">
            <div className="section-heading">
              <div><div className="eyebrow muted-eyebrow">CURATED FOR YOUR CREATIVE FLOW</div><h2>{activeNav === 'Saved sounds' ? 'Your saved sounds' : activeNav === 'Beats' ? 'Explore beats' : 'Sounds worth discovering'}</h2><p>{activeNav === 'Saved sounds' ? (userId ? 'Your saved sounds sync with your account.' : 'Your personal shortlist is saved on this device. Sign in to sync across devices.') : 'Fresh production. Original energy. Your next favorite is here.'}</p></div>
              {activeNav === 'Saved sounds' ? <button className="text-link" onClick={() => { clearSavedTracks(); setActiveNav('Discover') }}>Clear saved list <ArrowRight size={15} /></button> : <button className="text-link" onClick={() => setActiveNav('Beats')}>View all sounds <ArrowRight size={15} /></button>}
            </div>
            <div className="filter-row">
              <div className="genre-pills">{genres.map(item => <button key={item} className={genre === item ? 'genre-pill selected' : 'genre-pill'} onClick={() => setGenre(item)}>{item}</button>)}</div>
              <div className="market-filter-actions">{hasActiveFilters && <button type="button" className="clear-market-filters" onClick={clearMarketplaceFilters}>Clear filters</button>}<button className={showFilters ? 'filter-button filter-active' : 'filter-button'} onClick={() => setShowFilters(!showFilters)} aria-expanded={showFilters}><SlidersHorizontal size={15} /> Filters</button></div>
            </div>
            {showFilters && <div className="filter-panel"><label>Sort by<ThemedSelect value={sortBy} onChange={setSortBy} options={[{value:"newest",label:"Newest"},{value:"tempo",label:"Tempo"},{value:"price-low",label:"Price: low to high"},{value:"price-high",label:"Price: high to low"}]}/></label><label>Price<ThemedSelect value={priceRange} onChange={setPriceRange} options={[{value:"any",label:"Any price"},{value:"under500",label:"Under ₹500"},{value:"500-999",label:"₹500–₹999"},{value:"1000+",label:"₹1,000+"}]}/></label><label>Tempo<ThemedSelect value={tempoRange} onChange={setTempoRange} options={[{value:"any",label:"Any BPM"},{value:"slow",label:"Slow · 30–100"},{value:"mid",label:"Mid · 101–130"},{value:"fast",label:"Fast · 131+"}]}/></label><label>Musical key<ThemedSelect value={musicalKey} onChange={setMusicalKey} options={[{value:"any",label:"Any key"}, ...Array.from(new Set(marketTracks.map(track => track.key.trim()).filter(key => key && key !== '—'))).sort().map(key => ({value:key,label:key}))]}/></label><label className="filter-checkbox"><input type="checkbox" checked={nonProfitOnly} onChange={event => setNonProfitOnly(event.target.checked)}/><span>Free for non-profit</span></label></div>}
            {catalogueMessage && <div className="market-notice" role="status">{catalogueMessage}</div>}
            <div className="market-results-count" aria-live="polite">{filtered.length} {filtered.length === 1 ? 'sound' : 'sounds'} found</div>
            <div className="track-grid">
              {filtered.map(track => <article className="track-card discover-track-card" key={track.id} role="button" tabIndex={0} onClick={() => openPublicTrack(track.id)} onKeyDown={event => { if (event.target !== event.currentTarget) return; if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openPublicTrack(track.id) } }}>
                <div className="track-cover discover-track-cover">
                  {track.image ? <img className="discover-cover-image" src={track.image} alt={track.title + ' cover artwork'} loading="lazy" decoding="async" onError={() => setMarketTracks(current => current.map(item => item.id === track.id ? { ...item, image: '' } : item))} /> : <div className="discover-cover-placeholder" aria-label="No cover artwork uploaded"><AudioLines size={34}/><span>SONIQRA</span></div>}
                  <span className="track-tag">SONIQRA · {track.releaseType === 'song' ? 'SONG' : 'BEAT'}</span>
                  <button className={saved.includes(track.id) ? 'save-track saved' : 'save-track'} onClick={event => { event.stopPropagation(); toggleSaved(track.id) }} aria-label="Save track"><Heart size={17} fill={saved.includes(track.id) ? 'currentColor' : 'none'} /></button>
                </div>
                <div className="track-info discover-track-info">
                  <div className="discover-track-heading"><div><h3>{track.title}</h3><p>{track.producerUsername ? <button type="button" className="creator-name-link" onClick={event => { event.stopPropagation(); openPublicProfile(track.producerUsername!) }}>{track.producer}</button> : <span className="creator-name-static">{track.producer}</span>} {track.producerVerified && <BadgeCheck size={13} />}</p></div></div>
                  <div className="discover-wave-row">
                    <button type="button" disabled={!track.previewUrl} className={playing === track.id ? 'discover-play-button is-playing' : 'discover-play-button'} onClick={event => { event.stopPropagation(); togglePreview(track) }} aria-label={playing === track.id ? 'Pause sound' : track.previewUrl ? 'Play sound' : 'Preview unavailable'} title={track.previewUrl ? 'Play preview' : 'Preview not uploaded'}>{playing === track.id ? <AudioLines size={16} /> : <Play size={15} fill="currentColor" />}</button>
                    <div className={playing === track.id ? 'discover-waveform is-playing' : 'discover-waveform'} aria-label={playing === track.id ? 'Sound is playing' : 'Audio waveform'}>
                      {waveformBars(track.id).slice(0, 36).map((height, index) => <span key={index} style={{ height: height + '%' }} />)}
                    </div>
                  </div>
                  <div className="market-card-bottom">
                    <span>{track.genre} · {track.bpm ? track.bpm + ' BPM' : 'BPM —'} · {track.key}</span>
                    <strong>{track.hasLicenses ? (track.price > 0 ? 'From ₹' + track.price.toLocaleString('en-IN') : 'Free non-profit option') : 'License details on request'}</strong>
                    <button type="button" onClick={event => { event.stopPropagation(); openPublicTrack(track.id) }}>Compare licenses <ArrowRight size={14}/></button>
                  </div>
                </div>
              </article>)}
              {filtered.length === 0 && <div className="empty-state"><Search size={25} /><strong>{activeNav === 'Saved sounds' ? 'No saved sounds yet' : activeNav === 'Songs' ? 'No songs released yet' : catalogueMessage || 'No sounds found'}</strong><span>{activeNav === 'Saved sounds' ? 'Tap the heart on any sound to save it here.' : isSupabaseConfigured ? 'Published creator uploads will appear here.' : 'Connect the SONIQRA backend to load the live catalogue.'}</span><button onClick={() => { setSearch(''); setGenre('All sounds'); setTempoRange('any'); setMusicalKey('any'); setSortBy('newest') }}>Clear filters</button></div>}
            </div>
          </section>
        </> : activeNav === 'Notifications' ? <NotificationsCenter userId={userId} onNavigate={setActiveNav} onSignIn={() => setAuthOpen(true)} /> : activeNav === 'Collab Exchange' ? <CollabExchange onSignIn={() => setAuthOpen(true)} /> : activeNav === 'My dashboard' ? <CreatorDashboard onUploaded={() => setRefreshKey(value => value + 1)} onSignIn={() => setAuthOpen(true)} /> : activeNav === 'Your cart' ? <section className="placeholder-page compact-page cart-page"><div className="eyebrow">YOUR SELECTION</div><h1>Your <em>cart.</em></h1><p>{visibleCart.length ? `${visibleCart.length} license(s) selected. Pay by UPI and submit proof for manual verification.` : 'Your cart is waiting for its first sound.'}</p>{visibleCart.length > 0 && <div className="cart-summary"><span>Subtotal</span><strong>₹{visibleCart.reduce((sum, item) => sum + (Number(item.price) || 0), 0).toLocaleString('en-IN')}</strong></div>}{visibleCart.map((item, index) => { const t = marketTracks.find(x => x.id === item.trackId); if (!t && !item.title) return null; const license = t?.licenses?.find(x => x.id === item.licenseId); const price = item.price ?? license?.price ?? t?.price ?? 0; const title = t?.title || item.title || 'SONIQRA sound'; const tier = item.tier || license?.tier || 'License'; const canCheckout = !!item.licenseId && isTrackUuid(item.trackId) && price > 0; return <div className="cart-line" key={`${item.trackId}-${item.licenseId || index}`}><span>{title} <small>by {t?.producer || item.producer || 'Independent creator'} · {tier.toUpperCase()} license</small></span><strong>₹{price.toLocaleString('en-IN')}</strong><button onClick={() => setCart(current => current.filter((_, i) => i !== index))}>Remove</button>{canCheckout && <button className="primary-btn cart-pay-button" onClick={() => { if (!userId) { setAuthOpen(true); return } setManualCheckoutItem({item,title,tier,amount:price}) }}>Pay by UPI</button>}</div> })}<div className="cart-checkout-note"><strong>Manual payment verification</strong><span>Pay using the configured SONIQRA QR, submit your UPI reference and screenshot, then wait for an administrator to verify it. Downloads unlock only after approval.</span></div>{userId ? <MyPurchases userId={userId}/> : <button className="outline-small" onClick={() => setAuthOpen(true)}>Sign in to view purchases</button>}</section> : activeNav === 'Storefronts' ? <StorefrontDirectory onOpenTrack={openPublicTrack} /> : activeNav === 'Rights Center' ? <RightsCenter userId={userId} onSignIn={() => setAuthOpen(true)} /> : activeNav === 'Challenges' ? <Challenges userId={userId} userRole={userRole} onSignIn={() => setAuthOpen(true)} /> : activeNav === 'Growth Studio' ? <CreatorGrowthStudio userId={userId} onSignIn={() => setAuthOpen(true)} /> : activeNav === 'Creator Toolkit' ? <CreatorToolkit /> : activeNav === 'Admin Operations' ? <AdminOperations userId={userId || ''} onNavigate={setActiveNav} /> : activeNav === 'Moderation' ? <AdminModeration userId={userId || ''} /> : <section className="placeholder-page compact-page"><div className="eyebrow">SONIQRA WORKSPACE</div><h1>{activeNav}<em>.</em></h1><p>This workspace section is being prepared for the next release.</p></section>}
        </Suspense>\n        </div>

        <footer className="footer"><span>© 2026 SONIQRA. Built for the ones who create.</span><span><a href={`${import.meta.env.BASE_URL}terms-of-service.html`} target="_blank" rel="noreferrer">Terms of Service</a><a href={`${import.meta.env.BASE_URL}privacy-policy.html`} target="_blank" rel="noreferrer">Privacy Policy</a><button type="button" onClick={() => setLegalSection('copyright')}>Copyright</button></span></footer>
      </main>

      {activeTrack && <section className="soniqra-now-playing" aria-label="Audio preview player">
        <div className="soniqra-now-track">{activeTrack.image ? <img src={activeTrack.image} alt="" /> : <span className="soniqra-now-art-placeholder"><AudioLines size={20}/></span>}<div><strong>{activeTrack.title}</strong><span>{activeTrack.producer} · PREVIEW</span></div></div>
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
      {legalSection && <Suspense fallback={null}><LegalModal section={legalSection} onClose={() => setLegalSection(null)} /></Suspense>}
      {reportTrack && userId && <Suspense fallback={null}><CopyrightReportModal trackId={reportTrack.id} trackTitle={reportTrack.title} userId={userId} onClose={() => setReportTrack(null)} /></Suspense>}
      {authOpen && <AuthModal onClose={() => setAuthOpen(false)} email={userEmail} onSignedOut={() => { setUserEmail(null); setUserId(null); setUserRole(null); setCart([]); setCartLoadedFor(null) }} passwordRecovery={passwordRecovery} onPasswordUpdated={() => { setPasswordRecovery(false); setAuthOpen(false); window.history.replaceState({}, document.title, window.location.pathname) }} />}
      {manualCheckoutItem && userId && <Suspense fallback={null}><ManualCheckout userId={userId} licenseId={manualCheckoutItem.item.licenseId || ''} trackTitle={manualCheckoutItem.title} licenseTier={manualCheckoutItem.tier} amount={manualCheckoutItem.amount} onClose={() => setManualCheckoutItem(null)} onSubmitted={() => { setManualCheckoutItem(null); setCatalogueMessage('Payment proof submitted. Check My purchases for the order status.') }} /></Suspense>}
    </div>
  )
}

export default App
