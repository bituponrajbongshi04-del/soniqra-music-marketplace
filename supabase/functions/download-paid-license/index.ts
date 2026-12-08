import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return json({ error: "Authentication required" }, 401);

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceKey) return json({ error: "Server configuration is incomplete" }, 500);

  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await userClient.auth.getUser();
  if (authError || !authData.user) return json({ error: "Invalid session" }, 401);

  try {
    const body = await req.json();
    const purchaseId = typeof body.purchase_id === "string" ? body.purchase_id : "";
    if (!/^[0-9a-f-]{36}$/i.test(purchaseId)) return json({ error: "A valid purchase_id is required" }, 400);

    // The caller-scoped RPC checks buyer ownership and payment_status='paid'.
    const { data: entitlement, error: entitlementError } = await userClient.rpc(
      "get_paid_purchase_download", { p_purchase_id: purchaseId },
    );
    if (entitlementError || !entitlement?.path || entitlement.bucket !== "track-originals") {
      return json({ error: entitlementError?.message || "Verified paid purchase not found" }, 403);
    }

    const serviceClient = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: signed, error: signError } = await serviceClient.storage
      .from("track-originals").createSignedUrl(entitlement.path, 120);
    if (signError || !signed?.signedUrl) return json({ error: "The licensed master could not be prepared" }, 503);

    return json({ signed_url: signed.signedUrl, title: entitlement.title || "SONIQRA licensed audio", expires_in: 120 });
  } catch {
    return json({ error: "The download request could not be completed" }, 400);
  }
});
