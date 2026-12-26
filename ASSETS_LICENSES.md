# Asset & Tool Licenses

This document tracks all artwork, fonts, audio, and runtime tools bundled or invoked by StoryRig Studio.

| Component / Asset | Source / Author | License | Notes |
| --- | --- | --- | --- |
| Procedural 2D Character & Animal Rigs (`src/lib/rigRenderer.ts`, `src/lib/animalRigs.ts`, `src/lib/ikKinematics.ts`) | Project-original procedural vector canvas code & 2-bone IK solver | Repository license | Zero third-party image/vector sprite dependencies |
| Procedural Scene Props & Explainer Graphics (`src/lib/propRenderer.ts`, `src/lib/explainerRenderer.ts`) | Project-original procedural vector canvas code | Repository license | Props, coin jars, charts, comparison scales, brain & callout graphics |
| Procedural Music & SFX Synthesizer (`src/lib/audioEngine.ts`, `scripts/generate-tts-and-lipsync.py`) | Project-original Web Audio / sine oscillator synthesis | Repository license | No external WAV sample packs used |
| UI & Caption Fonts (`Plus Jakarta Sans`, `DM Sans`, `JetBrains Mono`) | Google Fonts (SIL Open Font License 1.1) | OFL-1.1 | Loaded in web UI; system sans-serif fallback in headless Chromium if offline |
| `lucide-react` | Lucide Contributors | ISC | UI iconography |
| `jszip` | Stuart Knightley & contributors | MIT / GPLv3 | Client-side setup bundle ZIP archive |
| `esbuild` | Evan Wallace | MIT | Bundles `src/lib/headlessRendererEntry.ts` for headless frame rendering |
| `playwright` & Headless Chromium | Microsoft / Chromium Authors | Apache-2.0 / BSD-3-Clause | Runs real canvas renderer headlessly in CI/local export |
| `ffmpeg` / `ffprobe` | FFmpeg team | LGPL / GPL (per system build) | Video encoding, concat, muxing, and output stream verification |
| `kokoro` (`hexgrad/Kokoro-82M`) | Hexgrad / Kokoro contributors | Apache-2.0 | Default open-source neural TTS in CI / local batch pipeline |
| `rhubarb-lip-sync` | Daniel S. Wolf | BSD-2-Clause | Phonetic Preston Blair mouth-shape alignment on rendered WAV clips (optional binary, falls back cleanly to waveform acoustic estimator) |
| `edge-tts` | Microsoft Edge online TTS wrapper (`rany2/edge-tts`) | LGPL-3.0 (wrapper) | Optional online TTS fallback; relies on Microsoft Edge TTS service availability |
| `piper` (optional) | Rhasspy / OHF-Voice (`piper`) | MIT | Optional offline local neural TTS when user supplies a voice model |
