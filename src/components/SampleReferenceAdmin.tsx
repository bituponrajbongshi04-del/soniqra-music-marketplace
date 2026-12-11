import { useEffect, useState } from 'react'
import { AudioLines, LoaderCircle, Plus, ShieldCheck, ToggleLeft, ToggleRight } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { createSpectralSignatureFromFile } from '../lib/audioFingerprint'

type SampleReference = { id:string; title:string; rights_holder:string; source_note:string|null; duration_seconds:number; active:boolean; created_at:string }

export default function SampleReferenceAdmin({userId}:{userId:string}){
  const [references,setReferences]=useState<SampleReference[]>([])
  const [title,setTitle]=useState('')
  const [rightsHolder,setRightsHolder]=useState('')
  const [sourceNote,setSourceNote]=useState('')
  const [file,setFile]=useState<File|null>(null)
  const [attested,setAttested]=useState(false)
  const [busy,setBusy]=useState(false)
  const [loading,setLoading]=useState(true)
  const [busyId,setBusyId]=useState('')
  const [message,setMessage]=useState('')
  const [error,setError]=useState('')

  const load=async()=>{
    if(!supabase){setLoading(false);return}
    const {data,error:loadError}=await supabase.from('sample_reference_library')
      .select('id,title,rights_holder,source_note,duration_seconds,active,created_at')
      .order('created_at',{ascending:false})
    if(loadError){setError(loadError.message);setLoading(false);return}
    setReferences((data??[]) as SampleReference[])
    setLoading(false)
  }
  useEffect(()=>{void load()},[])

  const addReference=async()=>{
    if(!supabase||!userId||!file||!title.trim()||!rightsHolder.trim()||!attested)return
    setBusy(true);setError('');setMessage('Creating a local spectral fingerprint…')
    try{
      const {signature,duration}=await createSpectralSignatureFromFile(file)
      setMessage('Saving the reference fingerprint. The audio file itself is not uploaded…')
      const {data,error:saveError}=await supabase.from('sample_reference_library').insert({
        title:title.trim(),rights_holder:rightsHolder.trim(),source_note:sourceNote.trim()||null,
        fingerprint:signature,duration_seconds:duration,active:true,created_by:userId,
      }).select('id,title,rights_holder,source_note,duration_seconds,active,created_at').single()
      if(saveError)throw saveError
      setReferences(current=>[data as SampleReference,...current])
      setTitle('');setRightsHolder('');setSourceNote('');setFile(null);setAttested(false)
      const input=document.getElementById('sample-reference-file') as HTMLInputElement|null
      if(input)input.value=''
      setMessage('Reference added. It can now be checked during creator self-checks and release moderation.')
    }catch(e){setError(e instanceof Error?e.message:'Could not create the sample reference.')}
    finally{setBusy(false)}
  }

  const toggle=async(reference:SampleReference)=>{
    if(!supabase)return
    setBusyId(reference.id);setError('');setMessage('')
    const {error:updateError}=await supabase.from('sample_reference_library')
      .update({active:!reference.active}).eq('id',reference.id)
    if(updateError)setError(updateError.message)
    else{
      setReferences(current=>current.map(item=>item.id===reference.id?{...item,active:!item.active}:item))
      setMessage(reference.active?'Reference deactivated. New releases will no longer be compared against it.':'Reference reactivated for new release checks.')
    }
    setBusyId('')
  }

  return <section className="sample-reference-admin">
    <header><div><span className="toolkit-kicker">RIGHTS-HOLDER INDEX</span><h2>Sample reference library</h2><p>Build a curated list of samples you have permission to index. SONIQRA stores a spectral fingerprint only, never the original audio file.</p></div><AudioLines size={24}/></header>
    <div className="sample-reference-policy"><ShieldCheck size={18}/><span>Only add material you own or have written permission to fingerprint for moderation. A match is a review lead, not a copyright verdict.</span></div>
    <div className="sample-reference-form">
      <div className="sample-reference-field"><label>Reference title</label><input value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. Licensed vocal chop pack — phrase 04" maxLength={140}/></div>
      <div className="sample-reference-field"><label>Rights holder / licensor</label><input value={rightsHolder} onChange={e=>setRightsHolder(e.target.value)} placeholder="Name of rights holder or sample provider" maxLength={140}/></div>
      <div className="sample-reference-field full"><label>Source / license note (optional)</label><input value={sourceNote} onChange={e=>setSourceNote(e.target.value)} placeholder="Source URL, pack name, license reference, permission record…"/></div>
      <label className="sample-reference-upload"><AudioLines size={18}/><strong>{file?.name||'Choose the reference audio (WAV / MP3 / FLAC)'}</strong><span>2.56 seconds minimum · first 30 seconds fingerprinted · audio stays in this browser</span><input id="sample-reference-file" type="file" accept="audio/*,.wav,.mp3,.flac,.ogg,.m4a" onChange={e=>setFile(e.target.files?.[0]||null)}/></label>
      <label className="sample-reference-attest"><input type="checkbox" checked={attested} onChange={e=>setAttested(e.target.checked)}/><span>I confirm I own this sample or have permission to create and use its fingerprint for SONIQRA moderation.</span></label>
      <button type="button" className="sample-run-button" disabled={busy||!file||!title.trim()||!rightsHolder.trim()||!attested} onClick={()=>void addReference()}>{busy?<><LoaderCircle size={15} className="spin"/> Processing…</>:<><Plus size={15}/> Add licensed reference</>}</button>
    </div>
    {message&&<p className="sample-check-message" role="status">{message}</p>}
    {error&&<p className="sample-reference-error" role="alert">{error}</p>}
    <div className="sample-reference-list-head"><strong>Indexed references</strong><span>{references.filter(r=>r.active).length} active · {references.length} total</span></div>
    {loading?<div className="sample-reference-empty">Loading reference library…</div>:references.length===0?<div className="sample-reference-empty">No references have been added yet. Add samples with documented rights before expecting automatic sample-match results.</div>:<div className="sample-reference-list">
      {references.map(reference=><article className="sample-reference-row" key={reference.id}>
        <div><strong>{reference.title}</strong><span>{reference.rights_holder} · {Number(reference.duration_seconds).toFixed(1)}s indexed</span>{reference.source_note&&<small>{reference.source_note}</small>}</div>
        <button type="button" disabled={busyId===reference.id} onClick={()=>void toggle(reference)} aria-label={reference.active?'Deactivate reference':'Activate reference'}>{reference.active?<><ToggleRight size={19}/> Active</>:<><ToggleLeft size={19}/> Inactive</>}</button>
      </article>)}
    </div>}
  </section>
}
