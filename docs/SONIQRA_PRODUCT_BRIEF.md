# SONIQRA — Product Brief and Implementation Mission

This is the working product brief for the NVIDIA Nemotron/OpenCode coding agent. Read it before changing application code. Improve the existing SONIQRA product in-place; do not build a mockup or replacement.

## 1. Product purpose
SONIQRA is a creator-first music marketplace and creator workspace. It helps independent producers and artists publish and discover beats, songs, albums, samples and sound kits; present professional public creator storefronts; manage licensing and catalogue assets; collaborate; and build a creator economy.

The product should feel premium, trustworthy, music-focused, fast and clear on Android/mobile and desktop. Avoid clutter, nested boxes, excessive glow and distracting animation.

## 2. Existing product capabilities — preserve them
The current README describes these implemented areas. Inspect the code and database before changing any of them:
- Discovery marketplace with text, genre, price and tempo filters.
- Custom Liquid Glass dropdown/select controls with mobile menus, keyboard navigation, type-to-search and accessible selection states.
- Supabase email/password authentication, persistent sessions and password recovery.
- Published track catalogue, creator names, audio previews and per-license pricing.
- Local cart with selected-license and price snapshots. Checkout is intentionally disabled until a verified payment provider is configured.
- Creator Studio: profile editing, cover/preview/master uploads, license pricing and track review submissions.
- Private AI-generated music screening for original masters. Flagged, pending, failed or unconfigured scans remain private drafts and cannot enter moderation.
- Private master-audio storage, public preview and cover storage with creator ownership restrictions.
- Role-gated moderator/admin review.
- Terms, Privacy and Copyright/Licensing policy pages (beta drafts needing legal review).
- Copyright issue intake and moderator-only review.
- Collaboration file revision history.
- Creator directory and shareable /store/username storefront routes with direct-link refresh support.
- Paid storefront entitlements and creator tagline/banner/accent customization.
- Saved Sounds, guest-local and account-synced.
- In-app notifications from track, collaboration, agreement and verified-purchase events.
- Verified sales activity reads only trusted paid records.
- Crystal Collab Exchange, Creator Matchmaking, SONIQRA Challenges, Rights Center, collaboration milestones, exportable agreement records and private collaboration project rooms.
- Startup error boundary.
- Supabase RLS, creator-owned storage paths, protected role/entitlement fields and restricted trigger/RPC execution.
- Growth Studio: own catalogue, published genres, paid INR purchases, average verified sale value, top releases and collaboration application outcomes. Recommendations are transparent and rule-based. Do not fabricate plays, impressions, reach, conversion rates or audience demographics.
- Admin Operations Center: staff-only aggregate counts, limited member directory and read-only audit timeline. Sensitive account/role/payment changes are deliberately not available from the browser panel.

These capabilities are product assets, not candidates for casual removal. If a feature is incomplete, fix it in place and document the blocker rather than hiding or deleting it.

## 3. User-reported defects and visual concerns
Reproduce each issue on mobile and desktop before declaring it fixed:
1. Dropdowns look like a box inside another box. The trigger/menu should read as one intentional control. Remove accidental double borders, nested surfaces, mismatched radii and shadows. Keep menus readable above surrounding content, with correct stacking, clipping and scroll behavior.
2. Borders are inconsistent or appear broken. Audit cards, panels, inputs, upload zones, dialogs, dropdowns and dividers. Establish consistent border tokens, radius and focus styles. Avoid borders that disappear against backgrounds or overlap.
3. Artwork/image is missing, broken or looks wrong. Trace upload -> storage -> saved URL -> preview -> public catalogue/storefront. Check empty URLs, invalid URLs, storage permissions, aspect ratio/crop, object-fit, fallback state, and image load errors. Failed images must show a polished placeholder, not a broken-image icon. Do not silently replace valid user images or change stored asset URLs.
4. Creator Studio has recurring UI/function issues. Inspect every tab and workflow: profile, artwork/banner, preview audio, original/master upload, licensing/pricing, save/update, submit for review, validation, loading, success, empty and error states. Check mobile layout and file selection feedback.
5. Growth Studio needs reliability and presentation improvements. Confirm data is from the signed-in creator only, sales are verified/paid only, currencies are handled honestly, empty states explain what is missing, and partial query failures do not leave the page spinning forever. Keep metrics truthful.
6. Homepage/discovery needs full visual and functional polish. Ensure the first screen communicates what SONIQRA is, discovery/search is easy to find, cards are consistent, artwork displays cleanly, audio preview actions are clear, and sections work on narrow screens.
7. General responsiveness and quality. Check Android-sized viewports, touch targets, overflow, sticky elements, menus near screen edges, modal height, keyboard behavior, reduced motion, loading skeletons and toast/error feedback.

Some symptoms may be data/configuration issues rather than CSS. Trace the full path and state the root cause. Never fix a storage/RLS problem by making private buckets public or weakening policies.

## 4. Product improvements to implement
Implement in phases, with small, reviewable, testable changes.

