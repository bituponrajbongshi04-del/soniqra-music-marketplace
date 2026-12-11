import { useState } from 'react'
import { AudioLines, FileAudio, LoaderCircle, SearchCheck, ShieldAlert } from 'lucide-react'

type AudioFeature = Float32Array
type MatchResult = { score:number; offset:number; referenceSeconds:number; trackSeconds:number }

async function decodeMono16k(file: File): Promise<{ samples:Float32Array; duration:number }> {
  const Context = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Context) throw new Error('Web Audio is not supported in this browser.')
  const context = new Context()
  try {
    const buffer = await context.decodeAudioData(await file.arrayBuffer())
    const mono = new Float32Array(buffer.length)
    const channels = Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i))
    for(let i=0;i<buffer.length;i++){
      let value=0
      for(const channel of channels)value+=channel[i]||0
      mono[i]=value/channels.length
    }
    const targetRate=16000
    if(buffer.sampleRate===targetRate)return {samples:mono,duration:buffer.duration}
    const length=Math.floor(mono.length*targetRate/buffer.sampleRate)
    const output=new Float32Array(length)
    const ratio=buffer.sampleRate/targetRate
    for(let i=0;i<length;i++){
      const position=i*ratio,base=Math.floor(position),fraction=position-base
      const a=mono[Math.min(base,mono.length-1)]||0
      const b=mono[Math.min(base+1,mono.length-1)]||0
      output[i]=a+(b-a)*fraction
    }
    return {samples:output,duration:buffer.duration}
  } finally { await context.close().catch(()=>undefined) }
}

function fft(real:Float64Array,imag:Float64Array){
  const n=real.length
  for(let i=1,j=0;i<n;i++){
    let bit=n>>1
    for(;j&bit;bit>>=1)j^=bit
    j^=bit
    if(i<j){[real[i],real[j]]=[real[j],real[i]];[imag[i],imag[j]]=[imag[j],imag[i]]}
  }
  for(let size=2;size<=n;size<<=1){
    const angle=-2*Math.PI/size,wr0=Math.cos(angle),wi0=Math.sin(angle)
    for(let start=0;start<n;start+=size){
      let wr=1,wi=0
      for(let j=0;j<size/2;j++){
        const even=start+j,odd=even+size/2
        const tr=wr*real[odd]-wi*imag[odd],ti=wr*imag[odd]+wi*real[odd]
        real[odd]=real[even]-tr;imag[odd]=imag[even]-ti
        real[even]+=tr;imag[even]+=ti
        const nextWr=wr*wr0-wi*wi0;wi=wr*wi0+wi*wr0;wr=nextWr
      }
    }
  }
}

function makeFingerprint(samples:Float32Array):AudioFeature[]{
  const size=2048,hop=4096,bands=24
  if(samples.length<size)throw new Error('The audio is too short to analyse.')
  const features:AudioFeature[]=[]
  const window=Float64Array.from({length:size},(_,i)=>0.5-0.5*Math.cos(2*Math.PI*i/(size-1)))
  const bandEdges=Array.from({length:bands+1},(_,i)=>Math.max(2,Math.floor(2*Math.pow((size/2)/2,i/bands))))
  for(let start=0;start+size<=samples.length;start+=hop){
    const real=new Float64Array(size),imag=new Float64Array(size)
    for(let i=0;i<size;i++)real[i]=(samples[start+i]||0)*window[i]
    fft(real,imag)
    const vector=new Float32Array(bands)
    for(let band=0;band<bands;band++){
      const low=bandEdges[band],high=Math.max(low+1,bandEdges[band+1])
      let energy=0,count=0
      for(let bin=low;bin<high;bin++){energy+=real[bin]*real[bin]+imag[bin]*imag[bin];count++}
      vector[band]=Math.log1p(Math.sqrt(energy/Math.max(1,count)))
    }
    let mean=0
    for(const v of vector)mean+=v
    mean/=bands
    let norm=0
    for(let i=0;i<bands;i++){vector[i]-=mean;norm+=vector[i]*vector[i]}
    norm=Math.sqrt(norm)||1
    for(let i=0;i<bands;i++)vector[i]/=norm
    features.push(vector)
  }
  return features
}

