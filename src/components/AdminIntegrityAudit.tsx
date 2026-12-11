import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, LoaderCircle, RefreshCw, ScanSearch, ShieldCheck } from 'lucide-react'
import { supabase } from '../lib/supabase'

type CatalogueTrack={id:string;title:string;status:string;created_at:string;profiles:{display_name?:string;username?:string}|null}
type Screening={track_id:string;status:string;detected_model:string|null;updated_at:string}

export default function AdminIntegrityAudit(){
  const [tracks,setTracks]=useState<CatalogueTrack[]>([])
  const [screenings,setScreenings]=useState<Record<string,Screening>>({})
  const [loading,setLoading]=useState(true)
  const [busyId,setBusyId]=useState('')
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')

  const load=useCallback(async()=>{
    if(!supabase){setLoading(false);return}
    setLoading(true);setError('')
    const {data:rows,error:trackError}=await supabase.from('tracks')
      .select('id,title,status,created_at,profiles(display_name,username)')
      .in('status',['published','under_review'])
      .order('created_at',{ascending:false}).limit(150)
    if(trackError){setError(trackError.message);setLoading(false);return}
    const list=(rows??[]) as CatalogueTrack[]
    setTracks(list)
    if(list.length){
      const {data:screenRows,error:screenError}=await supabase.from('track_ai_screenings')
        .select('track_id,status,detected_model,updated_at').in('track_id',list.map(t=>t.id))
      if(screenError)setError('Catalogue loaded, but scan history could not be loaded: '+screenError.message)
      const map:Record<string,Screening>={}
      for(const row of (screenRows??[]) as Screening[])map[row.track_id]=row
      setScreenings(map)
    }else setScreenings({})
    setLoading(false)
  },[])
  useEffect(()=>{void load()},[load])

  const scan=async(track:CatalogueTrack)=>{
    if(!supabase)return
    setBusyId(track.id);setError('');setNotice('Running both AI-origin checks and catalogue/sample-reference matching…')
    const {data,error:invokeError}=await supabase.functions.invoke('screen-track-audio',{body:{track_id:track.id,force_rescan:true}})
    if(invokeError){setError(invokeError.message);setNotice('')}
    else if(data?.status==='error'){setError(data.message||'The scan could not complete.');setNotice('')}
    else{
      const findings=Number(data?.exact_duplicate_count||0)+Number(data?.near_duplicate_count||0)+Number(data?.sample_overlap_count||0)
      setNotice(data?.status==='flagged'||findings>0
        ? 'Integrity signals found. This release is now in the human review queue if it was previously published.'
        : 'No strong AI-origin or catalogue/reference match was found in the available checks. This is not proof of originality.')
      await load()
    }
    setBusyId('')
  }

  return <section className="integrity-audit-page">
    <header><div><span className="toolkit-kicker">CATALOGUE INTEGRITY</span><h2>Existing release audit</h2><p>Run the current checks against releases already in SONIQRA. This seeds exact-file and acoustic signatures so future uploads can be compared against the existing catalogue.</p></div><button className="outline-small" onClick={()=>void load()}><RefreshCw size={13}/> Refresh</button></header>
    <div className="integrity-audit-info"><ShieldCheck size={18}/><span>Each scan checks Orphea + the open-source fakeprint model, exact file hashes, acoustic catalogue similarity and the active licensed sample reference index. Any signal is advisory and goes to human review.</span></div>
    {notice&&<div className="creator-notice"><CheckCircle2 size={15}/>{notice}</div>}
    {error&&<div className="auth-message auth-error creator-error" role="alert">{error}</div>}
    {loading?<div className="creator-loading"><LoaderCircle className="spin" size={18}/> Loading existing releases…</div>
      :tracks.length===0?<div className="sample-reference-empty">No published or under-review releases are available to scan.</div>
      :<div className="integrity-audit-list">{tracks.map(track=><article key={track.id} className="integrity-audit-row">
        <div className="integrity-audit-copy"><strong>{track.title}</strong><span>{track.profiles?.display_name||track.profiles?.username||'Independent creator'} · {track.status.replace(/_/g,' ')}</span><small>{screenings[track.id] ? 'Last scan: '+new Date(screenings[track.id].updated_at).toLocaleString()+' · '+screenings[track.id].status : 'Not yet screened with the current integrity pipeline'}</small></div>
        <button type="button" className="sample-run-button" disabled={!!busyId} onClick={()=>void scan(track)}>{busyId===track.id?<><LoaderCircle className="spin" size={14}/> Scanning…</>:<><ScanSearch size={14}/> Run scan</>}</button>
      </article>)}</div>}
    <p className="sample-check-disclaimer">Scans are one release at a time to protect the free inference budget. Only up to 150 recent published/under-review releases are shown here. A scan can move a published release into human review when it finds a signal; it never automatically rejects a release.</p>
  </section>
}