### Phase A — reliability and bug fixes (highest priority)
- Audit React console/runtime errors and async loading paths.
- Prevent indefinite loading states; handle thrown errors and Supabase error results.
- Prevent stale async responses overwriting newer account/session state; clear account-scoped data on sign-out/account switch.
- Add explicit empty, loading, success and recoverable error states.
- Validate forms and uploads with actionable inline messages.
- Fix artwork upload/preview/display end-to-end without weakening storage permissions.
- Fix dropdown layering, border duplication, keyboard/touch behavior and mobile menu positioning.
- Check direct refresh/deep links for storefront and other routes.
- Preserve cart/license price snapshots and trusted purchase state.

### Phase B — visual and interaction polish
- Create/reuse consistent design tokens for surfaces, borders, radius, spacing, typography and focus.
- Make Creator Studio and Growth Studio layouts coherent and readable, with clear hierarchy and responsive navigation.
- Improve upload drop zones and image previews with crop/fit feedback, file type/size guidance and clear replace/remove actions where supported.
- Improve catalogue cards and public storefront presentation; artwork should keep a consistent aspect ratio without stretching.
- Add restrained transitions for dropdown open/close, tabs, cards and feedback states. Respect prefers-reduced-motion.
- Keep animation lightweight and purposeful. Avoid constant movement, excessive blur/glow, heavy parallax or animation that delays actions.

### Phase C — creator growth and marketplace usability
- Improve Growth Studio explanations so creators understand how each metric is calculated and which records are included.
- Add trend/comparison views only where enough real historical data exists. Otherwise show 'not enough data yet'.
- Improve discover filters, sort clarity, saved sounds, creator profile/store links and audio preview usability.
- Improve collaboration/challenge/rights workflows with clearer statuses, next steps and permission-aware empty states.
- Improve accessibility: labels, keyboard focus, contrast, semantic buttons, image alt text and screen-reader status announcements.

### Phase D — launch-readiness gaps (do not pretend these are live)
The README currently identifies these as not production-enabled or still requiring external setup/testing:
- Self-hosted Orphea music detector: configure/test model host and server-side ORPHEA_DETECTOR_URL and ORPHEA_DETECTOR_TOKEN; uploads stay private until it works.
- Payments/refunds: no payment provider connected. Never charge a buyer or mark a purchase paid from the browser.
- Automated license delivery: issue signed/expiring downloads only after verified payment webhook.
- Creator payouts: requires provider, KYC/compliance, reconciliation and explicit approval.
- Storefront subscriptions: entitlement checks/customization exist, checkout is not connected.
- Email/push notifications: in-app notifications exist; delivery is not configured.
- Challenges, collaboration and copyright workflows require operational policies and multi-account end-to-end testing; policy pages need legal review.
Do not implement fake payment success, fake detector success, fake payouts or fabricated analytics. If an external secret/provider is missing, build safe integration boundaries and report the exact setup needed.

## 5. Mandatory technical and security rules
- Stack: Vite + React 18 + TypeScript + Supabase JS. Build command: npm run build (tsc -b && vite build).
- Inspect current components, hooks, schema, migrations, storage policies, RLS and edge functions before editing.
- Keep all existing working routes, capabilities and data.
- Never commit or print NVIDIA, Supabase service-role, payment, SMTP, detector, OAuth or other secrets. Never put privileged secrets in VITE_ variables or browser code.
- Do not weaken RLS, storage ownership, role gates, moderation, copyright workflows or payment trust boundaries.
- Do not change database schema or migrations unless a specific bug requires it; explain why and add safe migration/backward-compatibility steps.
- Do not delete user data, storage files, releases, profiles, collaborations or moderation records.
- No production deployment, DNS change, payment activation, real customer charge or irreversible operation without explicit owner approval.
- Work only on polish/studio-dropdown-artwork (or a new clearly named feature branch based on it). Do not push directly to main.
- Do not assume NVIDIA is connected just because this file exists. Verify OpenCode's selected model and make a harmless test prompt; never expose the API key.
- Use existing app/UI components. Avoid large dependencies for cosmetic effects.
- Run npm run build after each meaningful group of changes. Add tests where practical. Manually verify preview at mobile and desktop widths; inspect browser console and network failures.
- Before finishing, review git diff, list changed files, explain root causes, list exact checks and results, and identify anything not verified.

## 6. Required implementation sequence
1. Read AGENTS.md, this brief, README.md and relevant source files.
2. Map homepage, Creator Studio, Growth Studio, dropdown component, upload/storage flow, auth/session state and public storefront routes.
3. Create a defect checklist with source locations and reproduction steps. Do not stop at an audit report: proceed to implement fixes.
4. Fix Phase A first, then Phase B. Continue Phase C only after reliability is sound.
5. After every batch: build, inspect diff, run available tests and check the preview.
6. Keep commits small and descriptive. Do not merge the PR or deploy to production without owner approval.

## 7. Definition of done
- No known broken/nested dropdown surfaces in tested pages/viewports.
- Artwork previews and public artwork display work for valid assets; invalid/missing assets have graceful placeholders.
- Creator Studio upload/edit/review paths have clear validation and feedback, with permissions intact.
- Growth Studio never spins forever, never leaks another account's data, never fabricates metrics and explains partial/empty results.
- Homepage/discovery and storefronts are clean and usable on mobile and desktop.
- npm run build passes; no new console errors; critical user flows are manually checked.
- No secrets exposed, no RLS/auth/payment safety weakened, no production deployment performed without approval.