# SONIQRA — The Creator Music Economy

SONIQRA is a creator-first marketplace for beats, songs, albums, samples and sound kits.

## Implemented

- Responsive discovery marketplace with genre, text, price and tempo filtering.
- SONIQRA custom Liquid Glass dropdowns across the interface, with mobile-friendly menus, keyboard navigation, type-to-search and accessible selection states.
- Supabase email/password authentication, persistent sessions and password recovery flow.
- Live published-track catalogue, creator names, audio previews and per-license pricing.
- Local cart with selected license and price snapshots. Checkout is intentionally disabled until a verified payment provider is configured.
- Creator studio for profile editing, cover/preview/master uploads, license pricing and track review submissions.
- Private AI-generated music screening for original masters through a server-side detector function; flagged, pending, failed or unconfigured scans remain private drafts and cannot enter moderation.
- Private master-audio storage with creator ownership restrictions; separate public preview and cover buckets.
- Moderator/admin track review with role-gated database permissions.
- In-app Terms of Service, Privacy Notice and Copyright/Licensing policy pages; these are beta policy drafts requiring legal review before commercial launch.
- Copyright issue intake and a moderator-only review workflow with evidence links, case status and review notes.
- Collaboration file revision history with database-assigned sequential versions and preserved prior files.
- Creator directory and shareable `/store/username` pages, including direct-link refresh support.
- Paid creator storefront entitlement checks, plus tagline, banner and accent-colour customization.
- Saved Sounds with local guest storage and account-synced saved tracks.
- Creator notifications generated from track, collaboration, agreement and verified-purchase database events.
- Verified sales activity reads only records marked paid by the trusted payment backend.
- Crystal Collab Exchange: collaboration listings, incoming and outgoing application tracking, owner review, written split proposals and participant-by-participant approval.
- Creator Matchmaking: opt-in public creator cards searchable by role, genre, language, skills, availability and remote/local preference. Cards remain private unless the creator explicitly enables discovery.
- SONIQRA Challenges: staff-managed beat battles, remix challenges and producer showcases; creators submit published tracks for moderation, approved entries appear in the contest, and authenticated accounts can vote under one-vote-per-contest and no-self-voting database rules.
- Rights Center: authenticated creators can review their uploaded works and collaboration agreements, participant approval status and recorded split proposals. It distinguishes uploaded-by-account records from legal proof of ownership and does not imply rights transfer.
- Collaboration milestones: project owners define deliverables and due dates; accepted collaborators update progress through to-do, in-progress, review and completed states.
- Exportable collaboration agreement records with written terms, proposed split, approval timestamps and a clear note that exports are platform records rather than cryptographic signatures.
- Private collaboration project rooms with RLS-protected text messaging and private file exchange for project owners and accepted collaborators only. Files use a private storage bucket and short-lived signed download URLs.
- Startup error boundary so a React initialization failure shows a diagnostic screen instead of a blank page.
- Supabase RLS on exposed tables, creator-owned storage paths, protected role/entitlement fields and restricted trigger/RPC execution.

## Not yet production-enabled

- **AI screening provider:** the upload gate now targets a self-hosted Orphea open-source music detector through a private server-to-server API. The Supabase bridge is being deployed; the model host and its two server-side secrets (`ORPHEA_DETECTOR_URL`, `ORPHEA_DETECTOR_TOKEN`) still must be configured and tested. Until then, new uploads remain private. See `ai-detector/README.md`.
- **Payments and refunds:** no payment provider is connected. No buyer can be charged, and no purchase is marked paid from the browser.
- **Automated license delivery:** signed, expiring download entitlements must be issued only after a verified payment webhook.
- **Creator payouts:** requires a payout provider, KYC/compliance setup, reconciliation and explicit payout approval.
- **Community challenge operations:** challenge creation, moderation and voting flows are implemented; they still need multi-account end-to-end testing and clear contest rules before a public competition launch.
- **Storefront subscriptions:** entitlement enforcement and storefront customization are implemented, but paid subscription checkout is not connected.
- **Collaboration validation:** private workspace, milestone, revision and agreement flows still need multi-account end-to-end testing.
- **Copyright workflow:** intake and moderator review are implemented; legal process, evidence handling and response times need operational policy review.
- **Production notification delivery:** in-app notifications are implemented; email/push delivery is not configured.

Do not launch paid transactions until the provider checkout, signed webhook verification, idempotency, refunds, download entitlements and payout reconciliation are implemented and tested. Never mark an order paid from a client-side callback.

## Supabase setup

1. Copy `.env.example` to `.env.local`.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
3. Run `npm install`, then `npm run dev`.

Never place a Supabase service-role/secret key or payment secret in a `VITE_` variable, browser bundle or repository.


### Authentication redirect configuration

In Supabase Dashboard → Authentication → URL Configuration, add this exact Redirect URL for password recovery:

`https://bituponrajbongshi04-del.github.io/soniqra-music-marketplace/`

The app uses Supabase's built-in email sender until a custom SMTP provider and verified sending domain are configured. Test password recovery end-to-end before public launch.

### Storage buckets

- `track-originals`: private; each creator can access only their own folder.
- `track-previews`: public preview audio, creator-folder uploads.
- `track-covers`: public artwork, creator-folder uploads.

Current upload limits: preview 30 MB, original 50 MB, cover 10 MB.

## Build and deployment

GitHub Actions runs the TypeScript/Vite build and deploys `dist/` to GitHub Pages on pushes to `main`. The production Vite base is `/soniqra-music-marketplace/`.

Required repository secret: `VITE_SUPABASE_PUBLISHABLE_KEY`. The workflow injects it at build time. The public Supabase publishable key is expected in the frontend; never use a service-role or secret key there.

Live site: https://bituponrajbongshi04-del.github.io/soniqra-music-marketplace/

## Fresh project migration setup

Apply all files in `supabase/migrations` in filename order to a fresh Supabase project. The connected production project also contains live changes; migration files should be kept in sync with those changes.


## Creator Growth Studio

The Growth Studio summarizes a creator's own catalogue, published genres, paid INR purchases, average verified sale value, top releases, and collaboration application outcomes. It intentionally does not fabricate plays, impressions, reach, conversion rates, or audience demographics; recommendations are transparent rule-based suggestions based on records currently available to the account. Revenue metrics include only purchases marked paid by the trusted payment workflow.


## Admin Operations Center

The staff-only operations view provides aggregate account/catalogue/moderation/challenge counts, a limited recent member directory without email addresses, and a read-only audit timeline. `platform_audit_events` is protected by RLS and staff-only SELECT; status-change events for releases, challenge submissions and contests are recorded by database triggers. Browser clients cannot insert audit events. Account suspension, role changes, balance edits and payment-state changes are intentionally not exposed in this panel; those require a dedicated trusted administrative backend.
