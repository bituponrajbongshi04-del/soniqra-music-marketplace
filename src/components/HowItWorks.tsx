import { ArrowRight, BookOpen, CheckCircle2, BadgeCheck, FileCheck2, Headphones, ShieldCheck, Store, UploadCloud, WalletCards } from 'lucide-react'
import { useState } from 'react'

type Mode = 'buyer' | 'creator'

export default function HowItWorks({ onNavigate, onSignIn, signedIn }: { onNavigate: (section: string) => void; onSignIn: () => void; signedIn: boolean }) {
  const [mode, setMode] = useState<Mode>('buyer')
  const buyerSteps = [
    { icon: SearchIcon, title: 'Find the right sound', body: 'Browse beats and songs by genre, tempo, key and price. Open a release to inspect its creator, preview and available rights.' },
    { icon: Headphones, title: 'Preview before you choose', body: 'Listen to the available preview and compare the license tiers. Each tier explains what you may use and what files are included.' },
    { icon: WalletCards, title: 'Choose a license and pay', body: 'Add the exact license to your cart. Follow the checkout instructions and pay using the payment method configured by the marketplace.' },
    { icon: FileCheck2, title: 'Submit payment proof', body: 'If checkout asks for UPI proof, enter the correct reference and upload the receipt. Your order stays pending until the team verifies it.' },
    { icon: DownloadIcon, title: 'Download your cleared files', body: 'After payment approval, open My Purchases to access the files and your license document. Keep that document with your project.' },
  ]
  const creatorSteps = [
    { icon: Store, title: 'Create your creator profile', body: 'Join free, choose Artist or Producer, set a unique handle and complete your public profile so buyers know who made the sound.' },
    { icon: UploadCloud, title: 'Upload the original release', body: 'Add your master, preview, square artwork and accurate metadata. Only upload music and artwork you own or have permission to distribute.' },
    { icon: ShieldCheck, title: 'Complete the integrity checks', body: 'SONIQRA can run two open-source AI-origin checks, detect exact and high-similarity catalogue audio, and compare against rights-cleared sample references added by admins. Every match goes to a human; none of these signals is legal proof.' },
    { icon: FileCheck2, title: 'Set clear license terms', body: 'Choose the license tiers, prices, permitted uses and delivery files. Read the terms as a buyer would before submitting.' },
    { icon: BadgeCheck, title: 'Pass review and publish', body: 'When moderation is enabled, a human reviewer checks the submission. Address any feedback, then share your creator page and release links.' },
  ]
  const steps = mode === 'buyer' ? buyerSteps : creatorSteps
  return <section className="how-page">
    <header className="how-masthead">
      <div className="how-overline"><BookOpen size={14}/> SONIQRA FIELD GUIDE <span>·</span> 01 / 02</div>
      <h1>Make the next<br/><em>move with sound.</em></h1>
      <p>A practical guide to discovering music, licensing it clearly, and building a creator catalogue on SONIQRA.</p>
      <div className="how-switch" role="tablist" aria-label="Choose your guide">
        <button type="button" role="tab" aria-selected={mode==='buyer'} className={mode==='buyer'?'active':''} onClick={()=>setMode('buyer')}>I’m here to buy</button>
        <button type="button" role="tab" aria-selected={mode==='creator'} className={mode==='creator'?'active':''} onClick={()=>setMode('creator')}>I’m a creator</button>
      </div>
    </header>
    <div className="how-guide-layout">
      <div className="how-step-list">
        {steps.map((step,index)=>{const Icon=step.icon;return <article className="how-step" key={step.title}>
          <div className="how-step-number">{String(index+1).padStart(2,'0')}</div>
          <div className="how-step-icon"><Icon size={20}/></div>
          <div className="how-step-copy"><h2>{step.title}</h2><p>{step.body}</p></div>
          <CheckCircle2 className="how-step-check" size={18}/>
        </article>})}
      </div>
      <aside className="how-side-notes">
        <div className="how-note-card how-note-dark">
          <div className="how-note-label">IMPORTANT TO KNOW</div>
          <h2>{mode==='buyer'?'A license is your permission.':'Your upload is your responsibility.'}</h2>
          <p>{mode==='buyer'?'Buying a beat is not the same as buying the copyright. The license terms decide how you may use the music. Check the exact tier before paying.':'AI-origin scores and audio matches are advisory, not proof. The sample index only covers references the team has permission to add; it is not a global copyright database. Keep your project files, sample receipts, split agreements and source records.'}</p>
          <div className="how-note-rule"/>
          <span>{mode==='buyer'?'READ THE TERMS · SAVE YOUR DOCUMENT':'KEEP YOUR PROOF · CREDIT COLLABORATORS'}</span>
        </div>
        <div className="how-note-card">
          <div className="how-note-label">NEED A HAND?</div>
          <h2>{mode==='buyer'?'Start browsing.':'Set up your studio.'}</h2>
          <p>{mode==='buyer'?'Explore the catalogue and open any release to compare its available licenses.':'Open Creator Studio to prepare your first upload, set license options and manage your releases.'}</p>
          <button type="button" className="how-action" onClick={()=>{if(mode==='buyer')onNavigate('Beats');else if(signedIn)onNavigate('My dashboard');else onSignIn()}}>{mode==='buyer'?'Browse the catalogue':signedIn?'Open Creator Studio':'Create an account'} <ArrowRight size={16}/></button>
        </div>
      </aside>
    </div>
    <footer className="how-footer"><ShieldCheck size={17}/><span>SONIQRA’s review tools help identify issues early. Human review and valid rights documentation remain essential.</span></footer>
  </section>
}

function SearchIcon(props: {size?:number}) { return <svg width={props.size||20} height={props.size||20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></svg> }
function DownloadIcon(props: {size?:number}) { return <svg width={props.size||20} height={props.size||20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/></svg> }
