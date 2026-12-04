import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

type ScreeningStatus = "pending" | "clear" | "flagged" | "error";

function classifyLabel(label: unknown): boolean | null {
  if (typeof label !== "string") return null;
  const normalized = label.toLowerCase().replace(/[ -]/g, "_");
  if (["ai", "fake", "synthetic", "generated", "ai_generated"].includes(normalized)) return true;
  if (["human", "real", "human_made", "authentic", "not_ai_generated"].includes(normalized)) return false;
  return null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return json({ error: "Authentication required" }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const detectorUrl = Deno.env.get("ORPHEA_DETECTOR_URL");
  const detectorToken = Deno.env.get("ORPHEA_DETECTOR_TOKEN");
  if (!supabaseUrl || !anonKey || !serviceKey) return json({ error: "Server configuration is incomplete" }, 500);

  const authClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await authClient.auth.getUser();
  const user = authData.user;
  if (authError || !user) return json({ error: "Invalid session" }, 401);

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let trackId = "";
  try {
    const body = await req.json();
    trackId = typeof body.track_id === "string" ? body.track_id : "";
    if (!/^[0-9a-f-]{36}$/i.test(trackId)) return json({ error: "A valid track_id is required" }, 400);

    const { data: track, error: trackError } = await admin
      .from("tracks").select("id,creator_id,original_path,status").eq("id", trackId).maybeSingle();
    if (trackError || !track) return json({ error: "Release not found" }, 404);
    if (track.creator_id !== user.id) return json({ error: "You do not own this release" }, 403);
    if (!["draft", "rejected"].includes(track.status)) {
      return json({ error: "Only your private draft or rejected release can be screened" }, 409);
    }
    if (!track.original_path || !track.original_path.startsWith(user.id + "/")) {
      return json({ error: "The private original master is missing or invalid" }, 422);
    }

    const { data: previous } = await admin.from("track_ai_screenings")
      .select("status").eq("track_id", trackId).maybeSingle();
    if (previous?.status === "flagged") {
      return json({ status: "flagged", is_ai: true, message: "This release was flagged by the AI music detector and remains private." });
    }

    if (!detectorUrl || !detectorToken) {
      await admin.from("track_ai_screenings").upsert({
        track_id: trackId, creator_id: user.id, detector: "orphea_open_source",
        status: "error", is_ai: null, error_code: "detector_not_configured",
        result: { message: "Configure ORPHEA_DETECTOR_URL and ORPHEA_DETECTOR_TOKEN on the server." },
        updated_at: new Date().toISOString(),
      });
      return json({
        status: "error", error_code: "detector_not_configured",
        message: "The free open-source detector is not connected yet. Your release remains a private draft. The server administrator must finish detector hosting and configuration.",
      });
    }

    const { data: signed, error: signedError } = await admin.storage
      .from("track-originals").createSignedUrl(track.original_path, 300);
    if (signedError || !signed?.signedUrl) {
      return json({ status: "error", error_code: "private_master_unavailable", message: "The private original could not be opened for screening. Your draft remains private." });
    }

    const audioResponse = await fetch(signed.signedUrl);
    if (!audioResponse.ok) {
      return json({ status: "error", error_code: "audio_fetch_failed", message: "The private original could not be fetched for screening. Your draft remains private." });
    }
    const audioBlob = await audioResponse.blob();
    if (audioBlob.size > 50 * 1024 * 1024) {
      return json({ status: "error", error_code: "file_too_large", message: "The original master exceeds the current 50 MB screening limit." });
    }

    const form = new FormData();
    form.append("file", audioBlob, "soniqra-original-audio");
    form.append("track_id", trackId);
    const endpoint = detectorUrl.replace(/\/+$/, "") + "/v1/detect";
    const detectorResponse = await fetch(endpoint, {
      method: "POST",
      headers: { Authorization: "Bearer " + detectorToken },
      body: form,
      signal: AbortSignal.timeout(120_000),
    });
    const payload = await detectorResponse.json().catch(() => ({}));
    if (!detectorResponse.ok) {
      await admin.from("track_ai_screenings").upsert({
        track_id: trackId, creator_id: user.id, detector: "orphea_open_source",
        status: "error", is_ai: null, error_code: "detector_request_failed",
        result: { http_status: detectorResponse.status },
        updated_at: new Date().toISOString(),
      });
      return json({ status: "error", error_code: "detector_request_failed", message: "The free detector service is unavailable or could not analyze this audio. Your release remains private; retry later." });
    }

    // Contract: { label: "human" | "ai", score: 0..1, model?: string }
    const item = payload?.result ?? payload;
    const isAi = classifyLabel(item?.label ?? item?.verdict);
    const rawScore = item?.score ?? item?.ai_score ?? item?.confidence;
    const score = typeof rawScore === "number" && Number.isFinite(rawScore)
      ? Math.max(0, Math.min(1, rawScore)) : null;
    const model = typeof item?.model === "string" ? item.model.slice(0, 80) : "orphea-detect-v1";

    if (isAi === null || score === null) {
      await admin.from("track_ai_screenings").upsert({
        track_id: trackId, creator_id: user.id, detector: "orphea_open_source",
        status: "error", is_ai: null, error_code: "unrecognized_detector_result",
        result: { label: typeof item?.label === "string" ? item.label.slice(0, 80) : null },
        updated_at: new Date().toISOString(),
      });
      return json({ status: "error", error_code: "unrecognized_detector_result", message: "The detector returned an incomplete result. Your release remains private and requires another scan." });
    }

    const screeningStatus: ScreeningStatus = isAi ? "flagged" : "clear";
    await admin.from("track_ai_screenings").upsert({
      track_id: trackId, creator_id: user.id, detector: "orphea_open_source",
      status: screeningStatus, is_ai: isAi, ai_score: score,
      detected_model: model, provider_request_id: null, error_code: null,
      result: { label: isAi ? "ai" : "human", score, model },
      updated_at: new Date().toISOString(),
    });

    return json(isAi
      ? { status: "flagged", is_ai: true, ai_score: score, message: "The open-source detector flagged this audio as potentially AI-generated. The release remains private and requires staff review." }
      : { status: "clear", is_ai: false, ai_score: score, message: "The open-source AI music screening completed. The release can now be submitted for moderation." });
  } catch (error) {
    console.error("screen-track-audio failed", error);
    if (trackId) {
      await admin.from("track_ai_screenings").upsert({
        track_id: trackId, creator_id: user.id, detector: "orphea_open_source",
        status: "error", is_ai: null, error_code: "internal_screening_error",
        result: {}, updated_at: new Date().toISOString(),
      }).catch(() => undefined);
    }
    return json({ status: "error", error_code: "internal_screening_error", message: "AI screening failed safely. The release was not submitted." });
  }
});
