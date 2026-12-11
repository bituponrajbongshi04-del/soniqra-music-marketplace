import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Activity, AudioLines, CheckCircle2, Clock3, Copy, FileAudio, ImagePlus, LoaderCircle, Music2, Pencil, Plus, Share2, UploadCloud } from 'lucide-react'
import type { User } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import ThemedSelect from './ThemedSelect'
import ImageCropper from './ImageCropper'
import { trackIdToShortCode } from '../lib/shareLinks'

type TrackMetadata = { title: string; description: string | null; genre: string | null; bpm: number | null; musical_key: string | null; cover_path: string | null; status: string }
type TrackRevision = { id: string; track_id: string; revision_number: number; changed_by: string | null; old_metadata: TrackMetadata; new_metadata: TrackMetadata; created_at: string }
type CreatorTrack = { id: string; title: string; description: string | null; genre: string | null; bpm: number | null; musical_key: string | null; release_type?: 'beat' | 'song'; status: string; created_at: string; cover_path: string | null; scheduled_at: string | null; archived_at?: string | null }
type TrackReviewDecision = { track_id: string; decision: 'published' | 'rejected'; reason: string | null; created_at: string }
type CreatorIntegrityFinding = { track_id:string; finding_type:string; review_status:string; matched_track_id:string|null; confidence:number|null }
type TrackAiScreening = {
  track_id: string; status: 'pending' | 'clear' | 'flagged' | 'error' | 'legacy_unscanned'
  is_ai: boolean | null; ai_score: number | null; detected_model: string | null; error_code: string | null; updated_at: string
  result?: { models?: { orphea?: { ai_probability?: number | null }; fakeprint?: { ai_probability?: number | null; available?: boolean; reason?: string } } }
}
type CreatorSale = { id: string; buyer_id: string; amount_cents: number; currency: string; created_at: string; track_licenses: { tier?: string; tracks: { title?: string } | null } | null }
type CreatorProfile = { display_name: string; username: string | null; bio: string | null; avatar_url: string | null; storefront_enabled: boolean; creator_type?: 'artist' | 'producer' | null; moderation_override?: boolean | null }
type CreatorSubscription = { plan_code: string; status: string; current_period_end: string | null }
type StorefrontSettings = { tagline: string; banner_url: string | null; accent_color: string; social_links: Record<string, string> }
type ArtworkDimensions = { width: number; height: number }
type ReleaseControls = { moderation_enabled: boolean; ai_detection_enabled: boolean }

async function getArtworkDimensions(file: File): Promise<ArtworkDimensions> {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('Artwork could not be opened. Please choose a valid JPG, PNG or WEBP image.'))
      image.src = url
    })
    return { width: image.naturalWidth, height: image.naturalHeight }
  } finally { URL.revokeObjectURL(url) }
}

function toLocalDateTimeInput(date: Date) { return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16) }

async function validateArtwork(file: File): Promise<string | null> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return 'Cover artwork must be JPG, PNG or WEBP.'
  if (file.size > 10 * 1024 * 1024) return 'Cover artwork must be no larger than 10 MB before cropping.'
  try { const dimensions = await getArtworkDimensions(file); if (dimensions.width !== 3000 || dimensions.height !== 3000) return 'Artwork must be exported at exactly 3000 × 3000 pixels. Please use the crop editor.'; return null }
  catch (error) { return error instanceof Error ? error.message : 'Artwork could not be checked.' }
}

type Tier = 'mp3' | 'wav' | 'premium' | 'trackout' | 'exclusive' | 'custom' | 'free_nonprofit'
const tiers: Array<{ id: Tier; label: string; defaultPrice: string; hint: string }> = [
  { id: 'mp3', label: 'MP3 License', defaultPrice: '499', hint: 'MP3 delivery' },
  { id: 'wav', label: 'WAV License', defaultPrice: '999', hint: 'High-quality WAV file' },
  { id: 'premium', label: 'Premium License', defaultPrice: '1499', hint: 'Expanded usage rights as defined in the written license terms' },
  { id: 'trackout', label: 'Trackout License', defaultPrice: '1999', hint: 'WAV stems / individual trackouts' },
  { id: 'exclusive', label: 'Exclusive License', defaultPrice: '9999', hint: 'Exclusive purchase subject to the explicit written agreement and rights stated by the creator' },
  { id: 'custom', label: 'Custom License', defaultPrice: '0', hint: 'Custom license terms to be agreed in writing before purchase' },
  { id: 'free_nonprofit', label: 'Free for Non-Profit', defaultPrice: '0', hint: 'Free use for non-commercial, non-profit projects only. Commercial use, monetization, paid advertising and resale are not permitted.' },
]

