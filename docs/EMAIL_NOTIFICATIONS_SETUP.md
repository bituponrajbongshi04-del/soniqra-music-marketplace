# SONIQRA email notifications setup

SONIQRA creates an in-app notification for supported account events and queues a transactional email for the same recipient. The Supabase Edge Function `send-notification-emails` processes the queue every minute. Delivery failures are retried with backoff; jobs stop after five attempts and remain visible in `public.email_outbox`.

## Configure the email sender

Email delivery remains paused until a verified sender is configured.

1. Create a Resend account and add a domain you own.
2. Add the DNS records Resend provides, then wait for the domain to show as verified.
3. Create a Resend API key.
4. Open the Supabase project dashboard: **Project Settings / Edge Functions / Secrets** (or **Edge Functions / Secrets**, depending on dashboard layout).
5. Add these secrets:

| Secret | Value |
| --- | --- |
| `RESEND_API_KEY` | Your Resend API key |
| `RESEND_FROM_EMAIL` | `SONIQRA <notifications@your-verified-domain.com>` |
| `SONIQRA_SITE_URL` | `https://bituponrajbongshi04-del.github.io/soniqra-music-marketplace/` |

Never add the Resend key to a `VITE_*` variable, frontend code, GitHub, or a chat message.

The Resend test sender `onboarding@resend.dev` is only suitable for test delivery to an allowed/verified recipient; it is not a production sender for all SONIQRA users. Use a domain you control for production.

## Events covered

- Release submitted, scheduled, approved/published, and rejected (existing review decision notifications).
- Collaboration applications, application decisions, and agreement approvals.
- Purchase confirmations and creator sale notifications (when payment events are enabled).
- Active admin announcements and announcement edits.
- Creator username/display-name changes.
- Challenge entry approval/rejection and challenge completion/cancellation.

Any future feature can use the same email pipeline by inserting a row into `public.notifications`; the outbox trigger queues the email automatically.

## Operations

- Queue table: `public.email_outbox` (service-role only).
- Worker: `supabase/functions/send-notification-emails/index.ts`.
- Schedule: `soniqra-email-notification-worker`, every minute.
- Delivery status values: `pending`, `sending`, `sent`, `failed`.
- The worker processes up to 20 emails per run and retries transient errors up to five attempts.
