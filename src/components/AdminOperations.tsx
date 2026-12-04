import { useCallback, useEffect, useState } from 'react'
import { Activity, AlertCircle, BadgeCheck, Clock3, LoaderCircle, RefreshCw, ShieldCheck, Users, Music2, Trophy, ClipboardList } from 'lucide-react'
import { supabase } from '../lib/supabase'

type ProfileRow={id:string;username:string|null;display_name:string|null;role:string;created_at:string}
type AuditRow={id:number;actor_id:string|null;event_type:string;entity_type:string;entity_id:string|null;summary:string;details:Record<string,unknown>;created_at:string}
type Counts={members:number;creators:number;moderators:number;admins:number;published:number;review:number;contests:number;events:number;copyrightPending:number;copyrightReviewing:number;agreementsPending:number}

export default function AdminOperations({userId}:{userId:string}){
 const [role,setRole]=useState<string|null>(null)
 const [profiles,setProfiles]=useState<ProfileRow[]>([])
 const [events,setEvents]=useState<AuditRow[]>([])
 const [counts,setCounts]=useState<Counts>({members:0,creators:0,moderators:0,admins:0,published:0,review:0,contests:0,events:0,copyrightPending:0,copyrightReviewing:0,agreementsPending:0})
 const [loading,setLoading]=useState(true)
 const [error,setError]=useState('')
 const [updated,setUpdated]=useState<Date|null>(null)
 const load=useCallback(async()=>{
  const client=supabase
  if(!client||!userId){setLoading(false);return}
  setLoading(true);setError('')
  const {data:me,error:meError}=await client.from('profiles').select('role').eq('id',userId).maybeSingle()
  if(meError){setError('Could not verify administrator access.');setLoading(false);return}
  const current=(me as {role?:string}|null)?.role??null
  setRole(current)
  if(current!=='admin'&&current!=='moderator'){setLoading(false);return}
  const [people,live,review,contests,audit,copyrightPending,copyrightReviewing,agreementsPending]=await Promise.all([
   client.from('profiles').select('id,username,display_name,role,created_at').order('created_at',{ascending:false}).limit(12),
   client.from('tracks').select('id',{count:'exact',head:true}).eq('status','published'),
   client.from('tracks').select('id',{count:'exact',head:true}).eq('status','under_review'),
   client.from('challenge_contests').select('id',{count:'exact',head:true}),
   client.from('platform_audit_events').select('id,actor_id,event_type,entity_type,entity_id,summary,details,created_at').order('created_at',{ascending:false}).limit(25),
   client.from('copyright_reports').select('id',{count:'exact',head:true}).eq('status','pending'),
   client.from('copyright_reports').select('id',{count:'exact',head:true}).eq('status','reviewing'),
   client.from('collab_agreements').select('id',{count:'exact',head:true}).eq('all_parties_approved',false)
  ])
  if(people.error) setError('Member directory is not available to this staff role.')
  else{
   const rows=(people.data??[]) as ProfileRow[];setProfiles(rows)
   const [all,creators,mods,admins]=await Promise.all([
    client.from('profiles').select('id',{count:'exact',head:true}),
    client.from('profiles').select('id',{count:'exact',head:true}).eq('role','creator'),
    client.from('profiles').select('id',{count:'exact',head:true}).eq('role','moderator'),
    client.from('profiles').select('id',{count:'exact',head:true}).eq('role','admin')
   ])
   setCounts(v=>({...v,members:all.count??rows.length,creators:creators.count??0,moderators:mods.count??0,admins:admins.count??0}))
  }
  if(audit.error) setError('Audit history is currently unavailable; other permitted summaries may still be shown.')
  else {const rows=(audit.data??[]) as AuditRow[];setEvents(rows);setCounts(v=>({...v,events:rows.length}))}
  setCounts(v=>({...v,published:live.count??0,review:review.count??0,contests:contests.count??0,copyrightPending:copyrightPending.count??0,copyrightReviewing:copyrightReviewing.count??0,agreementsPending:agreementsPending.count??0}))
  setUpdated(new Date());setLoading(false)
 },[userId])
 useEffect(()=>{void load()},[load])
 if(loading)return <section className="adminops-page"><div className="adminops-loading"><LoaderCircle className="spin"/> Verifying staff access…</div></section>
 if(role!=='admin'&&role!=='moderator')return <section className="adminops-page"><div className="adminops-denied"><ShieldCheck size={28}/><h1>Restricted workspace</h1><p>Only authorized administrators and moderators can access platform operations.</p></div></section>
 const metric=(label:string,value:number,icon:typeof Users)=>{const Icon=icon;return <article className="adminops-metric" key={label}><Icon size={17}/><span>{label}</span><strong>{value.toLocaleString('en-IN')}</strong></article>}
 return <section className="adminops-page">
  <header className="adminops-hero"><div className="eyebrow"><ShieldCheck size={13}/> PLATFORM CONTROL</div><h1>Admin <em>Operations.</em></h1><p>One view for platform health, creator activity, moderation workload and a traceable record of important status changes.</p><div className="adminops-hero-bottom"><span><BadgeCheck size={14}/> Verified staff role: {role}</span><span>{updated?'Updated '+updated.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}):'Live account records'}</span></div></header>
  {error&&<div className="adminops-error"><AlertCircle size={14}/>{error}</div>}
  <div className="adminops-heading"><div><div className="eyebrow muted-eyebrow">PLATFORM SNAPSHOT</div><h2>Operations overview</h2></div><button className="outline-small" onClick={()=>void load()}><RefreshCw size={13}/> Refresh</button></div>
  <div className="adminops-metrics">{metric('Registered members',counts.members,Users)}{metric('Creators',counts.creators,Music2)}{metric('Published releases',counts.published,BadgeCheck)}{metric('Awaiting review',counts.review,Clock3)}{metric('Staff admins',counts.admins,ShieldCheck)}{metric('Moderators',counts.moderators,ClipboardList)}{metric('Challenges',counts.contests,Trophy)}{metric('Recent audit events',counts.events,Activity)}{metric('Copyright reports pending',counts.copyrightPending,AlertCircle)}{metric('Copyright reports reviewing',counts.copyrightReviewing,Clock3)}{metric('Collab agreements awaiting approval',counts.agreementsPending,ClipboardList)}</div>
  <div className="adminops-columns">
   <article className="adminops-panel"><div className="adminops-panel-head"><div><div className="eyebrow muted-eyebrow">MEMBER DIRECTORY</div><h3>Recently joined</h3></div><Users size={17}/></div>
    {profiles.length?profiles.map(person=><div className="adminops-person" key={person.id}><div className="adminops-avatar">{(person.display_name||person.username||'M').slice(0,1).toUpperCase()}</div><div><strong>{person.display_name||person.username||'SONIQRA member'}</strong><small>@{person.username||'username-not-set'} · {new Date(person.created_at).toLocaleDateString()}</small></div><span className={'adminops-role role-'+person.role}>{person.role}</span></div>):<p className="adminops-empty">No member records available.</p>}
    <p className="adminops-note">Read-only directory. Email addresses and private account details are not displayed. Role changes and account suspension are deliberately not exposed until a secure server-side identity-management workflow is connected.</p>
   </article>
   <article className="adminops-panel"><div className="adminops-panel-head"><div><div className="eyebrow muted-eyebrow">AUDIT TRAIL</div><h3>Recent platform events</h3></div><Activity size={17}/></div>
    {events.length?events.map(event=><div className="adminops-event" key={event.id}><span className="adminops-event-dot"/><div><strong>{event.summary}</strong><small>{event.entity_type.replace(/_/g,' ')} · {new Date(event.created_at).toLocaleString()}</small></div></div>):<p className="adminops-empty">No status-change events recorded yet. Release, challenge and submission decisions will appear here.</p>}
    <p className="adminops-note">Audit history is read-only for staff. Events are written by database triggers, not by browser forms.</p>
   </article>
  </div>
  <div className="adminops-security"><ShieldCheck size={15}/><span>Security boundary: this panel does not grant staff access, change account roles, suspend users, alter balances or mark purchases as paid. Those actions require a separately secured administrative backend.</span></div>
 </section>
}
