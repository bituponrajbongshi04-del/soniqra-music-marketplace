import { useEffect, useState, type FormEvent } from 'react'
import { CheckCircle2, Copy, ExternalLink, LoaderCircle, QrCode, UploadCloud, X } from 'lucide-react'
import { supabase } from '../lib/supabase'

type PaymentSettings = { enabled: boolean; upi_id: string | null; payee_name: string | null; qr_image_url: string | null; instructions: string }
type Props = { userId: string; licenseId: string; trackTitle: string; licenseTier: string; amount: number; onClose: () => void; onSubmitted: () => void }

function makeObjectId() {
  try { if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID() } catch { /* fallback below */ }
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 14)
}

export default function ManualCheckout({ userId, licenseId, trackTitle, licenseTier, amount, onClose, onSubmitted }: Props) {
  const [settings, setSettings] = useState<PaymentSettings | null>(null)
  const [purchaseId, setPurchaseId] = useState('')
  const [utr, setUtr] = useState('')
  const [proof, setProof] = useState<File | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let alive = true
    const load = async () => {
      if (!supabase) { setError('Payment service is unavailable.'); setLoading(false); return }
      const { data, error: settingsError } = await supabase.rpc('get_manual_payment_settings')
      if (!alive) return
      if (settingsError) setError(settingsError.message)
      else setSettings(data as PaymentSettings)
      setLoading(false)
    }
    void load()
    return () => { alive = false }
  }, [])

  const startPayment = async () => {
    if (!supabase || busy) return
    setBusy(true); setError('')
    const { data, error: createError } = await supabase.rpc('create_manual_purchase', { p_license_id: licenseId })
    if (createError || !data) setError(createError?.message || 'Could not create your pending order.')
    else setPurchaseId(String(data))
    setBusy(false)
  }

  const submitProof = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase || !purchaseId || busy) return
    if (!/^[A-Za-z0-9-]{6,40}$/.test(utr.trim())) { setError('Enter the UPI transaction reference (6–40 letters or numbers).'); return }
    if (!proof || !['image/jpeg', 'image/png', 'image/webp'].includes(proof.type) || proof.size > 5 * 1024 * 1024) {
      setError('Choose a JPG, PNG or WEBP payment screenshot up to 5 MB.'); return
    }
    setBusy(true); setError(''); setNotice('Uploading payment proof…')
    const safeName = proof.name.replace(/[^a-zA-Z0-9._-]/g, '_')
    const path = userId + '/' + makeObjectId() + '-' + safeName
    try {
      const { error: uploadError } = await supabase.storage.from('payment-proofs').upload(path, proof, { contentType: proof.type, upsert: false })
      if (uploadError) throw uploadError
      const { error: submitError } = await supabase.rpc('submit_manual_payment_proof', {
        p_purchase_id: purchaseId, p_utr_reference: utr.trim(), p_screenshot_path: path,
      })
      if (submitError) {
        await supabase.storage.from('payment-proofs').remove([path])
        throw submitError
      }
      setNotice('Payment proof submitted. Your order will remain pending until an administrator verifies the payment.')
      onSubmitted()
    } catch (cause) {
      setNotice('')
      setError(cause instanceof Error ? cause.message : 'Payment proof could not be submitted.')
    } finally { setBusy(false) }
  }

  const upiLink = settings?.upi_id
    ? 'upi://pay?pa=' + encodeURIComponent(settings.upi_id) + '&pn=' + encodeURIComponent(settings.payee_name || 'SONIQRA') + '&am=' + encodeURIComponent(amount.toFixed(2)) + '&cu=INR&tn=' + encodeURIComponent('SONIQRA ' + trackTitle)
    : ''

  return <div className="manual-payment-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="manual-payment-modal" role="dialog" aria-modal="true" aria-labelledby="manual-payment-title">
      <header className="manual-payment-head"><div><span className="eyebrow">SONIQRA SECURE CHECKOUT</span><h2 id="manual-payment-title">Manual UPI payment</h2></div><button type="button" className="outline-small" onClick={onClose} aria-label="Close payment"><X size={17}/></button></header>
      <div className="manual-payment-order"><strong>{trackTitle}</strong><span>{licenseTier} licence</span><b>₹{amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b></div>
      {loading ? <div className="manual-payment-loading"><LoaderCircle className="spin"/> Loading payment settings…</div> : !settings?.enabled ? <div className="manual-payment-error">Manual payments are not configured yet. Please contact SONIQRA support.</div> : !purchaseId ? <div className="manual-payment-start"><p>Pay the exact amount using the SONIQRA UPI QR. Your download will unlock only after the payment is manually verified.</p>{settings.qr_image_url && <img className="manual-payment-qr" src={settings.qr_image_url} alt="SONIQRA UPI payment QR code"/>}<div className="manual-payment-payee"><span>Pay to</span><strong>{settings.payee_name}</strong><code>{settings.upi_id}</code><button type="button" className="outline-small" onClick={() => { if (settings.upi_id) void navigator.clipboard?.writeText(settings.upi_id) }}><Copy size={13}/> Copy UPI ID</button></div><p className="manual-payment-instructions">{settings.instructions}</p><button className="primary-btn" disabled={busy} onClick={() => void startPayment()}>{busy ? <LoaderCircle className="spin"/> : <QrCode size={16}/>} Continue to payment</button></div> : <form className="manual-payment-proof-form" onSubmit={submitProof}>
        <div className="manual-payment-payment-actions"><a className="primary-btn" href={upiLink}><ExternalLink size={15}/> Open UPI app</a><span>Pay ₹{amount.toLocaleString('en-IN')} to {settings.payee_name}</span></div>
        {settings.qr_image_url && <img className="manual-payment-qr" src={settings.qr_image_url} alt="SONIQRA UPI payment QR code"/>}
        <label>UPI transaction ID / UTR<input value={utr} onChange={event => setUtr(event.target.value.replace(/[^A-Za-z0-9-]/g, '').slice(0,40))} placeholder="Enter the transaction reference" required minLength={6}/></label>
        <label className="manual-payment-file">Payment screenshot<input type="file" accept="image/jpeg,image/png,image/webp" onChange={event => setProof(event.target.files?.[0] || null)} required/><small>{proof ? proof.name : 'JPG, PNG or WEBP · maximum 5 MB'}</small></label>
        <p className="manual-payment-warning">Do not submit until your UPI app shows the payment as successful. A screenshot alone is not proof of settlement.</p>
        <button className="primary-btn" disabled={busy || !proof || utr.trim().length < 6}>{busy ? <><LoaderCircle className="spin"/> Submitting…</> : <><UploadCloud size={16}/> Submit payment proof</>}</button>
      </form>}
      {error && <div className="manual-payment-error" role="alert">{error}</div>}
      {notice && <div className="manual-payment-success"><CheckCircle2 size={16}/>{notice}</div>}
    </section>
  </div>
}