export default function CreatorDashboard({ onUploaded, onSignIn }: { onUploaded: () => void; onSignIn: () => void }) {
  const [user, setUser] = useState<User | null>(null)
  const [myTracks, setMyTracks] = useState<CreatorTrack[]>([])
  const [rejectionReasons, setRejectionReasons] = useState<Record<string, string>>({})
  const [aiScreenings, setAiScreenings] = useState<Record<string, TrackAiScreening>>({})
  const [integrityFindings, setIntegrityFindings] = useState<Record<string, CreatorIntegrityFinding[]>>({})
  const [scanningTrackId, setScanningTrackId] = useState<string | null>(null)
  const [sales, setSales] = useState<CreatorSale[]>([])
  const [profile, setProfile] = useState<CreatorProfile | null>(null)
  const [subscription, setSubscription] = useState<CreatorSubscription | null>(null)
  const [storefront, setStorefront] = useState<StorefrontSettings>({ tagline: '', banner_url: '', accent_color: '#a991ff', social_links: {} })
  const [storefrontOpen, setStorefrontOpen] = useState(false)
  const [savingStorefront, setSavingStorefront] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [displayName, setDisplayName] = useState('')
  const [username, setUsername] = useState('')
  const [usernameAvailability, setUsernameAvailability] = useState('')
  const [bio, setBio] = useState('')
  const [avatarUrl, setAvatarUrl] = useState('')
  const [avatarFile, setAvatarFile] = useState<File | null>(null)
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)
  const [releaseControls,setReleaseControls] = useState<ReleaseControls>({moderation_enabled:true,ai_detection_enabled:true})
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [uploadStep, setUploadStep] = useState(0)
  const [showForm, setShowForm] = useState(false)
  const [releaseType, setReleaseType] = useState<'beat' | 'song'>('beat')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [genre, setGenre] = useState('Trap')
  const [bpm, setBpm] = useState('140')
  const [musicalKey, setMusicalKey] = useState('C min')
  const [scheduleRelease, setScheduleRelease] = useState(false)
  const [scheduledPublishAt, setScheduledPublishAt] = useState(() => toLocalDateTimeInput(new Date(Date.now() + 60 * 60 * 1000)))
  const [preview, setPreview] = useState<File | null>(null)
  const [original, setOriginal] = useState<File | null>(null)
  const [cover, setCover] = useState<File | null>(null)
  const [cropRequest, setCropRequest] = useState<{ file: File; target: 'cover' | 'editCover' | 'avatar' } | null>(null)
  const [coverPreviewUrl, setCoverPreviewUrl] = useState('')

  useEffect(() => {
    const clean = username.trim().toLowerCase()
    if (!supabase || !user || !clean) { setUsernameAvailability(''); return }
    const client = supabase
    if (!/^[a-z0-9_]{3,24}$/.test(clean)) { setUsernameAvailability('Use 3–24 lowercase letters, numbers or underscores.'); return }
    if (clean === profile?.username) { setUsernameAvailability('Current handle'); return }
    let active = true
    const timer = window.setTimeout(async () => {
      const { data, error: checkError } = await client.from('profiles').select('id').eq('username', clean).neq('id', user.id).maybeSingle()
      if (!active) return
      setUsernameAvailability(checkError ? 'Could not check handle right now.' : data ? 'This handle is already taken.' : 'Handle is available.')
    }, 350)
    return () => { active = false; window.clearTimeout(timer) }
  }, [username, user, profile?.username])

  useEffect(() => {
    if (!cover) { setCoverPreviewUrl(''); return }
    const url = URL.createObjectURL(cover)
    setCoverPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [cover])

  useEffect(() => {
    if (!avatarFile) { setAvatarPreviewUrl(''); return }
    const url = URL.createObjectURL(avatarFile)
    setAvatarPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [avatarFile])
  const [prices, setPrices] = useState<Record<Tier, string>>({ mp3: '499', wav: '999', premium: '1499', trackout: '1999', exclusive: '9999', custom: '0', free_nonprofit: '0' })
  const [selectedTiers, setSelectedTiers] = useState<Tier[]>(['mp3'])
  const [creatorSharePercent, setCreatorSharePercent] = useState('100')
  const [collaboratorSharePercent, setCollaboratorSharePercent] = useState('0')
  const [nonProfitMaxStreams, setNonProfitMaxStreams] = useState('10000')
  const [nonProfitMaxVideos, setNonProfitMaxVideos] = useState('1')
  const [notice, setNotice] = useState('')
  const [deletingTrackId,setDeletingTrackId] = useState<string|null>(null)
  const [error, setError] = useState('')
  const [releaseSearch, setReleaseSearch] = useState('')
  const [releaseStatus, setReleaseStatus] = useState('all')
  const [editingTrack, setEditingTrack] = useState<CreatorTrack | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [editGenre, setEditGenre] = useState('Trap')
  const [editBpm, setEditBpm] = useState('')
  const [editKey, setEditKey] = useState('')
  const [editCover, setEditCover] = useState<File | null>(null)
  const [savingRelease, setSavingRelease] = useState(false)
  const [historyTrackId, setHistoryTrackId] = useState<string | null>(null)
  const [trackHistory, setTrackHistory] = useState<TrackRevision[]>([])
  const [reviewHistory, setReviewHistory] = useState<TrackReviewDecision[]>([])
  const [loadingHistory, setLoadingHistory] = useState(false)

  const releaseShareUrl = (trackId:string, compact:boolean) => window.location.origin + window.location.pathname + (compact ? '?s=' + trackIdToShortCode(trackId) : '?track=' + encodeURIComponent(trackId))
  const copyReleaseShareUrl = async (track:CreatorTrack, compact:boolean) => {
    try {
      await navigator.clipboard.writeText(releaseShareUrl(track.id,compact))
      setNotice('Release link copied.')
    } catch { setError('Could not copy the share link. Open the public release and copy its URL instead.') }
  }
  const shareRelease = async (track:CreatorTrack) => {
    const url = releaseShareUrl(track.id,true)
    try {
      if (navigator.share) await navigator.share({ title: track.title, text: 'Listen to '+track.title+' on SONIQRA', url })
      else { await navigator.clipboard.writeText(url); setNotice('Share link copied.') }
    } catch (cause) {
      if (cause instanceof Error && cause.name === 'AbortError') return
      try { await navigator.clipboard.writeText(url); setNotice('Share link copied.') }
      catch { setError('Sharing is not available on this device right now.') }
    }
  }
  const loadProfile = useCallback(async (creatorId: string) => {
    if (!supabase) return
    const { data, error: queryError } = await supabase.from('profiles').select('display_name,username,bio,avatar_url,storefront_enabled,creator_type,moderation_override').eq('id', creatorId).single()
    if (queryError) { setError(queryError.message); return }
    const value = data as CreatorProfile
    setProfile(value); setDisplayName(value.display_name || ''); setUsername(value.username || ''); setBio(value.bio || ''); setAvatarUrl(value.avatar_url || '')
  }, [])

  const loadSubscription = useCallback(async (creatorId: string) => {
    if (!supabase) return
    const { data, error: queryError } = await supabase.from('creator_subscriptions')
      .select('plan_code,status,current_period_end').eq('creator_id', creatorId)
      .order('created_at', { ascending: false }).limit(1).maybeSingle()
    if (queryError) { setError('Subscription details could not be loaded.'); return }
    setSubscription(data as CreatorSubscription | null)
  }, [])

  const loadStorefront = useCallback(async (creatorId: string) => {
    if (!supabase) return
    const { data, error: queryError } = await supabase.from('creator_storefronts')
      .select('tagline,banner_url,accent_color,social_links').eq('creator_id', creatorId).maybeSingle()
    if (queryError) { setError('Storefront settings could not be loaded.'); return }
    setStorefront(data ? { tagline: data.tagline || '', banner_url: data.banner_url || '', accent_color: data.accent_color || '#a991ff', social_links: (data.social_links || {}) as Record<string, string> } : { tagline: '', banner_url: '', accent_color: '#a991ff', social_links: {} })
  }, [])

  const loadTracks = useCallback(async (creatorId: string) => {
    const client = supabase
    if (!client) return
    const { data, error: queryError } = await client.from('tracks').select('id,title,description,genre,bpm,musical_key,release_type,status,created_at,cover_path,scheduled_at,archived_at').eq('creator_id', creatorId).is('archived_at', null).order('created_at', { ascending: false })
    if (queryError) { setError(queryError.message); return }
    const tracks = ((data ?? []) as CreatorTrack[]).map(track => ({
      ...track,
      // Older releases may store a bucket-relative path instead of a full public URL.
      cover_path: track.cover_path?.startsWith('http')
        ? track.cover_path
        : track.cover_path
          ? client.storage.from('track-covers').getPublicUrl(track.cover_path.replace(/^track-covers\//, '')).data.publicUrl
          : null,
    }))
    setMyTracks(tracks)
    if (!tracks.length) { setRejectionReasons({}); setAiScreenings({}); setIntegrityFindings({}); return }
    const { data: screenings, error: screeningError } = await client
      .from('track_ai_screenings')
      .select('track_id,status,is_ai,ai_score,detected_model,error_code,updated_at,result')
      .in('track_id', tracks.map(track => track.id))
    if (screeningError) { setError('AI screening results could not be loaded.'); return }
    const screeningMap: Record<string, TrackAiScreening> = {}
    for (const screening of (screenings ?? []) as TrackAiScreening[]) screeningMap[screening.track_id] = screening
    setAiScreenings(screeningMap)
    const { data: integrityRows, error: integrityError } = await client
      .from('track_integrity_findings')
      .select('track_id,finding_type,review_status,matched_track_id,confidence')
      .in('track_id', tracks.map(track => track.id))
    if (integrityError) { setError('Audio-integrity findings could not be loaded.'); return }
    const integrityMap: Record<string, CreatorIntegrityFinding[]> = {}
    for (const finding of (integrityRows ?? []) as CreatorIntegrityFinding[]) integrityMap[finding.track_id] = [...(integrityMap[finding.track_id] || []), finding]
    setIntegrityFindings(integrityMap)
    const { data: decisions, error: decisionError } = await client
      .from('track_review_decisions')
      .select('track_id,decision,reason,created_at')
      .in('track_id', tracks.map(track => track.id))
      .order('created_at', { ascending: false })
    if (decisionError) { setError('Release review feedback could not be loaded.'); return }
    const latest: Record<string, string> = {}
    const seen = new Set<string>()
    for (const decision of (decisions ?? []) as TrackReviewDecision[]) {
      if (seen.has(decision.track_id)) continue
      seen.add(decision.track_id)
      if (decision.decision === 'rejected' && decision.reason) latest[decision.track_id] = decision.reason
    }
    setRejectionReasons(latest)
  }, [])

  const runAiScan = async (trackId: string) => {
    if (!supabase || !user || scanningTrackId) return
    const existingScreening = aiScreenings[trackId]
    const track = myTracks.find(item => item.id === trackId)
    if (!track || !['draft', 'rejected'].includes(track.status)) {
      setError('Only a private draft or rejected release can be scanned or resubmitted.')
      return
    }
    setScanningTrackId(trackId); setError('')
    try {
      const {data:controlsData,error:controlsError}=await supabase.rpc('get_release_controls')
      if(controlsError||!controlsData)throw controlsError||new Error('Release controls are unavailable. Please retry.')
      const controls={moderation_enabled:profile?.moderation_override ?? controlsData.moderation_enabled!==false,ai_detection_enabled:controlsData.ai_detection_enabled!==false}
      let aiFlagged = existingScreening?.status === 'flagged'
      let duplicateCount = 0
      let nearDuplicateCount = 0
      let sampleOverlapCount = 0
      if (controls.ai_detection_enabled && existingScreening?.status !== 'clear') {
        setNotice('Checking the original master and catalogue for integrity signals…')
        const { data, error: scanError } = await supabase.functions.invoke('screen-track-audio', { body: { track_id: trackId } })
        if (scanError) throw scanError
        const status = data?.status as string | undefined
        duplicateCount = Number(data?.exact_duplicate_count || 0)
        nearDuplicateCount = Number(data?.near_duplicate_count || 0)
        sampleOverlapCount = Number(data?.sample_overlap_count || 0)
        if (status === 'pending') {
          setNotice('AI screening is still processing. Check again shortly.')
          await loadTracks(user.id)
          return
        }
        if (status === 'flagged') {
          aiFlagged = true
          setNotice('A possible AI-origin signal was detected. The release will be sent to human review, not automatically rejected.')
        } else if (status !== 'clear') {
          setNotice(data?.message || 'The integrity scan could not complete. Your release remains private.')
          await loadTracks(user.id)
          return
        }
      } else if (!controls.ai_detection_enabled) {
        setNotice('AI screening is disabled by platform settings. Submitting under the current moderation policy…')
      } else {
        setNotice('Submitting your release for publication or review…')
      }
      const {data:submittedStatus,error:submitError}=await supabase.rpc('submit_track_release',{p_track_id:trackId})
      if(submitError)throw submitError
      const forcedReview = aiFlagged || duplicateCount > 0 || nearDuplicateCount > 0 || sampleOverlapCount > 0
      setNotice(submittedStatus==='published'
        ? 'Your release is now published on SONIQRA.'
        : forcedReview
          ? 'Integrity signals found. Your release has been sent to a human moderator for review.'
          : 'Your release has been submitted for human review.')
      await loadTracks(user.id)
      onUploaded()
    } catch (cause) {
      setError(!moderationEnabled ? 'Your release could not be published yet. Please try again shortly.' : cause instanceof Error ? cause.message : 'AI screening failed. The release remains private.')
    } finally { setScanningTrackId(null) }
  }

  const loadSales = useCallback(async (creatorId: string) => {
    if (!supabase) return
    const { data, error: queryError } = await supabase
      .from('purchases')
      .select('id,buyer_id,amount_cents,currency,created_at,track_licenses(tier,tracks(title))')
      .eq('creator_id', creatorId)
      .eq('payment_status', 'paid')
      .eq('currency', 'INR')
      .order('created_at', { ascending: false })
      .limit(50)
    if (queryError) { setError('Verified sales could not be loaded. Please refresh your studio.'); return }
    setSales((data ?? []) as unknown as CreatorSale[])
  }, [])

  useEffect(() => {
    if (!supabase) return
    let alive = true
    void supabase.rpc('get_release_controls').then(({data,error:controlsError}) => {
      if(!alive||controlsError||!data)return
      setReleaseControls({moderation_enabled:data.moderation_enabled!==false,ai_detection_enabled:data.ai_detection_enabled!==false})
    })
    return () => { alive = false }
  }, [])

  useEffect(() => {
    if (!supabase) { setLoading(false); return }
    let alive = true
    const client = supabase
    void client.auth.getUser().then(async ({ data }) => {
      if (!alive) return
      setUser(data.user)
      if (data.user) await Promise.all([loadTracks(data.user.id), loadProfile(data.user.id), loadSales(data.user.id), loadSubscription(data.user.id), loadStorefront(data.user.id)])
      if (alive) setLoading(false)
    }).catch(cause => {
      if (!alive) return
      setError(cause instanceof Error ? cause.message : 'Could not initialize your creator studio.')
      setLoading(false)
    })
    const { data: listener } = client.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null)
      if (session?.user) { void loadTracks(session.user.id); void loadProfile(session.user.id); void loadSales(session.user.id); void loadSubscription(session.user.id); void loadStorefront(session.user.id) }
      else { setMyTracks([]); setSales([]); setSubscription(null); setStorefront({ tagline: '', banner_url: '', accent_color: '#a991ff', social_links: {} }) }
    })
    return () => { alive = false; listener.subscription.unsubscribe() }
  }, [loadProfile, loadSales, loadStorefront, loadSubscription, loadTracks])


  const genreBreakdown = Object.entries(myTracks.reduce<Record<string, number>>((counts, track) => {
    const name = track.genre?.trim() || 'Other'
    counts[name] = (counts[name] || 0) + 1
    return counts
  }, {})).sort((a, b) => b[1] - a[1]).slice(0, 5)
  const moderationEnabled = profile?.moderation_override ?? releaseControls.moderation_enabled
  // Legacy review states remain private in the database, but appear as a neutral
  // Private state while the human moderation layer is disabled.
  const displayReleaseStatus = (status: string) => !moderationEnabled && ['under_review', 'rejected'].includes(status) ? 'private' : status
  const displayReleaseStatusLabel = (status: string) => {
    const visibleStatus = displayReleaseStatus(status)
    return visibleStatus === 'published' ? 'Published' : visibleStatus === 'scheduled' ? 'Scheduled' : visibleStatus === 'under_review' ? 'Under review' : visibleStatus === 'rejected' ? 'Needs changes' : visibleStatus === 'private' ? 'Private' : 'Draft'
  }
  const latestReleases = myTracks.slice(0, 4)
  const filteredReleases = myTracks.filter(track => {
    const matchesSearch = (track.title + ' ' + (track.genre || '')).toLowerCase().includes(releaseSearch.trim().toLowerCase())
    const visibleStatus = displayReleaseStatus(track.status)
    const matchesStatus = releaseStatus === 'all' || visibleStatus === releaseStatus
    return matchesSearch && matchesStatus
  })
  const storefrontAccess = Boolean(profile?.storefront_enabled && subscription && (
    (subscription.status === 'active' && (!subscription.current_period_end || new Date(subscription.current_period_end).getTime() > Date.now())) ||
    (subscription.status === 'trialing' && !!subscription.current_period_end && new Date(subscription.current_period_end).getTime() > Date.now())
  ))

  const saveProfile = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase || !user) return
    const cleanUsername = username.trim().toLowerCase()
    if (!/^[a-z0-9_]{3,24}$/.test(cleanUsername)) { setError('Choose a unique username: 3–24 lowercase letters, numbers or underscores.'); return }
    const { data: existingHandle, error: handleCheckError } = await supabase.from('profiles').select('id').eq('username', cleanUsername).neq('id', user.id).maybeSingle()
    if (handleCheckError) { setError('Could not verify username availability. Please try again.'); return }
    if (existingHandle) { setError('That username is already taken. Choose another one.'); return }
    if (!displayName.trim()) { setError('Display name is required.'); return }
    setSavingProfile(true); setError(''); setNotice('')
    let uploadedAvatarPath: string | null = null
    try {
      let nextAvatarUrl = avatarUrl.trim() || null
      if (avatarFile) {
        const extension = avatarFile.type === 'image/png' ? 'png' : avatarFile.type === 'image/webp' ? 'webp' : 'jpg'
        uploadedAvatarPath = user.id + '/avatar-' + crypto.randomUUID() + '.' + extension
        const { error: avatarUploadError } = await supabase.storage.from('track-covers').upload(uploadedAvatarPath, avatarFile, { contentType: avatarFile.type, upsert: false })
        if (avatarUploadError) throw new Error('Profile photo upload failed: ' + avatarUploadError.message)
        nextAvatarUrl = supabase.storage.from('track-covers').getPublicUrl(uploadedAvatarPath).data.publicUrl
      }
      const { data, error: updateError } = await supabase.from('profiles').update({
        display_name: displayName.trim(), username: cleanUsername || null,
        bio: bio.trim() || null, avatar_url: nextAvatarUrl,
      }).eq('id', user.id).select('display_name,username,bio,avatar_url,storefront_enabled,creator_type,moderation_override').single()
      if (updateError) throw new Error(updateError.code === '23505' ? 'That username is already taken. Choose another one.' : updateError.message)
      setProfile(data as CreatorProfile); setAvatarUrl(data.avatar_url || ''); setAvatarFile(null); setNotice('Creator profile saved.')
      setProfileOpen(false)
    } catch (cause) {
      if (uploadedAvatarPath) await supabase.storage.from('track-covers').remove([uploadedAvatarPath])
      setError(cause instanceof Error ? cause.message : 'Network error while saving your creator profile.')
    } finally { setSavingProfile(false) }
  }

  const saveStorefront = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase || !user || !storefrontAccess) return
    const banner = storefront.banner_url?.trim() || null
    if (banner && !/^https:\/\//i.test(banner)) { setError('Banner URL must use HTTPS.'); return }
    if (!/^#[0-9a-f]{6}$/i.test(storefront.accent_color)) { setError('Choose a valid six-digit colour.'); return }
    const socialLinks: Record<string, string> = {}
    for (const platform of ['instagram', 'youtube', 'tiktok', 'soundcloud']) {
      const raw = (storefront.social_links[platform] || '').trim()
      if (!raw) continue
      try {
        const parsed = new URL(raw)
        if (parsed.protocol !== 'https:') throw new Error('https')
        socialLinks[platform] = parsed.toString()
      } catch {
        setError('Enter a valid HTTPS link for ' + platform + '.')
        return
      }
    }
    setSavingStorefront(true); setError(''); setNotice('')
    try {
      const { error: saveError } = await supabase.from('creator_storefronts').upsert({
        creator_id: user.id, tagline: storefront.tagline.trim(), banner_url: banner,
        accent_color: storefront.accent_color, social_links: socialLinks,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'creator_id' })
      if (saveError) { setError(saveError.message); return }
      setNotice('Your storefront design has been saved.')
      setStorefrontOpen(false)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Network error while saving your storefront.')
    } finally { setSavingStorefront(false) }
  }

  const beginReleaseEdit = (track: CreatorTrack) => {
    setEditingTrack(track)
    setEditTitle(track.title)
    setEditDescription(track.description || '')
    setEditGenre(track.genre || 'Other')
    setEditBpm(track.bpm ? String(track.bpm) : '')
    setEditKey(track.musical_key || '')
    setEditCover(null)
    setError('')
    setNotice('')
  }

  const saveReleaseEdit = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase || !user || !editingTrack) return
    const cleanTitle = editTitle.trim()
    const cleanBpm = editBpm.trim() ? Number(editBpm) : null
    if (!cleanTitle) { setError('Track title is required.'); return }
    if (cleanTitle.length > 100 || editDescription.length > 1000) { setError('Title or description is too long.'); return }
    if (cleanBpm !== null && (!Number.isInteger(cleanBpm) || cleanBpm < 30 || cleanBpm > 300)) { setError('BPM must be a whole number between 30 and 300.'); return }
    if (editCover) {
      const artworkError = await validateArtwork(editCover)
      if (artworkError) { setError(artworkError); return }
    }
    const screeningStatus = aiScreenings[editingTrack.id]?.status
    const nextStatus = moderationEnabled ? (screeningStatus === 'clear' ? 'under_review' : editingTrack.status === 'published' ? 'draft' : editingTrack.status) : (editingTrack.status === 'published' ? 'published' : 'draft')
    setSavingRelease(true); setError(''); setNotice('')
    let newCoverPath: string | null = null
    try {
      let coverPath = editingTrack.cover_path
      if (editCover) {
        const safeName = editCover.name.replace(/[^a-zA-Z0-9._-]/g, '_')
        newCoverPath = user.id + '/' + crypto.randomUUID() + '-' + safeName
        const { error: uploadError } = await supabase.storage.from('track-covers').upload(newCoverPath, editCover, { contentType: editCover.type, upsert: false })
        if (uploadError) throw uploadError
        coverPath = supabase.storage.from('track-covers').getPublicUrl(newCoverPath).data.publicUrl
      }
      const { error: updateError } = await supabase.from('tracks').update({
        title: cleanTitle,
        description: editDescription.trim() || null,
        genre: editGenre,
        bpm: cleanBpm,
        musical_key: editKey.trim() || null,
        cover_path: coverPath,
        status: nextStatus,
      }).eq('id', editingTrack.id).eq('creator_id', user.id)
      if (updateError) throw updateError
      setNotice(moderationEnabled && nextStatus === 'under_review' ? 'Release changes saved and sent for review.' : 'Release changes saved.')
      setEditingTrack(null)
      setEditCover(null)
      await loadTracks(user.id)
      onUploaded()
    } catch (cause) {
      if (newCoverPath) await supabase.storage.from('track-covers').remove([newCoverPath])
      setError(cause instanceof Error ? cause.message : 'Release could not be updated. Please retry.')
    } finally { setSavingRelease(false) }
  }


  const deleteRelease = async (track: CreatorTrack) => {
    if (!supabase || !user || deletingTrackId) return
    const confirmed = window.confirm('Remove "' + track.title + '" from your catalogue? Any existing buyer records and license history will be preserved.')
    if (!confirmed) return
    setDeletingTrackId(track.id); setError(''); setNotice('')
    try {
      // One database transaction archives the release and disables its sale licenses.
      // Issued buyer rights and purchase history remain intact for audit purposes.
      const { data: archived, error: archiveError } = await supabase.rpc('archive_creator_track', { p_track_id: track.id })
      if (archiveError) throw archiveError
      if (archived !== true) throw new Error('This release was not found in your active catalogue. Refresh and try again.')
      setMyTracks(current => current.filter(item => item.id !== track.id))
      setNotice('Release removed from your catalogue. Existing buyer and rights records have been preserved.')
      await loadTracks(user.id)
      onUploaded()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'This release could not be removed. Please retry.')
    } finally { setDeletingTrackId(null) }
  }

  const toggleReleaseHistory = async (trackId: string) => {
    if (!supabase || !user) return
    if (historyTrackId === trackId) { setHistoryTrackId(null); return }
    setHistoryTrackId(trackId)
    setLoadingHistory(true)
    const [revisionsResult, decisionsResult] = await Promise.all([
      supabase.from('track_metadata_revisions')
        .select('id,track_id,revision_number,changed_by,old_metadata,new_metadata,created_at')
        .eq('track_id', trackId).order('revision_number', { ascending: false }).limit(20),
      supabase.from('track_review_decisions')
        .select('track_id,decision,reason,created_at')
        .eq('track_id', trackId).order('created_at', { ascending: false }).limit(20),
    ])
    setLoadingHistory(false)
    if (revisionsResult.error) {
      setError('Release version history could not be loaded. Please retry.')
      setTrackHistory([])
    } else setTrackHistory((revisionsResult.data ?? []) as TrackRevision[])
    if (decisionsResult.error) {
      setError('Review activity could not be loaded. Please retry.')
      setReviewHistory([])
    } else setReviewHistory((decisionsResult.data ?? []) as TrackReviewDecision[])
  }

  const changedMetadataLabels = (revision: TrackRevision) => {
    const labels: Record<string, string> = { title: 'Title', description: 'Description', genre: 'Genre', bpm: 'BPM', musical_key: 'Key', cover_path: 'Artwork', status: 'Status' }
    return Object.keys(labels).filter(key => JSON.stringify(revision.old_metadata[key as keyof TrackMetadata]) !== JSON.stringify(revision.new_metadata[key as keyof TrackMetadata])).map(key => labels[key])
  }

  const submitUpload = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase || !user) { onSignIn(); return }
    if (!title.trim()) { setError('Please enter a track title.'); return }
    if (!preview || !original || !cover) { setError('Add an audio preview, original audio file and cover image.'); return }
    if (!preview.type.startsWith('audio/') || !original.type.startsWith('audio/')) { setError('Preview and original files must be audio files.'); return }
    if (!cover.type.startsWith('image/')) { setError('Cover must be an image file.'); return }
    if (preview.size > 30 * 1024 * 1024 || original.size > 50 * 1024 * 1024) { setError('File size limit exceeded: preview 30 MB, original 50 MB.'); return }
    const originalExtension = original.name.toLowerCase().split('.').pop() || ''
    const formatLicenses = selectedTiers.filter(tier => tier === 'mp3' || tier === 'wav')
    if (formatLicenses.length > 1) { setError('For this launch, choose one master delivery format per release: MP3 or WAV. Separate format files will be supported in a later update.'); return }
    if (formatLicenses.length === 1 && originalExtension !== formatLicenses[0]) { setError('Your selected ' + formatLicenses[0].toUpperCase() + ' license needs an original master file ending in .' + formatLicenses[0] + '. Export the correct format from your DAW.'); return }
    if (selectedTiers.some(tier => ['trackout','exclusive','custom'].includes(tier))) { setError('Trackout, exclusive and custom-quote licenses are not available yet because their separate delivery and rights workflows are still being built.'); return }
    const artworkError = await validateArtwork(cover)
    if (artworkError) { setError(artworkError); return }
    if (scheduleRelease) {
      const publishAt = new Date(scheduledPublishAt)
      if (!scheduledPublishAt || Number.isNaN(publishAt.getTime()) || publishAt.getTime() < Date.now() + 5 * 60 * 1000) { setError('Choose a release time at least 5 minutes in the future.'); return }
      if (publishAt.getTime() > Date.now() + 365 * 24 * 60 * 60 * 1000) { setError('Scheduled releases can be set up to 365 days ahead.'); return }
    }
    if (releaseType === 'beat' && !selectedTiers.length) { setError('Select at least one license tier for your beat.'); return }
    for (const tier of selectedTiers) if (!['custom','free_nonprofit'].includes(tier) && (!Number.isFinite(Number(prices[tier])) || Number(prices[tier]) < 1)) { setError('Enter a valid price for every selected license.'); return }
    const creatorShare = Number(creatorSharePercent), collaboratorShare = Number(collaboratorSharePercent)
    if (!Number.isInteger(creatorShare) || !Number.isInteger(collaboratorShare) || creatorShare < 0 || collaboratorShare < 0 || creatorShare + collaboratorShare !== 100) { setError('Creator and collaborator percentages must add up to exactly 100%.'); return }
    if (selectedTiers.includes('free_nonprofit') && (!Number.isInteger(Number(nonProfitMaxStreams)) || Number(nonProfitMaxStreams) < 1 || !Number.isInteger(Number(nonProfitMaxVideos)) || Number(nonProfitMaxVideos) < 0)) { setError('Enter valid non-profit usage limits.'); return }

    const {data:liveControls,error:controlsError}=await supabase.rpc('get_release_controls')
    if(controlsError||!liveControls){setError(controlsError?.message||'Release controls are unavailable. Please retry.');return}
    const uploadControls={moderation_enabled:profile?.moderation_override ?? liveControls.moderation_enabled!==false,ai_detection_enabled:liveControls.ai_detection_enabled!==false}
    setReleaseControls(uploadControls)

    const uploaded: Array<{ bucket: string; path: string }> = []
    let createdTrackId: string | null = null
    setUploading(true); setUploadStep(0); setError(''); setNotice('Preparing secure upload…')
    try {
      const upload = async (bucket: string, file: File, step: number, label: string) => {
        setUploadStep(step); setNotice(label)
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
        const path = user.id + '/' + crypto.randomUUID() + '-' + safeName
        const { error: storageError } = await supabase!.storage.from(bucket).upload(path, file, { contentType: file.type, upsert: false })
        if (storageError) throw storageError
        uploaded.push({ bucket, path })
        return path
      }
      const previewPath = await upload('track-previews', preview, 1, 'Uploading audio preview…')
      const originalPath = await upload('track-originals', original, 2, 'Uploading private original…')
      const coverPath = await upload('track-covers', cover, 3, 'Uploading cover artwork…')
      const coverUrl = supabase.storage.from('track-covers').getPublicUrl(coverPath).data.publicUrl
      const previewUrl = supabase.storage.from('track-previews').getPublicUrl(previewPath).data.publicUrl
      setUploadStep(4); setNotice('Saving release details…')
      const { data: track, error: insertError } = await supabase.from('tracks').insert({
        creator_id: user.id, title: title.trim(), description: description.trim() || null,
        genre, bpm: bpm ? Number(bpm) : null, musical_key: musicalKey.trim() || null,
        status: 'draft', release_type: releaseType, preview_path: previewUrl, original_path: originalPath, cover_path: coverUrl,
      }).select('id').single()
      if (insertError) throw insertError
      createdTrackId = track.id
      setUploadStep(5); setNotice('Creating your license options…')
      const licenseRows = selectedTiers.map(tier => ({
        track_id: track.id, tier, price_cents: ['custom','free_nonprofit'].includes(tier) ? 0 : Math.round(Number(prices[tier]) * 100),
        license_name: tiers.find(item => item.id === tier)?.label ?? tier,
        is_free_nonprofit: tier === 'free_nonprofit',
        usage_limits: tier === 'free_nonprofit' ? { non_profit_only: true, monetization_allowed: false, paid_advertising_allowed: false, resale_allowed: false, max_streams: Number(nonProfitMaxStreams), max_music_videos: Number(nonProfitMaxVideos) } : {},
        revenue_split: { creator_percent: Number(creatorSharePercent), collaborator_percent: Number(collaboratorSharePercent) },
        terms: tiers.find(item => item.id === tier)?.hint ?? 'License terms supplied by creator.',
      }))
      if (licenseRows.length) {
        const { error: licenseError } = await supabase.from('track_licenses').insert(licenseRows)
        if (licenseError) throw licenseError
      }
      if (uploadControls.ai_detection_enabled) {
        setUploadStep(6); setNotice('Screening the original audio for AI-generated music…')
        const { data: screening, error: screeningError } = await supabase.functions.invoke('screen-track-audio', { body: { track_id: track.id } })
        if (screeningError) throw screeningError
        if (screening?.status !== 'clear') {
          setNotice(!uploadControls.moderation_enabled
            ? 'Your release could not be published yet. Please try again shortly.'
            : screening?.message || (screening?.status === 'flagged'
              ? 'The experimental detector flagged this audio. The release remains private for now.'
              : 'The preliminary detector could not complete. Your release remains a private draft; retry the scan later.'))
          await loadTracks(user.id)
          return
        }
      } else {
        setUploadStep(6); setNotice('AI detection is OFF. Preparing your release for publication…')
      }
      if (scheduleRelease) {
        const publishAt = new Date(scheduledPublishAt)
        const { data:scheduledAt, error:scheduleError } = await supabase.rpc('schedule_track_release', { p_track_id: track.id, p_publish_at: publishAt.toISOString() })
        if (scheduleError) throw scheduleError
        setNotice('Release scheduled for ' + new Date(scheduledAt || publishAt.toISOString()).toLocaleString() + '. It will enter ' + (uploadControls.moderation_enabled ? 'the human moderation queue' : 'the Beat Store') + ' when it is due.')
      } else {
        const { data:submittedStatus, error:submitError } = await supabase.rpc('submit_track_release',{p_track_id:track.id})
        if (submitError) throw submitError
        setNotice(submittedStatus === 'published'
          ? `Upload complete. Your ${releaseType === 'song' ? 'song' : 'beat'} is now published on SONIQRA.`
          : `Upload received. Your ${releaseType === 'song' ? 'song' : 'beat'} is now waiting for human moderation.`)
      }
      setTitle(''); setDescription(''); setPreview(null); setOriginal(null); setCover(null); setReleaseType('beat'); setSelectedTiers(['mp3'])
      setScheduleRelease(false)
      setShowForm(false)
      await loadTracks(user.id)
      onUploaded()
    } catch (cause) {
      if (createdTrackId) await supabase.from('tracks').delete().eq('id', createdTrackId)
      await Promise.all(uploaded.map(file => supabase!.storage.from(file.bucket).remove([file.path])))
      setNotice('')
      setError(!moderationEnabled && uploadStep >= 6 ? 'Your release could not be published yet. Please try again shortly.' : cause instanceof Error ? cause.message : 'Upload failed. Please retry.')
    } finally { setUploading(false); setUploadStep(0) }
  }

  if (loading) return <section className="creator-page"><div className="creator-loading"><LoaderCircle className="spin" size={22} /> Loading your studio…</div></section>
  if (!user) return <section className="creator-page"><div className="creator-header"><div className="eyebrow">SONIQRA CREATOR STUDIO</div><h1>Your sound.<br /><em>Your business.</em></h1><p>Sign in to upload tracks, manage licenses and follow every release from one workspace.</p><button className="primary-btn" onClick={onSignIn}>Sign in to creator studio <AudioLines size={16} /></button></div></section>

  return <section className="creator-page">
    <div className="creator-heading-row"><div><div className="eyebrow"><span className="pulse-dot" /> CREATOR WORKSPACE</div><h1>Your {profile?.creator_type === 'artist' ? 'artist' : 'creator'} <em>studio.</em></h1><p>{profile?.creator_type === 'artist' ? 'Release your music, build your artist identity and grow your listeners.' : 'Manage beats, licenses, releases and grow your producer catalogue.'}</p></div><button className="primary-btn" onClick={() => { setShowForm(value => !value); setError(''); setNotice('') }}><Plus size={16} /> Upload a sound</button></div>
    <div className="creator-profile-bar"><div className="creator-profile-avatar">{profile?.avatar_url ? <img src={profile.avatar_url} alt="Creator avatar" /> : (profile?.display_name || user.email || 'C').slice(0,1).toUpperCase()}</div><div className="creator-profile-info"><strong>{profile?.display_name || 'Creator profile'}</strong>{profile?.username ? <a className="creator-profile-handle" href={window.location.pathname + '?profile=' + encodeURIComponent(profile.username)}>@{profile.username}</a> : <span>Choose a username for your creator identity</span>}</div><span className={storefrontAccess ? 'storefront-state active' : 'storefront-state'}>{storefrontAccess ? 'STOREFRONT ACTIVE' : 'STOREFRONT · PRO PLAN'}</span><button className="outline-small" onClick={() => setProfileOpen(value => !value)}>{profileOpen ? 'Close profile' : 'Edit profile'}</button></div>
    {profileOpen && <form className="creator-profile-form" onSubmit={saveProfile}><div className="eyebrow">CREATOR IDENTITY</div><div className="creator-profile-photo-editor"><div className="creator-profile-photo-preview">{avatarFile ? <img src={avatarPreviewUrl} alt="New profile photo preview" /> : avatarUrl ? <img src={avatarUrl} alt="Current profile photo" /> : <span>{(displayName || user.email || 'C').slice(0,1).toUpperCase()}</span>}</div><div className="creator-profile-photo-copy"><strong>Profile photo</strong><small>Choose a picture from your phone gallery. Square crop recommended.</small><label className="outline-small creator-photo-pick">Change photo<input type="file" accept="image/jpeg,image/png,image/webp" onChange={event => { const file = event.target.files?.[0]; if (file) setCropRequest({ file, target: 'avatar' }); event.currentTarget.value = '' }} /></label>{avatarFile && <button type="button" className="creator-photo-remove" onClick={() => setAvatarFile(null)}>Discard new photo</button>}</div></div><div className="creator-form-grid"><label>Display name<input value={displayName} onChange={event => setDisplayName(event.target.value)} maxLength={60} required /></label><label>Unique username<input value={username} onChange={event => setUsername(event.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))} maxLength={24} minLength={3} required placeholder="yourname"/><small className={usernameAvailability.includes('taken')||usernameAvailability.includes('Could not')||usernameAvailability.includes('Use 3')?'handle-status is-error':'handle-status'}>{usernameAvailability||'3–24 characters · lowercase letters, numbers or underscores'}</small></label><label className="wide-field">Creator bio<textarea rows={3} maxLength={500} value={bio} onChange={event => setBio(event.target.value)} placeholder="Tell listeners about your sound…" /></label></div><div className="creator-form-actions"><span>Your public profile is visible to listeners. Your private account details stay private.</span><button className="primary-btn" type="submit" disabled={savingProfile}>{savingProfile ? 'Saving…' : 'Save profile'}</button></div></form>}
    <div className="creator-plan-card">
      <div><div className="eyebrow">CREATOR PLAN</div><strong>{subscription?.plan_code ? subscription.plan_code.replace(/[_-]/g, ' ').toUpperCase() : 'Free creator profile'}</strong><span className={subscription?.status === 'active' && storefrontAccess ? 'storefront-state active' : 'storefront-state'}>{subscription?.status || 'No active subscription'}</span></div>
      <p>{subscription?.current_period_end ? 'Current period ends ' + new Date(subscription.current_period_end).toLocaleDateString() : 'A verified subscription unlocks your customizable personal storefront.'}</p>
      {!storefrontAccess && <small>Secure checkout is not connected yet. No subscription can be activated or charged from this page.</small>}
      {storefrontAccess && <button className="outline-small" type="button" onClick={() => setStorefrontOpen(value => !value)}>{storefrontOpen ? 'Close storefront editor' : 'Customize storefront'}</button>}
    </div>
    {storefrontOpen && storefrontAccess && <form className="creator-profile-form" onSubmit={saveStorefront}>
      <div className="eyebrow">PERSONAL STOREFRONT DESIGN</div>
      <div className="creator-form-grid">
        <label className="wide-field">Storefront tagline<input maxLength={160} value={storefront.tagline} onChange={event => setStorefront(current => ({ ...current, tagline: event.target.value }))} placeholder="Your sound, your world…" /></label>
        <label className="wide-field">Banner image URL (HTTPS)<input type="url" value={storefront.banner_url || ''} onChange={event => setStorefront(current => ({ ...current, banner_url: event.target.value }))} placeholder="https://…" /></label>
        <label>Accent colour<input type="color" value={storefront.accent_color} onChange={event => setStorefront(current => ({ ...current, accent_color: event.target.value }))} /></label>
        <label>Instagram profile<input type="url" value={storefront.social_links.instagram || ''} onChange={event => setStorefront(current => ({ ...current, social_links: { ...current.social_links, instagram: event.target.value } }))} placeholder="https://instagram.com/yourname" /></label>
        <label>YouTube channel<input type="url" value={storefront.social_links.youtube || ''} onChange={event => setStorefront(current => ({ ...current, social_links: { ...current.social_links, youtube: event.target.value } }))} placeholder="https://youtube.com/@yourname" /></label>
        <label>TikTok profile<input type="url" value={storefront.social_links.tiktok || ''} onChange={event => setStorefront(current => ({ ...current, social_links: { ...current.social_links, tiktok: event.target.value } }))} placeholder="https://tiktok.com/@yourname" /></label>
        <label>SoundCloud profile<input type="url" value={storefront.social_links.soundcloud || ''} onChange={event => setStorefront(current => ({ ...current, social_links: { ...current.social_links, soundcloud: event.target.value } }))} placeholder="https://soundcloud.com/yourname" /></label>
      </div>
      <div className="storefront-design-preview" style={{ '--storefront-preview-accent': storefront.accent_color } as React.CSSProperties}>
        <div className="eyebrow">LIVE DESIGN PREVIEW</div>
        <div className="storefront-design-preview-banner" style={storefront.banner_url && /^https:\/\//i.test(storefront.banner_url) ? { backgroundImage: 'linear-gradient(90deg,rgba(12,11,19,.78),rgba(12,11,19,.2)),url("' + storefront.banner_url.replace(/"/g, '') + '")' } : undefined}>
          <span className="storefront-design-preview-avatar">{(profile?.display_name || 'S').slice(0,1).toUpperCase()}</span>
          <div><strong>{profile?.display_name || 'Your creator name'}</strong><small>@{profile?.username || 'yourusername'}</small></div>
          <span className="storefront-design-preview-live">STOREFRONT</span>
        </div>
        <p>{storefront.tagline.trim() || 'Your tagline will appear here when visitors open your storefront.'}</p>
        {Object.entries(storefront.social_links).some(([key, value]) => ['instagram', 'youtube', 'tiktok', 'soundcloud'].includes(key) && value.trim()) && <div className="storefront-design-preview-socials">{Object.entries(storefront.social_links).filter(([key, value]) => ['instagram', 'youtube', 'tiktok', 'soundcloud'].includes(key) && value.trim()).map(([key]) => <span key={key}>{key === 'youtube' ? 'YouTube' : key === 'tiktok' ? 'TikTok' : key === 'soundcloud' ? 'SoundCloud' : 'Instagram'}</span>)}</div>}
        <small>Preview only — save your changes to publish this design.</small>
      </div>
      <div className="creator-form-actions"><span>Only you can edit this storefront. Visitors can view it only while your subscription is active.</span><button className="primary-btn" type="submit" disabled={savingStorefront}>{savingStorefront ? 'Saving…' : 'Save storefront'}</button></div>
    </form>}
    <div className="creator-metrics"><div><span>YOUR RELEASES</span><strong>{myTracks.length}</strong><small>Tracks in your catalogue</small></div>{moderationEnabled ? <div><span>UNDER REVIEW</span><strong>{myTracks.filter(track => track.status === 'under_review').length}</strong><small>Waiting for moderation</small></div> : <div><span>PRIVATE</span><strong>{myTracks.filter(track => ['draft', 'under_review', 'rejected'].includes(track.status)).length}</strong><small>Not visible in the marketplace</small></div>}<div><span>PUBLISHED</span><strong>{myTracks.filter(track => track.status === 'published').length}</strong><small>Visible in marketplace</small></div></div>
    <section className="creator-catalogue-insights" aria-label="Catalogue insights">
      <div className="creator-list-heading"><div><h2>Catalogue insights</h2><p>Live breakdown from your uploaded releases. No estimated streams or invented performance numbers.</p></div><Activity size={19} /></div>
      <div className="creator-insights-grid">
        <div className="creator-insight-panel"><div className="eyebrow">TOP GENRES</div>{genreBreakdown.length ? <div className="creator-genre-list">{genreBreakdown.map(([name, count]) => <div className="creator-genre-row" key={name}><div><span>{name}</span><strong>{count}</strong></div><div className="creator-genre-track"><i style={{ width: (count / myTracks.length * 100) + '%' }} /></div></div>)}</div> : <div className="creator-insight-empty">Your genre breakdown will appear after your first upload.</div>}</div>
        <div className="creator-insight-panel"><div className="eyebrow">RECENT RELEASES</div>{latestReleases.length ? <div className="creator-recent-list">{latestReleases.map(track => <div className="creator-recent-row" key={track.id}><span className="creator-recent-icon"><AudioLines size={14} /></span><div><strong>{track.title}</strong><small>{new Date(track.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</small></div><span className={'creator-release-status status-' + displayReleaseStatus(track.status)}>{displayReleaseStatusLabel(track.status)}</span></div>)}</div> : <div className="creator-insight-empty">Your latest uploads will appear here.</div>}</div>
      </div>
    </section>
    <div className="creator-sales">
      <div className="creator-list-heading"><div><h2>Verified sales activity</h2><p>Only verified paid INR purchase records are included here. Pending or failed payments never count as earnings.</p></div><strong className="sales-total">₹{(sales.reduce((sum, sale) => sum + (Number(sale.amount_cents) || 0), 0) / 100).toLocaleString('en-IN')}<small>Recent paid volume · last 50</small></strong></div>
      {sales.length ? <div className="creator-track-list">{sales.map(sale => <article key={sale.id} className="creator-track-row"><div className="creator-track-icon"><CheckCircle2 size={18} /></div><div className="creator-track-copy"><strong>{sale.track_licenses?.tracks?.title || 'Sound license purchase'}</strong><span>{(sale.track_licenses?.tier || 'License').toUpperCase()} · {new Date(sale.created_at).toLocaleDateString()}</span></div><strong className="sale-amount">{sale.currency === 'INR' ? '₹' : sale.currency + ' '}{(Number(sale.amount_cents) / 100).toLocaleString('en-IN')}</strong></article>)}</div> : <div className="creator-empty compact-empty"><CheckCircle2 size={23} /><strong>No verified sales yet.</strong><span>When a payment is confirmed, its sale will appear here automatically.</span></div>}
    </div>
    {notice && (moderationEnabled || !/AI audio screening|submitted for moderation|human moderator|AI detection|AI-generated music|detector|screening/i.test(notice)) && <div className="creator-notice"><CheckCircle2 size={17} />{notice}</div>}{error && <div className="auth-message auth-error creator-error" role="alert">{error}</div>}
    {editingTrack && <form className="creator-upload-form creator-edit-form" onSubmit={saveReleaseEdit}>
      <div className="creator-form-heading"><div><div className="eyebrow">EDIT RELEASE</div><h2>Update your sound</h2><p>{moderationEnabled ? 'Changes to a public release will be reviewed before they go live again.' : 'Edit your release details and save them directly to your catalogue.'}</p></div><button type="button" className="outline-small" onClick={() => { setEditingTrack(null); setEditCover(null) }}>Cancel</button></div>
      {editingTrack.cover_path && <div className="creator-artwork-preview"><img src={editingTrack.cover_path} alt="Current release cover" /><div><strong>Current artwork</strong><span>Choose a new image below to replace it.</span></div></div>}
      <div className="creator-form-grid">
        <label>Track title<input required maxLength={100} value={editTitle} onChange={event => setEditTitle(event.target.value)} /></label>
        <label>Genre<ThemedSelect value={editGenre} onChange={setEditGenre} options={['Trap','R&B','Drill','Afro','Pop','Hip-hop','Lo-fi','Electronic','Other'].map(item => ({ value: item, label: item }))} /></label>
        <label>BPM<input type="number" min="30" max="300" value={editBpm} onChange={event => setEditBpm(event.target.value)} placeholder="Optional" /></label>
        <label>Musical key<input value={editKey} onChange={event => setEditKey(event.target.value)} placeholder="e.g. C min" /></label>
        <label className="wide-field">Description<textarea rows={3} maxLength={1000} value={editDescription} onChange={event => setEditDescription(event.target.value)} /></label>
        <label className="wide-field">Replace cover artwork (optional)<input type="file" accept="image/jpeg,image/png,image/webp" onChange={event => { const file = event.target.files?.[0]; if (file) setCropRequest({ file, target: 'editCover' }); event.currentTarget.value = '' }} /><small>{editCover ? editCover.name + ' · ' + (editCover.size / (1024 * 1024)).toFixed(2) + ' MB' : 'JPG / PNG / WEBP · max 10 MB'}</small></label>
      </div>
      <div className="creator-form-actions"><span>Original audio and license pricing stay unchanged.</span><button className="primary-btn" type="submit" disabled={savingRelease}>{savingRelease ? 'Saving changes…' : moderationEnabled ? 'Save & submit for review' : 'Save changes'}</button></div>
    </form>}
    {showForm && <form className="creator-upload-form" onSubmit={submitUpload}>
      <div className="creator-form-heading"><div><div className="eyebrow">NEW RELEASE</div><h2>{releaseType === 'song' ? 'Release a song' : 'Upload a beat'}</h2><p>Original files stay private. Choose any JPG, PNG or WEBP image; you can crop it to the required square size before upload. {moderationEnabled ? 'New releases wait for human moderation.' : 'Eligible releases can publish directly.'}</p></div><span className="private-pill">PRIVATE ORIGINALS</span></div>
      {moderationEnabled && releaseControls.ai_detection_enabled && <div className="creator-ai-screening-note ai-screening-pending" role="note"><strong>Important: AI detection is not definitive</strong><span>Orphea and Fakeprint cover different audio signals but have limited generator coverage. A low score is not proof of human authorship.</span></div>}
      <div className="creator-form-grid"><label className="wide-field">Release type<ThemedSelect value={releaseType} onChange={value => { const next=value as 'beat'|'song'; setReleaseType(next); setSelectedTiers(next==='beat'?['mp3']:[]) }} options={[{value:'beat',label:'Beat / Instrumental'},{value:'song',label:'Song / Vocal release'}]}/></label><label>Track title<input required maxLength={100} value={title} onChange={event => setTitle(event.target.value)} placeholder="e.g. Midnight Run" /></label><label>Genre<ThemedSelect value={genre} onChange={setGenre} options={['Trap','R&B','Drill','Afro','Pop','Hip-hop','Lo-fi','Electronic','Other'].map(item=>({value:item,label:item}))}/></label><label>BPM <small>{releaseType === 'song' ? 'Optional' : 'Tempo'}</small><input type="number" min="30" max="300" value={bpm} onChange={event => setBpm(event.target.value)} /></label><label>Musical key <small>{releaseType === 'song' ? 'Optional' : 'Key'}</small><input value={musicalKey} onChange={event => setMusicalKey(event.target.value)} placeholder="C min" /></label><label className="wide-field">Description<textarea rows={3} maxLength={1000} value={description} onChange={event => setDescription(event.target.value)} placeholder="Tell buyers about the sound…" /></label></div>
      <div className="creator-file-grid"><label className="file-drop"><FileAudio size={20} /><strong>Audio preview</strong><span>{preview?.name || 'Choose MP3 / WAV preview (max 30 MB)'}</span><input type="file" accept="audio/*" onChange={event => setPreview(event.target.files?.[0] ?? null)} /></label><label className="file-drop"><Music2 size={20} /><strong>Original audio</strong><span>{original?.name || 'Private master file (max 50 MB)'}</span><input type="file" accept="audio/*" onChange={event => setOriginal(event.target.files?.[0] ?? null)} /></label><label className="file-drop"><ImagePlus size={20} /><strong>Cover artwork</strong><span>{cover?.name || 'JPG / PNG / WEBP · max 10 MB · crop editor included'}</span><input type="file" accept="image/jpeg,image/png,image/webp" onChange={event => { const file = event.target.files?.[0]; if (file) setCropRequest({ file, target: 'cover' }); event.currentTarget.value = '' }} /></label></div>
      <p className="creator-artwork-guidance">Artwork standard: 1:1 square · automatically exported at 3000 × 3000 pixels. Choose, drag and zoom your image in the crop editor.</p>
      {coverPreviewUrl && <div className="creator-artwork-preview"><img src={coverPreviewUrl} alt="Selected release cover preview" /><div><strong>Artwork preview</strong><span>{cover?.name} · {cover ? (cover.size / (1024 * 1024)).toFixed(2) + ' MB' : ''}</span><button type="button" className="outline-small" onClick={() => setCover(null)}>Remove artwork</button></div></div>}
      {uploading && <div className="creator-upload-progress" role="status" aria-live="polite"><div className="creator-upload-progress-top"><strong>{!moderationEnabled && uploadStep === 6 ? 'Finalizing your release…' : notice}</strong><span>STEP {uploadStep} / 6</span></div><div className="creator-upload-progress-track"><i style={{ width: (uploadStep / 6 * 100) + '%' }} /></div><div className="creator-upload-progress-steps"><span className={uploadStep >= 1 ? 'done' : ''}>Preview</span><span className={uploadStep >= 2 ? 'done' : ''}>Original</span><span className={uploadStep >= 3 ? 'done' : ''}>Artwork</span><span className={uploadStep >= 4 ? 'done' : ''}>Details</span><span className={uploadStep >= 5 ? 'done' : ''}>Licenses</span><span className={uploadStep >= 6 ? 'done' : ''}>{moderationEnabled ? 'AI scan' : 'Checks'}</span></div><small>Keep this page open while your files are being securely uploaded. This shows upload stages, not a byte-level percentage.</small></div>}
      <div className="creator-schedule-box">
        <label className="creator-schedule-toggle"><input type="checkbox" checked={scheduleRelease} onChange={event => setScheduleRelease(event.target.checked)} /><span><strong>Schedule this release</strong><small>Choose a future date and time. Your beat stays private until then.</small></span></label>
        {scheduleRelease && <label className="creator-schedule-date">Publish date & time<input type="datetime-local" min={toLocalDateTimeInput(new Date(Date.now() + 5 * 60 * 1000))} max={toLocalDateTimeInput(new Date(Date.now() + 365 * 24 * 60 * 60 * 1000))} value={scheduledPublishAt} onChange={event => setScheduledPublishAt(event.target.value)} required /><small>{moderationEnabled ? 'At the scheduled time, it will enter human moderation.' : 'At the scheduled time, it will publish to the marketplace after enabled checks.'}</small></label>}
      </div>
      <div className="license-builder"><div className="eyebrow">{releaseType === 'song' ? 'OPTIONAL LICENSING · PRICES IN INR' : 'LICENSE OPTIONS · PRICES IN INR'}</div>{releaseType === 'song' && <p className="profile-muted">Songs can be released for listening without a license. Add licensing options only if you want to offer commercial rights.</p>}<p className="profile-muted">Launch delivery supports one matching MP3 or WAV master per release. Trackout, exclusive and custom-quote sales stay disabled until separate file delivery and rights controls are ready.</p><div className="license-options">{tiers.map(tier => { const unavailable=['trackout','exclusive','custom'].includes(tier.id); return <label key={tier.id} className="license-option"><input type="checkbox" disabled={unavailable} checked={selectedTiers.includes(tier.id)} onChange={event => setSelectedTiers(current => event.target.checked ? [...current, tier.id] : current.filter(item => item !== tier.id))} /><span>{tier.label}</span>{unavailable ? <small>Not available yet</small> : tier.id === 'free_nonprofit' ? <small>₹0 · non-commercial only</small> : <input aria-label={tier.label + ' price in rupees'} type="number" min="1" value={prices[tier.id]} onChange={event => setPrices(current => ({ ...current, [tier.id]: event.target.value }))} />}</label>})}</div>
        <div className="creator-form-grid license-builder-extra">
          <label>Creator revenue share (%)<input type="number" min="0" max="100" value={creatorSharePercent} onChange={event => { const value=event.target.value; setCreatorSharePercent(value); setCollaboratorSharePercent(String(Math.max(0,100-Number(value||0)))) }} /></label>
          <label>Collaborator pool (%)<input type="number" min="0" max="100" value={collaboratorSharePercent} onChange={event => { const value=event.target.value; setCollaboratorSharePercent(value); setCreatorSharePercent(String(Math.max(0,100-Number(value||0)))) }} /></label>
          <small className="wide-field">Percentages are saved with each license. Actual split payouts require verified checkout and configured payees.</small>
          {selectedTiers.includes('free_nonprofit') && <><label>Maximum streams (non-profit)<input type="number" min="1" value={nonProfitMaxStreams} onChange={event => setNonProfitMaxStreams(event.target.value)} /></label><label>Maximum music videos<input type="number" min="0" value={nonProfitMaxVideos} onChange={event => setNonProfitMaxVideos(event.target.value)} /></label><small className="wide-field">Free non-profit use cannot be monetized, advertised commercially or resold.</small></>}
        </div>
      </div>
      <div className="creator-form-actions"><span>{moderationEnabled ? 'Uploads enter human review first.' : 'Eligible uploads publish directly after enabled checks.'}</span><button className="primary-btn" type="submit" disabled={uploading}>{uploading ? <><LoaderCircle className="spin" size={16} /> Uploading…</> : <><UploadCloud size={16} /> {moderationEnabled ? 'Submit for review' : 'Publish release'}</>}</button></div>
    </form>}
    <div className="creator-list-heading"><div><h2>Your releases</h2><p>Manage your songs and beats, edit details or remove a release.</p></div><Activity size={19} /></div>
    {myTracks.length > 0 && <div className="creator-release-tools"><input type="search" value={releaseSearch} onChange={event => setReleaseSearch(event.target.value)} placeholder="Search title or genre…" aria-label="Search releases" /><ThemedSelect value={releaseStatus} onChange={setReleaseStatus} options={[{value:'all',label:'All releases'},{value:'draft',label:'Drafts'},...(!moderationEnabled?[{value:'private',label:'Private'}]:[{value:'under_review',label:'Under review'},{value:'rejected',label:'Needs changes'}]),{value:'published',label:'Published'},{value:'scheduled',label:'Scheduled'}]} /></div>}
     {myTracks.length ? (
       filteredReleases.length ? (
         <div className="creator-track-list">
           {filteredReleases.map(track => (
             <div className="creator-track-group" key={track.id}>
               <article className="creator-track-row">
                 <div className="creator-track-icon">
                   {track.cover_path ? <img className="creator-release-cover" src={track.cover_path} alt="" loading="lazy" /> : <AudioLines size={19} />}
                 </div>
                 <div className="creator-track-copy">
                   <strong>{track.title}</strong>
                   <span>{track.genre || 'Other'}{track.bpm ? ' · ' + track.bpm + ' BPM' : ''} · {new Date(track.created_at).toLocaleDateString()}</span>
                 <span className={'status-pill status-' + displayReleaseStatus(track.status)}>{track.release_type === 'song' ? 'SONG · ' : 'BEAT · '}{displayReleaseStatusLabel(track.status)}</span>
                   </div>
                 <div className="creator-release-card-tools">
                   {track.status === 'published' && <button type="button" className="creator-card-icon-btn" title="Copy release link" aria-label="Copy release link" onClick={() => void copyReleaseShareUrl(track,true)}><Copy size={15}/></button>}
                   {track.status === 'published' && <button type="button" className="creator-card-icon-btn" title="Share release" aria-label="Share release" onClick={() => void shareRelease(track)}><Share2 size={15}/></button>}
                   {track.status !== 'scheduled' && <button type="button" className="creator-card-icon-btn" title="Edit release" aria-label="Edit release" onClick={() => beginReleaseEdit(track)}><Pencil size={15}/></button>}
                 </div>                 <div className={'creator-release-status-note release-note-' + displayReleaseStatus(track.status)} role="status">
                   {track.status === 'draft' && 'Draft · This release is private. Edit it whenever you are ready to publish.'}
                   {track.status === 'scheduled' && 'Scheduled · This release stays private until its scheduled time.'}
                   {track.status === 'scheduled' && track.scheduled_at && ' Publishes ' + new Date(track.scheduled_at).toLocaleString() + (moderationEnabled ? ', then enters human review.' : ', then goes live after enabled checks.')}
                   {!moderationEnabled && track.status === 'rejected' && 'Private · This release is not currently visible in the marketplace.'}
                    {track.status === 'under_review' && 'In review · Your release has been sent to the human moderation queue. We’ll show the decision here when moderation is complete.'}
                   {moderationEnabled && track.status === 'rejected' && 'Action needed · Review the moderator feedback below, update your release, and submit it again.'}
                   {track.status === 'published' && 'Published · Available in the SONIQRA marketplace.'}
                 </div>
                 {(integrityFindings[track.id] || []).filter(finding => finding.review_status === 'open').length > 0 && <div className="creator-integrity-note" role="status">
                   <strong>Audio-integrity check needs a human look</strong>
                   <span>{(integrityFindings[track.id] || []).filter(finding => finding.review_status === 'open').some(finding => finding.finding_type === 'exact_duplicate')
                     ? 'An exact copy of this uploaded file was found in the SONIQRA catalogue. This is a duplicate signal, not a copyright verdict. The release is routed to human review.'
                     : (integrityFindings[track.id] || []).filter(finding => finding.review_status === 'open').some(finding => finding.finding_type === 'near_duplicate')
                       ? 'A matching audio passage was found in another SONIQRA release. This is a similarity signal, not proof of copying; a human moderator will review it.'
                       : (integrityFindings[track.id] || []).filter(finding => finding.review_status === 'open').some(finding => finding.finding_type === 'sample_overlap')
                         ? 'A possible match was found in SONIQRA’s licensed sample reference index. A moderator will verify the reference and its rights.'
                         : 'An audio-integrity signal is awaiting moderator review.'}</span>
                 </div>}
                 {aiScreenings[track.id] && (
                   <div className={'creator-ai-screening-note ai-screening-' + aiScreenings[track.id].status} role="status">
                     <strong>{aiScreenings[track.id].status === 'clear' ? 'Preliminary scan: no AI flag' : aiScreenings[track.id].status === 'flagged' ? 'Preliminary scan: possible AI detected' : aiScreenings[track.id].status === 'pending' ? 'AI audio check in progress' : aiScreenings[track.id].status === 'error' ? 'AI audio check needs retry' : 'AI check not run for this older release'}</strong>
                     <span>{aiScreenings[track.id].status === 'clear'
                       ? 'The available open-source checks did not raise a strong signal. They can miss newer generators and are not proof of human authorship. '+(moderationEnabled ? 'Human moderation is still required.' : '')
                       : aiScreenings[track.id].status === 'flagged'
                         ? 'The detector raised a possible AI flag. A human moderator will review it before any publication decision.'
                         : aiScreenings[track.id].status === 'pending'
                           ? 'The detector is still processing. Check again shortly.'
                           : aiScreenings[track.id].status === 'error'
                             ? 'The detector could not complete. This release stays private until a scan succeeds.'
                             : 'This release predates automated screening. Run a scan before resubmitting it.'}
                     </span>
                     {aiScreenings[track.id].ai_score !== null && <small>Combined advisory estimate: {(aiScreenings[track.id].ai_score! * 100).toFixed(1)}% · not proof</small>}
                     {typeof aiScreenings[track.id].result?.models?.orphea?.ai_probability === 'number' && <small>Orphea signal: {(aiScreenings[track.id].result!.models!.orphea!.ai_probability! * 100).toFixed(1)}% AI-origin probability</small>}
                     {typeof aiScreenings[track.id].result?.models?.fakeprint?.ai_probability === 'number' && <small>Fakeprint signal: {(aiScreenings[track.id].result!.models!.fakeprint!.ai_probability! * 100).toFixed(1)}% · limited to known model families</small>}
                     {aiScreenings[track.id].result?.models?.fakeprint?.available === false && <small>Second model unavailable: {String(aiScreenings[track.id].result?.models?.fakeprint?.reason || 'could not run')}</small>}
                   </div>
                 )}
                 {track.status === 'scheduled' && <div className="creator-ai-screening-action"><button type="button" className="outline-small" onClick={async () => { if (!supabase || !user) return; setError(''); setNotice('Cancelling scheduled release…'); const { error:cancelError } = await supabase.rpc('cancel_scheduled_track_release', { p_track_id: track.id }); if (cancelError) { setError(cancelError.message); setNotice(''); return } setNotice('Schedule cancelled. Your release is now a private draft.'); await loadTracks(user.id) }}>Cancel schedule</button></div>}
                 {['draft', 'rejected'].includes(track.status) && (
                   <div className="creator-ai-screening-action">
                     <button type="button" className="outline-small" disabled={scanningTrackId === track.id || !!scanningTrackId} onClick={() => void runAiScan(track.id)}>
                       {scanningTrackId === track.id ? 'Please wait…' : moderationEnabled ? aiScreenings[track.id]?.status === 'clear' ? 'Submit for review' : !releaseControls.ai_detection_enabled ? 'Submit release' : aiScreenings[track.id]?.status === 'pending' ? 'Check AI scan' : 'Run AI scan' : 'Publish release'}
                     </button>
                   </div>
                 )}
                 <div className="creator-release-actions">
                   <button type="button" className="outline-small creator-release-delete-btn" disabled={deletingTrackId===track.id} onClick={() => void deleteRelease(track)}>{deletingTrackId===track.id ? 'Removing…' : 'Remove'}</button>
                   <button type="button" className="outline-small creator-history-btn" onClick={() => void toggleReleaseHistory(track.id)}><Clock3 size={13}/>{historyTrackId === track.id ? 'Hide history' : 'History'}</button>
                 </div>
               </article>
               {moderationEnabled && track.status === 'rejected' && rejectionReasons[track.id] && (
                 <div className="creator-rejection-feedback">
                   <strong>Latest moderator feedback · what to fix</strong>
                   <p>{rejectionReasons[track.id]}</p>
                   <span>Edit your release, make the requested changes, then submit it again for review.</span>
                 </div>
               )}
               {historyTrackId === track.id && (
                 <div className="creator-history-panel">
                   {loadingHistory ? <span>Loading release activity…</span> : (
                     <>
                       {moderationEnabled && (<div className="creator-history-section">
                         {moderationEnabled && <strong className="creator-history-section-title">REVIEW ACTIVITY</strong>}
                         {reviewHistory.length ? reviewHistory.map((decision, index) => (
                           <article className="creator-review-event" key={decision.track_id + decision.created_at + index}>
                             <div className="creator-review-event-heading">
                               <span className={'creator-review-event-status ' + (decision.decision === 'published' ? 'is-approved' : 'is-rejected')}>{decision.decision === 'published' ? 'Approved & published' : 'Changes requested'}</span>
                               <time>{new Date(decision.created_at).toLocaleString()}</time>
                             </div>
                             {decision.decision === 'rejected' && decision.reason && <p>{decision.reason}</p>}
                           </article>
                         )) : <span>No moderator decisions have been recorded yet.</span>}
                       </div>
                       )}
                       <div className="creator-history-section">
                         <strong className="creator-history-section-title">VERSION HISTORY</strong>
                         {trackHistory.length ? (
                           <div className="creator-history-list">
                             {trackHistory.map(revision => (
                               <article className="creator-history-item" key={revision.id}>
                                 <strong>Revision {revision.revision_number}</strong>
                                 <span>{new Date(revision.created_at).toLocaleString()}</span>
                                 <span>{changedMetadataLabels(revision).join(', ') || 'Metadata updated'}</span>
                                 <details>
                                   <summary>View changes</summary>
                                   <div className="creator-history-diff">
                                     <p><b>Previous:</b> {revision.old_metadata.title} · {revision.old_metadata.genre || 'Other'}</p>
                                     <p><b>Submitted:</b> {revision.new_metadata.title} · {revision.new_metadata.genre || 'Other'}</p>
                                   </div>
                                 </details>
                               </article>
                             ))}
                           </div>
                         ) : <span>No metadata changes recorded yet. New edits will appear here.</span>}
                       </div>
                     </>
                   )}
                 </div>
               )}
             </div>
           ))}
         </div>
       ) : (
         <div className="creator-empty compact-empty">
           <AudioLines size={22} /><strong>No matching releases.</strong>
           <span>Try another search or status filter.</span>
           <button type="button" onClick={() => { setReleaseSearch(''); setReleaseStatus('all') }}>Clear filters</button>
         </div>
       )
     ) : (
       <div className="creator-empty">
         <AudioLines size={25} /><strong>Your catalogue starts here.</strong>
         <span>Upload your first beat, song or sound kit.</span>
         <button type="button" onClick={() => setShowForm(true)}>Upload first sound <Plus size={14} /></button>
       </div>
     )}
    {cropRequest && <ImageCropper file={cropRequest.file} aspect={1} outputWidth={cropRequest.target === 'avatar' ? 600 : 3000} outputHeight={cropRequest.target === 'avatar' ? 600 : 3000} title={cropRequest.target === 'avatar' ? 'Crop profile photo' : cropRequest.target === 'cover' ? 'Crop release artwork' : 'Crop replacement artwork'} onCancel={() => setCropRequest(null)} onComplete={file => { if (cropRequest.target === 'cover') setCover(file); else if (cropRequest.target === 'editCover') setEditCover(file); else setAvatarFile(file); setCropRequest(null); setError(''); setNotice(cropRequest.target === 'avatar' ? 'Profile photo ready. Save your profile to apply it.' : 'Artwork cropped and ready to upload.') }} />}
  </section>
}
