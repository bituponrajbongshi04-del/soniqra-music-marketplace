import { useEffect, useState } from 'react'
import { AudioLines, FileAudio, LoaderCircle, SearchCheck, ShieldAlert, Library, Upload } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { compareSpectralSignatures, createSpectralSignatureFromFile, type AudioSignature } from '../lib/audioFingerprint'

type SampleReference={id:string;title:string;rights_holder:string;duration_seconds:number;fingerprint:AudioSignature}
type Match={id:string;title:string;rightsHolder:string;score:number;trackOffset:number;referenceOffset:number}
const timeLabel=(value:number)=>Math.floor(value/60)+':'+String(Math.floor(value%60)).padStart(2,'0')
const MANUAL_MATCH_THRESHOLD=.96
const LIBRARY_MATCH_THRESHOLD=.93

export default function SampleMatchCheck(){
  const [mode,setMode]=useState<'library'|'manual'>('library')
  const [reference,setReference]=useState<File|null>(null)
  const [track,setTrack]=useState<File|null>(null)
  const [references,setReferences]=useState<SampleReference[]>([])
  const [loadingLibrary,setLoadingLibrary]=useState(false)
  const [scanning,setScanning]=useState(false)
  const [message,setMessage]=useState('')
  const [error,setError]=useState('')
  const [matches,setMatches]=useState<Match[]>([])

  useEffect(()=>{
    let alive=true
    const load=async()=>{
      if(!supabase)return
      setLoadingLibrary(true)
      const {data,error:loadError}=await supabase.from('sample_reference_library')
        .select('id,title,rights_holder,duration_seconds,fingerprint')
        .eq('active',true).order('created_at',{ascending:false}).limit(300)
      if(!alive)return
      if(loadError)setError(loadError.message)
      else setReferences((data??[]) as SampleReference[])
      setLoadingLibrary(false)
    }
    void load()
    return()=>{alive=false}
  },[])

  const run=async()=>{
    if(!track){setMessage('Choose the finished track you want to check.');return}
    if(mode==='manual'&&!reference){setMessage('Choose a reference sample or loop as well.');return}
    setScanning(true);setError('');setMessage('Decoding audio locally…');setMatches([])
    try{
      const trackResult=await createSpectralSignatureFromFile(track)
      if(mode==='manual'&&reference){
        const referenceResult=await createSpectralSignatureFromFile(reference)
        setMessage('Comparing the reference passage against your track…')
        const match=compareSpectralSignatures(referenceResult.signature,trackResult.signature)
        if(match&&match.score>=MANUAL_MATCH_THRESHOLD){
          setMatches([{id:'manual',title:reference.name,rightsHolder:'User-provided reference',score:match.score,trackOffset:match.candidateOffset,referenceOffset:match.queryOffset}])
          setMessage('A strong acoustic similarity was found. Review the match manually.')
        }else setMessage('No strong acoustic match was found between these two files.')
      }else{
        if(!references.length){setMessage('The licensed reference index is empty. Ask an administrator to add rights-cleared sample references first.');return}
        setMessage('Comparing against '+references.length+' active licensed references…')
        const found:Match[]=[]
        for(const item of references){
          const match=compareSpectralSignatures(trackResult.signature,item.fingerprint)
          if(match&&match.score>=LIBRARY_MATCH_THRESHOLD)found.push({id:item.id,title:item.title,rightsHolder:item.rights_holder,score:match.score,trackOffset:match.queryOffset,referenceOffset:match.candidateOffset})
        }
        found.sort((a,b)=>b.score-a.score)
        setMatches(found.slice(0,10))
        setMessage(found.length?'Possible reference matches found. A human moderator must verify license and context.':'No strong match found in the current curated reference index.')
      }
    }catch(e){setError(e instanceof Error?e.message:'The audio could not be analysed. Try WAV, MP3 or FLAC.')}
    finally{setScanning(false)}
  }

  return <section className="sample-check-card">
    <header><div><span className="toolkit-kicker">LOCAL AUDIO FORENSICS</span><h2>Sample reuse self-check</h2><p>Check your track against the licensed sample references SONIQRA administrators have indexed, or compare a reference file yourself. Audio stays in this browser.</p></div><AudioLines size={23}/></header>
    <div className="sample-check-modes">
      <button type="button" className={mode==='library'?'active':''} onClick={()=>{setMode('library');setMatches([]);setMessage('')}}><Library size={14}/> Licensed reference index</button>
      <button type="button" className={mode==='manual'?'active':''} onClick={()=>{setMode('manual');setMatches([]);setMessage('')}}><Upload size={14}/> Compare my own sample</button>
    </div>
    <div className="sample-file-grid">
      {mode==='manual'&&<label className="sample-file-input"><FileAudio size={19}/><strong>1. Reference sample</strong><span>{reference?.name||'Choose the sample or loop to check'}</span><input type="file" accept="audio/*,.wav,.mp3,.flac,.ogg,.m4a" onChange={event=>{setReference(event.target.files?.[0]||null);setMatches([]);setMessage('')}}/></label>}
      <label className="sample-file-input"><FileAudio size={19}/><strong>{mode==='manual'?'2. Finished track':'Finished track'}</strong><span>{track?.name||'Choose the beat or song to scan'}</span><input type="file" accept="audio/*,.wav,.mp3,.flac,.ogg,.m4a" onChange={event=>{setTrack(event.target.files?.[0]||null);setMatches([]);setMessage('')}}/></label>
    </div>
    {mode==='library'&&<p className="sample-library-count">{loadingLibrary?'Loading the licensed index…':references.length+' active sample references currently indexed.'}</p>}
    <button type="button" className="sample-run-button" disabled={scanning||loadingLibrary||!track||(mode==='manual'&&!reference)} onClick={()=>void run()}>{scanning?<><LoaderCircle className="spin" size={16}/> Analysing audio…</>:<><SearchCheck size={16}/> {mode==='library'?'Scan licensed sample index':'Compare sample and track'}</>}</button>
    {message&&<p className="sample-check-message" role="status">{message}</p>}
    {error&&<p className="sample-reference-error" role="alert">{error}</p>}
    {matches.length>0&&<div className="sample-match-results">{matches.map(match=><div className="sample-result possible" key={match.id}>
      <ShieldAlert size={20}/><div><strong>{match.title}</strong><span>{match.rightsHolder} · similarity {(match.score*100).toFixed(1)}%</span><small>Track position {timeLabel(match.trackOffset)} · reference position {timeLabel(match.referenceOffset)}</small><small>Possible overlap only. Verify sample license, source and context before any moderation decision.</small></div>
    </div>)}</div>}
    <p className="sample-check-disclaimer">Limits: the reference index is curated by SONIQRA administrators and is not a global copyright database. A missing match does not mean a sample is cleared. Pitch-shifted, time-stretched, heavily processed or layered samples may be missed. Similarity is not proof of infringement; keep the original license and purchase receipt.</p>
  </section>
}
