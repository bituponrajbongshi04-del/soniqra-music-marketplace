import { useEffect, useMemo, useRef, useState } from 'react'
import AuthModal from './components/AuthModal'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import {
  Activity, ArrowRight, AudioLines, BadgeCheck, Bell,
  ChevronDown, CircleHelp, Disc3, Heart, LayoutDashboard,
  Menu, MessageCircle, Mic2, Play, Plus, Search, Settings2, ShoppingBag,
  SlidersHorizontal, Sparkles, Store, UploadCloud, Users, Wallet, X
} from 'lucide-react'

type Track = {
  id: string | number
  title: string
  producer: string
  genre: string
  bpm: number
  key: string
  price: number
  image: string
  tag: string
  previewUrl?: string | null
}

const demoTracks: Track[] = [
  { id: 1, title: 'MIDNIGHT RUN', producer: 'prod. by kxro', genre: 'Trap', bpm: 142, key: 'F min', price: 29, image: 'https://images.unsplash.com/photo-1519608487953-e999c86e7455?w=700&q=85', tag: 'TRENDING' },
  { id: 2, title: 'NEON HEARTS', producer: 'Luca Saint', genre: 'R&B', bpm: 94, key: 'C min', price: 35, image: 'https://images.unsplash.com/photo-1519608487953-e999c86e7455?w=700&q=85&sat=-25', tag: 'NEW DROP' },
  { id: 3, title: 'AFTER HOURS', producer: 'NØIR.wav', genre: 'Drill', bpm: 136, key: 'D min', price: 25, image: 'https://images.unsplash.com/photo-1519608487953-e999c86e7455?w=700&q=85&sat=20', tag: 'HOT' },
  { id: 4, title: 'SLOW MOTION', producer: 'Mila Beats', genre: 'Afro', bpm: 108, key: 'A min', price: 32, image: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=700&q=85', tag: 'EDITOR PICK' },
  { id: 5, title: 'BLUE LIGHTS', producer: 'Juno.wav', genre: 'R&B', bpm: 88, key: 'E♭ maj', price: 39, image: 'https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=700&q=85', tag: 'NEW DROP' },
  { id: 6, title: 'NO SIGNAL', producer: '808Mason', genre: 'Trap', bpm: 150, key: 'G min', price: 27, image: 'https://images.unsplash.com/photo-1506157786151-b8491531f063?w=700&q=85', tag: 'TRENDING' },
]

const genres = ['All sounds', 'Trap', 'R&B', 'Drill', 'Afro', 'Pop', 'Lo-fi']
const navItems = [
  { label: 'Discover', icon: Sparkles },
  { label: 'Beats', icon: AudioLines },
  { label: 'Collab Exchange', icon: Users },
  { label: 'My dashboard', icon: LayoutDashboard },
]

function App() {
  const [activeNav, setActiveNav] = useState('Discover')
  const [marketTracks, setMarketTracks] = useState<Track[]>(demoTracks)
  const [userEmail, setUserEmail] = useState<string | null>(null)
  const [authOpen, setAuthOpen] = useState(false)
  const [catalogueMessage, setCatalogueMessage] = useState('')
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [genre, setGenre] = useState('All sounds')
  const [search, setSearch] = useState('')
  const [playing, setPlaying] = useState<string | number | null>(null)
  const [saved, setSaved] = useState<Array<string | number>>([])
  const [cart, setCart] = useState<Array<string | number>>([])
  const [mobileMenu, setMobileMenu] = useState(false)
  const [showUpload, setShowUpload] = useState(false)
  const [showFilters, setShowFilters] = useState(false)

  useEffect(() => {
    if (!supabase) return
    const client = supabase
    let alive = true
    const loadMarketplace = async () => {
      const { data, error } = await client
        .from('tracks')
        .select('id,title,genre,bpm,musical_key,preview_path,cover_path,profiles(display_name,username),track_licenses(price_cents,tier,is_available)')
        .eq('status', 'published')
        .order('created_at', { ascending: false })
        .limit(24)
      if (!alive) return
      if (error) { setMarketTracks([]); setCatalogueMessage('Could not load the live catalogue. Please refresh in a moment.'); return }
      const rows = (data ?? []) as Array<Record<string, unknown>>
      const liveTracks: Track[] = rows.map((row, index) => {
        const profileValue = row.profiles as { display_name?: string; username?: string } | null
        const licenses = (row.track_licenses ?? []) as Array<{ price_cents?: number; is_available?: boolean }>
        const availablePrices = licenses.filter(license => license.is_available !== false && typeof license.price_cents === 'number')
        const coverPath = typeof row.cover_path === 'string' ? row.cover_path : ''
        const previewPath = typeof row.preview_path === 'string' ? row.preview_path : ''
        return {
          id: String(row.id), title: String(row.title ?? 'Untitled sound'),
          producer: profileValue?.display_name || profileValue?.username || 'Independent creator',
          genre: String(row.genre ?? 'Other'), bpm: Number(row.bpm ?? 0),
          key: String(row.musical_key ?? '—'), price: availablePrices.length ? Math.min(...availablePrices.map(item => (item.price_cents ?? 0) / 100)) : 0,
          image: coverPath.startsWith('http') ? coverPath : demoTracks[index % demoTracks.length].image,
          tag: index === 0 ? 'LATEST DROP' : 'CREATOR UPLOAD',
          previewUrl: previewPath.startsWith('http') ? previewPath : null,
        }
      })
      setMarketTracks(liveTracks)
      setCatalogueMessage(liveTracks.length ? '' : 'No published sounds yet. Be the first creator to upload.')
    }
    void client.auth.getSession().then(({ data }) => { if (alive) setUserEmail(data.session?.user.email ?? null) })
    const { data: listener } = client.auth.onAuthStateChange((_event, session) => setUserEmail(session?.user.email ?? null))
    void loadMarketplace()
    return () => { alive = false; listener.subscription.unsubscribe(); audioRef.current?.pause() }
  }, [])

  const filtered = useMemo(() => marketTracks.filter(track => {
    const matchesGenre = genre === 'All sounds' || track.genre === genre
    const q = search.toLowerCase()
    const matchesSearch = !q || [track.title, track.producer, track.genre].some(value => value.toLowerCase().includes(q))
    return matchesGenre && matchesSearch
  }), [genre, search])

  const toggleSaved = (id: string | number) => setSaved(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id])
  const addToCart = (id: string | number) => setCart(current => current.includes(id) ? current : [...current, id])
  const togglePreview = (track: Track) => {
    if (!track.previewUrl) { setCatalogueMessage('A preview is not available for this sound yet.'); return }
    if (playing === track.id) { audioRef.current?.pause(); setPlaying(null); return }
    audioRef.current?.pause()
    const audio = new Audio(track.previewUrl)
    audioRef.current = audio
    audio.onended = () => setPlaying(null)
    setPlaying(track.id)
    void audio.play().catch(() => { setPlaying(null); setCatalogueMessage('This preview could not be played. Please try again later.') })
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
          {navItems.map(item => {
            const Icon = item.icon
            return <button key={item.label} className={`nav-link ${activeNav === item.label ? 'active' : ''}`} onClick={() => { setActiveNav(item.label); setMobileMenu(false) }}>
              <Icon size={18} /><span>{item.label}</span>{item.label === 'Collab Exchange' && <span className="nav-new">NEW</span>}
            </button>
          })}
        </nav>
        <div className="side-label explore-label">EXPLORE</div>
        <nav className="side-nav">
          <button className="nav-link" onClick={() => { setGenre('All sounds'); setActiveNav('Beats') }}><Disc3 size={18} /><span>Sound kits</span></button>
          <button className="nav-link" onClick={() => setActiveNav('Artists')}><Mic2 size={18} /><span>Artists</span></button>
          <button className="nav-link" onClick={() => setActiveNav('Storefronts')}><Store size={18} /><span>Storefronts</span></button>
        </nav>
        <div className="sidebar-bottom">
          <div className="upgrade-card">
            <div className="upgrade-icon"><Sparkles size={17} /></div>
            <strong>Make it yours.</strong>
            <p>Launch your own creator storefront and grow your sound.</p>
            <button onClick={() => setActiveNav('Plans')}>Explore SONIQRA Pro <ArrowRight size={14} /></button>
          </div>
          <button className="nav-link" onClick={() => setAuthOpen(true)}><CircleHelp size={18} /><span>{userEmail ? 'Account settings' : 'Sign in / Sign up'}</span></button>
          <button className="nav-link"><Settings2 size={18} /><span>Settings</span></button>
          <div className="profile-mini">
            <div className="avatar">{userEmail ? userEmail.slice(0, 1).toUpperCase() : 'IZ'}</div><div><strong>{userEmail || 'Iced Zeno'}</strong><small>{userEmail ? 'Signed-in account' : 'Preview profile'}</small></div><ChevronDown size={15} />
          </div>
        </div>
      </aside>

      {mobileMenu && <button className="mobile-scrim" aria-label="Close menu" onClick={() => setMobileMenu(false)} />}

      <main className="main-area">
        <header className="topbar">
          <button className="mobile-menu-btn icon-button" onClick={() => setMobileMenu(true)} aria-label="Open menu"><Menu size={20} /></button>
          <div className="breadcrumb">Marketplace <span>/</span> <strong>{activeNav}</strong></div>
          <div className="top-actions">
            <label className="top-search"><Search size={17} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search beats, creators..." /><kbd>⌘ K</kbd></label>
            <button className="icon-button notification-btn" aria-label="Notifications"><Bell size={18} /><i /></button>
            <button className="cart-button" onClick={() => setActiveNav('Your cart')}><ShoppingBag size={17} /><span>Cart</span><b>{cart.length}</b></button>
            <button className="user-pill" onClick={() => setAuthOpen(true)} aria-label="Account"><div className="avatar small-avatar">{userEmail ? userEmail.slice(0, 1).toUpperCase() : 'IZ'}</div><ChevronDown size={14} /></button>
          </div>
        </header>

        {activeNav === 'Discover' || activeNav === 'Beats' ? <>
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
            <div><strong>120K<span>+</span></strong><small>Sounds to discover</small></div>
            <div><strong>18K<span>+</span></strong><small>Independent creators</small></div>
            <div><strong>64<span>K+</span></strong><small>Licenses sold</small></div>
            <div className="stats-note"><Activity size={17} /><span>Independent music.<br /><b>Unlimited possibilities.</b></span></div>
          </section>

          <section className="market-section">
            <div className="section-heading">
              <div><div className="eyebrow muted-eyebrow">CURATED FOR YOUR CREATIVE FLOW</div><h2>{activeNav === 'Beats' ? 'Explore beats' : 'Sounds worth discovering'}</h2><p>Fresh production. Original energy. Your next favorite is here.</p></div>
              <button className="text-link" onClick={() => setActiveNav('Beats')}>View all sounds <ArrowRight size={15} /></button>
            </div>
            <div className="filter-row">
              <div className="genre-pills">{genres.map(item => <button key={item} className={genre === item ? 'genre-pill selected' : 'genre-pill'} onClick={() => setGenre(item)}>{item}</button>)}</div>
              <button className={showFilters ? 'filter-button filter-active' : 'filter-button'} onClick={() => setShowFilters(!showFilters)}><SlidersHorizontal size={15} /> Filters</button>
            </div>
            {showFilters && <div className="filter-panel"><span>Sort by</span><button onClick={() => setShowFilters(false)}>Popular <ChevronDown size={13} /></button><span>License</span><button onClick={() => setShowFilters(false)}>All licenses <ChevronDown size={13} /></button><span>Tempo</span><button onClick={() => setShowFilters(false)}>Any BPM <ChevronDown size={13} /></button></div>}
            <div className="track-grid">
              {filtered.map(track => <article className="track-card" key={track.id}>
                <div className="track-cover" style={{ backgroundImage: `linear-gradient(180deg,rgba(5,5,12,.02),rgba(5,5,12,.55)),url(${track.image})` }}>
                  <span className="track-tag">{track.tag}</span>
                  <button className={playing === track.id ? 'play-cover playing' : 'play-cover'} onClick={() => togglePreview(track)} aria-label={playing === track.id ? 'Pause preview' : 'Play preview'} title={track.previewUrl ? 'Play audio preview' : 'Preview not uploaded yet'}>{playing === track.id ? <AudioLines size={20} /> : <Play size={19} fill="currentColor" />}</button>
                  <button className={saved.includes(track.id) ? 'save-track saved' : 'save-track'} onClick={() => toggleSaved(track.id)} aria-label="Save track"><Heart size={17} fill={saved.includes(track.id) ? 'currentColor' : 'none'} /></button>
                  <span className="cover-duration">{playing === track.id ? 'PREVIEWING' : track.previewUrl ? 'AUDIO PREVIEW' : 'PREVIEW PENDING'}</span>
                </div>
                <div className="track-info"><div className="track-title-line"><div><h3>{track.title}</h3><p>{track.producer} <BadgeCheck size={12} /></p></div><strong>${track.price}<small>+</small></strong></div>
                  <div className="track-meta"><span>{track.genre}</span><span>{track.bpm} BPM</span><span>{track.key}</span><button onClick={() => addToCart(track.id)}>{cart.includes(track.id) ? 'Added ✓' : 'License'}</button></div>
                </div>
              </article>)}
              {filtered.length === 0 && <div className="empty-state"><Search size={25} /><strong>{catalogueMessage || 'No sounds found'}</strong><span>{isSupabaseConfigured ? 'Published creator uploads will appear here.' : 'Connect the SONIQRA backend to load the live catalogue.'}</span><button onClick={() => { setSearch(''); setGenre('All sounds') }}>Clear filters</button></div>}
            </div>
          </section>
        </> : activeNav === 'Collab Exchange' ? <section className="placeholder-page">
          <div className="eyebrow"><span className="pulse-dot" /> COLLABORATE WITHOUT LIMITS</div><h1>Make something<br /><em>together.</em></h1><p>Find vocalists, producers, songwriters and creative partners. Build tracks in shared workspaces with clear milestones and agreed revenue splits.</p>
          <div className="collab-cards"><div><Users size={22} /><strong>Find your people</strong><span>Discover creators open to working together.</span></div><div><MessageCircle size={22} /><strong>Build in private</strong><span>Share files, revisions and feedback in one space.</span></div><div><Wallet size={22} /><strong>Agree on the split</strong><span>Record revenue shares with approval from every collaborator.</span></div></div>
          <button className="primary-btn" onClick={() => setShowUpload(true)}>Post a collab opportunity <Plus size={16} /></button>
          <div className="coming-soon">COLLAB EXCHANGE · FOUNDATION PREVIEW</div>
        </section> : activeNav === 'Your cart' ? <section className="placeholder-page compact-page"><div className="eyebrow">YOUR SELECTION</div><h1>Your <em>cart.</em></h1><p>{cart.length ? `${cart.length} sound(s) added. Checkout will be enabled after secure payments are connected.` : 'Your cart is waiting for its first sound.'}</p>{cart.map(id => { const t = marketTracks.find(x => x.id === id) ?? demoTracks.find(x => x.id === id); if (!t) return null; return <div className="cart-line" key={id}><span>{t.title} <small>by {t.producer}</small></span><strong>${t.price}</strong><button onClick={() => setCart(c => c.filter(x => x !== id))}>Remove</button></div> })}</section> : <section className="placeholder-page compact-page"><div className="eyebrow">SONIQRA WORKSPACE</div><h1>{activeNav}<em>.</em></h1><p>This section is part of the product roadmap. Creator accounts, uploads, storefront subscriptions and payouts will be connected to the secure backend in the next build stage.</p><div className="collab-cards"><div><UploadCloud size={22} /><strong>Upload your sound</strong><span>Prepare beats, songs, albums and sound kits.</span></div><div><Activity size={22} /><strong>Track your growth</strong><span>Sales and audience analytics in one place.</span></div><div><Wallet size={22} /><strong>Creator earnings</strong><span>Transparent earnings and payout history.</span></div></div></section>}

        <footer className="footer"><span>© 2026 SONIQRA. Built for the ones who create.</span><span><a href="#terms">Terms</a><a href="#privacy">Privacy</a><a href="#copyright">Copyright</a></span></footer>
      </main>

      {authOpen && <AuthModal onClose={() => setAuthOpen(false)} email={userEmail} onSignedOut={() => setUserEmail(null)} />}
      {showUpload && <div className="modal-backdrop" onClick={() => setShowUpload(false)}><div className="upload-modal" onClick={e => e.stopPropagation()}><button className="modal-close" onClick={() => setShowUpload(false)}><X size={19} /></button><div className="modal-icon"><UploadCloud size={23} /></div><h2>Start creating together.</h2><p>Creator posting and file sharing will be enabled when accounts and private storage are connected.</p><button className="primary-btn full-btn" onClick={() => setShowUpload(false)}>Got it</button></div></div>}
    </div>
  )
}

export default App
