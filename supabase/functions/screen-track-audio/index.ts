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
  if (["fake", "ai", "ai_generated", "synthetic", "generated"].includes(normalized)) return true;
  if (["real", "human", "human_made", "not_ai_generated", "authentic"].includes(normalized)) return false;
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
  const detectorKey = Deno.env.get("RESEMBLE_API_KEY");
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
      .from("tracks")
      .select("id,creator_id,original_path,status")
      .eq("id", trackId)
      .maybeSingle();
    if (trackError || !track) return json({ error: "Release not found" }, 404);
    if (track.creator_id !== user.id) return json({ error: "You do not own this release" }, 403);
    if (!["draft", "rejected"].includes(track.status)) {
      return json({ error: "Only your private draft or rejected release can be screened" }, 409);
    }
    if (!track.original_path || !track.original_path.startsWith(user.id + "/")) {
      return json({ error: "The private original master is missing or invalid" }, 422);
    }

    const { data: previous } = await admin
      .from("track_ai_screenings")
      .select("status,provider_request_id")
      .eq("track_id", trackId)
      .maybeSingle();

    if (previous?.status === "flagged") {
      return json({ status: "flagged", is_ai: true, message: "This release was flagged by the AI music detector and remains private." });
    }
    if (!detectorKey) {
      await admin.from("track_ai_screenings").upsert({
        track_id: trackId, creator_id: user.id, detector: "resemble_music_detection",
        status: "error", is_ai: null, error_code: "detector_not_configured",
        result: { message: "The server administrator must configure RESEMBLE_API_KEY." },
        updated_at: new Date().toISOString(),
      });
      return json({ status: "error", error_code: "detector_not_configured", message: "AI screening is not configured yet. Your release is saved privately as a draft and cannot be submitted." });
    }

    let providerResponse: Response;
    if (previous?.status === "pending" && previous.provider_request_id) {
      providerResponse = await fetch(
        "https://app.resemble.ai/api/v2/detect/" + encodeURIComponent(previous.provider_request_id),
        { headers: { Authorization: "Bearer " + detectorKey } },
      );
    } else {
      const { data: signed, error: signedError } = await admin.storage
        .from("track-originals")
        .createSignedUrl(track.original_path, 300);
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
      form.append("name", "SONIQRA release " + trackId);
      providerResponse = await fetch("https://app.resemble.ai/api/v2/detect/music", {
        method: "POST",
        headers: { Authorization: "Bearer " + detectorKey, Prefer: "wait" },
        body: form,
      });
    }

    const payload = await providerResponse.json().catch(() => ({}));
    if (!providerResponse.ok) {
      const providerCode = providerResponse.status === 402
        ? "detector_payment_required"
        : String(payload?.error?.code || payload?.code || "detector_request_failed").slice(0, 100);
      const providerMessage = providerResponse.status === 402
        ? "Resemble AI requires billing/available credits and Deepfake Detection access before it can run this scan."
        : "The AI detection provider could not complete the request.";
      await admin.from("track_ai_screenings").upsert({
        track_id: trackId, creator_id: user.id, detector: "resemble_music_detection",
        status: "error", is_ai: null, error_code: providerCode,
        result: { http_status: providerResponse.status },
        updated_at: new Date().toISOString(),
      });
      return json({
        status: "error",
        error_code: providerCode,
        message: providerResponse.status === 402
          ? providerMessage + " Check your Resemble account billing and enable Deepfake Detection. Your release remains a private draft."
          : "The AI detector could not complete this scan. Your release remains a private draft; retry the scan later.",
      });
    }

    const item = payload?.item ?? payload;
    const requestId = item?.uuid ? String(item.uuid) : (item?.request_id ? String(item.request_id) : null);
    const providerStatus = String(item?.status ?? payload?.status ?? "").toLowerCase();
    const metrics = item?.metrics ?? payload?.metrics ?? {};
    const label = metrics?.label ?? item?.label ?? payload?.label;
    const isAi = classifyLabel(label);
    const scoreRaw = metrics?.aggregated_score ?? metrics?.score ?? item?.ai_score ?? payload?.ai_score;
    const score = typeof scoreRaw === "number" && Number.isFinite(scoreRaw) ? Math.max(0, Math.min(1, scoreRaw)) : null;
    const model = typeof item?.extra_params?.model === "string" ? item.extra_params.model.slice(0, 80) : null;

    if (providerStatus === "processing" || providerStatus === "pending" || providerStatus === "queued") {
      await admin.from("track_ai_screenings").upsert({
        track_id: trackId, creator_id: user.id, detector: "resemble_music_detection",
        status: "pending", is_ai: null, provider_request_id: requestId,
        error_code: null, result: { provider_status: providerStatus },
        updated_at: new Date().toISOString(),
      });
      return json({ status: "pending", message: "AI screening is still processing. Check again in a moment." });
    }

    if (isAi === null) {
      await admin.from("track_ai_screenings").upsert({
        track_id: trackId, creator_id: user.id, detector: "resemble_music_detection",
        status: "error", is_ai: null, provider_request_id: requestId,
        error_code: "unrecognized_detector_result",
        result: { provider_status: providerStatus, label: typeof label === "string" ? label.slice(0, 80) : null },
        updated_at: new Date().toISOString(),
      });
      return json({ status: "error", error_code: "unrecognized_detector_result", message: "The detector returned an unclear result. Your release remains private and requires another scan." });
    }

    const screeningStatus: ScreeningStatus = isAi ? "flagged" : "clear";
    await admin.from("track_ai_screenings").upsert({
      track_id: trackId, creator_id: user.id, detector: "resemble_music_detection",
      status: screeningStatus, is_ai: isAi, ai_score: score,
      detected_model: model, provider_request_id: requestId,
      error_code: null,
      result: { label: String(label), aggregated_score: score },
      updated_at: new Date().toISOString(),
    });

    return json(isAi
      ? { status: "flagged", is_ai: true, ai_score: score, message: "The detector classified this audio as AI-generated. The release is blocked and remains private." }
      : { status: "clear", is_ai: false, ai_score: score, message: "AI audio screening passed. The release can now be submitted for moderation." });
  } catch (error) {
    console.error("screen-track-audio failed", error);
    if (trackId) {
      await admin.from("track_ai_screenings").upsert({
        track_id: trackId, creator_id: user.id, detector: "resemble_music_detection",
        status: "error", is_ai: null, error_code: "internal_screening_error",
        result: {}, updated_at: new Date().toISOString(),
      }).catch(() => undefined);
    }
    return json({ status: "error", error_code: "internal_screening_error", message: "AI screening failed safely. The release was not submitted." });
  }
});
