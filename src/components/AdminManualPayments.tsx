import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, LoaderCircle, QrCode, RefreshCw, Save, XCircle } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Settings={enabled:boolean;upi_id:string|null;payee_name:string|null;qr_image_url:string|null;instructions:string}
type Proof={id:string;purchase_id:string;buyer_id:string;utr_reference:string;screenshot_path:string;status:string;created_at:string;purchases:{amount_cents:number;track_licenses:{tier?:string;license_name?:string|null;tracks:{title?:string}|null}|null}|null}
const empty:Settings={enabled:false,upi_id:'',payee_name:'',qr_image_url:'',instructions:'Scan the QR, pay the exact amount, and submit your UPI reference number and payment screenshot.'}
function objectId(){try{if(typeof crypto!=='undefined'&&'randomUUID'in crypto)return crypto.randomUUID()}catch{}return Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,12)}

export default function AdminManualPayments({adminId}:{adminId:string}){
 const [settings,setSettings]=useState<Settings>(empty)
 const [proofs,setProofs]=useState<Proof[]>([])
 const [screenshots,setScreenshots]=useState<Record<string,string>>({})
 const [qrFile,setQrFile]=useState<File|null>(null)
 const [loading,setLoading]=useState(true)
 const [busy,setBusy]=useState(false)
 const [busyProof,setBusyProof]=useState('')
 const [error,setError]=useState('')
 const [notice,setNotice]=useState('')
 const load=useCallback(async()=>{
  const client=supabase
  if(!client){setLoading(false);return}
  setLoading(true);setError('')
  const [settingResult,proofResult]=await Promise.all([
   client.rpc('get_manual_payment_settings'),
   client.from('manual_payment_proofs').select('id,purchase_id,buyer_id,utr_reference,screenshot_path,status,created_at,purchases(amount_cents,track_licenses(tier,license_name,tracks(title)))').eq('status','pending').order('created_at',{ascending:true}).limit(100)
  ])
  if(settingResult.error)setError(settingResult.error.message)
  else if(settingResult.data)setSettings({...empty,...settingResult.data} as Settings)
  if(proofResult.error)setError(current=>current?current+' · '+proofResult.error.message:proofResult.error.message)
  const rows=(proofResult.data||[]) as unknown as Proof[]
  setProofs(rows)
  const signed=await Promise.all(rows.map(async row=>{
   const {data}=await client.storage.from('payment-proofs').createSignedUrl(row.screenshot_path,600)
   return [row.id,data?.signedUrl||''] as const
  }))
  setScreenshots(Object.fromEntries(signed))
  setLoading(false)
 },[])
 useEffect(()=>{void load()},[load])
 const save=async()=>{
  if(!supabase||busy)return
  setBusy(true);setError('');setNotice('')
  try{
   let qrUrl=settings.qr_image_url||''
   if(qrFile){
    const path=adminId+'/'+objectId()+'-'+qrFile.name.replace(/[^a-zA-Z0-9._-]/g,'_')
    const {error:uploadError}=await supabase.storage.from('payment-qr').upload(path,qrFile,{contentType:qrFile.type,upsert:false})
    if(uploadError)throw uploadError
    qrUrl=supabase.storage.from('payment-qr').getPublicUrl(path).data.publicUrl
   }
   const {data,error:saveError}=await supabase.rpc('admin_set_manual_payment_settings',{
    p_enabled:settings.enabled,p_upi_id:settings.upi_id||null,p_payee_name:settings.payee_name||null,
    p_qr_image_url:qrUrl||null,p_instructions:settings.instructions||null
   })
   if(saveError)throw saveError
   setSettings({...empty,...data} as Settings);setQrFile(null);setNotice('Manual payment settings saved.')
  }catch(cause){setError(cause instanceof Error?cause.message:'Payment settings could not be saved.')}
  finally{setBusy(false)}
 }
 const review=async(row:Proof,approve:boolean)=>{
  if(!supabase||busyProof)return
  const note=approve?null:window.prompt('Why is this payment being rejected?','')
  if(!approve&&note===null)return
  if(!approve&&(!note||note.trim().length<5)){setError('Add a short rejection reason.');return}
  if(!window.confirm((approve?'Approve payment for ':'Reject payment for ')+(row.purchases?.track_licenses?.tracks?.title||'this sound')+'?'))return
  setBusyProof(row.id);setError('');setNotice('')
  const {error:reviewError}=await supabase.rpc('admin_review_manual_payment',{p_proof_id:row.id,p_approve:approve,p_review_note:note})
  if(reviewError)setError(reviewError.message)
  else{setNotice(approve?'Payment verified. Purchase is now paid and eligible for download.':'Payment proof rejected.');await load()}
  setBusyProof('')
 }
 return <section className="admin-manual-payments">
  <div className="adminops-section-title"><div><div className="eyebrow muted-eyebrow">MANUAL UPI CHECKOUT</div><h2>Payment settings & verification</h2></div><button className="outline-small" onClick={()=>void load()} disabled={loading}><RefreshCw size={13}/> Refresh</button></div>
  {notice&&<div className="adminops-success">{notice}</div>}{error&&<div className="adminops-error">{error}</div>}
  <div className="manual-admin-settings">
   <div className="manual-admin-form">
    <label>UPI ID<input value={settings.upi_id||''} onChange={e=>setSettings(s=>({...s,upi_id:e.target.value.trim()}))} placeholder="yourname@upi"/></label>
    <label>Payee / account name<input value={settings.payee_name||''} onChange={e=>setSettings(s=>({...s,payee_name:e.target.value}))} placeholder="Name shown in UPI app"/></label>
    <label>Payment instructions<textarea rows={3} maxLength={500} value={settings.instructions||''} onChange={e=>setSettings(s=>({...s,instructions:e.target.value}))}/></label>
    <label>Upload your UPI QR<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>setQrFile(e.target.files?.[0]||null)}/><small>{qrFile?qrFile.name:'PNG, JPG or WEBP · maximum 5 MB'}</small></label>
    <label className="manual-admin-toggle"><input type="checkbox" checked={settings.enabled} onChange={e=>setSettings(s=>({...s,enabled:e.target.checked}))}/> Enable manual UPI checkout</label>
    <button className="primary-btn" onClick={()=>void save()} disabled={busy}>{busy?<LoaderCircle className="spin"/>:<Save size={15}/>} Save payment settings</button>
   </div>
   <div className="manual-admin-preview"><div className="eyebrow">CUSTOMER PAYMENT PREVIEW</div>{settings.qr_image_url&&!qrFile?<img src={settings.qr_image_url} alt="Current payment QR"/>:qrFile?<span className="manual-admin-qr-placeholder"><QrCode size={38}/>{qrFile.name}</span>:<span className="manual-admin-qr-placeholder"><QrCode size={38}/>Add your QR image</span>}<strong>{settings.payee_name||'Payee name'}</strong><code>{settings.upi_id||'yourname@upi'}</code><span className={settings.enabled?'my-purchase-status is-paid':'my-purchase-status is-pending'}>{settings.enabled?'Checkout enabled':'Checkout disabled'}</span></div>
  </div>
  <div className="adminops-section-title manual-admin-queue-title"><div><div className="eyebrow muted-eyebrow">BUYER PAYMENT PROOFS</div><h3>Awaiting verification · {proofs.length}</h3></div></div>
  {loading?<div className="manual-payment-loading"><LoaderCircle className="spin"/> Loading payment queue…</div>:proofs.length?proofs.map(row=><article className="manual-admin-proof" key={row.id}>
   <div className="manual-admin-proof-main"><strong>{row.purchases?.track_licenses?.tracks?.title||'SONIQRA sound'}</strong><span>{row.purchases?.track_licenses?.license_name||row.purchases?.track_licenses?.tier||'Licence'} · ₹{((row.purchases?.amount_cents||0)/100).toLocaleString('en-IN')}</span><code>UTR: {row.utr_reference}</code><small>Buyer: {row.buyer_id.slice(0,8)}… · {new Date(row.created_at).toLocaleString()}</small>{screenshots[row.id]&&<a href={screenshots[row.id]} target="_blank" rel="noreferrer">Open payment screenshot</a>}</div>
   <div className="manual-admin-proof-actions"><button className="review-accept" disabled={busyProof===row.id} onClick={()=>void review(row,true)}>{busyProof===row.id?<LoaderCircle className="spin" size={13}/>:<CheckCircle2 size={13}/>} Verify</button><button className="review-decline" disabled={busyProof===row.id} onClick={()=>void review(row,false)}><XCircle size={13}/> Reject</button></div>
  </article>):<p className="adminops-empty">No pending manual payments. New buyer proofs will appear here.</p>}
  <p className="adminops-note">Always verify the actual credit in your bank or UPI app before approving. Never approve based on a screenshot alone.</p>
 </section>
}
