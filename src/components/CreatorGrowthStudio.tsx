import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Activity, ArrowUpRight, AudioLines, BadgeCheck, ChartNoAxesCombined, CircleHelp, Clock3, Compass, Lightbulb, LoaderCircle, Music2, Sparkles, Target, Trophy } from 'lucide-react'
import { supabase } from '../lib/supabase'
import ThemedSelect from './ThemedSelect'

type TrackRow = { id: string; title: string; genre: string | null; bpm: number | null; status: string; created_at: string }
type SaleRow = { id: string; amount_cents: number; currency: string; created_at: string; track_licenses: { tier?: string; tracks: { id?: string; title?: string; genre?: string } | null } | null }
type CollabRow = { id: string; status: string; created_at: string }

export default function CreatorGrowthStudio({ userId, onSignIn }: { userId: string | null; onSignIn: () => void }) {
  const [tracks, setTracks] = useState<TrackRow[]>([])
  const [sales, setSales] = useState<SaleRow[]>([])
  const [collabs, setCollabs] = useState<CollabRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [period, setPeriod] = useState<'30' | '90' | 'all'>('30')
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const requestId = useRef(0)

  const load = useCallback(async () => {
    const currentRequest = ++requestId.current
    const client = supabase
    if (!client || !userId) {
      setTracks([]); setSales([]); setCollabs([])
      setError('')
      setLastUpdated(null)
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const [trackResult, saleResult, collabResult] = await Promise.all([
        client.from('tracks').select('id,title,genre,bpm,status,created_at').eq('creator_id', userId).order('created_at', { ascending: false }).limit(200),
        client.from('purchases').select('id,amount_cents,currency,created_at,track_licenses(tier,tracks(id,title,genre))').eq('creator_id', userId).eq('payment_status', 'paid').eq('currency', 'INR').order('created_at', { ascending: false }).limit(200),
        client.from('collab_applications').select('id,status,created_at').eq('applicant_id', userId).order('created_at', { ascending: false }).limit(100),
      ])
      if (currentRequest !== requestId.current) return
      const errors: string[] = []
      if (trackResult.error) {
        errors.push('Catalogue analytics could not be loaded.')
        setTracks([])
      } else setTracks((trackResult.data ?? []) as TrackRow[])
      if (saleResult.error) {
        errors.push('Verified sales data could not be loaded.')
        setSales([])
      } else setSales((saleResult.data ?? []) as unknown as SaleRow[])
      if (collabResult.error) {
        errors.push('Collaboration activity could not be loaded.')
        setCollabs([])
      } else setCollabs((collabResult.data ?? []) as CollabRow[])
      setError(errors.join(' '))
      setLastUpdated(new Date())
    } catch (cause) {
      if (currentRequest !== requestId.current) return
      console.error('Could not load creator growth insights:', cause)
      setTracks([])
      setSales([])
      setCollabs([])
      setLastUpdated(null)
      setError('Growth insights could not be loaded. Check your connection and try again.')
    } finally {
      if (currentRequest === requestId.current) setLoading(false)
    }
  }, [userId])

  useEffect(() => {
    void load()
    return () => { requestId.current += 1 }
  }, [load])

  const since = period === 'all' ? 0 : Date.now() - Number(period) * 86400000
  const periodSales = useMemo(() => sales.filter(sale => new Date(sale.created_at).getTime() >= since), [sales, since])
  const revenue = periodSales.reduce((sum, sale) => sum + (Number(sale.amount_cents) || 0), 0)
  const published = tracks.filter(track => track.status === 'published')
  const pending = tracks.filter(track => ['draft','under_review'].includes(track.status))
  const genreCounts = published.reduce<Record<string,number>>((acc,track) => { const genre=(track.genre || 'Unspecified').trim() || 'Unspecified'; acc[genre]=(acc[genre]||0)+1; return acc }, {})
  const topGenres = Object.entries(genreCounts).sort((a,b)=>b[1]-a[1]).slice(0,4)
  const soldTracks = periodSales.reduce<Record<string,{title:string;count:number;revenue:number}>>((acc,sale)=>{
    const track=sale.track_licenses?.tracks; const id=track?.id || sale.id
    if(!acc[id]) acc[id]={title:track?.title || 'Track sale',count:0,revenue:0}
    acc[id].count++; acc[id].revenue+=Number(sale.amount_cents)||0; return acc
  },{})
  const topTracks=Object.values(soldTracks).sort((a,b)=>b.revenue-a.revenue).slice(0,4)
  const avgSale=periodSales.length ? Math.round(revenue/periodSales.length) : 0
  const acceptedCollabs=collabs.filter(item=>item.status==='accepted').length
  const recs = [
    ...(tracks.length===0 ? [{title:'Publish your first sound',detail:'Upload a track with a clear title, genre, BPM and polished preview so buyers can understand what you offer.',icon:AudioLines}] : []),
    ...(pending.length>0 ? [{title:'Move pending releases forward',detail:`${pending.length} track(s) are still in draft or review. Check their status and make sure each submission has complete artwork and license details.`,icon:Clock3}] : []),
    ...(published.length>0 && topGenres.length===1 ? [{title:'Build a focused catalogue',detail:`Your published catalogue currently focuses on ${topGenres[0][0]}. Consider adding complementary sounds while keeping your signature style.`,icon:Compass}] : []),
    ...(published.length>0 && periodSales.length===0 ? [{title:'Promote your storefront',detail:'You have published sounds but no verified paid sales in this selected period. Share your storefront, add a strong artist bio and highlight your best preview.',icon:Target}] : []),
    ...(periodSales.length>0 ? [{title:'Double down on proven releases',detail:`${topTracks[0]?.title || 'Your best-performing release'} leads your verified sales in this period. Create related versions or complementary sounds without reusing uncleared material.`,icon:Trophy}] : []),
    ...(collabs.length===0 ? [{title:'Try a creator collaboration',detail:'Apply to a suitable opportunity in Collab Exchange to meet artists and build credits with clear written splits.',icon:Sparkles}] : []),
  ].slice(0,4)

  if (!userId) return <section className="growth-page"><div className="growth-hero"><div className="eyebrow">SONIQRA CREATOR INTELLIGENCE</div><h1>Grow with <em>clarity.</em></h1><p>Your catalogue, verified earnings and practical next steps—together in one place.</p><button className="primary-btn" onClick={onSignIn}>Sign in to view your growth studio</button></div></section>
  if (loading) return <section className="growth-page"><div className="growth-loading"><LoaderCircle className="spin"/> Preparing your creator insights…</div></section>

  return <section className="growth-page">
    <div className="growth-hero"><div className="eyebrow"><span className="pulse-dot"/> SONIQRA CREATOR INTELLIGENCE</div><h1>Grow with <em>clarity.</em></h1><p>Understand your real catalogue activity, verified sales and next best moves. No made-up plays, reach or earnings.</p><div className="growth-hero-foot"><span><BadgeCheck size={14}/> Verified sales only</span><span><Activity size={14}/> Live account data</span><span><Lightbulb size={14}/> Actionable insights</span></div></div>
    <div className="growth-toolbar"><div><div className="eyebrow muted-eyebrow">YOUR PERFORMANCE</div><h2>Creator overview</h2><small>{lastUpdated ? 'Updated '+lastUpdated.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}) : 'Account insights'}</small></div><ThemedSelect value={period} onChange={value=>setPeriod(value as '30'|'90'|'all')} options={[{value:"30",label:"Last 30 days"},{value:"90",label:"Last 90 days"},{value:"all",label:"All available time"}]}/></div>
    {error && <div className="growth-error" role="alert">{error} <button type="button" className="outline-small" onClick={() => void load()}>Try again</button></div>}
    <div className="growth-metrics">
      <article><span>VERIFIED REVENUE</span><strong>{(revenue/100).toLocaleString('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0})}</strong><small>From paid purchases only</small></article>
      <article><span>PAID LICENSES</span><strong>{periodSales.length}</strong><small>Completed paid transactions</small></article>
      <article><span>PUBLISHED SOUNDS</span><strong>{published.length}</strong><small>{pending.length} draft / under review</small></article>
      <article><span>AVG. SALE VALUE</span><strong>{(avgSale/100).toLocaleString('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0})}</strong><small>Based on verified paid sales</small></article>
    </div>
    <div className="growth-grid">
      <article className="growth-panel"><div className="growth-panel-heading"><div><div className="eyebrow muted-eyebrow">CATALOGUE MIX</div><h3>Your sound identity</h3></div><Music2 size={18}/></div>
        {topGenres.length ? <div className="growth-genre-list">{topGenres.map(([name,count])=><div className="growth-genre" key={name}><div><strong>{name}</strong><small>{count} published {count===1?'sound':'sounds'}</small></div><span>{Math.round(count/published.length*100)}%</span><div className="growth-bar"><i style={{width:`${Math.round(count/published.length*100)}%`}}/></div></div>)}</div> : <div className="growth-empty">Your published genre mix will appear here once a track is approved.</div>}
      </article>
      <article className="growth-panel"><div className="growth-panel-heading"><div><div className="eyebrow muted-eyebrow">SALES LEADERS</div><h3>Top releases</h3></div><ChartNoAxesCombined size={18}/></div>
        {topTracks.length ? <div className="growth-top-list">{topTracks.map((track,index)=><div className="growth-top-track" key={track.title+index}><span>{String(index+1).padStart(2,'0')}</span><div><strong>{track.title}</strong><small>{track.count} verified {track.count===1?'sale':'sales'}</small></div><b>{(track.revenue/100).toLocaleString('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0})}</b></div>)}</div> : <div className="growth-empty">No verified paid sales in this period yet. Cart activity and demo data are not counted.</div>}
      </article>
    </div>
    <div className="growth-panel growth-recommendations"><div className="growth-panel-heading"><div><div className="eyebrow muted-eyebrow">YOUR NEXT MOVES</div><h3>Growth recommendations</h3></div><Sparkles size={18}/></div><div className="growth-rec-grid">{recs.map((rec,index)=>{const Icon=rec.icon;return <article key={rec.title}><span className="growth-rec-number">0{index+1}</span><Icon size={17}/><strong>{rec.title}</strong><p>{rec.detail}</p></article>})}</div></div>
    <div className="growth-footnote"><CircleHelp size={14}/><span>These recommendations are rule-based suggestions from your visible account records, not guaranteed outcomes. Views, streams, impressions, conversion rates and audience demographics are not yet measured because SONIQRA does not currently collect those analytics.</span></div>
    <div className="growth-footer-actions"><span><ArrowUpRight size={14}/> {acceptedCollabs} accepted collaboration{acceptedCollabs===1?'':'s'} recorded</span><button className="outline-small" onClick={()=>void load()}>Refresh insights</button></div>
  </section>
}
