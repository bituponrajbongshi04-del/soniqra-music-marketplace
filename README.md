# SONIQRA — The Creator Music Economy

A creator-first music marketplace for beats, songs, albums, samples and sound kits.

## Product modules
- Public marketplace with search, discovery and creator profiles
- Creator storefronts and subscription-gated customization
- Audio previews and tiered licensing (MP3, WAV, Premium, Trackout, Exclusive, Custom)
- Creator dashboard for uploads, sales, analytics, earnings and payouts
- Crystal Collab Exchange for collaboration listings, applications, private workspaces, revisions, milestones and explicitly approved revenue splits
- Admin console for moderation, users, payments, commissions, subscriptions, payouts, promotions, copyright reports, staff roles and audit logs

## Design direction
Premium Liquid Glass / crystal transparency, charcoal surfaces, purple/electric-blue/silver accents, responsive layouts and light/dark themes.

## Security principles
- Supabase Auth with role-aware access
- Row Level Security for every user-owned table
- Private storage for original audio and signed, expiring download URLs
- Payment webhook signature verification; never trust client-side payment status
- Copyright reporting, moderation trails and admin audit logs
- No API keys or service-role secrets in browser code

## Planned stack
React + TypeScript + Vite, Supabase (Auth, Postgres, Storage, RLS). Payment provider integration will be added after credentials and business requirements are confirmed.

## Development
Install dependencies with `npm install`, start with `npm run dev`, and build with `npm run build`.

This repository is the initial application foundation. Production payments, payouts, licensing enforcement and collaboration revenue distribution require backend configuration and end-to-end testing before launch.
