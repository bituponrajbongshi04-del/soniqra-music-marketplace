# SONIQRA build and release status

Last reviewed: 2026-12-05

## Current implementation

The project is a connected React + TypeScript + Vite application backed by Supabase. This is no longer the original static frontend foundation.

- Responsive discovery catalogue with live published tracks, real creator names, artwork, previews, license tiers, search, genre, tempo and price sorting.
- Supabase email/password authentication, persistent browser sessions and password recovery flow.
- Creator dashboard for profile/storefront setup, audio and artwork uploads, license pricing, release submission, metadata editing, version history and moderation feedback.
- Moderator review queue with required rejection reasons and database-enforced moderation decisions.
- Private AI-generated music screening for original masters through a Supabase Edge Function. New uploads are screened before they can enter moderation; flagged, pending or failed scans remain private drafts. Database trigger blocks unscanned submissions and non-clear publication.
- Creator release library shows AI screening status and allows retry/polling for pending or failed scans.
- Saved Sounds with guest storage and signed-in account sync.
- Creator storefront directory and shareable creator storefronts with subscription-gated customization.
- Notifications generated from database events.
- Crystal Collab Exchange with applications, private project workspaces, messages, private file exchange, revisions, milestones and separately approved agreement terms.
- Creator Matchmaking with opt-in discovery profiles.
- SONIQRA Challenges with staff-managed contests, moderated submissions and database-enforced voting rules.
- Rights Center and copyright reporting/review workflows.
- Creator Growth Studio using actual catalogue, collaboration and verified paid-sale records; it does not invent stream or audience metrics.
- Admin Operations read-only operational metrics, limited member directory and audit timeline.
- Terms, privacy and copyright policy drafts, plus an application error boundary.
- Supabase RLS, ownership checks, private storage policies, restricted role/entitlement writes and protected moderation RPC.

## Deployment status

- Production site: https://bituponrajbongshi04-del.github.io/soniqra-music-marketplace/
- Hosting: GitHub Pages via GitHub Actions.
- Vite production base: `/soniqra-music-marketplace/`.
- The latest verified application commit `69594d3913ec8107d43bf41a3e23cfe68356cb84` completed both the Build check and Deploy workflows successfully on 2026-12-04. The release-status documentation is updated separately and does not change application behavior.
- A successful build/deploy confirms compilation and publishing only. It does not replace real multi-account browser testing.

## Intentionally not enabled yet

- Buyer checkout, payment capture, refunds, commissions and reconciliation.
- Verified payment webhooks and post-payment license/download entitlements.
- Creator payout onboarding and payouts.
- Paid creator subscription checkout.
- Email/push notification delivery beyond in-app notifications.
- Custom SMTP and verified sending domain.
- Commercial/legal approval of the policy drafts and operational copyright process.

These require trusted server-side integrations, provider credentials, compliance decisions or external account setup. Never mark an order paid from a browser callback, issue a paid download before webhook verification, or expose service-role/payment secrets in frontend code.

## Final verification still required

After the remaining implementation and deployment work, perform one coordinated end-to-end test pass with separate buyer, creator, moderator and admin accounts:

1. Sign-up, email confirmation, sign-in, session persistence, password recovery and sign-out.
2. Creator uploads, release submission, moderation approval/rejection, feedback, edit/resubmit and public storefront visibility.
3. Buyer previews, saved sounds, cart/license selection and protected checkout-disabled behavior.
4. Collaboration applications, participant access, private messages/files, revisions, milestones and agreement approvals.
5. Challenge creation/moderation/submission/voting, copyright report intake/review, notifications and role-gated admin views.
6. Mobile and desktop layouts, direct-link refresh, browser console/network errors and RLS isolation between accounts.

Do not call SONIQRA production-ready for paid transactions until payment, webhook, refund, license delivery and payout flows have been separately implemented and verified.

## Environment and secret handling

- Configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in the deployment environment.
- The public publishable key may be used in the browser. Never put a service-role/secret key or payment secret in a `VITE_` variable, frontend bundle or repository.
- Configure the production redirect URL in Supabase Auth before password recovery testing.
- Use a verified SMTP provider and sending domain before relying on production email delivery.


## AI music screening provider setup

- Edge Function: `screen-track-audio` (JWT verification enabled).
- Provider adapter: Resemble AI Music Detection API.
- Required Supabase Edge Function secret: `RESEMBLE_API_KEY`. Configure it in Supabase Project Settings / Edge Functions / Secrets; never place it in GitHub source, browser environment variables, or chat.
- The detector receives the private original master through the Edge Function. The function creates a short-lived signed URL only for its own fetch, then submits the file to the provider. Provider credentials remain server-side.
- The current upload limit is 50 MB. The detector result is stored as a private screening record; creators and moderators can read it, while client-side writes are revoked.
- A detector verdict of AI-generated blocks submission. Human/clear verdict permits the release to enter moderator review. Pending, unrecognized, failed or unconfigured scans fail closed and remain drafts.
- Existing releases are grandfathered as `legacy_unscanned`; creators must scan them before resubmitting. Previously submitted releases can complete their existing moderation cycle.
- AI classifiers can produce false positives and false negatives. The score is a detector signal, not proof of authorship or copyright ownership. Provide a manual appeal path before treating a flagged creator as a rights violator.
- Provider API usage may be billable. Do not enable production scanning until the account, plan, privacy terms and usage costs have been reviewed and the required secret has been configured.
