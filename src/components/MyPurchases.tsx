import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, Clock3, Download, LoaderCircle, RefreshCw, XCircle } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Purchase = {
  id: string; amount_cents: number; currency: string; payment_status: string; created_at: string; provider_reference: string | null;
  track_licenses: { tier?: string; license_name?: string | null; tracks: { title?: string } | null } | null
}
export default function MyPurchases({ userId }: { userId: string }) {
  const [rows, setRows] = useState<Purchase[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    if (!supabase || !userId) { setLoading(false); return }
    setLoading(true); setError('')
    const { data, error: queryError } = await supabase.from('purchases')
      .select('id,amount_cents,currency,payment_status,created_at,provider_reference,track_licenses(tier,license_name,tracks(title))')
      .eq('buyer_id', userId).order('created_at', { ascending: false }).limit(50)
    if (queryError) setError(queryError.message)
    else setRows((data || []) as unknown as Purchase[])
    setLoading(false)
  }, [userId])
  useEffect(() => { void load() }, [load])
  const download = async (id: string) => {
    if (!supabase || busyId) return
    const tab = window.open('about:blank', '_blank')
    setBusyId(id); setError('')
    try {
      const { data, error: downloadError } = await supabase.functions.invoke('download-paid-license', { body: { purchase_id: id } })
      if (downloadError || !data?.signed_url) throw downloadError || new Error(data?.error || 'Download is unavailable.')
      if (tab) tab.location.href = data.signed_url
      else window.location.href = data.signed_url
    } catch (cause) {
      tab?.close()
      setError(cause instanceof Error ? cause.message : 'Download could not be prepared.')
    } finally { setBusyId('') }
  }
  return <section className="my-purchases-panel">
    <div className="my-purchases-heading"><div><span className="eyebrow">YOUR ORDER HISTORY</span><h2>My purchases</h2></div><button className="outline-small" onClick={() => void load()} disabled={loading}><RefreshCw size={13}/> Refresh</button></div>
    {error && <div className="manual-payment-error">{error}</div>}
    {loading ? <div className="manual-payment-loading"><LoaderCircle className="spin"/> Loading purchases…</div> : rows.length ? rows.map(item => {
      const title = item.track_licenses?.tracks?.title || 'SONIQRA sound'
      const tier = item.track_licenses?.license_name || item.track_licenses?.tier || 'Licence'
      const paid = item.payment_status === 'paid'
      const failed = item.payment_status === 'failed' || item.payment_status === 'refunded'
      return <article className="my-purchase-row" key={item.id}>
        <div><strong>{title}</strong><span>{tier} · {new Date(item.created_at).toLocaleDateString()}</span></div>
        <b>₹{(item.amount_cents / 100).toLocaleString('en-IN')}</b>
        <span className={'my-purchase-status '+(paid?'is-paid':failed?'is-failed':'is-pending')}>{paid?<CheckCircle2 size={13}/>:failed?<XCircle size={13}/>:<Clock3 size={13}/>} {item.payment_status}</span>
        {paid && <button className="outline-small" disabled={busyId===item.id} onClick={() => void download(item.id)}>{busyId===item.id?<LoaderCircle className="spin" size={13}/>:<Download size={13}/>} Download</button>}
      </article>
    }) : <p className="adminops-empty">Your verified purchases will appear here. Orders awaiting payment verification will also be listed.</p>}
  </section>
}
