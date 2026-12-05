import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Award, Check, Clock3, Flag, LoaderCircle, Plus, Trophy, Vote } from 'lucide-react'
import { supabase } from '../lib/supabase'
import ThemedSelect from './ThemedSelect'

type Contest = { id: string; title: string; description: string; challenge_type: string; genre: string; starts_at: string; ends_at: string; voting_ends_at: string; status: string; rules: string }
type Entry = { id: string; contest_id: string; creator_id: string; track_id: string; statement: string; status: string; vote_count: number; submitted_at: string; tracks: { title?: string; profiles?: { display_name?: string; username?: string } | null } | null }
type TrackOption = { id: string; title: string }

function toDateTimeLocal(value: Date) {
  return new Date(value.getTime() - value.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

export default function Challenges({ userId, userRole, onSignIn }: { userId: string | null; userRole: string | null; onSignIn: () => void }) {
  const [contests, setContests] = useState<Contest[]>([])
  const [entries, setEntries] = useState<Entry[]>([])
  const [tracks, setTracks] = useState<TrackOption[]>([])
  const [myVotes, setMyVotes] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [showCreate, setShowCreate] = useState(false)
  const [contestId, setContestId] = useState('')
  const [trackId, setTrackId] = useState('')
  const [statement, setStatement] = useState('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [rules, setRules] = useState('Submit original work only. Do not use uncleared samples. One vote per account; creators cannot vote for their own entry.')
  const [genre, setGenre] = useState('Any')
  const [kind, setKind] = useState('beat_battle')
  const [startsAt, setStartsAt] = useState(() => toDateTimeLocal(new Date()))
  const [endsAt, setEndsAt] = useState(() => toDateTimeLocal(new Date(Date.now() + 7 * 86400000)))
  const [votingEndsAt, setVotingEndsAt] = useState(() => toDateTimeLocal(new Date(Date.now() + 10 * 86400000)))
  const [busy, setBusy] = useState(false)
  const staff = userRole === 'admin' || userRole === 'moderator'

  const load = useCallback(async () => {
    const client = supabase
    if (!client) { setError('Connect the SONIQRA Supabase project to use live challenges.'); setLoading(false); return }
    setLoading(true); setError('')
    try {
    const { data: contestRows, error: contestError } = await client.from('challenge_contests').select('*').order('created_at', { ascending: false })
    if (contestError) { setContests([]); setEntries([]); setError(`Challenges could not be loaded: ${contestError.message}`); setLoading(false); return }
    const rows = (contestRows ?? []) as Contest[]
    setContests(rows)
    if (rows.length) {
      const { data: entryRows, error: entryError } = await client.from('challenge_submissions')
        .select('id,contest_id,creator_id,track_id,statement,status,vote_count,submitted_at,tracks(title,profiles(display_name,username))')
        .in('contest_id', rows.map(row => row.id)).order('vote_count', { ascending: false })
      if (entryError) { setEntries([]); setError(`Challenge entries could not be loaded: ${entryError.message}`) }
      else setEntries((entryRows ?? []) as unknown as Entry[])
    } else setEntries([])
    if (userId) {
      const { data: votes, error: voteLoadError } = await client.from('challenge_votes').select('contest_id').eq('voter_id', userId)
      if (voteLoadError) { setMyVotes([]); setError(`Your voting history could not be loaded: ${voteLoadError.message}`) }
      else setMyVotes((votes ?? []).map(vote => String(vote.contest_id)))
      const { data: ownTracks, error: trackLoadError } = await client.from('tracks').select('id,title').eq('creator_id', userId).eq('status', 'published').order('created_at', { ascending: false })
      if (trackLoadError) { setTracks([]); setError(`Your published tracks could not be loaded: ${trackLoadError.message}`) }
      else setTracks((ownTracks ?? []) as TrackOption[])
    } else { setMyVotes([]); setTracks([]) }
    setLoading(false)
    } catch (cause) {
      setContests([]); setEntries([]); setMyVotes([]); setTracks([])
      setError(cause instanceof Error ? cause.message : 'Network error while loading challenges.')
      setLoading(false)
    }
  }, [userId])

  useEffect(() => { void load() }, [load])

  const submitEntry = async (event: FormEvent) => {
    event.preventDefault()
    if (!userId) { onSignIn(); return }
    if (!supabase || !contestId || !trackId) return
    setBusy(true); setError(''); setNotice('')
    try {
      const { error: saveError } = await supabase.from('challenge_submissions').insert({ contest_id: contestId, track_id: trackId, creator_id: userId, statement: statement.trim(), status: 'pending' })
      if (saveError) setError(saveError.code === '23505' ? 'You already submitted an entry to this challenge.' : `Submission failed: ${saveError.message}`)
      else { setNotice('Entry submitted for moderation. It will appear publicly after approval.'); setStatement(''); setTrackId(''); await load() }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Network error while submitting your challenge entry.')
    } finally { setBusy(false) }
  }

  const castVote = async (entry: Entry) => {
    if (!userId) { onSignIn(); return }
    if (!supabase) return
    setBusy(true); setError(''); setNotice('')
    try {
      const { error: voteError } = await supabase.from('challenge_votes').insert({ contest_id: entry.contest_id, submission_id: entry.id, voter_id: userId })
      if (voteError) setError(voteError.code === '23505' ? 'You have already voted in this challenge.' : `Vote could not be recorded: ${voteError.message}`)
      else { setNotice('Your vote has been securely recorded.'); await load() }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Network error while recording your vote.')
    } finally { setBusy(false) }
  }

  const createContest = async (event: FormEvent) => {
    event.preventDefault()
    if (!userId) { onSignIn(); return }
    if (!supabase) { setError('Challenge service is unavailable. Please try again later.'); return }
    const start = new Date(startsAt)
    const end = new Date(endsAt)
    const voteEnd = new Date(votingEndsAt)
    if (![start, end, voteEnd].every(value => Number.isFinite(value.getTime()))) { setError('Please enter all three valid challenge dates.'); return }
    if (start >= end || end >= voteEnd) { setError('Date order must be: submission opens, submission closes, then voting closes.'); return }
    if (title.trim().length < 4 || description.trim().length < 10) { setError('Add a title (at least 4 characters) and a clear brief (at least 10 characters).'); return }
    setBusy(true); setError(''); setNotice('')
    try {
      const { error: createError } = await supabase.from('challenge_contests').insert({
        title: title.trim(), description: description.trim(), genre: genre.trim() || 'Any', challenge_type: kind,
        starts_at: start.toISOString(), ends_at: end.toISOString(), voting_ends_at: voteEnd.toISOString(),
        rules: rules.trim() || 'Submit original work only. Do not use uncleared samples. One vote per account; creators cannot vote for their own entry.',
        status: 'draft', created_by: userId,
      })
      if (createError) {
        console.error('SONIQRA challenge creation failed:', createError)
        setError(`Challenge could not be saved: ${createError.message}`)
      } else {
        setNotice('Challenge saved as a draft. Open it when you are ready to accept entries.')
        setShowCreate(false); setTitle(''); setDescription(''); setRules('Submit original work only. Do not use uncleared samples. One vote per account; creators cannot vote for their own entry.')
        await load()
      }
    } catch (cause) {
      console.error('SONIQRA challenge creation request failed:', cause)
      setError(cause instanceof Error ? cause.message : 'Network error while creating the challenge. Please retry.')
    } finally { setBusy(false) }
  }

  const changeContestStatus = async (contest: Contest, status: 'open' | 'voting' | 'completed' | 'cancelled') => {
    if (!supabase || busy) return
    const now = Date.now()
    const closesAt = new Date(contest.ends_at).getTime()
    const votingClosesAt = new Date(contest.voting_ends_at).getTime()
    if (status === 'open' && closesAt <= now) { setError('This challenge submission window has already closed. Edit the dates before opening it.'); return }
    if (status === 'voting' && now < closesAt) { setError('Voting can start only after the submission window closes.'); return }
    if (status === 'voting' && now > votingClosesAt) { setError('The voting deadline has passed. Complete or reschedule this challenge.'); return }
    if (status === 'completed' && now <= votingClosesAt) { setError('You can complete the challenge only after its voting deadline.'); return }
    setBusy(true); setError(''); setNotice('')
    try {
      const { data, error: statusError } = await supabase.from('challenge_contests').update({ status }).eq('id', contest.id).eq('status', contest.status).select('id').maybeSingle()
      if (statusError) setError(`Challenge status could not be updated: ${statusError.message}`)
      else if (!data) setError('This challenge was changed in another session. Refresh the page and try again.')
      else { setNotice(`Challenge status changed to ${status}.`); await load() }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Network error while updating challenge status.')
    } finally { setBusy(false) }
  }

  const reviewEntry = async (entry: Entry, status: 'approved' | 'rejected') => {
    if (!supabase || !userId || busy) return
    setBusy(true); setError(''); setNotice('')
    try {
      const { data, error: reviewError } = await supabase.from('challenge_submissions').update({ status, reviewed_at: new Date().toISOString(), reviewed_by: userId }).eq('id', entry.id).eq('status', 'pending').select('id').maybeSingle()
      if (reviewError) setError(`Entry review failed: ${reviewError.message}`)
      else if (!data) setError('This entry is no longer pending review. Refresh the challenge list.')
      else { setNotice(status === 'approved' ? 'Entry approved and added to the leaderboard.' : 'Entry rejected and hidden from the public leaderboard.'); await load() }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Network error while reviewing this entry.')
    } finally { setBusy(false) }
  }

  const date = (value: string) => new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
  const grouped = (contest: Contest) => entries.filter(entry => entry.contest_id === contest.id && (entry.status === 'approved' || entry.creator_id === userId || staff))

  return <section className="challenge-page">
    <div className="challenge-hero">
      <div className="eyebrow"><span className="pulse-dot" /> THE CREATOR ARENA</div>
      <h1>Make noise.<br /><em>Earn your place.</em></h1>
      <p>Beat battles, remix challenges and creator showcases. Submit original work, get discovered and compete on a fair, transparent leaderboard.</p>
      <div className="challenge-hero-foot"><span><Trophy size={15} /> Community-led discovery</span><span><Vote size={15} /> One verified account, one vote</span><span><Award size={15} /> Moderated entries</span></div>
    </div>
    {notice && <div className="challenge-notice"><Check size={15} />{notice}</div>}
    {error && <div className="challenge-error">{error}</div>}
    <div className="challenge-toolbar"><div><div className="eyebrow muted-eyebrow">COMPETE & COLLABORATE</div><h2>Live challenges</h2><p>Original creations. Clear rules. Fair voting.</p></div>{staff && <button className="primary-btn" onClick={() => { if (!showCreate) { const now = new Date(); setStartsAt(toDateTimeLocal(now)); setEndsAt(toDateTimeLocal(new Date(now.getTime() + 7 * 86400000))); setVotingEndsAt(toDateTimeLocal(new Date(now.getTime() + 10 * 86400000))); setError(''); setNotice('') } setShowCreate(value => !value) }}><Plus size={15} /> Create challenge</button>}</div>
    {showCreate && <form className="challenge-create" onSubmit={createContest}>
      <h3>Create a challenge draft</h3><div className="challenge-form-grid">
        <label>Challenge title<input required minLength={4} maxLength={100} value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Midnight Flip — Beat Battle" /></label>
        <label>Format<ThemedSelect value={kind} onChange={setKind} options={[{value:"beat_battle",label:"Beat battle"},{value:"remix",label:"Remix challenge"},{value:"producer_showcase",label:"Producer showcase"}]}/></label>
        <label>Genre<input value={genre} onChange={e => setGenre(e.target.value)} maxLength={40} /></label>
        <label>Submission opens<input type="datetime-local" required value={startsAt} onChange={e => setStartsAt(e.target.value)} /></label>
        <label>Submission closes<input type="datetime-local" required value={endsAt} onChange={e => setEndsAt(e.target.value)} /></label>
        <label>Voting closes<input type="datetime-local" required value={votingEndsAt} onChange={e => setVotingEndsAt(e.target.value)} /></label>
      </div><label>Challenge brief<textarea required minLength={10} maxLength={1200} rows={3} value={description} onChange={e => setDescription(e.target.value)} placeholder="Describe the creative brief, allowed samples and submission requirements." /></label><label>Rules<textarea maxLength={2000} rows={2} value={rules} onChange={e => setRules(e.target.value)} placeholder="Original work only, voting rules, sample permissions…" /></label>
      <div className="challenge-form-actions"><button className="ghost-btn" type="button" onClick={() => setShowCreate(false)}>Cancel</button><button className="primary-btn" disabled={busy}>Save draft</button></div>
    </form>}
    {loading ? <div className="challenge-loading"><LoaderCircle className="spin" /> Loading challenges…</div> : contests.length === 0 ? <div className="challenge-empty"><Trophy size={30} /><strong>The arena is getting ready.</strong><span>No challenges have been published yet. Staff can create the first challenge draft.</span></div> :
      <div className="challenge-list">{contests.map(contest => {
        const contestEntries = grouped(contest).sort((a,b) => b.vote_count - a.vote_count)
        const myEntry = contestEntries.find(entry => entry.creator_id === userId)
        const canSubmit = contest.status === 'open' && Date.now() >= new Date(contest.starts_at).getTime() && Date.now() <= new Date(contest.ends_at).getTime()
        const canVote = contest.status === 'voting' && Date.now() > new Date(contest.ends_at).getTime() && Date.now() <= new Date(contest.voting_ends_at).getTime() && !myVotes.includes(contest.id)
        return <article className="challenge-card" key={contest.id}>
          <div className="challenge-card-top"><span className="challenge-kind">{contest.challenge_type.replace(/_/g,' ')}</span><span className={'challenge-status status-'+contest.status}>{contest.status}</span></div>{staff && <div className="challenge-staff-actions">{contest.status === 'draft' && <button disabled={busy || new Date(contest.ends_at).getTime() <= Date.now()} title={new Date(contest.ends_at).getTime() <= Date.now() ? 'Submission deadline has passed' : 'Open submissions'} onClick={() => void changeContestStatus(contest,'open')}>Open entries</button>}{contest.status === 'open' && <button disabled={busy || Date.now() <= new Date(contest.ends_at).getTime()} title={Date.now() <= new Date(contest.ends_at).getTime() ? 'Available after submissions close' : 'Start voting'} onClick={() => void changeContestStatus(contest,'voting')}>Start voting</button>}{contest.status === 'voting' && <button disabled={busy || Date.now() <= new Date(contest.voting_ends_at).getTime()} title={Date.now() <= new Date(contest.voting_ends_at).getTime() ? 'Available after voting closes' : 'Complete challenge'} onClick={() => void changeContestStatus(contest,'completed')}>Complete challenge</button>}{!['completed','cancelled'].includes(contest.status) && <button disabled={busy} onClick={() => void changeContestStatus(contest,'cancelled')}>Cancel</button>}</div>}
          <h3>{contest.title}</h3><p>{contest.description}</p><div className="challenge-meta"><span>{contest.genre}</span><span><Clock3 size={13}/> Entries close {date(contest.ends_at)}</span><span>Voting closes {date(contest.voting_ends_at)}</span></div>
          <details className="challenge-rules"><summary>Read challenge rules</summary><p>{contest.rules}</p></details>
          {canSubmit && !myEntry && <form className="challenge-submit" onSubmit={submitEntry}><strong>Submit your published track</strong><ThemedSelect required value={contestId === contest.id ? trackId : ''} onChange={value => { setContestId(contest.id); setTrackId(value) }} placeholder="Choose one of your published tracks" options={[{value:"",label:"Choose one of your published tracks"},...tracks.map(track=>({value:track.id,label:track.title}))]}/><textarea rows={2} maxLength={500} value={contestId === contest.id ? statement : ''} onChange={e => { setContestId(contest.id); setStatement(e.target.value) }} placeholder="Tell the judges what makes your entry special (optional)." /><button className="primary-btn" disabled={busy || !trackId}>Submit entry for review</button>{tracks.length === 0 && <small>Publish a track in Creator Studio before entering.</small>}</form>}
          {myEntry?.status === 'pending' && <div className="challenge-pending">Your entry is waiting for moderator review.</div>}
          <div className="challenge-entries"><div className="challenge-entries-heading"><strong>Leaderboard</strong><small>{contestEntries.filter(entry => entry.status === 'approved').length} approved entries</small></div>
            {contestEntries.filter(entry => entry.status === 'approved').length === 0 ? <div className="challenge-no-entries">Approved entries will appear here.</div> : contestEntries.filter(entry => entry.status === 'approved').map((entry,index) => <div className="challenge-entry" key={entry.id}><span className="challenge-rank">{index+1}</span><div className="challenge-entry-title"><strong>{entry.tracks?.title || 'Creator submission'}</strong><small>{entry.creator_id === userId ? 'Your entry' : 'SONIQRA creator'}{entry.statement ? ' · '+entry.statement : ''}</small></div><span className="challenge-votes">{entry.vote_count} votes</span>{canVote && entry.creator_id !== userId && <button className="vote-btn" disabled={busy} onClick={() => void castVote(entry)}><Vote size={14}/> Vote</button>}</div>)}
          </div>
          {staff && entries.filter(entry => entry.contest_id === contest.id && entry.status === 'pending').map(entry => <div className="challenge-review-row" key={entry.id}><span>Pending: {entry.tracks?.title || 'Track submission'}</span><button disabled={busy} onClick={() => void reviewEntry(entry,'approved')}>Approve</button><button disabled={busy} onClick={() => void reviewEntry(entry,'rejected')}>Reject</button></div>)}
          {contest.status === 'voting' && myVotes.includes(contest.id) && <div className="challenge-pending">Your vote has been recorded for this challenge.</div>}
        </article>
      })}</div>}
    <div className="challenge-integrity"><Flag size={15}/><span>Fair-play safeguards: one vote per account per contest, no self-voting, server-side eligibility checks and moderator review. Voting is not a paid feature and does not guarantee a prize or rights transfer.</span></div>
  </section>
}
