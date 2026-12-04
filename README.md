# SONIQRA — The Creator Music Economy

A creator-first music marketplace for beats, songs, albums, samples and sound kits.

## Working in this build

- Responsive discovery marketplace with genre and text search.
- Supabase email/password sign-up and sign-in with persistent sessions.
- Live published-track catalogue, creator names, license options with per-tier prices, and real audio previews when a public preview file exists.
- License-aware cart that stores the selected tier and price snapshot locally; checkout remains disabled until server-side payment verification is implemented.
- Creator directory with shareable `/store/username` public profile routes and each creator's approved published releases; Pro storefront status is displayed only when the backend entitlement is active.
- GitHub Pages deploys a `404.html` SPA fallback so direct creator profile links continue to load on refresh.
- Private master audio storage is restricted to authenticated owners; public previews and cover art use separate public buckets.
- Creator studio: upload cover art, preview audio and private original audio; define license prices; submit tracks for review; view upload status.
- Crystal Collab Exchange: publish collaboration opportunities, apply to projects, review incoming applications as the project owner, propose written revenue splits and terms, and record each participant's approval through a server-validated database RPC.
- Role-gated moderation workspace: moderators/admins can review submitted tracks and approve or reject them; database policies restrict moderation actions to authorized roles and only the track status column can be updated.
- Collaboration agreement approvals are participant-scoped; the approval RPC is invoker-scoped and a restricted trigger updates the final approval state.
- Paid storefront entitlement and account role fields cannot be edited from the public client; profile self-service is limited to display name, username, bio and avatar URL.
- Supabase Postgres with Row Level Security, creator-owned storage folders and collaboration agreement approval RPC.
- Premium charcoal / purple visual system with responsive desktop and mobile layouts.

## Not yet enabled

- Payment checkout, refunds, creator payouts and automated revenue distribution.
- Public creator storefront subscriptions and paid storefront customization.
- Private collaboration workspaces, revision history and file exchange.
- Production copyright dispute workflows and notification delivery.

Payment, payout, subscription and private-workspace modules must be implemented and tested before accepting real payments or launching publicly. Moderator/admin access must be granted through a trusted administrative process; it cannot be self-selected from the public client. The interface must not imply a payment or download succeeded until the server confirms it.

## Supabase setup

This project uses the Supabase project named **music website**. The SQL migration history is versioned under `supabase/migrations`; apply the migrations in filename order to a fresh project before connecting the frontend.

1. Copy `.env.example` to `.env.local`.
2. Set `VITE_SUPABASE_URL` to the project URL.
3. Set `VITE_SUPABASE_PUBLISHABLE_KEY` to the project's publishable key.
4. Run `npm install` and `npm run dev`.

For a hosted build, add the same two variables to the hosting provider's build environment. The GitHub Actions build check does not require credentials because it validates the TypeScript and Vite build only.

Never add a Supabase service-role/secret key or payment secret to a `VITE_` variable, the browser, or the repository.

### Storage buckets

- `track-originals`: private; each creator can access only their own folder.
- `track-previews`: public preview audio, creator-folder uploads.
- `track-covers`: public artwork, creator-folder uploads.

Current upload limits: preview 30 MB, original 50 MB, cover 10 MB.

## Development

```bash
npm install
npm run dev
npm run build
```

The CI workflow runs `npm run build` on pushes to `main`.

## GitHub Pages deployment

The repository includes an automated Pages workflow at `.github/workflows/deploy-pages.yml`.

- One-time setup: open **Settings → Pages → Build and deployment → Source** and select **GitHub Actions**. The connected GitHub integration cannot change this repository-level Pages setting itself.
- After that, every push to `main` builds the Vite app and deploys `dist/` to GitHub Pages.
- The production Vite base path is configured for `/soniqra-music-marketplace/`; local development keeps the normal root path.
- The Pages workflow sets `VITE_SUPABASE_URL` to the SONIQRA Supabase project URL. Add the repository secret `VITE_SUPABASE_PUBLISHABLE_KEY` under **Settings → Secrets and variables → Actions**. The key is injected only during the build and is never committed to source.
- If the publishable-key secret is not configured, the app intentionally falls back to its demo catalogue; sign-in, uploads and live data will not work. After adding or rotating this secret, trigger a fresh Pages deployment (for example, by pushing a new commit) because Vite embeds `VITE_` variables at build time.
- Choose **Settings → Pages → Build and deployment → Source: GitHub Actions** before the first deployment.

The default Pages address for this repository is:
`https://bituponrajbongshi04-del.github.io/soniqra-music-marketplace/`

A custom domain can be connected later in **Settings → Pages → Custom domain**. When using a custom domain, change the Vite base to `/` in the deployment configuration and configure the matching DNS records before switching traffic.
