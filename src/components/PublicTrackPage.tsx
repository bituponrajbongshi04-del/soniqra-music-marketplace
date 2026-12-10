import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { ArrowLeft, AudioLines, BadgeCheck, CalendarDays, Copy, FileCheck2, Music2, Pause, Play, ShieldCheck, Share2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { trackIdToShortCode } from '../lib/shareLinks'

type License = { id:string; tier:string; price_cents:number; terms:string; is_available?:boolean; license_name?:string|null; is_free_nonprofit?:boolean; usage_limits?:Record<string,unknown>; revenue_split?:{creator_percent?:number;collaborator_percent?:number} }
type Props = { trackId:string; onBack:()=>void; onCreator:(username:string)=>void; onAddToCart:(trackId:string,license:{id:string;tier:string;price:number},meta:{title:string;producer:string})=>void }
type Release = { id:string; title:string; release_type:'beat'|'song'; description:string|null; genre:string|null; bpm:number|null; musical_key:string|null; cover_path:string|null; preview_path:string|null; created_at:string; profiles:{username:string|null;display_name:string;avatar_url:string|null;role?:string;creator_type?:string|null;is_verified?:boolean}|null; track_licenses:License[] }

export default function PublicTrackPage({trackId,onBack,onCreator,onAddToCart}:Props) {
  const [track,setTrack]=useState<Release|null>(null)
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState('')
  const [copied,setCopied]=useState('')
  const audioRef=useRef<HTMLAudioElement|null>(null)
  const [isPlaying,setIsPlaying]=useState(false)
  const [audioTime,setAudioTime]=useState(0)
  const [audioDuration,setAudioDuration]=useState(0)
  useEffect(()=>{
    let alive=true
    const load=async()=>{
      if(!supabase){setError('The music database is not connected.');setLoading(false);return}
      const {data,error:e}=await supabase.from('tracks').select('id,title,release_type,description,genre,bpm,musical_key,cover_path,preview_path,created_at,profiles(username,display_name,avatar_url,role,creator_type,is_verified),track_licenses(id,tier,price_cents,terms,is_available,license_name,is_free_nonprofit,usage_limits,revenue_split)').eq('id',trackId).eq('status','published').maybeSingle()
      if(!alive)return
      if(e||!data){setError('This release is unavailable or has been removed.');setLoading(false);return}
      const release=data as unknown as Release
      setTrack({...release,track_licenses:(release.track_licenses||[]).filter(item=>item.is_available!==false)})
      setLoading(false)
    }
    void load()
    return()=>{alive=false;audioRef.current?.pause();audioRef.current=null}
  },[trackId])

  const toggleAudio=async(event:MouseEvent<HTMLButtonElement>)=>{
    event.preventDefault();event.stopPropagation()
    const audio=audioRef.current
    if(!audio)return
    if(audio.paused){try{await audio.play();setIsPlaying(true)}catch{setError('Audio could not start. Please try again.') }}
    else{audio.pause();setIsPlaying(false)}
  }
  const formatTime=(seconds:number)=>{if(!Number.isFinite(seconds))return '0:00';const mins=Math.floor(seconds/60);const secs=Math.floor(seconds%60).toString().padStart(2,'0');return mins+':'+secs}

  const normalUrl=()=>window.location.origin+window.location.pathname+'?track='+encodeURIComponent(trackId)
  const shortUrl=()=>window.location.origin+window.location.pathname+'?s='+trackIdToShortCode(trackId)
  const copyLink=async(kind:'normal'|'short')=>{
    try{
      await navigator.clipboard.writeText(kind==='normal'?normalUrl():shortUrl())
      setCopied(kind)
      window.setTimeout(()=>setCopied(''),1800)
    }catch{setError('Could not copy the link. Please copy it from the address bar.')}
  }
  const share=async()=>{
    try{
      if(navigator.share) await navigator.share({title:(track?.title||'SONIQRA release'),url:shortUrl()})
      else await copyLink('short')
    }catch{}
  }

  if(loading)return <section className="public-profile-page"><p className="profile-loading">Loading release…</p></section>
  if(error||!track)return <section className="public-profile-page"><button className="profile-back" onClick={onBack}><ArrowLeft size={16}/> Back</button><div className="profile-empty"><Music2 size={30}/><h2>Release unavailable</h2><p>{error}</p></div></section>
  const cover=track.cover_path?.startsWith('http')?track.cover_path:''
  const isBeat=track.release_type==='beat'
  return <section className="public-profile-page">
    <button className="profile-back" onClick={onBack}><ArrowLeft size={16}/> Back to marketplace</button>
    <article className="public-release-detail">
      <div className="public-release-art">{cover?<img src={cover} alt={track.title + ' cover artwork'} />:<AudioLines size={54}/>}</div>
      <div className="public-release-copy">
        <div className="profile-role">{isBeat?'SONIQRA BEAT RELEASE':'SONIQRA ARTIST RELEASE'}</div>
        <h1>{track.title}</h1>
        <button className="release-creator-link" onClick={()=>track.profiles?.username&&onCreator(track.profiles.username)}>
          {track.profiles?.avatar_url?<img src={track.profiles.avatar_url} alt=""/>:<span>{(track.profiles?.display_name||'C').slice(0,1)}</span>}
          <b>{track.profiles?.display_name||'Independent creator'}</b>
          <small>{track.profiles?.creator_type==='artist'?'Artist':track.profiles?.creator_type==='producer'?'Beat producer':'Creator'}</small>
          {track.profiles?.is_verified&&<BadgeCheck size={15}/>}
        </button>
        <p>{track.description||'An original release from the SONIQRA creator community.'}</p>
        {track.preview_path&&<div className="public-release-player">
          <span>{isBeat?'BEAT PREVIEW':'LISTEN TO THE SONG'}</span>
          <audio ref={audioRef} preload="metadata" src={track.preview_path} onLoadedMetadata={event=>setAudioDuration(Number.isFinite(event.currentTarget.duration)?event.currentTarget.duration:0)} onTimeUpdate={event=>setAudioTime(event.currentTarget.currentTime)} onEnded={()=>{setIsPlaying(false);setAudioTime(0)}} onPause={()=>setIsPlaying(false)} />
          <div className="public-release-player-controls">
            <button type="button" className="public-release-play-button" onClick={toggleAudio} aria-label={isPlaying?'Pause preview':'Play preview'}>{isPlaying?<Pause size={19} fill="currentColor"/>:<Play size={19} fill="currentColor"/>}</button>
            <div className="public-release-timeline">
              <input type="range" min="0" max={audioDuration||1} step="0.1" value={Math.min(audioTime,audioDuration||1)} onChange={event=>{const value=Number(event.target.value);if(audioRef.current){audioRef.current.currentTime=value;setAudioTime(value)}}} aria-label="Seek audio"/>
              <div><small>{formatTime(audioTime)}</small><small>{formatTime(audioDuration)}</small></div>
            </div>
            <strong>{isBeat?'BEAT':'SONG'}</strong>
          </div>
        </div>}
        <div className="release-metadata">{track.genre&&<span>{track.genre}</span>}{track.bpm&&<span>{track.bpm} BPM</span>}{track.musical_key&&<span>{track.musical_key}</span>}<span>{new Date(track.created_at).toLocaleDateString()}</span></div>
        <div className="public-release-share-actions">
          <button className="profile-share-btn" onClick={()=>void share()}><Share2 size={16}/> Share short link</button>
          <button className="profile-share-btn" onClick={()=>void copyLink('normal')}><Copy size={15}/> {copied==='normal'?'Normal link copied':'Copy normal link'}</button>
          <button className="profile-share-btn" onClick={()=>void copyLink('short')}><Copy size={15}/> {copied==='short'?'Short link copied':'Copy short link'}</button>
        </div>
      </div>
    </article>
    <section className="release-passport" aria-label="SONIQRA release passport">
      <div className="release-passport-heading">
        <span className="release-passport-icon"><ShieldCheck size={19}/></span>
        <div><span>SONIQRA CREATOR TRUST</span><h2>Release Passport</h2><p>A clear snapshot of the release details recorded on SONIQRA.</p></div>
      </div>
      <div className="release-passport-facts">
        <div><FileCheck2 size={16}/><span><b>Uploader record</b><small>Creator account attached</small></span></div>
        <div>{track.profiles?.is_verified?<BadgeCheck size={16}/>:<ShieldCheck size={16}/>}<span><b>{track.profiles?.is_verified?'Verified creator profile':'Creator profile'}</b><small>{track.profiles?.is_verified?'Profile verification is active':'Profile is not marked as verified'}</small></span></div>
        <div><CalendarDays size={16}/><span><b>Published record</b><small>{new Date(track.created_at).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'})}</small></span></div>
        <div><Music2 size={16}/><span><b>{isBeat?'Beat release':'Song release'}</b><small>{track.track_licenses.length} available license option{track.track_licenses.length===1?'':'s'}</small></span></div>
      </div>
      <p className="release-passport-note">This passport summarizes platform account and release metadata. It is not a copyright certificate, legal ownership determination or guarantee that third-party rights have been cleared.</p>
    </section>
    <section className="public-profile-section">
      <div className="profile-section-title"><div><span>LICENSE & PURCHASE</span><h2>{track.track_licenses.length?'Available license options':isBeat?'Beat details':'Release details'}</h2></div></div>
      {track.track_licenses.length?<div className="release-license-list">{track.track_licenses.map(item=><div key={item.id}>
        <b>{item.license_name||item.tier.replace(/_/g,' ').toUpperCase()}</b><span>{item.terms||'License terms provided by the creator'}{item.revenue_split&&` · Creator ${item.revenue_split.creator_percent??100}% / collaborators ${item.revenue_split.collaborator_percent??0}%`}{item.is_free_nonprofit?' · Non-commercial use only; monetization and resale prohibited.':''}</span><strong>{item.is_free_nonprofit||item.tier==='free_nonprofit'?'FREE':'₹'+(item.price_cents/100).toLocaleString('en-IN')}</strong>
        <button type="button" className="primary-btn public-license-add" onClick={()=>onAddToCart(track.id,{id:item.id,tier:item.tier,price:item.price_cents/100},{title:track.title,producer:track.profiles?.display_name||'Independent creator'})}>{item.is_free_nonprofit||item.tier==='free_nonprofit'?'Select free license':'Add to cart'}</button>
      </div>)}</div>:<p className="profile-muted">{isBeat?'The producer has not added purchase licenses yet. Contact the creator for details.':'This release is available for listening. No paid license has been listed.'}</p>}
    </section>
  </section>
}
