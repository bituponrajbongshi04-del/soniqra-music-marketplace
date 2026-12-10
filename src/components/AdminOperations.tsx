import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Activity, AlertCircle, BadgeCheck, Clock3, Download, LoaderCircle, RefreshCw, ShieldCheck, Users, Music2, Trophy, ClipboardList, Search, ArrowUpRight, Flag, Copyright } from 'lucide-react'
import { supabase } from '../lib/supabase'
import AdminManualPayments from './AdminManualPayments'
import AdminSiteSettings from './AdminSiteSettings'

type ProfileRow={id:string;username:string|null;display_name:string|null;role:string;is_verified:boolean;account_status:'active'|'held'|'terminated';account_status_reason:string|null;account_status_updated_at:string|null;moderation_override:boolean|null;created_at:string}
type AuditRow={id:number;actor_id:string|null;event_type:string;entity_type:string;entity_id:string|null;summary:string;details:Record<string,unknown>;created_at:string}
type Announcement={id:string;title:string;body:string;severity:'info'|'success'|'warning';audience:'all'|'creator'|'listener'|'moderator'|'individual';target_user_id:string|null;priority:'low'|'normal'|'high'|'urgent';notification_sent_at:string|null;is_active:boolean;starts_at:string;ends_at:string|null;created_at:string}
type Counts={members:number;creators:number;moderators:number;admins:number;published:number;review:number;contests:number;events:number;copyrightPending:number;copyrightReviewing:number;agreementsPending:number}
type EmailJob={id:string;status:'pending'|'sending'|'sent'|'failed';attempts:number;last_error:string|null;created_at:string;sent_at:string|null;title:string|null;type:string|null}
type EmailOverview={counts:{pending:number;sending:number;sent:number;failed:number;total:number};jobs:EmailJob[]}
type Props={userId:string;onNavigate:(page:string)=>void}
const emptyCounts:Counts={members:0,creators:0,moderators:0,admins:0,published:0,review:0,contests:0,events:0,copyrightPending:0,copyrightReviewing:0,agreementsPending:0}
function toLocalDateTime(value:Date){return new Date(value.getTime()-value.getTimezoneOffset()*60000).toISOString().slice(0,16)}

