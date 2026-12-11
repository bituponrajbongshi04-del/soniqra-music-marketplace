export type AudioSignature = number[][]
export type SignatureMatch = { score:number; queryOffset:number; candidateOffset:number }

function fftInPlace(real:Float64Array,imag:Float64Array){
  const n=real.length
  for(let i=1,j=0;i<n;i++){
    let bit=n>>1
    for(; (j&bit)!==0; bit>>=1)j^=bit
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

export function createSpectralSignature(samples:Float32Array):AudioSignature{
  const size=8192,hop=8192,bands=16
  if(samples.length<Math.floor(2.56*16000))throw new Error('Audio needs at least 2.56 seconds for sample matching.')
  const edges=Array.from({length:bands+1},(_,i)=>Math.floor(40*Math.pow(4096/40,i/bands)))
  const window=Float64Array.from({length:size},(_,i)=>0.5-0.5*Math.cos(2*Math.PI*i/size))
  const real=new Float64Array(size),imag=new Float64Array(size)
  const frames=Math.floor(samples.length/hop)+1
  const reflect=(index:number)=>index<0?Math.min(samples.length-1,-index):index>=samples.length?Math.max(0,2*samples.length-2-index):index
  const signature:AudioSignature=[]
  for(let frame=0;frame<frames;frame++){
    const start=frame*hop-size/2
    for(let i=0;i<size;i++){real[i]=samples[reflect(start+i)]*window[i];imag[i]=0}
    fftInPlace(real,imag)
    const vector=new Float32Array(bands)
    for(let band=0;band<bands;band++){
      const low=edges[band],high=Math.max(low+1,edges[band+1])
      let energy=0
      for(let bin=low;bin<high;bin++)energy+=real[bin]*real[bin]+imag[bin]*imag[bin]
      vector[band]=Math.log1p(Math.sqrt(energy/Math.max(1,high-low)))
    }
    let mean=0
    for(const value of vector)mean+=value
    mean/=bands
    let norm=0
    for(let i=0;i<bands;i++){vector[i]-=mean;norm+=vector[i]*vector[i]}
    norm=Math.sqrt(norm)||1
    signature.push(Array.from(vector,value=>value/norm))
  }
  return signature
}

export async function createSpectralSignatureFromFile(file:File):Promise<{signature:AudioSignature;duration:number}>{
  if(file.size>180*1024*1024)throw new Error('Choose an audio file under 180 MB.')
  const Context=window.AudioContext||(window as typeof window&{webkitAudioContext?:typeof AudioContext}).webkitAudioContext
  if(!Context)throw new Error('Web Audio is not supported in this browser.')
  const context=new Context()
  try{
    const decoded=await context.decodeAudioData(await file.arrayBuffer())
    const duration=Math.min(30,decoded.duration)
    const targetLength=Math.floor(duration*16000)
    const Offline=window.OfflineAudioContext||(window as typeof window&{webkitOfflineAudioContext?:typeof OfflineAudioContext}).webkitOfflineAudioContext
    if(!Offline)throw new Error('Offline audio processing is not supported in this browser.')
    const offline=new Offline(1,targetLength,16000)
    const source=offline.createBufferSource()
    source.buffer=decoded
    source.connect(offline.destination)
    source.start(0,0,duration)
    const rendered=await offline.startRendering()
    const samples=rendered.getChannelData(0).slice(0,targetLength)
    return {signature:createSpectralSignature(samples),duration}
  }finally{await context.close().catch(()=>undefined)}
}

export function compareSpectralSignatures(query:AudioSignature,candidate:unknown):SignatureMatch|null{
  if(!Array.isArray(candidate)||query.length<5||candidate.length<5)return null
  const frames=(candidate as unknown[]).filter((row):row is number[]=>Array.isArray(row)&&row.length===16&&row.every(value=>typeof value==='number'&&Number.isFinite(value)))
  if(frames.length<5)return null
  const windowFrames=5
  let best=0,queryOffset=0,candidateOffset=0
  for(let q=0;q+windowFrames<=query.length;q+=4){
    for(let c=0;c+windowFrames<=frames.length;c+=2){
      let total=0
      for(let frame=0;frame<windowFrames;frame++){
        let dot=0
        const a=query[q+frame],b=frames[c+frame]
        for(let band=0;band<16;band++)dot+=a[band]*b[band]
        total+=dot
      }
      const score=total/windowFrames
      if(score>best){best=score;queryOffset=q*0.512;candidateOffset=c*0.512}
    }
  }
  return {score:best,queryOffset,candidateOffset}
}