function compareReference(reference:AudioFeature[],track:AudioFeature[],trackSeconds:number,referenceSeconds:number):MatchResult{
  const maxFrames=Math.min(reference.length,96)
  const stride=Math.max(1,Math.floor(reference.length/maxFrames))
  const query=reference.filter((_,i)=>i%stride===0).slice(0,maxFrames)
  if(query.length<6)throw new Error('Choose a reference sample that is at least about 1.5 seconds long.')
  if(track.length<query.length)throw new Error('The track is shorter than the reference sample.')
  let best=-1,bestOffset=0
  for(let offset=0;offset<=track.length-query.length;offset++){
    let score=0
    for(let i=0;i<query.length;i++){
      const a=query[i],b=track[offset+i]
      let dot=0
      for(let band=0;band<a.length;band++)dot+=a[band]*b[band]
      score+=dot
    }
    score/=query.length
    if(score>best){best=score;bestOffset=offset}
  }
  return {score:Math.max(0,Math.min(1,best)),offset:bestOffset*4096/16000,referenceSeconds,trackSeconds}
}

const timeLabel=(value:number)=>Math.floor(value/60)+':'+String(Math.floor(value%60)).padStart(2,'0')

export default function SampleMatchCheck(){
  const [reference,setReference]=useState<File|null>(null)
  const [track,setTrack]=useState<File|null>(null)
  const [scanning,setScanning]=useState(false)
  const [message,setMessage]=useState('')
  const [result,setResult]=useState<MatchResult|null>(null)
  const run=async()=>{
    if(!reference||!track){setMessage('Choose both a reference sample and the track you want to check.');return}
    if(reference.size>80*1024*1024||track.size>180*1024*1024){setMessage('For this browser-based check, keep the reference under 80 MB and the track under 180 MB.');return}
    setScanning(true);setMessage('Decoding audio locally…');setResult(null)
    try{
      const refAudio=await decodeMono16k(reference)
      const trackAudio=await decodeMono16k(track)
      if(refAudio.duration<1.5)throw new Error('The reference sample should be at least 1.5 seconds long.')
      setMessage('Building audio fingerprints…')
      await new Promise(resolve=>window.setTimeout(resolve,30))
      const refFingerprint=makeFingerprint(refAudio.samples)
      const trackFingerprint=makeFingerprint(trackAudio.samples)
      setMessage('Comparing the reference across the track…')
      await new Promise(resolve=>window.setTimeout(resolve,30))
      setResult(compareReference(refFingerprint,trackFingerprint,trackAudio.duration,refAudio.duration))
      setMessage('Analysis complete. Review the result below.')
    }catch(error){setMessage(error instanceof Error?error.message:'The audio could not be analysed. Try WAV or MP3 files.')}
    finally{setScanning(false)}
  }
  return <section className="sample-check-card">
    <header><div><span className="toolkit-kicker">LOCAL AUDIO FORENSICS</span><h2>Sample reuse self-check</h2><p>Compare a sample or loop you used against your finished track. Audio stays in this browser and is not uploaded.</p></div><AudioLines size={23}/></header>
    <div className="sample-file-grid">
      <label className="sample-file-input"><FileAudio size={19}/><strong>1. Reference sample</strong><span>{reference?.name||'Choose the loop, sample or stem you want to check'}</span><input type="file" accept="audio/*,.wav,.mp3,.flac,.ogg,.m4a" onChange={event=>{setReference(event.target.files?.[0]||null);setResult(null);setMessage('')}}/></label>
      <label className="sample-file-input"><FileAudio size={19}/><strong>2. Finished track</strong><span>{track?.name||'Choose the beat or song to scan'}</span><input type="file" accept="audio/*,.wav,.mp3,.flac,.ogg,.m4a" onChange={event=>{setTrack(event.target.files?.[0]||null);setResult(null);setMessage('')}}/></label>
    </div>
    <button type="button" className="sample-run-button" disabled={scanning||!reference||!track} onClick={()=>void run()}>{scanning?<><LoaderCircle className="spin" size={16}/> Analysing audio…</>:<><SearchCheck size={16}/> Compare sample and track</>}</button>
    {message&&<p className="sample-check-message" role="status">{message}</p>}
    {result&&<div className={'sample-result '+(result.score>=.78?'possible':'low')}>
      {result.score>=.78?<ShieldAlert size={20}/>:<SearchCheck size={20}/>}
      <div><strong>{result.score>=.78?'Possible sample overlap':'No strong overlap found'}</strong><span>Best match at {timeLabel(result.offset)} · similarity indicator {(result.score*100).toFixed(0)}%</span><small>Experimental acoustic comparison. Similarity is not proof of copying, ownership or infringement.</small></div>
    </div>}
    <p className="sample-check-disclaimer">Limits: this checks only the reference file you provide. Pitch-shifted, time-stretched, heavily processed or layered samples may be missed. It does not search the internet or a global copyrighted-music database. Keep your sample license and purchase receipt.</p>
  </section>
}
