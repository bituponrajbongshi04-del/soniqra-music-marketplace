import { useEffect, useState } from 'react'
import { ImagePlus, LoaderCircle, Save, Sparkles } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Settings={hero_eyebrow:string;hero_title:string;hero_highlight:string;hero_subtitle:string;hero_image_url:string|null;brand_logo_url:string|null;announcement_badge:string|null;accent_color:string}
const defaults:Settings={hero_eyebrow:"THE SOUND OF WHAT'S NEXT",hero_title:'Your next sound',hero_highlight:'starts here.',hero_subtitle:'Discover original beats, connect with creators, and find the sound that moves your next project.',hero_image_url:null,brand_logo_url:null,announcement_badge:null,accent_color:'#9b7cff'}
type AssetKind='hero'|'logo'
export default function AdminSiteSettings({adminId}:{adminId:string}){
 const [settings,setSettings]=useState<Settings>(defaults)
 const [heroFile,setHeroFile]=useState<File|null>(null)
 const [logoFile,setLogoFile]=useState<File|null>(null)
 const [heroPreview,setHeroPreview]=useState('')
 const [logoPreview,setLogoPreview]=useState('')
 const [loading,setLoading]=useState(true)
 const [saving,setSaving]=useState(false)
 const [error,setError]=useState('')
 const [notice,setNotice]=useState('')
 useEffect(()=>{if(!heroFile){setHeroPreview('');return}const url=URL.createObjectURL(heroFile);setHeroPreview(url);return()=>URL.revokeObjectURL(url)},[heroFile])
 useEffect(()=>{if(!logoFile){setLogoPreview('');return}const url=URL.createObjectURL(logoFile);setLogoPreview(url);return()=>URL.revokeObjectURL(url)},[logoFile])
 useEffect(()=>{let alive=true;const load=async()=>{if(!supabase){setLoading(false);return}const {data,error}=await supabase.from('platform_site_settings').select('hero_eyebrow,hero_title,hero_highlight,hero_subtitle,hero_image_url,brand_logo_url,announcement_badge,accent_color').eq('singleton',true).maybeSingle();if(!alive)return;if(error)setError('Could not load homepage settings: '+error.message);else if(data)setSettings({...defaults,...data} as Settings);setLoading(false)};void load();return()=>{alive=false}},[])
 const upload=async(file:File,kind:AssetKind)=>{if(!supabase)throw new Error('Supabase is not configured.');if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw new Error('Use JPG, PNG or WEBP images.');if(file.size>5*1024*1024)throw new Error('Image must be 5 MB or smaller.');const ext=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';const path=adminId+'/'+kind+'-'+crypto.randomUUID()+'.'+ext;const {error}=await supabase.storage.from('site-assets').upload(path,file,{contentType:file.type,upsert:false});if(error)throw error;return supabase.storage.from('site-assets').getPublicUrl(path).data.publicUrl}
 const save=async()=>{if(!supabase||saving)return;setSaving(true);setError('');setNotice('');try{let hero=settings.hero_image_url||'';let logo=settings.brand_logo_url||'';if(heroFile)hero=await upload(heroFile,'hero');if(logoFile)logo=await upload(logoFile,'logo');const {data,error}=await supabase.rpc('admin_update_site_settings',{p_hero_eyebrow:settings.hero_eyebrow,p_hero_title:settings.hero_title,p_hero_highlight:settings.hero_highlight,p_hero_subtitle:settings.hero_subtitle,p_hero_image_url:hero||null,p_brand_logo_url:logo||null,p_announcement_badge:settings.announcement_badge||null,p_accent_color:settings.accent_color});if(error)throw error;setSettings({...defaults,...data} as Settings);setHeroFile(null);setLogoFile(null);setNotice('Homepage content and artwork saved. Refresh the public homepage to see the update.')}catch(cause){setError(cause instanceof Error?cause.message:'Could not save homepage settings.')}finally{setSaving(false)}}
 const field=(key:keyof Settings,label:string,max:number)=> <label className="admin-site-field">{label}<input maxLength={max} value={String(settings[key]??'')} onChange={e=>setSettings(s=>({...s,[key]:e.target.value}))}/></label>
 return <section className="admin-site-settings">
  <div className="adminops-section-title"><div><div className="eyebrow muted-eyebrow">SITE BUILDER · HOMEPAGE CONTENT</div><h2>Homepage & brand editor</h2></div><Sparkles size={17}/></div>
  <p className="adminops-note">Edit the live homepage copy, add your own hero artwork and brand logo, and set the accent colour. Only the primary admin can upload or publish these changes.</p>
  {loading?<div className="manual-payment-loading"><LoaderCircle className="spin"/> Loading site settings…</div>:<>
   <div className="admin-site-grid">
    {field('hero_eyebrow','Small heading',80)}
    {field('hero_title','Main heading',100)}
    {field('hero_highlight','Highlighted heading',100)}
    <label className="admin-site-field admin-site-wide">Description<textarea rows={3} maxLength={400} value={settings.hero_subtitle} onChange={e=>setSettings(s=>({...s,hero_subtitle:e.target.value}))}/></label>
    {field('announcement_badge','Small homepage badge (optional)',80)}
    <label className="admin-site-field">Accent colour<input type="color" value={settings.accent_color} onChange={e=>setSettings(s=>({...s,accent_color:e.target.value}))}/></label>
    <label className="admin-site-field">Homepage hero picture<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>setHeroFile(e.target.files?.[0]||null)}/><small>{heroFile?.name||'JPG, PNG, WEBP · up to 5 MB'}</small></label>
    <label className="admin-site-field">Brand logo picture<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>setLogoFile(e.target.files?.[0]||null)}/><small>{logoFile?.name||'Transparent PNG recommended · up to 5 MB'}</small></label>
   </div>
   <div className="admin-site-previews">{(heroFile||settings.hero_image_url)&&<div><span>Homepage artwork preview</span><img src={heroFile?heroPreview:settings.hero_image_url||''} alt="Homepage artwork preview"/></div>}{(logoFile||settings.brand_logo_url)&&<div><span>Brand logo preview</span><img className="admin-site-logo-preview" src={logoFile?logoPreview:settings.brand_logo_url||''} alt="Brand logo preview"/></div>}</div>
   {error&&<div className="adminops-error">{error}</div>}{notice&&<div className="adminops-success">{notice}</div>}
   <button className="primary-btn" disabled={saving} onClick={()=>void save()}>{saving?<LoaderCircle className="spin" size={15}/>:<Save size={15}/>} Save & publish homepage</button>
  </>}
 </section>
}
