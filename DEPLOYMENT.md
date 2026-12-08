# SONIQRA production deployment

## Recommended host

Use Netlify's Free plan for the early commercial launch. Netlify currently states that its Free plan permits commercial projects, within its monthly credit allowance. GitHub Pages must remain a development preview only: GitHub explicitly disallows using Pages to run an online business or e-commerce site.

## Connect the repository

1. Create/sign in to a Netlify account.
2. Choose **Add new project → Import an existing project → GitHub**.
3. Select `bituponrajbongshi04-del/soniqra-music-marketplace` and the `main` branch.
4. Netlify reads `netlify.toml`: build command `npm run build`, publish directory `dist`.
5. In the site's environment variables, add `VITE_SUPABASE_PUBLISHABLE_KEY` using the project's **publishable** key from Supabase Settings → API Keys.
6. Keep the existing `VITE_SUPABASE_URL` configured in `netlify.toml`.
7. Never put a Supabase `service_role` / secret key in a `VITE_*` variable or frontend environment.

## After the first Netlify deploy

1. Copy the final `*.netlify.app` domain.
2. In Supabase Authentication → URL Configuration, set the Site URL and add the Netlify domain to allowed Redirect URLs. Keep localhost only for development.
3. Test sign-up, sign-in, password recovery, creator uploads, public previews, private original storage, and admin login on the Netlify domain.
4. Only after these checks should the UPI QR settings be enabled in Admin Operations.
5. When Netlify is confirmed live, disable the GitHub Pages deployment workflow so the old GitHub Pages URL is no longer treated as the production storefront.

## Current payment model

Manual UPI checkout is implemented but disabled until the admin supplies a UPI ID, payee name, and QR image. Admins must verify the actual bank/UPI credit before approving an order. Payment screenshots alone are not settlement proof.

## Current audio licence limits

For launch, select one matching MP3 or WAV master per release. Trackout, exclusive, and custom-quote sales are disabled until their separate delivery and rights workflows are implemented. The public preview must be a short, watermarked preview; keep the full master in the private original bucket.