export default function AdminOperations({userId,onNavigate}:Props){
 const [role,setRole]=useState<string|null>(null)
 const [profiles,setProfiles]=useState<ProfileRow[]>([])
 const [events,setEvents]=useState<AuditRow[]>([])
 const [announcements,setAnnouncements]=useState<Announcement[]>([])
 const [announcementTitle,setAnnouncementTitle]=useState('')
 const [announcementBody,setAnnouncementBody]=useState('')
 const [announcementSeverity,setAnnouncementSeverity]=useState<'info'|'success'|'warning'>('info')
 const [announcementAudience,setAnnouncementAudience]=useState<'all'|'creator'|'listener'|'moderator'|'individual'>('all')
 const [announcementTargetUserId,setAnnouncementTargetUserId]=useState('')
 const [announcementPriority,setAnnouncementPriority]=useState<'low'|'normal'|'high'|'urgent'>('normal')
 const [announcementStart,setAnnouncementStart]=useState(()=>{const d=new Date(Date.now()-new Date().getTimezoneOffset()*60000);return d.toISOString().slice(0,16)})
 const [announcementEnd,setAnnouncementEnd]=useState('')
 const [announcementBusy,setAnnouncementBusy]=useState(false)
 const [editingAnnouncementId,setEditingAnnouncementId]=useState<string|null>(null)
 const [counts,setCounts]=useState<Counts>(emptyCounts)
 const [loading,setLoading]=useState(true)
 const [error,setError]=useState('')
 const [updated,setUpdated]=useState<Date|null>(null)
 const [memberSearch,setMemberSearch]=useState('')
 const [memberRole,setMemberRole]=useState('all')
 const [memberPage,setMemberPage]=useState(0)
 const [memberHasMore,setMemberHasMore]=useState(false)
 const [matchingMembers,setMatchingMembers]=useState(0)
 const [roleDrafts,setRoleDrafts]=useState<Record<string,string>>({})
 const [busyRoleId,setBusyRoleId]=useState<string|null>(null)
 const [busyVerifyId,setBusyVerifyId]=useState<string|null>(null)
 const [busyAccessId,setBusyAccessId]=useState<string|null>(null)
 const [notice,setNotice]=useState('')
 const [auditType,setAuditType]=useState('all')
 const [auditSearch,setAuditSearch]=useState('')
 const [auditFrom,setAuditFrom]=useState('')
 const [auditTo,setAuditTo]=useState('')
 const [releaseControls,setReleaseControls]=useState({moderation_enabled:true,ai_detection_enabled:true})
 const [emailOverview,setEmailOverview]=useState<EmailOverview|null>(null)
 const [emailOverviewError,setEmailOverviewError]=useState('')
 const [controlsBusy,setControlsBusy]=useState(false)
 const load=useCallback(async()=>{
  try {
  const client=supabase
  if(!client||!userId){setLoading(false);setError('Your account session is not available. Please sign in again.');return}
  setLoading(true);setError('')
  const {data:me,error:meError}=await client.from('profiles').select('role').eq('id',userId).maybeSingle()
  if(meError){setError('Could not verify administrator access.');setLoading(false);return}
  const current=(me as {role?:string}|null)?.role??null
  setRole(current)
  if(current!=='admin'){setLoading(false);return}
  const {data:controlData,error:controlError}=await client.rpc('get_release_controls')
  if(controlError) setError('Platform release controls could not be loaded: '+controlError.message)
  else if(controlData) setReleaseControls({moderation_enabled:controlData.moderation_enabled!==false,ai_detection_enabled:controlData.ai_detection_enabled!==false})
  const [people,live,review,contests,audit,copyrightPending,copyrightReviewing,agreementsPending,all,creators,mods,admins,announcementRows]=await Promise.all([
   (()=>{let query=client.from('profiles').select('id,username,display_name,role,is_verified,account_status,account_status_reason,account_status_updated_at,moderation_override,created_at',{count:'exact'});const term=memberSearch.trim().replace(/[,%()]/g,'');if(term){query=query.or('display_name.ilike.%'+term+'%,username.ilike.%'+term+'%,id.eq.'+term)}if(memberRole!=='all')query=query.eq('role',memberRole);return query.order('created_at',{ascending:false}).range(memberPage*100,memberPage*100+99)})(),
   client.from('tracks').select('id',{count:'exact',head:true}).eq('status','published'),
   client.from('tracks').select('id',{count:'exact',head:true}).eq('status','under_review'),
   client.from('challenge_contests').select('id',{count:'exact',head:true}),
   client.from('platform_audit_events').select('id,actor_id,event_type,entity_type,entity_id,summary,details,created_at').order('created_at',{ascending:false}).limit(50),
   client.from('copyright_reports').select('id',{count:'exact',head:true}).eq('status','pending'),
   client.from('copyright_reports').select('id',{count:'exact',head:true}).eq('status','reviewing'),
   client.from('collab_agreements').select('id',{count:'exact',head:true}).eq('all_parties_approved',false),
   client.from('profiles').select('id',{count:'exact',head:true}),
   client.from('profiles').select('id',{count:'exact',head:true}).eq('role','creator'),
   client.from('profiles').select('id',{count:'exact',head:true}).eq('role','moderator'),
   client.from('profiles').select('id',{count:'exact',head:true}).eq('role','admin'),
   client.from('platform_announcements').select('id,title,body,severity,audience,target_user_id,priority,notification_sent_at,is_active,starts_at,ends_at,created_at').order('created_at',{ascending:false}).limit(20)
  ])
  const failed=[people,live,review,contests,audit,copyrightPending,copyrightReviewing,agreementsPending,all,creators,mods,admins,announcementRows].filter(x=>x.error)
  if(failed.length) setError('Some live metrics could not be loaded. Check table permissions and refresh; available sections remain usable.')
  if(!people.error){const rows=(people.data??[]) as ProfileRow[];setProfiles(rows);setMatchingMembers(people.count??0);setMemberHasMore((memberPage+1)*100<(people.count??0));setRoleDrafts(Object.fromEntries(rows.map(person=>[person.id,person.role])))}
  if(!audit.error)setEvents((audit.data??[]) as AuditRow[])
  if(!announcementRows.error)setAnnouncements((announcementRows.data??[]) as Announcement[])
  const {data:emailData,error:emailError}=await client.rpc('admin_email_delivery_overview')
  if(emailError){setEmailOverviewError(emailError.message);setEmailOverview(null)}
  else {setEmailOverview(emailData as EmailOverview);setEmailOverviewError('')}
  setCounts({members:all.count??0,creators:creators.count??0,moderators:mods.count??0,admins:admins.count??0,published:live.count??0,review:review.count??0,contests:contests.count??0,events:audit.error?0:(audit.data??[]).length,copyrightPending:copyrightPending.count??0,copyrightReviewing:copyrightReviewing.count??0,agreementsPending:agreementsPending.count??0})
  setUpdated(new Date());setLoading(false)
  } catch(cause) {
   setError(cause instanceof Error?cause.message:'Network error while loading the Admin Command Center.')
   setLoading(false)
  }
 },[userId,memberPage,memberSearch,memberRole])
 useEffect(()=>{void load()},[load])
 const createAnnouncement=async(event:FormEvent)=>{
  event.preventDefault()
  if(!supabase||!userId||announcementBusy)return
  const start=new Date(announcementStart)
  const end=announcementEnd?new Date(announcementEnd):null
  if(!Number.isFinite(start.getTime())||(end&&!Number.isFinite(end.getTime()))){setError('Enter valid announcement dates.');return}
  if(end&&end<=start){setError('The announcement end time must be after its start time.');return}
  if(announcementTitle.trim().length<4||announcementBody.trim().length<10){setError('Add a clear title and message before publishing.');return}
  if(announcementAudience==='individual'&&!announcementTargetUserId){setError('Choose a member for this targeted notification.');return}
  setAnnouncementBusy(true);setError('');setNotice('')
  try {
   const payload={title:announcementTitle.trim(),body:announcementBody.trim(),severity:announcementSeverity,audience:announcementAudience,target_user_id:announcementAudience==='individual'?announcementTargetUserId:null,priority:announcementPriority,starts_at:start.toISOString(),ends_at:end?end.toISOString():null}
   const saveResult=editingAnnouncementId
    ? await supabase.from('platform_announcements').update(payload).eq('id',editingAnnouncementId)
    : await supabase.from('platform_announcements').insert({...payload,is_active:true,created_by:userId})
   if(saveResult.error){setError('Announcement could not be saved: '+saveResult.error.message);return}
   const wasEditing=!!editingAnnouncementId
   setAnnouncementTitle('');setAnnouncementBody('');setAnnouncementEnd('');setAnnouncementAudience('all');setAnnouncementTargetUserId('');setAnnouncementPriority('normal');setEditingAnnouncementId(null)
   setNotice(wasEditing?'Announcement changes saved.':'Platform announcement published. It will appear to visitors during its active time window.')
   void load()
  } catch(cause) {
   setError(cause instanceof Error?cause.message:'Network error while saving the announcement.')
  } finally {setAnnouncementBusy(false)}
 }
 const toggleAnnouncement=async(item:Announcement)=>{
  if(!supabase||announcementBusy)return
  setAnnouncementBusy(true);setError('');setNotice('')
  try {
   const {error:updateError}=await supabase.from('platform_announcements').update({is_active:!item.is_active}).eq('id',item.id)
   if(updateError){setError('Announcement could not be updated: '+updateError.message);return}
   setNotice(item.is_active?'Announcement deactivated.':'Announcement activated.')
   void load()
  } catch(cause) {
   setError(cause instanceof Error?cause.message:'Network error while updating the announcement.')
  } finally {setAnnouncementBusy(false)}
 }
 const updateReleaseControl=async(key:'moderation_enabled'|'ai_detection_enabled',value:boolean)=>{
  if(!supabase||controlsBusy)return
  const next={...releaseControls,[key]:value}
  const label=key==='moderation_enabled'?'release moderation':'AI audio detection'
  if(!window.confirm((value?'Enable ':'Disable ')+label+'? This changes how new creator uploads are processed.'))return
  setControlsBusy(true);setError('');setNotice('')
  try{
   const {data,error:updateError}=await supabase.rpc('admin_update_release_controls',{p_moderation_enabled:next.moderation_enabled,p_ai_detection_enabled:next.ai_detection_enabled})
   if(updateError)throw updateError
   if(!data)throw new Error('The server did not confirm the updated settings.')
   setReleaseControls({moderation_enabled:data.moderation_enabled===true,ai_detection_enabled:data.ai_detection_enabled===true})
   setNotice('Platform release controls saved successfully.')
  }catch(cause){setError(cause instanceof Error?cause.message:'Could not update platform release controls.')}
  finally{setControlsBusy(false)}
 }
 const saveCreatorModeration=async(person:ProfileRow)=>{
  if(!supabase||person.role!=='creator'||busyAccessId)return
  const next=person.moderation_override===null?!releaseControls.moderation_enabled:!person.moderation_override
  const effectiveAfter=next
  const label=person.display_name||person.username||'this creator'
  if(!window.confirm((effectiveAfter?'Require moderator approval for ':'Allow direct publishing for ')+label+'? This applies to their future submissions only.'))return
  setBusyAccessId(person.id);setError('');setNotice('')
  try{
   const {data,error:moderationError}=await supabase.rpc('admin_set_creator_moderation',{p_user_id:person.id,p_enabled:next})
   if(moderationError)throw moderationError
   setProfiles(current=>current.map(row=>row.id===person.id?{...row,moderation_override:data?.moderation_override??next}:row))
   setNotice(effectiveAfter?'Moderator approval enabled for this creator.':'Direct publishing enabled for this creator.')
  }catch(cause){setError(cause instanceof Error?cause.message:'Could not update this creator moderation setting.')}
  finally{setBusyAccessId(null)}
 }
 const saveMemberVerification=async(person:ProfileRow)=>{
  if(!supabase||person.role!=='creator'||busyVerifyId)return
  const next=!person.is_verified
  if(!window.confirm((next?'Verify ':'Remove verification from ')+(person.display_name||person.username||'this creator')+'? Only creators approved by SONIQRA should carry this badge.'))return
  setBusyVerifyId(person.id);setError('');setNotice('')
  try{
   const {error:verifyError}=await supabase.rpc('admin_set_member_verified',{p_user_id:person.id,p_is_verified:next})
   if(verifyError)throw verifyError
   setProfiles(current=>current.map(row=>row.id===person.id?{...row,is_verified:next}:row))
   setNotice(next?'Creator verification badge enabled.':'Creator verification badge removed.')
  }catch(cause){setError(cause instanceof Error?cause.message:'Could not update creator verification.')}
  finally{setBusyVerifyId(null)}
 }
 const saveMemberRole=async(person:ProfileRow)=>{
  if(!supabase)return
  const nextRole=roleDrafts[person.id]
  if(!nextRole||nextRole===person.role||!['listener','creator','moderator'].includes(nextRole))return
  if(!window.confirm('Change '+(person.display_name||person.username||'this member')+' from '+person.role+' to '+nextRole+'? This will immediately change their SONIQRA workspace access.'))return
  setBusyRoleId(person.id);setError('');setNotice('')
  try {
   const {error:roleError}=await supabase.rpc('admin_set_member_role',{p_user_id:person.id,p_role:nextRole})
   if(roleError){setError(roleError.message||'Could not update this member role.');setRoleDrafts(current=>({...current,[person.id]:person.role}));return}
   setProfiles(current=>current.map(row=>row.id===person.id?{...row,role:nextRole}:row))
   setNotice('Member role updated. The change was recorded in the platform audit trail.')
   void load()
  } catch(cause) {
   setError(cause instanceof Error?cause.message:'Network error while updating the member role.')
   setRoleDrafts(current=>({...current,[person.id]:person.role}))
  } finally {setBusyRoleId(null)}
 }
 const saveMemberAccess=async(person:ProfileRow,nextStatus:'active'|'held'|'terminated')=>{
  if(!supabase||person.role==='admin'||busyAccessId)return
  const label=person.display_name||person.username||'this member'
  const reason=nextStatus==='active'?null:window.prompt(nextStatus==='held'?'Why are you placing this account on hold?':'Why are you terminating this account access? (This is reversible; account data is preserved)','')
  if(nextStatus!=='active'&&reason===null)return
  const action=nextStatus==='active'?'Restore access for ':nextStatus==='held'?'Place on hold: ':'Terminate access for '
  if(!window.confirm(action+label+'? This immediately updates the account access status and is recorded in the audit trail.'))return
  setBusyAccessId(person.id);setError('');setNotice('')
  try{
   const {data,error:accessError}=await supabase.rpc('admin_set_member_access',{p_user_id:person.id,p_status:nextStatus,p_reason:reason})
   if(accessError)throw accessError
   setProfiles(current=>current.map(row=>row.id===person.id?{...row,account_status:nextStatus,account_status_reason:data?.account_status_reason??null,account_status_updated_at:data?.account_status_updated_at??new Date().toISOString()}:row))
   setNotice(nextStatus==='active'?'Member access restored.':nextStatus==='held'?'Member placed on hold.':'Member access terminated. Account data has been preserved.')
  }catch(cause){setError(cause instanceof Error?cause.message:'Could not update member access.')}
  finally{setBusyAccessId(null)}
 }
 const filteredProfiles=profiles
 const filteredEvents=useMemo(()=>events.filter(event=>{
  const typeMatches=auditType==='all'||(auditType==='challenges'?['challenge_contests','challenge_submissions'].includes(event.entity_type):auditType==='collaboration'?event.entity_type==='collab_agreement':event.entity_type===auditType)
  const term=auditSearch.trim().toLowerCase()
  const searchMatches=!term||[event.summary,event.event_type,event.entity_type,event.entity_id??'',event.actor_id??''].some(value=>value.toLowerCase().includes(term))
  const eventDate=new Date(event.created_at).getTime()
  const fromMatches=!auditFrom||eventDate>=new Date(auditFrom+'T00:00:00').getTime()
  const toMatches=!auditTo||eventDate<new Date(auditTo+'T00:00:00').getTime()+86400000
  return typeMatches&&searchMatches&&fromMatches&&toMatches
 }),[events,auditType,auditSearch,auditFrom,auditTo])
 const exportAuditEvents=()=>{
  const quote=(value:string)=>'\"'+value.replace(/\"/g,'\"\"')+'\"'
  const rows=[['Time','Summary','Event type','Entity type','Entity ID','Actor ID'],...filteredEvents.map(event=>[event.created_at,event.summary,event.event_type,event.entity_type,event.entity_id??'',event.actor_id??''])]
  const csv=rows.map(row=>row.map(quote).join(',')).join('\r\n')
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}))
  const anchor=document.createElement('a');anchor.href=url;anchor.download='soniqra-audit-events.csv';anchor.click();URL.revokeObjectURL(url)
 }
 const exportMembers=()=>{
  const quote=(value:string)=>'"'+value.replace(/"/g,'""')+'"'
  const csv=[['Display name','Username','Role','Joined','User ID'],...filteredProfiles.map(p=>[p.display_name||'',p.username||'',p.role,p.created_at,p.id])].map(row=>row.map(quote).join(',')).join('\r\n')
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}))
  const anchor=document.createElement('a');anchor.href=url;anchor.download='soniqra-member-directory.csv';anchor.click();URL.revokeObjectURL(url)
 }
 if(loading)return <section className="adminops-page"><div className="adminops-loading"><LoaderCircle className="spin"/> Verifying administrator access…</div></section>
 if(role!=='admin')return <section className="adminops-page"><div className="adminops-denied"><ShieldCheck size={28}/><h1>Admin-only workspace</h1><p>Platform-wide operations are restricted to the primary administrator. Moderators should use the dedicated moderation workspace.</p><button className="outline-small" onClick={()=>onNavigate('Moderation')}>Open moderation workspace</button></div></section>
 const metric=(label:string,value:number,icon:typeof Users)=>{const Icon=icon;return <article className="adminops-metric" key={label}><Icon size={17}/><span>{label}</span><strong>{value.toLocaleString('en-IN')}</strong></article>}
 const shortcut=(label:string,description:string,page:string,icon:typeof Users)=><button type="button" className="adminops-shortcut" onClick={()=>onNavigate(page)}><span className="adminops-shortcut-icon">{(()=>{const Icon=icon;return <Icon size={17}/>})()}</span><span><strong>{label}</strong><small>{description}</small></span><ArrowUpRight size={15}/></button>
 return <section className="adminops-page">
  <header className="adminops-hero"><div className="eyebrow"><ShieldCheck size={13}/> PRIMARY ADMIN · PLATFORM CONTROL</div><h1>Admin <em>Command Center.</em></h1><p>Monitor SONIQRA, jump directly into operational workspaces, inspect members and review the platform audit trail.</p><div className="adminops-hero-bottom"><span><BadgeCheck size={14}/> Verified role: ADMIN</span><span>{updated?'Updated '+updated.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}):'Live account records'}</span><span>100 members per page</span></div></header>
  {error&&<div className="adminops-error"><AlertCircle size={14}/>{error}</div>}
  <div className="adminops-heading"><div><div className="eyebrow muted-eyebrow">PLATFORM SNAPSHOT</div><h2>Operations overview</h2></div><button className="outline-small" onClick={()=>void load()}><RefreshCw size={13}/> Refresh data</button></div>
  <div className="adminops-metrics">{metric('Registered members',counts.members,Users)}{metric('Creators',counts.creators,Music2)}{metric('Published releases',counts.published,BadgeCheck)}{metric('Awaiting review',counts.review,Clock3)}{metric('Staff admins',counts.admins,ShieldCheck)}{metric('Moderators',counts.moderators,ClipboardList)}{metric('Challenges',counts.contests,Trophy)}{metric('Recent audit events · last 50',counts.events,Activity)}{metric('Copyright reports pending',counts.copyrightPending,AlertCircle)}{metric('Copyright reports reviewing',counts.copyrightReviewing,Clock3)}{metric('Collab agreements awaiting approval',counts.agreementsPending,ClipboardList)}</div>
  <section className="adminops-workspaces"><div className="adminops-section-title"><div><div className="eyebrow muted-eyebrow">WORKSPACES</div><h2>Admin quick actions</h2></div><span>Open the actual management tools</span></div><div className="adminops-shortcut-grid">
   {shortcut('Release moderation','Review creator submissions and artwork','Moderation',ShieldCheck)}
   {shortcut('Copyright case queue','Review claims, evidence and case history','Moderation',Copyright)}
   {shortcut('Challenge manager','Create challenges, review entries and manage voting','Challenges',Trophy)}
   {shortcut('Notifications','Review platform activity updates for this account','Notifications',Flag)}
  </div></section>
  <section className="adminops-release-controls">
   <div className="adminops-section-title"><div><div className="eyebrow muted-eyebrow">UPLOAD PIPELINE · GLOBAL SWITCHES</div><h2>Release controls</h2></div><span>Applies to new submissions and resubmissions</span></div>
   <article className="adminops-control-row"><div><strong>Human moderation</strong><p>{releaseControls.moderation_enabled?'ON · New releases enter the moderation queue.':'OFF · Eligible releases can publish directly after required checks.'}</p></div><span className={'adminops-control-state '+(releaseControls.moderation_enabled?'is-on':'is-off')}>{releaseControls.moderation_enabled?'ON':'OFF'}</span><button className="outline-small" disabled={controlsBusy} onClick={()=>void updateReleaseControl('moderation_enabled',!releaseControls.moderation_enabled)}>{controlsBusy?'Saving…':releaseControls.moderation_enabled?'Turn OFF':'Turn ON'}</button></article>
   <article className="adminops-control-row"><div><strong>AI audio detection</strong><p>{releaseControls.ai_detection_enabled?'ON · Existing Orphea screening remains in the upload flow.':'OFF · Uploads skip the AI scan; no detector result is required.'}</p></div><span className={'adminops-control-state '+(releaseControls.ai_detection_enabled?'is-on':'is-off')}>{releaseControls.ai_detection_enabled?'ON':'OFF'}</span><button className="outline-small" disabled={controlsBusy} onClick={()=>void updateReleaseControl('ai_detection_enabled',!releaseControls.ai_detection_enabled)}>{controlsBusy?'Saving…':releaseControls.ai_detection_enabled?'Turn OFF':'Turn ON'}</button></article>
   <p className="adminops-note">These controls affect new uploads and creator resubmissions only. Turning moderation OFF does not auto-publish releases already waiting in the queue. Copyright, file validation, ownership, licensing and database security checks remain active.</p>
  </section>
  <AdminSiteSettings adminId={userId}/>\n  <AdminManualPayments adminId={userId}/>
  <section className="adminops-announcements">
   <div className="adminops-section-title"><div><div className="eyebrow muted-eyebrow">HOMEPAGE & PLATFORM MESSAGES</div><h2>Announcements manager</h2></div><span>Admin-only · changes are audit logged</span></div>
   <form className="adminops-announcement-form" onSubmit={createAnnouncement}>
    <label>Announcement title<input value={announcementTitle} onChange={e=>setAnnouncementTitle(e.target.value)} minLength={4} maxLength={100} required placeholder="e.g. New creator features are live"/></label>
    <label>Message<textarea value={announcementBody} onChange={e=>setAnnouncementBody(e.target.value)} minLength={10} maxLength={1200} required rows={3} placeholder="Write a clear notice for SONIQRA visitors…"/></label>
    <div className="adminops-announcement-fields">
     <label>Audience<select value={announcementAudience} onChange={e=>setAnnouncementAudience(e.target.value as typeof announcementAudience)}><option value="all">All members</option><option value="creator">Creators only</option><option value="listener">Listeners only</option><option value="moderator">Moderators only</option><option value="individual">One specific member</option></select></label>
     {announcementAudience==='individual'&&<label>Choose member<select required value={announcementTargetUserId} onChange={e=>setAnnouncementTargetUserId(e.target.value)}><option value="">Select a member…</option>{profiles.map(person=><option key={person.id} value={person.id}>{person.display_name||person.username||'Member'} · @{person.username||person.id.slice(0,8)}</option>)}</select></label>}
     <label>Priority<select value={announcementPriority} onChange={e=>setAnnouncementPriority(e.target.value as typeof announcementPriority)}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select></label>
     <label>Style<select value={announcementSeverity} onChange={e=>setAnnouncementSeverity(e.target.value as 'info'|'success'|'warning')}><option value="info">Information</option><option value="success">Positive update</option><option value="warning">Important notice</option></select></label>
     <label>Starts at<input type="datetime-local" required value={announcementStart} onChange={e=>setAnnouncementStart(e.target.value)}/></label>
     <label>Ends at (optional)<input type="datetime-local" value={announcementEnd} onChange={e=>setAnnouncementEnd(e.target.value)}/></label>
     <button className="primary-btn" disabled={announcementBusy}>{announcementBusy?<LoaderCircle className="spin" size={14}/>: editingAnnouncementId ? 'Save announcement changes' : 'Publish announcement'}</button>{editingAnnouncementId&&<button type="button" className="outline-small" onClick={()=>{setEditingAnnouncementId(null);setAnnouncementTitle('');setAnnouncementBody('');setAnnouncementAudience('all');setAnnouncementTargetUserId('');setAnnouncementPriority('normal');setAnnouncementEnd('')}}>Cancel edit</button>}
    </div>
   </form>
   <div className="adminops-announcement-list">{announcements.length?announcements.map(item=><article className="adminops-announcement-item" key={item.id}><div><span className={'adminops-announcement-tag announcement-'+item.severity}>{item.severity}</span><strong>{item.title}</strong><p>{item.body}</p><small>{item.is_active?'Active switch on':'Deactivated'} · Audience: {item.audience==='all'?'All members':item.audience==='individual'?'Specific member':item.audience+'s'} · Priority: {item.priority||'normal'} · {item.notification_sent_at?'Notification sent':'Notification pending'} · Starts {new Date(item.starts_at).toLocaleString()}{item.ends_at?' · Ends '+new Date(item.ends_at).toLocaleString():' · No end date'}</small></div><div className="adminops-announcement-actions"><button className="outline-small" disabled={announcementBusy} onClick={()=>{setEditingAnnouncementId(item.id);setAnnouncementTitle(item.title);setAnnouncementBody(item.body);setAnnouncementSeverity(item.severity);setAnnouncementAudience(item.audience||'all');setAnnouncementTargetUserId(item.target_user_id||'');setAnnouncementPriority(item.priority||'normal');setAnnouncementStart(toLocalDateTime(new Date(item.starts_at)));setAnnouncementEnd(item.ends_at?toLocalDateTime(new Date(item.ends_at)):'')}}>Edit</button><button className="outline-small" disabled={announcementBusy} onClick={()=>void toggleAnnouncement(item)}>{item.is_active?'Deactivate':'Activate'}</button></div></article>):<p className="adminops-empty">No platform announcements have been created yet.</p>}</div>
  </section>
  <section className="adminops-email-monitor">
   <div className="adminops-section-title"><div><div className="eyebrow muted-eyebrow">TRANSACTIONAL EMAIL · DELIVERY HEALTH</div><h2>Email notification monitor</h2></div><button className="outline-small" onClick={()=>void load()} disabled={loading}><RefreshCw size={13}/> Refresh queue</button></div>
   {emailOverviewError&&<div className="adminops-error"><AlertCircle size={13}/>Email delivery overview unavailable: {emailOverviewError}</div>}
   <div className="adminops-email-stats">
    {(['pending','sending','sent','failed'] as const).map(status=><article key={status}><span>{status}</span><strong>{emailOverview?.counts[status]??'—'}</strong></article>)}
    <article><span>All jobs</span><strong>{emailOverview?.counts.total??'—'}</strong></article>
   </div>
   <div className="adminops-email-list">
    {emailOverview?.jobs.length?emailOverview.jobs.map(job=><article className="adminops-email-job" key={job.id}>
     <div className="adminops-email-job-main"><strong>{job.title||'SONIQRA account update'}</strong><small>{job.type||'notification'} · Queued {new Date(job.created_at).toLocaleString()}</small>{job.last_error&&<p title={job.last_error}>{job.last_error}</p>}</div>
     <span className={'adminops-email-status email-'+job.status}>{job.status}</span><small>{job.status==='sent'&&job.sent_at?'Sent '+new Date(job.sent_at).toLocaleString():job.attempts+' attempt(s)'}</small>
    </article>):<p className="adminops-empty">{emailOverviewError?'Email delivery data could not be loaded.':'No email jobs yet. New in-app notifications automatically enter this queue.'}</p>}
   </div>
   <p className="adminops-note">Private delivery monitor: recipient email addresses and message contents are never exposed here. “Sent” means Resend accepted the message; final inbox delivery is tracked by the email provider.</p>
  </section>
  <div className="adminops-columns">
   <article className="adminops-panel"><div className="adminops-panel-head"><div><div className="eyebrow muted-eyebrow">MEMBER DIRECTORY</div><h3>Member management view</h3></div><Users size={17}/></div>
    <div className="adminops-filters"><label><Search size={14}/><input value={memberSearch} onChange={e=>{setMemberSearch(e.target.value);setMemberPage(0)}} placeholder="Search all accounts: name, username or exact user ID"/></label><select value={memberRole} onChange={e=>{setMemberRole(e.target.value);setMemberPage(0)}}><option value="all">All roles</option><option value="listener">Listeners</option><option value="creator">Creators</option><option value="moderator">Moderators</option><option value="admin">Admins</option></select></div>
    {notice&&<div className="adminops-success">{notice}</div>}{error&&<div className="adminops-error"><AlertCircle size={13}/>{error}</div>}
    <div className="adminops-directory-actions"><span>{filteredProfiles.length} shown on page {memberPage+1} · {matchingMembers} matching accounts · {counts.members} total</span><button className="outline-small" onClick={exportMembers} disabled={!filteredProfiles.length}><Download size={13}/> Export this page</button></div>
    <div className="adminops-pagination"><button className="outline-small" disabled={memberPage===0||loading} onClick={()=>setMemberPage(page=>Math.max(0,page-1))}>Previous page</button><span>Page {memberPage+1} of {Math.max(1,Math.ceil(matchingMembers/100))}</span><button className="outline-small" disabled={!memberHasMore||loading} onClick={()=>setMemberPage(page=>page+1)}>Next page</button></div>
    {filteredProfiles.length?filteredProfiles.map(person=><div className="adminops-person adminops-person-manage" key={person.id}><div className="adminops-avatar">{(person.display_name||person.username||'M').slice(0,1).toUpperCase()}</div><div><strong>{person.display_name||person.username||'SONIQRA member'}</strong><small>@{person.username||'username-not-set'} · {new Date(person.created_at).toLocaleDateString()}</small></div><span className={'adminops-role role-'+person.role}>{person.role}</span>{person.role==='creator'&&<button className="outline-small adminops-verify-btn" disabled={busyVerifyId===person.id} onClick={()=>void saveMemberVerification(person)}>{busyVerifyId===person.id?<LoaderCircle className="spin" size={12}/>:person.is_verified?'Verified ✓':'Verify creator'}</button>}{person.role==='creator'&&<button type="button" role="switch" aria-checked={person.moderation_override??releaseControls.moderation_enabled} aria-label={'Moderator approval for '+(person.display_name||person.username||'creator')} className={'adminops-member-moderation-switch '+((person.moderation_override??releaseControls.moderation_enabled)?'is-on':'is-off')} disabled={busyAccessId===person.id} onClick={()=>void saveCreatorModeration(person)}><span className="adminops-switch-track"><span/></span><span>{busyAccessId===person.id?'Saving…':(person.moderation_override??releaseControls.moderation_enabled)?'Review ON':'Direct ON'}</span></button>}{person.account_status!=='active'&&<span className={'adminops-role '+(person.account_status==='held'?'role-held':'role-terminated')}>{person.account_status}</span>}{person.role==='admin'?<span className="adminops-protected-role">Protected</span>:<><div className="adminops-role-editor"><select aria-label={'Role for '+(person.display_name||person.username||'member')} value={roleDrafts[person.id]||person.role} onChange={e=>setRoleDrafts(current=>({...current,[person.id]:e.target.value}))}><option value="listener">Listener</option><option value="creator">Creator</option><option value="moderator">Moderator</option></select><button className="outline-small" disabled={busyRoleId===person.id||(roleDrafts[person.id]||person.role)===person.role} onClick={()=>void saveMemberRole(person)}>{busyRoleId===person.id?<LoaderCircle className="spin" size={12}/>: 'Save'}</button></div><div className="adminops-role-editor adminops-access-actions">{person.account_status==='active'?<><button className="outline-small" disabled={busyAccessId===person.id} onClick={()=>void saveMemberAccess(person,'held')}> {busyAccessId===person.id?'Saving…':'Hold ID'}</button><button className="outline-small" disabled={busyAccessId===person.id} onClick={()=>void saveMemberAccess(person,'terminated')}>Terminate</button></>:<button className="outline-small" disabled={busyAccessId===person.id} onClick={()=>void saveMemberAccess(person,'active')}>{busyAccessId===person.id?'Saving…':'Restore access'}</button>}</div></>}</div>):<p className="adminops-empty">No accounts match this search and role filter.</p>}
    <p className="adminops-note">Search and role filters apply across the full member directory. Export downloads the currently visible filtered page; use page controls to browse matching accounts. Private emails, passwords and payment details are never exposed here. Each creator has an individual moderator-approval switch. ON sends their future releases to review; OFF allows direct publishing subject to the separate AI scan and platform safety checks. A null override follows the global Human moderation switch. Role changes are available for Listener, Creator and Moderator accounts; demoting a moderator removes their staff workspace access. The primary administrator can also hold or terminate any non-admin account, or restore it. These actions are enforced by Supabase Auth and database upload policies and are recorded in the audit trail. Admin accounts are protected.</p>
   </article>
   <article className="adminops-panel"><div className="adminops-panel-head"><div><div className="eyebrow muted-eyebrow">AUDIT TRAIL</div><h3>Recent platform events</h3></div><Activity size={17}/></div>
    <div className="adminops-filters"><label><Search size={14}/><input value={auditSearch} onChange={e=>setAuditSearch(e.target.value)} placeholder="Search summary, actor or record ID"/></label><label className="adminops-audit-filter">Type<select value={auditType} onChange={e=>setAuditType(e.target.value)}><option value="all">All event types</option><option value="tracks">Releases</option><option value="challenges">Challenges</option><option value="profile">Profiles</option><option value="copyright_report">Copyright reports</option><option value="platform_announcement">Platform announcements</option><option value="platform_settings">Platform settings</option><option value="collaboration">Collaborations</option></select></label><label className="adminops-audit-filter">From<input type="date" value={auditFrom} onChange={e=>setAuditFrom(e.target.value)}/></label><label className="adminops-audit-filter">To<input type="date" value={auditTo} min={auditFrom||undefined} onChange={e=>setAuditTo(e.target.value)}/></label><button className="outline-small" onClick={exportAuditEvents} disabled={!filteredEvents.length}><Download size={13}/> Export filtered</button></div>
    {filteredEvents.length?filteredEvents.map(event=><div className="adminops-event" key={event.id}><span className="adminops-event-dot"/><div><strong>{event.summary}</strong><small>{event.entity_type.replace(/_/g,' ')} · {new Date(event.created_at).toLocaleString()}</small></div></div>):<p className="adminops-empty">No events match this filter.</p>}
    <p className="adminops-note">Read-only, database-recorded events. The list shows the latest 50 events and cannot be edited from the browser.</p>
   </article>
  </div>
  <div className="adminops-security"><ShieldCheck size={15}/><span>Protected boundaries: this dashboard never edits payment status, creator earnings, purchase records or subscription entitlements. Staff roles, account suspension, payouts and payment reconciliation need dedicated server-side admin operations with audit logging; they are not simulated here.</span></div>
 </section>
}
