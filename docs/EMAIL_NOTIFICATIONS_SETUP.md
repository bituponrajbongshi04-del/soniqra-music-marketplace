# SONIQRA email notifications setup

SONIQRA creates an in-app notification for supported account events and queues a transactional email for the same recipient. The Supabase Edge Function `send-notification-emails` processes the queue every minute. Delivery failures are retried with backoff; jobs stop after five attempts and remain visible in `public.email_outbox`.

## Current website and no-domain testing

The website link is already set to the current GitHub Pages deployment:

`https://bituponrajbongshi04-del.github.io/soniqra-music-marketplace/`

You do not need to buy a website domain to test email notifications. If `RESEND_FROM_EMAIL` is not set, the worker now uses Resend's shared test sender:

`SONIQRA <onboarding@resend.dev>`

**Resend test-sender restriction:** Resend only allows test-sender delivery to recipient addresses that have been verified in your Resend account. This is for controlled testing, not mass delivery to all registered users. When a custom domain is connected later, set `RESEND_FROM_EMAIL` to a sender on that verified domain and delivery can be enabled for all users according to the provider's policies.

## One required setup step for testing

1. Create/sign in to a Resend account.
2. Verify the test recipient email address in Resend.
3. Create a Resend API key.
4. Open the Supabase project dashboard: **Project Settings / Edge Functions / Secrets** (or **Edge Functions / Secrets**, depending on dashboard layout).
5. Add this secret:

| Secret | Value |
| --- | --- |
| `RESEND_API_KEY` | Your Resend API key |

Optional secrets:

| Secret | Value |
| --- | --- |
| `RESEND_FROM_EMAIL` | Omit for test sender; later use `SONIQRA <notifications@your-verified-domain.com>` |
| `SONIQRA_SITE_URL` | Current GitHub Pages URL shown above (already the worker default) |

Never add the Resend key to a `VITE_*` variable, frontend code, GitHub, or a chat message.

## Events covered

- Release submitted, scheduled, approved/published, and rejected (where a release status event is generated).
- Collaboration applications, application decisions, and agreement approvals through existing in-app notification events.
- Purchase confirmations and creator sale notifications when payment events are enabled and create an in-app notification.
- Active admin announcements and announcement edits.
- Creator username/display-name changes.
- Challenge entry approval/rejection and challenge completion/cancellation.

Any feature that inserts a row into `public.notifications` is automatically queued for email delivery.

## Operations

- Queue table: `public.email_outbox` (service-role only).
- Worker: `supabase/functions/send-notification-emails/index.ts`.
- Schedule: `soniqra-email-notification-worker`, every minute.
- Delivery status values: `pending`, `sending`, `sent`, `failed`.
- The worker processes up to 20 emails per run and retries transient errors up to five attempts.
