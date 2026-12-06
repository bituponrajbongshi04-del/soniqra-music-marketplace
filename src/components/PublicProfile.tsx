import { useEffect, useState, type FormEvent } from 'react'
import { ArrowLeft, AudioLines, BadgeCheck, Copy, Heart, Headphones, Music2, Share2, UserRoundPlus, Check, Pencil, ExternalLink } from 'lucide-react'
import { supabase } from '../lib/supabase'
import ImageCropper from './ImageCropper'

type Profile = { id:string; username:string|null; display_name:string; avatar_url:string|null; bio:string|null; role:string; creator_type:'artist'|'producer'|null; banner_url:string|null; social_links:Record<string,string>|null; is_verified:boolean; show_liked_tracks?:boolean; show_listening_stats?:boolean }
type Track = { id:string; title:string; genre:string|null; bpm:number|null; cover_path:string|null; created_at:string; release_type:'beat'|'song' }
type Follower={id:string;username:string|null;display_name:string;avatar_url:string|null}
type Props = { username:string; currentUserId:string|null; onBack:()=>void; onOpenTrack:(id:string)=>void; onOpenProfile:(username:string)=>void }
const safeUrl=(value:string)=>{if(!value.trim())return '';try{const url=new URL(/^https?:\/\//i.test(value)?value:'https://'+value);return ['http:','https:'].includes(url.protocol)?url.toString():''}catch{return ''}}

export default function PublicProfile({ username, currentUserId, onBack, onOpenTrack, onOpenProfile }:Props) {
  const [profile,setProfile]=useState<Profile|null>(null)
  const [tracks,setTracks]=useState<Track[]>([])
  const [liked,setLiked]=useState<Track[]>([])
  const [stats,setStats]=useState({plays:0,listened:0,liked:0,followers:0})
  const [following,setFollowing]=useState(false)
  const [followersOpen,setFollowersOpen]=useState(false)
  const [followers,setFollowers]=useState<Follower[]>([])
  const [loadingFollowers,setLoadingFollowers]=useState(false)
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState('')
  const [copied,setCopied]=useState(false)
  const [editing,setEditing]=useState(false)
  const [saving,setSaving]=useState(false)
  const [editBio,setEditBio]=useState('')
  const [editUsername,setEditUsername]=useState('')
  const [usernameState,setUsernameState]=useState<'idle'|'checking'|'available'|'taken'|'invalid'>('idle')
  const [cropRequest,setCropRequest]=useState<{file:File;kind:'avatar'|'banner'}|null>(null)
  const [avatarFile,setAvatarFile]=useState<File|null>(null)
  const [bannerFile,setBannerFile]=useState<File|null>(null)
  const [mediaError,setMediaError]=useState('')
  const [editBanner,setEditBanner]=useState('')
  const [editAvatar,setEditAvatar]=useState('')
  const [editInstagram,setEditInstagram]=useState('')
  const [editYoutube,setEditYoutube]=useState('')
  const [editSpotify,setEditSpotify]=useState('')
  const [editWebsite,setEditWebsite]=useState('')
  const [editCreatorType,setEditCreatorType]=useState<'artist'|'producer'>('producer')
  const [editError,setEditError]=useState('')
  const [upgradeType,setUpgradeType]=useState<'artist'|'producer'>('artist')
  const [upgrading,setUpgrading]=useState(false)
  const [upgradeError,setUpgradeError]=useState('')
  const isOwn=!!profile && currentUserId===profile.id

  useEffect(()=>{
    let alive=true
    const load=async()=>{
      if(!supabase){setError('Connect the Soniqra database to view public profiles.');setLoading(false);return}
      setLoading(true);setError('')
      const {data:p,error:pe}=await supabase.from('profiles').select('id,username,display_name,avatar_url,bio,role,creator_type,banner_url,social_links,is_verified,show_liked_tracks,show_listening_stats').eq('username',username.toLowerCase()).maybeSingle()
      if(!alive)return
      if(pe||!p){setError('This profile could not be found. Check the username or profile link.');setLoading(false);return}
      const person=p as Profile
      setProfile(person)
      setEditBio(person.bio||'');setEditUsername(person.username||'');setEditBanner(person.banner_url||'');setEditAvatar(person.avatar_url||'');setEditCreatorType(person.creator_type==='artist'?'artist':'producer')
      const links=person.social_links||{}
      setEditInstagram(links.instagram||'');setEditYoutube(links.youtube||'');setEditSpotify(links.spotify||'');setEditWebsite(links.website||'')
      const [{data:t},{data:st},{data:f},{data:ownFollow}] = await Promise.all([
        supabase.from('tracks').select('id,title,genre,bpm,cover_path,created_at,release_type').eq('creator_id',person.id).eq('status','published').order('created_at',{ascending:false}).limit(80),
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
        const {data:l}=await supabase.from('saved_tracks').select('tracks(id,title,genre,bpm,cover_path,created_at,release_type)').eq('user_id',person.id).order('created_at',{ascending:false}).limit(30)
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
  useEffect(()=>{
    if(!editing||!profile||editUsername.trim().toLowerCase()===(profile.username||'')){setUsernameState('idle');return}
    const value=editUsername.trim().toLowerCase()
    if(!/^[a-z0-9_]{3,24}$/.test(value)){setUsernameState('invalid');return}
    setUsernameState('checking')
    const timer=window.setTimeout(async()=>{
      if(!supabase)return
      const {data,error:e}=await supabase.from('profiles').select('id').eq('username',value).neq('id',profile.id).maybeSingle()
      setUsernameState(e?'idle':data?'taken':'available')
    },350)
    return()=>window.clearTimeout(timer)
  },[editUsername,editing,profile])
  const saveProfile=async(event:FormEvent)=>{
    event.preventDefault()
    if(!supabase||!profile||!isOwn)return
    const banner=safeUrl(editBanner),avatar=safeUrl(editAvatar)
    const nextUsername=editUsername.trim().toLowerCase()
    if(!/^[a-z0-9_]{3,24}$/.test(nextUsername)){setEditError('Username must be 3–24 characters using letters, numbers or underscores.');return}
    if(nextUsername!==(profile.username||'')&&usernameState!=='available'){setEditError(usernameState==='taken'?'That username is already taken.':'Check username availability before saving.');return}
    if(editBanner.trim()&&!banner){setEditError('Enter a valid banner image URL beginning with https://');return}
    if(editAvatar.trim()&&!avatar){setEditError('Enter a valid avatar image URL beginning with https://');return}
    const links={instagram:safeUrl(editInstagram),youtube:safeUrl(editYoutube),spotify:safeUrl(editSpotify),website:safeUrl(editWebsite)}
    setSaving(true);setEditError('');setMediaError('')
    let uploadedAvatar=avatar, uploadedBanner=banner
    const uploadMedia=async(file:File,kind:'avatar'|'banner')=>{
      const path=profile.id+'/'+kind+'-'+Date.now()+'.jpg'
      const {error:uploadError}=await supabase!.storage.from('profile-media').upload(path,file,{contentType:'image/jpeg',upsert:true,cacheControl:'31536000'})
      if(uploadError)throw uploadError
      return supabase!.storage.from('profile-media').getPublicUrl(path).data.publicUrl
    }
    try { if(avatarFile)uploadedAvatar=await uploadMedia(avatarFile,'avatar'); if(bannerFile)uploadedBanner=await uploadMedia(bannerFile,'banner') }
    catch(uploadError){setSaving(false);setMediaError(uploadError instanceof Error?uploadError.message:'Could not upload profile image.');return}
    const {error:e}=await supabase.from('profiles').update({username:nextUsername,bio:editBio.trim()||null,banner_url:uploadedBanner||null,avatar_url:uploadedAvatar||null,social_links:links,...(profile.role==='creator'?{creator_type:editCreatorType}:{})}).eq('id',profile.id)
    setSaving(false)
    if(e){setEditError(e.message);return}
    setProfile(v=>v?({...v,username:nextUsername,bio:editBio.trim()||null,banner_url:uploadedBanner||null,avatar_url:uploadedAvatar||null,social_links:links,...(profile.role==='creator'?{creator_type:editCreatorType}:{})}):v)
    setAvatarFile(null);setBannerFile(null);setEditing(false)
    if(nextUsername!==(username||''))window.history.replaceState({},'',window.location.pathname+'?profile='+encodeURIComponent(nextUsername))
  }
  const togglePrivacy=async(field:'show_liked_tracks'|'show_listening_stats')=>{
    if(!supabase||!profile||!isOwn)return
    const next=!profile[field]
    const {error:e}=await supabase.from('profiles').update({[field]:next}).eq('id',profile.id)
    if(!e){
      setProfile(v=>v?({...v,[field]:next}):v)
      if(field==='show_liked_tracks'&&next){
        const {data:l}=await supabase.from('saved_tracks').select('tracks(id,title,genre,bpm,cover_path,created_at,release_type)').eq('user_id',profile.id).order('created_at',{ascending:false}).limit(30)
        setLiked((l??[]).map((x:any)=>x.tracks).filter(Boolean) as Track[])
      }
    }
  }
  const openFollowers=async()=>{if(!supabase||!profile)return;setFollowersOpen(true);setLoadingFollowers(true);const {data:f}=await supabase.from('profile_follows').select('follower_id').eq('following_id',profile.id).order('created_at',{ascending:false}).limit(100);const ids=(f??[]).map((x:any)=>x.follower_id as string);if(!ids.length){setFollowers([]);setLoadingFollowers(false);return}const {data:people}=await supabase.from('profiles').select('id,username,display_name,avatar_url').in('id',ids);const rows=(people??[]) as Follower[];rows.sort((a,b)=>ids.indexOf(a.id)-ids.indexOf(b.id));setFollowers(rows);setLoadingFollowers(false)}
  const becomeCreator=async()=>{if(!supabase||!profile||!isOwn||profile.role!=='listener')return;setUpgrading(true);setUpgradeError('');const {error:e}=await supabase.from('profiles').update({role:'creator',creator_type:upgradeType}).eq('id',profile.id);setUpgrading(false);if(e){setUpgradeError(e.message);return}window.location.reload()}
  const toggleFollow=async()=>{
    if(!supabase||!profile||!currentUserId||isOwn)return
    if(following){const {error:e}=await supabase.from('profile_follows').delete().eq('follower_id',currentUserId).eq('following_id',profile.id);if(!e){setFollowing(false);setStats(v=>({...v,followers:Math.max(0,v.followers-1)}))}}
    else{const {error:e}=await supabase.from('profile_follows').insert({follower_id:currentUserId,following_id:profile.id});if(!e){setFollowing(true);setStats(v=>({...v,followers:v.followers+1}))}}
  }
  const cover=(path:string|null)=>path?.startsWith('http')?path:''
  const renderTrackGrid=(items:Track[])=><div className="public-track-grid">{items.map(t=><button type="button" className="public-track-card" key={t.id} onClick={()=>onOpenTrack(t.id)}><div className="public-track-art" style={{backgroundImage:cover(t.cover_path)?'url('+cover(t.cover_path)+')':undefined}}><Music2 size={25}/><span>{t.release_type==='song'?'SONG':'BEAT'}</span></div><div><strong>{t.title}</strong><span>{t.genre||'Independent release'}{t.bpm?' · '+t.bpm+' BPM':''}</span></div></button>)}</div>
  if(loading)return <section className="public-profile-page"><div className="profile-loading">Loading profile…</div></section>
  if(error||!profile)return <section className="public-profile-page"><button className="profile-back" onClick={onBack}><ArrowLeft size={16}/> Back</button><div className="profile-empty"><AudioLines size={30}/><h2>Profile unavailable</h2><p>{error}</p></div></section>
  const creator=profile.role==='creator'
  const listener=profile.role==='listener'
  const staff=profile.role==='admin'||profile.role==='moderator'
  const artist=creator&&profile.creator_type==='artist'
  const songs=tracks.filter(t=>t.release_type==='song')
  const beats=tracks.filter(t=>t.release_type!=='song')
  const links=Object.entries(profile.social_links||{}).filter(([,url])=>safeUrl(url))
  const profileTitle=artist?'ARTIST PROFILE':creator?'BEAT PRODUCER PROFILE':staff?(profile.role==='admin'?'SONIQRA ADMIN PROFILE':'SONIQRA MODERATOR PROFILE'):'LISTENER PROFILE'
  return <section className="public-profile-page">
    <button className="profile-back" onClick={onBack}><ArrowLeft size={16}/> Back to discover</button>
    <div className="public-profile-hero">
      <div className="public-profile-cover" style={profile.banner_url?{backgroundImage:'linear-gradient(180deg,rgba(7,8,17,.08),rgba(7,8,17,.82)),url('+profile.banner_url+')'}:undefined}/>
      <div className="public-profile-identity">
        <div className="public-profile-avatar">{profile.avatar_url?<img src={profile.avatar_url} alt=""/>:<span>{profile.display_name.slice(0,1).toUpperCase()}</span>}</div>
        <div className="public-profile-heading"><div className="profile-role">{profileTitle}</div><h1>{profile.display_name} {profile.is_verified&&<BadgeCheck size={21}/>}</h1><p>@{profile.username||username}</p></div>
        <div className="public-profile-actions">{!isOwn&&currentUserId&&<button className="profile-follow-btn" onClick={toggleFollow}><UserRoundPlus size={16}/>{following?'Following':'Follow'}</button>}{isOwn&&<button className="profile-follow-btn" onClick={()=>{setEditing(v=>!v);setEditError('')}}><Pencil size={15}/>{editing?'Close editor':'Edit profile'}</button>}<button className="profile-share-btn" onClick={share}>{copied?<Check size={16}/>:<Share2 size={16}/>} {copied?'Copied':'Share profile'}</button></div>
      </div>
      {profile.bio&&<p className="public-profile-bio">{profile.bio}</p>}
      {links.length>0&&<div className="public-profile-socials">{links.map(([name,url])=><a key={name} href={safeUrl(url)} target="_blank" rel="noopener noreferrer"><ExternalLink size={13}/>{name}</a>)}</div>}
      {profile.show_listening_stats!==false&&<div className="public-profile-stats">
        {creator?<><div><strong>{tracks.length}</strong><span>Published releases</span></div><div><strong>{stats.plays.toLocaleString()}</strong><span>Total plays</span></div></>:listener?<><div><strong>{stats.listened.toLocaleString()}</strong><span>Tracks played</span></div><div><strong>{stats.liked.toLocaleString()}</strong><span>Liked sounds</span></div></>:null}
        <button type="button" className="profile-stat-button" onClick={()=>void openFollowers()}><strong>{stats.followers.toLocaleString()}</strong><span>Followers</span></button>
      </div>}
    </div>
    {listener&&isOwn&&<div className="profile-upgrade-panel"><div><span>READY TO CREATE?</span><strong>Turn your profile into a creator studio.</strong><small>Publish music, build a catalogue and share your artist or producer page.</small></div><select value={upgradeType} onChange={e=>setUpgradeType(e.target.value as 'artist'|'producer')}><option value="artist">Recording Artist</option><option value="producer">Beat Producer</option></select><button className="primary-btn" type="button" onClick={()=>void becomeCreator()} disabled={upgrading}>{upgrading?'Setting up…':'Become a creator'}</button>{upgradeError&&<p className="auth-message auth-error">{upgradeError}</p>}</div>}
    {editing&&isOwn&&<form className="profile-customize-panel" onSubmit={saveProfile}>
      <div className="profile-section-title"><div><span>YOUR PUBLIC IDENTITY</span><h2>Customize profile</h2></div><Pencil size={18}/></div>
      {creator&&<label>Creator profile type<select value={editCreatorType} onChange={e=>setEditCreatorType(e.target.value as 'artist'|'producer')}><option value="artist">Recording Artist</option><option value="producer">Beat Producer</option></select></label>}
      <label>Bio<textarea rows={3} maxLength={500} value={editBio} onChange={e=>setEditBio(e.target.value)} placeholder="Tell listeners who you are and what you make…"/></label>
      <label>Public username
        <input value={editUsername} onChange={e=>setEditUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g,''))} maxLength={24} placeholder="your_unique_name"/>
        <small>{usernameState==='checking'?'Checking availability…':usernameState==='available'?'✓ Username available':usernameState==='taken'?'This username is already taken':usernameState==='invalid'?'Use 3–24 letters, numbers or underscores':'Your unique public profile URL'}</small>
      </label>
      <div className="profile-image-pickers">
        <div><strong>Profile photo</strong><small>Square · 1024 × 1024px</small><label className="profile-image-pick"><input type="file" accept="image/jpeg,image/png,image/webp,image/*" onChange={e=>{const f=e.target.files?.[0];if(f)setCropRequest({file:f,kind:'avatar'});e.currentTarget.value=''}}/>Choose from Gallery / Files</label>{avatarFile&&<small>New photo ready to save</small>}</div>
        <div><strong>Profile banner</strong><small>Wide · 2400 × 800px (3:1)</small><label className="profile-image-pick"><input type="file" accept="image/jpeg,image/png,image/webp,image/*" onChange={e=>{const f=e.target.files?.[0];if(f)setCropRequest({file:f,kind:'banner'});e.currentTarget.value=''}}/>Choose banner image</label>{bannerFile&&<small>New banner ready to save</small>}</div>
      </div>
      <div className="profile-social-edit-grid"><label>Instagram URL<input value={editInstagram} onChange={e=>setEditInstagram(e.target.value)} placeholder="https://instagram.com/…"/></label><label>YouTube URL<input value={editYoutube} onChange={e=>setEditYoutube(e.target.value)} placeholder="https://youtube.com/@…"/></label><label>Spotify URL<input value={editSpotify} onChange={e=>setEditSpotify(e.target.value)} placeholder="https://open.spotify.com/artist/…"/></label><label>Website URL<input value={editWebsite} onChange={e=>setEditWebsite(e.target.value)} placeholder="https://yourwebsite.com"/></label></div>
      {editError&&<p className="auth-message auth-error">{editError}</p>}{mediaError&&<p className="auth-message auth-error">{mediaError}</p>}
      <div className="creator-form-actions"><span>Public links are shown on your profile.</span><button className="primary-btn" type="submit" disabled={saving}>{saving?'Saving…':'Save profile'}</button></div>
      {cropRequest&&<ImageCropper file={cropRequest.file} aspect={cropRequest.kind==='avatar'?1:3} outputWidth={cropRequest.kind==='avatar'?1024:2400} outputHeight={cropRequest.kind==='avatar'?1024:800} title={cropRequest.kind==='avatar'?'Crop profile photo':'Crop profile banner'} onCancel={()=>setCropRequest(null)} onComplete={file=>{if(cropRequest.kind==='avatar')setAvatarFile(file);else setBannerFile(file);setCropRequest(null);setMediaError('')}}/>}
    </form>}
    {isOwn&&(creator||listener)&&<div className="profile-privacy-controls"><span>PROFILE VISIBILITY</span>{listener&&<button onClick={()=>void togglePrivacy('show_liked_tracks')}>{profile.show_liked_tracks?'Hide liked sounds from visitors':'Show liked sounds on my profile'}</button>}<button onClick={()=>void togglePrivacy('show_listening_stats')}>{profile.show_listening_stats===false?'Show my statistics':'Hide my statistics'}</button></div>}
    {creator?<><section className="public-profile-section"><div className="profile-section-title"><div><span>{artist?'ARTIST DISCOGRAPHY':'VOCAL RELEASES'}</span><h2>{artist?'Songs':'Songs & collaborations'}</h2></div><small>{songs.length} published</small></div>{songs.length?renderTrackGrid(songs):<p className="profile-muted">No songs released yet. Published songs will appear here.</p>}</section><section className="public-profile-section"><div className="profile-section-title"><div><span>INSTRUMENTAL CATALOGUE</span><h2>Beats & instrumentals</h2></div><small>{beats.length} published</small></div>{beats.length?renderTrackGrid(beats):<p className="profile-muted">No beats released yet.</p>}</section></>:listener?<><section className="public-profile-section"><div className="profile-section-title"><div><span>LISTENING JOURNEY</span><h2>Music activity</h2></div><Headphones size={20}/></div><p className="profile-muted">Your full listening history stays private. Only your public statistics are shown here.</p></section>{(profile.show_liked_tracks||isOwn)&&<section className="public-profile-section"><div className="profile-section-title"><div><span>PERSONAL COLLECTION</span><h2>Liked sounds</h2></div><Heart size={20}/></div>{liked.length?renderTrackGrid(liked):<p className="profile-muted">No liked sounds to show yet.</p>}</section>}</>:<section className="public-profile-section"><div className="profile-section-title"><div><span>PLATFORM ROLE</span><h2>{profile.role==='admin'?'Administrator':'Moderator'}</h2></div></div><p className="profile-muted">This is an official SONIQRA staff account.</p></section>}
    {followersOpen&&<div className="profile-followers-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setFollowersOpen(false)}}><section className="profile-followers-modal"><div className="profile-followers-head"><div><span>COMMUNITY</span><h2>Followers</h2></div><button type="button" onClick={()=>setFollowersOpen(false)}>Close</button></div>{loadingFollowers?<p className="profile-muted">Loading followers…</p>:followers.length?followers.map(person=><button type="button" className="profile-follower-row" key={person.id} onClick={()=>{setFollowersOpen(false);if(person.username)onOpenProfile(person.username)}}><span className="profile-follower-avatar">{person.avatar_url?<img src={person.avatar_url} alt=""/>:(person.display_name||'S').slice(0,1).toUpperCase()}</span><span><strong>{person.display_name||'SONIQRA member'}</strong><small>@{person.username||'member'}</small></span><ExternalLink size={15}/></button>):<p className="profile-muted">No followers yet. Share this profile to grow your community.</p>}</section></div>}
    <div className="profile-share-footer"><span>SONIQRA · YOUR SOUND, YOUR IDENTITY</span><button onClick={share}><Copy size={14}/> Copy profile link</button></div>
  </section>
}
