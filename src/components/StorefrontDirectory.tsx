import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowUpRight, AudioLines, LoaderCircle, Music2, Pause, Play, Store } from 'lucide-react'
import { supabase } from '../lib/supabase'

type StorefrontView = { tagline: string; banner_url: string | null; accent_color: string; social_links: Record<string, string> | null }
type Creator = { id: string; username: string | null; display_name: string; bio: string | null; avatar_url: string | null; storefront_enabled: boolean; creator_storefronts?: StorefrontView[] | null }
type StoreTrack = { id: string; title: string; genre: string | null; bpm: number | null; musical_key: string | null; preview_path: string | null; cover_path: string | null; track_licenses: Array<{ id: string; tier: string; price_cents: number; is_available: boolean }> }

export default function StorefrontDirectory({ onOpenTrack }: { onOpenTrack: (trackId: string) => void }) {
  const [creators, setCreators] = useState<Creator[]>([])
  const [selected, setSelected] = useState<Creator | null>(null)
  const [tracks, setTracks] = useState<StoreTrack[]>([])
  const [loading, setLoading] = useState(true)
  const [detailLoading, setDetailLoading] = useState(false)
  const [error, setError] = useState('')
  const [previewing, setPreviewing] = useState<string | null>(null)
  const [previewProgress, setPreviewProgress] = useState(0)
  const previewAudio = useRef<HTMLAudioElement | null>(null)
  const basePath = import.meta.env.BASE_URL
  const routeUsername = () => {
    const path = window.location.pathname.startsWith(basePath) ? window.location.pathname.slice(basePath.length) : window.location.pathname.replace(/^\/+/, '')
    const parts = path.split('/').filter(Boolean)
    return parts[0] === 'store' && parts[1] ? decodeURIComponent(parts[1]) : null
  }

  const loadCreators = useCallback(async () => {
    if (!supabase) { setLoading(false); return }
    setLoading(true); setError('')
    try {
      const { data, error: queryError } = await supabase
        .from('profiles')
        .select('id,username,display_name,bio,avatar_url,storefront_enabled,creator_storefronts(tagline,banner_url,accent_color,social_links)')
        .eq('role', 'creator')
        .not('username', 'is', null)
        .order('display_name', { ascending: true })
        .limit(60)
      if (queryError) { setError(queryError.message); setCreators([]) }
      else setCreators((data ?? []) as Creator[])
    } catch (cause) {
      setCreators([]); setError(cause instanceof Error ? cause.message : 'Network error while loading creators.')
    } finally { setLoading(false) }
  }, [])

  const openCreator = useCallback(async (creator: Creator, updateUrl = true) => {
    if (!supabase) return
    if (updateUrl && creator.username) window.history.pushState({}, '', `${basePath}store/${encodeURIComponent(creator.username)}`)
    previewAudio.current?.pause()
    previewAudio.current = null
    setPreviewing(null); setPreviewProgress(0)
    setSelected(creator); setTracks([]); setDetailLoading(true); setError('')
    try {
      const { data, error: queryError } = await supabase
        .from('tracks')
        .select('id,title,genre,bpm,musical_key,preview_path,cover_path,track_licenses(id,tier,price_cents,is_available)')
        .eq('creator_id', creator.id)
        .eq('status', 'published')
        .order('created_at', { ascending: false })
        .limit(30)
      if (queryError) { setError(queryError.message); setTracks([]) }
      else setTracks((data ?? []) as StoreTrack[])
    } catch (cause) {
      setTracks([]); setError(cause instanceof Error ? cause.message : 'Network error while loading this creator profile.')
    } finally { setDetailLoading(false) }
  }, [basePath])

  useEffect(() => () => {
    previewAudio.current?.pause()
    previewAudio.current = null
  }, [])

  useEffect(() => {
    void loadCreators()
    const syncRoute = async () => {
      const username = routeUsername()
      if (!username) { setSelected(null); setTracks([]); return }
      if (!supabase) return
      const { data, error: queryError } = await supabase.from('profiles').select('id,username,display_name,bio,avatar_url,storefront_enabled,creator_storefronts(tagline,banner_url,accent_color,social_links)').eq('username', username).eq('role', 'creator').maybeSingle()
      if (queryError) { setError(queryError.message); return }
      if (data) await openCreator(data as Creator, false)
      else { setSelected(null); setTracks([]); setError('This creator profile could not be found.') }
    }
    window.addEventListener('popstate', syncRoute)
    if (routeUsername()) void syncRoute()
    return () => window.removeEventListener('popstate', syncRoute)
  }, [loadCreators, openCreator])

  if (!supabase) return <section className="storefront-page"><div className="eyebrow">CREATOR DIRECTORY</div><h1>Find your <em>people.</em></h1><p>Connect the live SONIQRA backend to browse creator profiles and published releases.</p><div className="creator-empty"><Store size={25} /><strong>Live creator directory is not connected.</strong><span>The demo catalogue does not contain real creator accounts.</span></div></section>

  return <section className="storefront-page">
    {selected ? <>
      <button className="storefront-back" onClick={() => { previewAudio.current?.pause(); previewAudio.current = null; setPreviewing(null); setPreviewProgress(0); window.history.pushState({}, '', basePath); setSelected(null); setTracks([]); setError('') }}><ArrowLeft size={15} /> All creators</button>
      <div className="storefront-profile-hero" style={{ '--storefront-accent': selected.creator_storefronts?.[0]?.accent_color || '#a991ff' } as React.CSSProperties}><div className="storefront-avatar">{selected.avatar_url ? <img src={selected.avatar_url} alt="" /> : (selected.display_name || 'C').slice(0,1).toUpperCase()}</div><div className="storefront-profile-copy"><div className="eyebrow">{selected.storefront_enabled ? 'SONIQRA PRO STOREFRONT' : 'PUBLIC CREATOR PROFILE'}</div><h1>{selected.display_name}</h1><span>@{selected.username}</span><p>{selected.creator_storefronts?.[0]?.tagline || selected.bio || 'Independent creator on SONIQRA.'}</p></div><span className={selected.storefront_enabled ? 'storefront-state active' : 'storefront-state'}>{selected.storefront_enabled ? 'STOREFRONT ACTIVE' : 'PROFILE'}</span></div>
      {selected.storefront_enabled && selected.creator_storefronts?.[0]?.banner_url && /^https:\/\//i.test(selected.creator_storefronts[0].banner_url) && <div className="storefront-custom-banner" style={{ backgroundImage: 'linear-gradient(90deg,#0d0d16aa,#0d0d1666),url("' + selected.creator_storefronts[0].banner_url.replace(/"/g, '') + '")' }} />}
      {selected.storefront_enabled && selected.creator_storefronts?.[0]?.social_links && Object.entries(selected.creator_storefronts[0].social_links).filter(([key, value]) => ['instagram', 'youtube', 'tiktok', 'soundcloud'].includes(key) && typeof value === 'string' && /^https:\/\//i.test(value)).length > 0 && <nav className="storefront-social-links" aria-label="Creator social links">
        {Object.entries(selected.creator_storefronts[0].social_links).filter(([key, value]) => ['instagram', 'youtube', 'tiktok', 'soundcloud'].includes(key) && typeof value === 'string' && /^https:\/\//i.test(value)).map(([platform, url]) => <a key={platform} href={url} target="_blank" rel="noopener noreferrer">{platform === 'youtube' ? 'YouTube' : platform === 'tiktok' ? 'TikTok' : platform === 'soundcloud' ? 'SoundCloud' : 'Instagram'} <ArrowUpRight size={12} /></a>)}
      </nav>}
      <div className="collab-section-heading"><div><div className="eyebrow muted-eyebrow">PUBLISHED RELEASES</div><h2>Sounds by {selected.display_name}</h2><p>Only approved, published uploads appear here.</p></div><span className="collab-count">{tracks.length} RELEASES</span></div>
      {error && <div className="market-notice">{error}</div>}
      {detailLoading ? <div className="creator-loading"><LoaderCircle className="spin" size={20} /> Loading releases…</div> : tracks.length ? <div className="storefront-track-list">{tracks.map(track => {
        const licenses = track.track_licenses.filter(license => license.is_available && license.tier !== 'custom')
        const paidPrices = licenses.filter(license => license.price_cents > 0).map(license => license.price_cents)
        const minPrice = paidPrices.length ? Math.min(...paidPrices) / 100 : null
        const hasFreeNonProfit = licenses.some(license => license.tier === 'free_nonprofit' || license.price_cents === 0)
        return <article className="storefront-track-row" key={track.id}><div className="storefront-track-art">{track.cover_path ? <img src={track.cover_path} alt="" /> : <AudioLines size={20} />}</div><div className="storefront-track-copy"><button type="button" className="storefront-track-title" onClick={() => onOpenTrack(track.id)}>{track.title}</button><span>{track.genre || 'Other'} · {track.bpm ? track.bpm + ' BPM' : 'BPM —'} · {track.musical_key || 'Key —'}</span>{previewing === track.id && <div className="storefront-track-progress" role="progressbar" aria-label={'Preview progress for ' + track.title} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(previewProgress)}><span style={{ width: previewProgress + '%' }} /></div>}</div><button type="button" className="storefront-track-price storefront-track-open" onClick={() => onOpenTrack(track.id)}>{minPrice === null ? (hasFreeNonProfit ? 'Free option' : 'View details') : 'From ₹' + minPrice.toLocaleString('en-IN')}<small>{licenses.length} license options · View release</small></button>{track.preview_path && /^https:\/\//i.test(track.preview_path) && <button className={previewing === track.id ? 'storefront-preview is-playing' : 'storefront-preview'} onClick={() => {
          if (previewing === track.id) { previewAudio.current?.pause(); previewAudio.current = null; setPreviewing(null); return }
          previewAudio.current?.pause()
          const audio = new Audio(track.preview_path!)
          previewAudio.current = audio
          audio.preload = 'metadata'
          audio.ontimeupdate = () => setPreviewProgress(audio.duration ? (audio.currentTime / audio.duration) * 100 : 0)
          audio.onended = () => { setPreviewing(null); setPreviewProgress(0); previewAudio.current = null }
          audio.onerror = () => { setPreviewing(null); setPreviewProgress(0); previewAudio.current = null; setError('This audio preview could not be played.') }
          setPreviewProgress(0); setPreviewing(track.id)
          void audio.play().catch(() => { setPreviewing(null); previewAudio.current = null; setError('This audio preview could not be played.') })
        }} aria-label={(previewing === track.id ? 'Pause preview for ' : 'Play preview for ') + track.title} title={previewing === track.id ? 'Pause preview' : 'Play preview'}>{previewing === track.id ? <Pause size={15} /> : <Play size={15} fill="currentColor" />}</button>}</article>
      })}</div> : <div className="creator-empty"><Music2 size={25} /><strong>No published releases yet.</strong><span>Approved creator uploads will appear here.</span></div>}
      {!selected.storefront_enabled && <div className="storefront-upgrade-note"><Store size={17} /><span><strong>Personal storefront is not active.</strong> This is a public creator profile. A paid storefront becomes available only after a verified subscription.</span></div>}
    </> : <>
      <div className="storefront-directory-hero"><div className="eyebrow"><span className="pulse-dot" /> THE PEOPLE BEHIND THE SOUND</div><h1>Meet the <em>creators.</em></h1><p>Explore independent producers and artists on SONIQRA. Open a profile to discover their published releases.</p></div>
      {error && <div className="market-notice">{error}</div>}
      {loading ? <div className="creator-loading"><LoaderCircle className="spin" size={20} /> Loading creators…</div> : creators.length ? <div className="creator-directory-grid">{creators.map(creator => <article className="creator-directory-card" key={creator.id}><div className="creator-directory-avatar">{creator.avatar_url ? <img src={creator.avatar_url} alt="" /> : (creator.display_name || 'C').slice(0,1).toUpperCase()}</div><div className="creator-directory-copy"><strong>{creator.display_name}</strong><span>@{creator.username}</span><p>{creator.bio || 'Independent creator on SONIQRA.'}</p></div><span className={creator.storefront_enabled ? 'storefront-state active' : 'storefront-state'}>{creator.storefront_enabled ? 'PRO STOREFRONT' : 'CREATOR'}</span><button onClick={() => void openCreator(creator)}>View profile <ArrowUpRight size={14} /></button></article>)}</div> : <div className="creator-empty"><UsersIcon /><strong>No creator profiles found.</strong><span>Creators who choose a username will appear here.</span></div>}
    </>}
  </section>
}

function UsersIcon() { return <AudioLines size={25} /> }
