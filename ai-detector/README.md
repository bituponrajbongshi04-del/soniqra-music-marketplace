# SONIQRA open-source AI music detector bridge

SONIQRA now expects a self-hosted Orphea-compatible detector service instead of Resemble AI. The model is MIT-licensed and can be run on infrastructure you control. Its published model card says it was trained on MusicGen-small and has not been validated for Suno, Udio, or newer generators. Treat every score as probabilistic evidence, never proof of authorship.

## Detector HTTP contract

The Supabase Edge Function calls:

- `POST {ORPHEA_DETECTOR_URL}/v1/detect`
- Header: `Authorization: Bearer <ORPHEA_DETECTOR_TOKEN>`
- Multipart fields: `file` (private original audio), `track_id`

The service must respond with JSON:

```json
{
  "label": "human",
  "score": 0.91,
  "model": "orphea-detect-v1"
}
```

`label` must be exactly `human` or `ai`; `score` must be a numeric confidence from 0 to 1. The bridge rejects missing/unknown labels or scores and keeps the release private. The service must not persist uploaded audio or expose it publicly.

## Supabase Edge Function secrets

Set these server-side secrets (never as Vite/browser variables):

- `ORPHEA_DETECTOR_URL`: base HTTPS URL of your private detector API, without a trailing slash.
- `ORPHEA_DETECTOR_TOKEN`: long random bearer token shared with that API.

The bridge appends `/v1/detect`. Do not expose the token in the browser or commit it.

## Deployment status

The Supabase bridge is deployed separately. The model host is **not yet deployed**. Until both secrets point to a live, authenticated service that implements the contract above, screening returns `detector_not_configured` and all new releases stay private. Do not set a public demo URL as a production endpoint without confirming its API contract, privacy, availability, and commercial-use terms.

## Model limitations

The Orphea v1 model card identifies a MobileNetV3-Small classifier trained on MusicGen-small outputs. It explicitly says Suno/Udio and other generators are not yet validated, and audio processing can degrade performance. For that reason, a flagged result should trigger a human moderation/appeal path, not an automatic accusation or permanent account penalty. A clear result is only a screening signal, not proof of human authorship.

Model: https://huggingface.co/OrpheaLabs/orphea-detect-v1
Code: https://github.com/ElleFife/orphea-detect
