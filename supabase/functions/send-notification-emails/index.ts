import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char] ?? char);
}

function emailMarkup(title: string, body: string, siteUrl: string, recipient: string): string {
  const safeTitle = escapeHtml(title);
  const safeBody = escapeHtml(body);
  const safeUrl = escapeHtml(siteUrl);
  const safeRecipient = escapeHtml(recipient);
  return `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#f4f5f8;font-family:Arial,Helvetica,sans-serif;color:#171923">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f5f8;padding:32px 12px"><tr><td align="center">
<table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background:#fff;border-radius:18px;overflow:hidden">
<tr><td style="background:#11121a;padding:26px 32px;color:#fff"><div style="font-size:23px;font-weight:800;letter-spacing:1px">SONIQRA<span style="color:#9a82ff">.</span></div><div style="font-size:10px;letter-spacing:2px;color:#b9bac5;margin-top:5px">THE CREATOR MUSIC ECONOMY</div></td></tr>
<tr><td style="padding:34px 32px"><p style="font-size:12px;letter-spacing:1.5px;color:#77798a;font-weight:700;margin:0 0 12px">ACCOUNT UPDATE</p>
<h1 style="font-size:25px;line-height:1.25;margin:0 0 16px;color:#171923">${safeTitle}</h1>
<p style="font-size:15px;line-height:1.7;color:#505363;margin:0 0 26px;white-space:pre-line">${safeBody}</p>
<a href="${safeUrl}" style="display:inline-block;background:#7258df;color:#fff;text-decoration:none;font-weight:700;padding:13px 22px;border-radius:9px">Open SONIQRA</a>
<p style="font-size:12px;color:#8a8c99;margin:28px 0 0">This update was sent to ${safeRecipient} because of activity on your SONIQRA account.</p></td></tr>
<tr><td style="padding:18px 32px;background:#fafaff;border-top:1px solid #eeeef4;color:#8a8c99;font-size:11px;line-height:1.6">© 2026 SONIQRA. Built for the ones who create.<br>If you did not expect this message, you can safely ignore it.</td></tr>
</table></td></tr></table></body></html>`;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const validApiKeys = [
    Deno.env.get("SUPABASE_ANON_KEY"),
    Deno.env.get("SUPABASE_PUBLISHABLE_KEY"),
    "sb_publishable_lCQI3Ryx1Dg3aiV9vznXfQ_R6Ax08-n",
  ].filter((value): value is string => Boolean(value));
  const suppliedApiKey = req.headers.get("apikey");
  if (!suppliedApiKey || !validApiKeys.includes(suppliedApiKey)) {
    return json({ error: "Worker invocation not authorized" }, 401);
  }
  if (!supabaseUrl || !serviceKey) return json({ error: "Supabase server configuration is incomplete" }, 500);

  const resendKey = Deno.env.get("RESEND_API_KEY");
  // Resend's shared test sender works without owning a domain, but Resend
  // restricts delivery to recipient addresses verified in that Resend account.
  const fromEmail = Deno.env.get("RESEND_FROM_EMAIL") || "SONIQRA <onboarding@resend.dev>";
  if (!resendKey) {
    return json({ error: "Email delivery is not configured. Add RESEND_API_KEY to Supabase Edge Function secrets. For testing, RESEND_FROM_EMAIL can stay unset and the Resend test sender will be used." }, 503);
  }

  const siteUrl = (Deno.env.get("SONIQRA_SITE_URL") || "https://bituponrajbongshi04-del.github.io/soniqra-music-marketplace/").replace(/\/$/, "/");
  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  const { data: jobs, error: claimError } = await admin.rpc("claim_email_outbox", { p_limit: 20 });
  if (claimError) return json({ error: "Could not claim email jobs", detail: claimError.message }, 500);

  let sent = 0;
  let failed = 0;
  for (const job of jobs ?? []) {
    try {
      const { data: notice, error: noticeError } = await admin.from("notifications")
        .select("id,title,body,created_at").eq("id", job.notification_id).maybeSingle();
      if (noticeError || !notice) throw new Error(noticeError?.message || "Notification record not found");

      const { data: userResult, error: userError } = await admin.auth.admin.getUserById(job.recipient_id);
      if (userError) throw new Error(userError.message);
      const recipient = userResult.user?.email;
      if (!recipient) throw new Error("Recipient account has no email address");

      const subject = `SONIQRA · ${String(notice.title || "Account update").slice(0, 150)}`;
      const html = emailMarkup(String(notice.title || "Your SONIQRA update"), String(notice.body || ""), siteUrl, recipient);
      const textBody = `${notice.title || "SONIQRA account update"}\n\n${notice.body || ""}\n\nOpen SONIQRA: ${siteUrl}\n\nThis message was sent because of activity on your SONIQRA account.`;

      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { "Authorization": `Bearer ${resendKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: fromEmail, to: [recipient], subject, html, text: textBody }),
        signal: AbortSignal.timeout(20000),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(`Resend HTTP ${response.status}: ${JSON.stringify(result).slice(0, 400)}`);

      const { error: updateError } = await admin.from("email_outbox").update({
        status: "sent", provider_message_id: typeof result.id === "string" ? result.id : null,
        last_error: null, sent_at: new Date().toISOString(), updated_at: new Date().toISOString(),
      }).eq("id", job.id);
      if (updateError) throw new Error("Email sent but queue status update failed: " + updateError.message);
      sent++;
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      const permanentlyFailed = Number(job.attempts) >= 5;
      const retryMinutes = Math.min(60, 2 ** Math.max(1, Number(job.attempts) || 1));
      await admin.from("email_outbox").update({
        status: permanentlyFailed ? "failed" : "pending",
        next_attempt_at: new Date(Date.now() + retryMinutes * 60_000).toISOString(),
        last_error: message.slice(0, 500), updated_at: new Date().toISOString(),
      }).eq("id", job.id);
      failed++;
    }
  }

  return json({ processed: (jobs ?? []).length, sent, failed });
});
