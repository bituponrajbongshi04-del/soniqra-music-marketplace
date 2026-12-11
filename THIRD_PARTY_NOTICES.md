# Third-party notices

## Orphea Detect v1
- Source: https://huggingface.co/OrpheaLabs/orphea-detect-v1
- License: MIT
- Use in Soniqra: primary server-side AI-origin signal through the public Orphea Gradio Space.
- Scope limitation: the published model card describes training on MusicGen-small outputs and a 30-second audio window. It does not establish reliable coverage of every current generator.

## AI Music Detector / fakeprint
- Model: https://huggingface.co/lofcz/ai-music-detector
- Source implementation: https://github.com/lofcz/ai-music-detector
- License: MIT (model card and repository).
- Use in Soniqra: secondary server-side spectral fakeprint probability. The model is fetched from the public Hugging Face model repository at runtime; no paid inference endpoint or API key is used.
- Scope limitation: its published model card targets Suno up to v5 and Udio up to v1.5, uses a 16 kHz / 1–8 kHz spectral feature pipeline, and says it needs retraining as generators evolve. Soniqra uses a 30-second CPU-bounded scan and a conservative 0.65 human-review threshold; this is not the model author's full benchmark setup.

## @audio/decode
- Package: https://www.npmjs.com/package/@audio/decode
- License: MIT package; codec packages may carry their own third-party licenses. The deployed MP3/FLAC/OGG codec modules retain their upstream notices and licenses.
- Use in Soniqra: server-side decoding of creator-uploaded audio for the secondary fakeprint check.

## Soniqra sample self-check
- The local sample overlap self-check is Soniqra-authored code. It compares only the two audio files selected by the creator in their browser and does not upload them.
- It is not a global copyright database or legal clearance service. No third-party sample library is bundled.

## @audio/resample-polyphase
- Package: https://www.npmjs.com/package/@audio/resample-polyphase
- License: MIT.
- Use in Soniqra: anti-aliased 44.1/48 kHz to 16 kHz conversion for the fakeprint model's published feature pipeline.

## Soniqra catalogue acoustic-signature matching
- The compact 16-band spectral signature and sliding sequence matcher are Soniqra-authored code.
- It compares up to the 200 most recently scanned catalogue releases and flags high-similarity 2.56-second passages for human review.
- It is a near-duplicate signal, not a global music search, sample ownership database, or legal infringement decision.

## SONIQRA curated sample reference index
- The index stores only compact spectral fingerprints and rights-holder/source notes, not the original audio.
- Administrators must attest that they own the reference or have permission to index it.
- New releases are compared against active references; high-similarity matches enter human review.
- The index is not a global copyright registry and cannot establish infringement or ownership.
