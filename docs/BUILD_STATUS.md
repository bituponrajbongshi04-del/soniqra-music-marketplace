# Build status

## Available in the current frontend foundation
- Responsive SONIQRA marketplace shell and visual identity
- Discover / Beats navigation and client-side genre/search filtering
- Sample beat cards with play-preview UI state and save state
- Cart selection UI (no payment processing)
- Collab Exchange concept screen and creator workspace placeholders
- Mobile navigation and responsive layouts

## Not connected yet
- Supabase project, Auth, database and Storage
- Real audio upload, streaming previews and signed downloads
- Creator onboarding, profile editing and storefront subscriptions
- Checkout, payment webhooks, refunds, commissions and payouts
- Admin moderation and audit-log interface
- Real-time private collaboration rooms, file revisions and agreement approval workflow

## Before production
1. Create a Supabase project and apply `supabase/migrations/0001_initial_schema.sql`.
2. Configure `.env.local` from `.env.example` with the project URL and anon key only.
3. Add server-side functions for checkout, verified payment webhooks, signed download URLs, subscription changes and payout workflows.
4. Add integration tests for Row Level Security and collaboration permissions.
5. Replace demo marketplace content with database-backed records and real audio preview files.

Never expose service-role keys or payment provider secrets to the browser. The SQL migration intentionally keeps purchase and subscription writes server-only.
