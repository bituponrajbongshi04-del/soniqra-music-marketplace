import { FileText, ShieldCheck, Copyright, X } from 'lucide-react'

export type LegalSection = 'terms' | 'privacy' | 'copyright'

const content: Record<LegalSection, { title: string; eyebrow: string; intro: string; sections: Array<{ heading: string; body: string }> }> = {
  terms: {
    title: 'Terms of service',
    eyebrow: 'PLATFORM RULES',
    intro: 'These platform terms explain how SONIQRA works. They are a product policy draft and should be reviewed by qualified counsel before commercial launch.',
    sections: [
      { heading: 'Accounts and eligibility', body: 'Keep your account details accurate, protect your sign-in credentials, and use only accounts you are authorized to control. You are responsible for activity performed through your account.' },
      { heading: 'Creator ownership and uploads', body: 'Creators must own or control the rights needed to upload, preview, license and distribute every sound, sample, cover image and other asset they submit. Do not upload stolen, infringing, misleading or unlawfully sampled material.' },
      { heading: 'Licenses and usage', body: 'A license is defined by the exact written terms attached to a listing and the selected tier. Price labels alone do not grant rights. Custom and exclusive terms require an explicit written agreement. No purchase or download is completed while checkout is disabled.' },
      { heading: 'Collaboration agreements', body: 'Collaboration splits and project terms become final only after every required participant approves the written agreement. Do not assume ownership or revenue shares without that approval.' },
      { heading: 'Moderation and enforcement', body: 'SONIQRA may review submissions, restrict content, investigate credible rights complaints and suspend accounts for abuse, fraud, infringement or safety violations, subject to applicable law and any required notice.' },
      { heading: 'Availability and changes', body: 'Features may change during beta. We do not promise uninterrupted availability. Payment, payouts and commercial downloads remain unavailable until a verified checkout and entitlement system is launched.' },
    ],
  },
  privacy: {
    title: 'Privacy notice',
    eyebrow: 'YOUR DATA',
    intro: 'This summary describes the data the current SONIQRA product is designed to process. Publish a final notice with the operating entity, contact details, retention periods and jurisdiction-specific disclosures before public commercial launch.',
    sections: [
      { heading: 'Account information', body: 'Authentication is provided by Supabase. The app may store your email, account identifier, creator profile, username, avatar and profile details needed to operate your account.' },
      { heading: 'Content and activity', body: 'Uploaded tracks, previews, covers, saved sounds, collaboration applications, messages, shared project files, license settings and notifications are processed to provide the relevant features.' },
      { heading: 'Private collaboration', body: 'Collaboration messages and project files are intended to be accessible only to the project owner and accepted collaborators. Private file downloads use short-lived signed links.' },
      { heading: 'Reports and moderation', body: 'Copyright reports and evidence links are visible to the person who submitted the report and authorized moderators or administrators. Review notes may be visible to the claimant as part of the case outcome.' },
      { heading: 'Storage and service providers', body: 'SONIQRA uses Supabase for authentication, database and file storage, and GitHub Pages for the current static website hosting. Those providers process information as needed to deliver their services.' },
      { heading: 'Your choices', body: 'Use account settings and available controls to update profile information or saved content. For account deletion, data access or privacy questions, contact the platform operator through a published support channel once that channel is configured.' },
    ],
  },
  copyright: {
    title: 'Copyright and licensing policy',
    eyebrow: 'RIGHTS & TRUST',
    intro: 'SONIQRA expects every creator to respect copyright, neighboring rights, sample clearances, trademarks and license restrictions.',
    sections: [
      { heading: 'Before uploading', body: 'Upload only work you created or are authorized to distribute. Clear third-party samples, interpolations, vocals, artwork and performances before making a track public.' },
      { heading: 'License accuracy', body: 'Creators must provide accurate license tiers, prices and written usage terms. Exclusive licenses must clearly state what rights are transferred, what prior licenses remain valid and whether the listing is withdrawn after sale.' },
      { heading: 'Submit a report', body: 'Use the Report control on a published sound to identify the work, explain the alleged infringement and optionally provide a secure HTTPS evidence link. Submit accurate claims in good faith.' },
      { heading: 'Review process', body: 'Authorized moderators review reports and may request more information, restrict a listing or reject an unsupported claim. A report does not automatically remove content. SONIQRA may preserve case records to document the review.' },
      { heading: 'Repeat infringement', body: 'Repeated or intentional infringement, fraudulent claims, impersonation and attempts to bypass license terms may result in content removal or account restrictions.' },
      { heading: 'Not legal advice', body: 'This policy is a platform workflow summary, not legal advice or a substitute for a formal copyright notice process required by your jurisdiction.' },
    ],
  },
}

export default function LegalModal({ section, onClose }: { section: LegalSection; onClose: () => void }) {
  const page = content[section]
  const Icon = section === 'terms' ? FileText : section === 'privacy' ? ShieldCheck : Copyright
  return <div className="modal-backdrop legal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="upload-modal legal-modal" role="dialog" aria-modal="true" aria-labelledby="legal-title">
      <button className="modal-close" onClick={onClose} aria-label="Close policy"><X size={18}/></button>
      <div className="modal-icon"><Icon size={20}/></div>
      <div className="eyebrow muted-eyebrow">{page.eyebrow}</div>
      <h2 id="legal-title">{page.title}</h2>
      <p className="legal-intro">{page.intro}</p>
      <div className="legal-content">{page.sections.map(item => <article key={item.heading}><h3>{item.heading}</h3><p>{item.body}</p></article>)}</div>
      <button className="primary-btn full-btn" onClick={onClose}>Close</button>
    </section>
  </div>
}
