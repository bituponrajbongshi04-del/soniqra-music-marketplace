# SONIQRA — The Creator Music Economy

A creator-first music marketplace for beats, songs, albums, samples and sound kits.

## Working in this build

- Responsive discovery marketplace with genre and text search.
- Supabase email/password sign-up and sign-in with persistent sessions.
- Live published-track catalogue, creator names, license prices and real audio previews when a public preview file exists.
- Creator studio: upload cover art, preview audio and private original audio; define license prices; submit tracks for review; view upload status.
- Crystal Collab Exchange: publish collaboration opportunities and submit applications.
- Supabase Postgres with Row Level Security, creator-owned storage folders and collaboration agreement approval RPC.
- Premium charcoal / purple visual system with responsive desktop and mobile layouts.

## Not yet enabled

- Payment checkout, refunds, creator payouts and automated revenue distribution.
- Public creator storefront subscriptions and paid storefront customization.
- Admin moderation dashboard and review actions.
- Private collaboration workspaces, revision history and file exchange.
- Production copyright dispute workflows and notification delivery.

These modules must be implemented and tested before accepting real payments or launching publicly. The interface must not imply a payment or download succeeded until the server confirms it.

## Supabase setup

This project uses the Supabase project named **music website**.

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
- Add repository variable `VITE_SUPABASE_URL` and repository secret `VITE_SUPABASE_PUBLISHABLE_KEY` under **Settings → Secrets and variables → Actions**. The build reads these values without committing them to source.
- The Pages workflow attempts to enable GitHub Pages using the Actions deployment source. Choose **Settings → Pages → Build and deployment → Source: GitHub Actions** before the first deployment.

The default Pages address for this repository is:
`https://bituponrajbongshi04-del.github.io/soniqra-music-marketplace/`

A custom domain can be connected later in **Settings → Pages → Custom domain**. When using a custom domain, change the Vite base to `/` in the deployment configuration and configure the matching DNS records before switching traffic.
