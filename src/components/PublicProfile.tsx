import { useEffect, useState } from 'react'
import { ArrowLeft, AudioLines, BadgeCheck, Copy, Heart, Headphones, Music2, Share2, UserRoundPlus, Check } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Profile = { id:string; username:string|null; display_name:string; avatar_url:string|null; bio:string|null; role:string; show_liked_tracks?:boolean; show_listening_stats?:boolean }
type Track = { id:string; title:string; genre:string|null; bpm:number|null; cover_path:string|null; created_at:string }
type Props = { username:string; currentUserId:string|null; onBack:()=>void; onOpenTrack:(id:string)=>void }

export default function PublicProfile({ username, currentUserId, onBack, onOpenTrack }:Props) {
  const [profile,setProfile]=useState<Profile|null>(null)
  const [tracks,setTracks]=useState<Track[]>([])
  const [liked,setLiked]=useState<Track[]>([])
  const [stats,setStats]=useState({plays:0,listened:0,liked:0,followers:0})
  const [following,setFollowing]=useState(false)
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState('')
  const [copied,setCopied]=useState(false)
  const isOwn=!!profile && currentUserId===profile.id
  useEffect(()=>{
    let alive=true
    const load=async()=>{
      if(!supabase){setError('Connect the Soniqra database to view public profiles.');setLoading(false);return}
      setLoading(true);setError('')
      const {data:p,error:pe}=await supabase.from('profiles').select('id,username,display_name,avatar_url,bio,role,show_liked_tracks,show_listening_stats').eq('username',username.toLowerCase()).maybeSingle()
      if(!alive)return
      if(pe||!p){setError('This profile could not be found. Check the username or profile link.');setLoading(false);return}
      const person=p as Profile;setProfile(person)
      const [{data:t},{data:st},{data:f},{data:ownFollow}] = await Promise.all([
        supabase.from('tracks').select('id,title,genre,bpm,cover_path,created_at').eq('creator_id',person.id).eq('status','published').order('created_at',{ascending:false}).limit(60),
        supabase.from('profile_public_stats').select('creator_plays,listener_plays,liked_count').eq('profile_id',person.id).maybeSingle(),
        supabase.from('profile_follows').select('follower_id').eq('following_id',person.id),
        currentUserId && currentUserId!==person.id ? supabase.from('profile_follows').select('follower_id').eq('follower_id',currentUserId).eq('following_id',person.id).maybeSingle() : Promise.resolve({data:null})
      ])
      if(!alive)return
      setTracks((t??[]) as Track[])
      const stat=st as {creator_plays?:number;listener_plays?:number;liked_count?:number}|null
      setStats({plays:Number(stat?.creator_plays??0),listened:Number(stat?.listener_plays??0),liked:Number(stat?.liked_count??0),followers:Number(f?.length??0)})
      setFollowing(!!ownFollow)
      if(person.show_liked_tracks || currentUserId===person.id){
        const {data:l}=await supabase.from('saved_tracks').select('tracks(id,title,genre,bpm,cover_path,created_at)').eq('user_id',person.id).order('created_at',{ascending:false}).limit(30)
        if(alive)setLiked((l??[]).map((x:any)=>x.tracks).filter(Boolean) as Track[])
      }
      setLoading(false)
    }
    void load()
    return()=>{alive=false}
  },[username,currentUserId])
  const share=async()=>{
    const url=window.location.origin+window.location.pathname+'?profile='+encodeURIComponent(username)
    try{if(navigator.share)await navigator.share({title:(profile?.display_name||username)+' on SONIQRA',url});else{await navigator.clipboard.writeText(url);setCopied(true);window.setTimeout(()=>setCopied(false),1800)}}catch{}
  }
  const togglePrivacy=async(field:'show_liked_tracks'|'show_listening_stats')=>{if(!supabase||!profile||!isOwn)return;const next=!profile[field];const {error:e}=await supabase.from('profiles').update({[field]:next}).eq('id',profile.id);if(!e){setProfile(v=>v?({...v,[field]:next}):v);if(field==='show_liked_tracks'&&next){const {data:l}=await supabase.from('saved_tracks').select('tracks(id,title,genre,bpm,cover_path,created_at)').eq('user_id',profile.id).order('created_at',{ascending:false}).limit(30);setLiked((l??[]).map((x:any)=>x.tracks).filter(Boolean) as Track[])}}}
  const toggleFollow=async()=>{
    if(!supabase||!profile||!currentUserId||isOwn)return
    if(following){const {error:e}=await supabase.from('profile_follows').delete().eq('follower_id',currentUserId).eq('following_id',profile.id);if(!e){setFollowing(false);setStats(v=>({...v,followers:Math.max(0,v.followers-1)}))}}
    else{const {error:e}=await supabase.from('profile_follows').insert({follower_id:currentUserId,following_id:profile.id});if(!e){setFollowing(true);setStats(v=>({...v,followers:v.followers+1}))}}
  }
  const cover=(path:string|null)=>path?.startsWith('http')?path:''
  if(loading)return <section className="public-profile-page"><div className="profile-loading">Loading profile…</div></section>
  if(error||!profile)return <section className="public-profile-page"><button className="profile-back" onClick={onBack}><ArrowLeft size={16}/> Back</button><div className="profile-empty"><AudioLines size={30}/><h2>Profile unavailable</h2><p>{error}</p></div></section>
  const creator=profile.role==='creator'
  const showStats=profile.show_listening_stats!==false
  return <section className="public-profile-page">
    <button className="profile-back" onClick={onBack}><ArrowLeft size={16}/> Back to discover</button>
    <div className="public-profile-hero">
      <div className="public-profile-cover"/>
      <div className="public-profile-identity">
        <div className="public-profile-avatar">{profile.avatar_url?<img src={profile.avatar_url} alt=""/>:<span>{profile.display_name.slice(0,1).toUpperCase()}</span>}</div>
        <div className="public-profile-heading"><div className="profile-role">{creator?'CREATOR / PRODUCER':'LISTENER'} PROFILE</div><h1>{profile.display_name} {creator&&<BadgeCheck size={21}/>}</h1><p>@{profile.username||username}</p></div>
        <div className="public-profile-actions">{!isOwn&&currentUserId&&<button className="profile-follow-btn" onClick={toggleFollow}><UserRoundPlus size={16}/>{following?'Following':'Follow'}</button>}<button className="profile-share-btn" onClick={share}>{copied?<Check size={16}/>:<Share2 size={16}/>} {copied?'Copied':'Share profile'}</button></div>
      </div>
      {profile.bio&&<p className="public-profile-bio">{profile.bio}</p>}
      {showStats&&<div className="public-profile-stats">
        {creator?<><div><strong>{tracks.length}</strong><span>Published releases</span></div><div><strong>{stats.plays.toLocaleString()}</strong><span>Total plays</span></div></>:<><div><strong>{stats.listened.toLocaleString()}</strong><span>Songs played</span></div><div><strong>{stats.liked.toLocaleString()}</strong><span>Liked sounds</span></div></>}
        <div><strong>{stats.followers.toLocaleString()}</strong><span>Followers</span></div>
      </div>}
    </div>
    {isOwn&&<div className="profile-privacy-controls"><span>PROFILE VISIBILITY</span>{!creator&&<button onClick={()=>void togglePrivacy('show_liked_tracks')}>{profile.show_liked_tracks?'Hide liked sounds from visitors':'Show liked sounds on my profile'}</button>}<button onClick={()=>void togglePrivacy('show_listening_stats')}>{profile.show_listening_stats===false?'Show my listening stats':'Hide my listening stats'}</button></div>}
    {creator?<section className="public-profile-section"><div className="profile-section-title"><div><span>THE CATALOGUE</span><h2>Releases</h2></div><small>{tracks.length} published</small></div>{tracks.length?<div className="public-track-grid">{tracks.map(t=><button type="button" className="public-track-card" key={t.id} onClick={()=>onOpenTrack(t.id)}><div className="public-track-art" style={{backgroundImage:cover(t.cover_path)?'url('+cover(t.cover_path)+')':undefined}}><Music2 size={25}/></div><div><strong>{t.title}</strong><span>{t.genre||'Independent release'}{t.bpm?' · '+t.bpm+' BPM':''}</span></div></button>)}</div>:<p className="profile-muted">No public releases yet. New published music will appear here.</p>}</section>:<><section className="public-profile-section"><div className="profile-section-title"><div><span>LISTENING JOURNEY</span><h2>Music activity</h2></div><Headphones size={20}/></div><p className="profile-muted">Listening history is private by default. Only public profile statistics are shown here.</p></section>{(profile.show_liked_tracks||isOwn)&&<section className="public-profile-section"><div className="profile-section-title"><div><span>PERSONAL COLLECTION</span><h2>Liked sounds</h2></div><Heart size={20}/></div>{liked.length?<div className="public-track-grid">{liked.map(t=><button type="button" className="public-track-card" key={t.id} onClick={()=>onOpenTrack(t.id)}><div className="public-track-art" style={{backgroundImage:cover(t.cover_path)?'url('+cover(t.cover_path)+')':undefined}}><Heart size={22}/></div><div><strong>{t.title}</strong><span>{t.genre||'Saved sound'}</span></div></button>)}</div>:<p className="profile-muted">No liked sounds to show yet.</p>}</section>}</>}
    <div className="profile-share-footer"><span>SONIQRA · YOUR SOUND, YOUR IDENTITY</span><button onClick={share}><Copy size={14}/> Copy profile link</button></div>
  </section>
}
