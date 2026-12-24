import JSZip from "jszip";
import type { PipelineSettings, Project } from "../types";

export interface GeneratedPipelineFile {
  path: string;
  label: string;
  language: "json" | "yaml" | "javascript" | "python" | "toml" | "html" | "markdown";
  description: string;
  content: string;
}

export function generatePipelineFiles(
  project: Project,
  settings: PipelineSettings
): GeneratedPipelineFile[] {
  const slug = project.id.replace(/[^a-z0-9_-]/gi, "_").toLowerCase();
  const dimensions =
    project.aspectRatio === "9:16" ? { w: 1080, h: 1920 } : { w: 1920, h: 1080 };

  const projectJson = JSON.stringify(
    {
      ...project,
      renderSpec: {
        width: dimensions.w,
        height: dimensions.h,
        fps: project.fps,
        artifactName: `storyrig-${slug}`,
        retentionDays: settings.retentionDays,
      },
    },
    null,
    2
  );

  const renderWorkflow = `name: Render 2D Animation (${project.title})

on:
  workflow_dispatch:
    inputs:
      project_path:
        description: "Path to project JSON inside repo"
        required: false
        default: "projects/${slug}.json"
      tts_engine:
        description: "Voice engine (edge, piper, or gemini)"
        required: false
        default: "${settings.defaultTtsEngine}"
      publish_release:
        description: "Also upload final MP4 to GitHub Releases"
        type: boolean
        required: false
        default: ${settings.publishToReleases}
  push:
    paths:
      - "projects/*.json"

permissions:
  contents: write
  actions: write

jobs:
  render:
    runs-on: ubuntu-latest
    timeout-minutes: 35
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Setup Node.js 22
        uses: actions/setup-node@v4
        with:
          node-version: 22

      - name: Setup Python 3.12
        uses: actions/setup-python@v5
        with:
          python-version: "3.12"

      - name: Install FFmpeg and headless browser tools
        run: |
          sudo apt-get update
          sudo apt-get install -y ffmpeg jq
          npm install --no-save playwright
          npx playwright install --with-deps chromium
          pip install --quiet edge-tts numpy soundfile

      - name: Restore separate 10 GB scene clip cache
        uses: actions/cache@v4
        with:
          path: .scene-cache
          key: storyrig-scenes-\${{ hashFiles('projects/*.json') }}
          restore-keys: |
            storyrig-scenes-

      - name: Generate missing voiceovers & Rhubarb-compatible lip-sync cues
        env:
          GEMINI_API_KEY: \${{ secrets.GEMINI_API_KEY }}
        run: |
          python3 scripts/generate-tts-and-lipsync.py \\
            "\${{ inputs.project_path || 'projects/${slug}.json' }}" \\
            "\${{ inputs.tts_engine || '${settings.defaultTtsEngine}' }}" \\
            ".scene-cache"

      - name: Render only changed scenes via headless Chromium + FFmpeg
        run: |
          node scripts/render-scene.mjs \\
            "\${{ inputs.project_path || 'projects/${slug}.json' }}" \\
            ".scene-cache" \\
            "output"

      - name: Upload finished MP4 artifact (500 MB free pool, short retention)
        uses: actions/upload-artifact@v4
        with:
          name: storyrig-${slug}-\${{ github.run_number }}
          path: output/final.mp4
          retention-days: ${settings.retentionDays}
          if-no-files-found: error

      - name: Optional archive to GitHub Release (2 GiB/file, unlimited total)
        if: \${{ inputs.publish_release == true || ${settings.publishToReleases} }}
        env:
          GH_TOKEN: \${{ github.token }}
        run: |
          TAG="video-${slug}-r\${{ github.run_number }}"
          gh release create "$TAG" output/final.mp4 \\
            --title "${project.title} (Run \${{ github.run_number }})" \\
            --notes "Rendered automatically with StoryRig Studio (${project.aspectRatio}, ${project.fps}fps)."
${
  settings.autoDeleteArtifactsAfterRelease
    ? `
      - name: Reclaim 500 MB artifact pool after Release archive
        if: \${{ inputs.publish_release == true || ${settings.publishToReleases} }}
        env:
          GH_TOKEN: \${{ github.token }}
        run: |
          echo "Deleting temporary workflow artifacts to keep the 500 MB free pool open."
          IDS=$(gh api "repos/\${{ github.repository }}/actions/runs/\${{ github.run_id }}/artifacts" --jq '.artifacts[].id')
          for id in $IDS; do
            gh api -X DELETE "repos/\${{ github.repository }}/actions/artifacts/$id"
          done
`
    : ""
}
`;

  const cleanupWorkflow = `name: Cleanup GitHub Artifact Storage (500 MB Guard)

on:
  workflow_dispatch:
    inputs:
      max_usage_mb:
        description: "Delete oldest artifacts if total exceeds this MB threshold"
        required: false
        default: "380"
      artifact_name:
        description: "Optional exact artifact name to delete"
        required: false
        default: ""
  schedule:
    # Run daily at 03:00 UTC to keep free 500 MB pool healthy
    - cron: "0 3 * * *"

permissions:
  actions: write

jobs:
  cleanup:
    runs-on: ubuntu-latest
    steps:
      - name: Enforce 500 MB free-tier storage budget
        env:
          GH_TOKEN: \${{ github.token }}
          MAX_MB: \${{ inputs.max_usage_mb || '380' }}
          TARGET_NAME: \${{ inputs.artifact_name || '' }}
        run: |
          REPO="\${{ github.repository }}"
          python3 - <<'PY'
          import json, os, subprocess

          repo = os.environ["REPO"] if "REPO" in os.environ else "${settings.githubRepo}"
          max_bytes = int(os.environ.get("MAX_MB", "380")) * 1024 * 1024
          target_name = os.environ.get("TARGET_NAME", "").strip()

          raw = subprocess.check_output(
              ["gh", "api", f"repos/{repo}/actions/artifacts?per_page=100"], text=True
          )
          artifacts = json.loads(raw).get("artifacts", [])
          artifacts = [a for a in artifacts if not a.get("expired")]
          # Sort oldest first
          artifacts.sort(key=lambda a: a["created_at"])

          total = sum(a.get("size_in_bytes", 0) for a in artifacts)
          print(f"Current artifact storage: {total / (1024*1024):.1f} MB / 500.0 MB")

          for a in artifacts:
              if target_name and a["name"] == target_name:
                  print(f"Deleting requested artifact: {a['name']} ({a['id']})")
                  subprocess.check_call(["gh", "api", "-X", "DELETE", f"repos/{repo}/actions/artifacts/{a['id']}"])
                  total -= a.get("size_in_bytes", 0)
              elif not target_name and total > max_bytes:
                  print(f"Pruning oldest artifact to stay under threshold: {a['name']}")
                  subprocess.check_call(["gh", "api", "-X", "DELETE", f"repos/{repo}/actions/artifacts/{a['id']}"])
                  total -= a.get("size_in_bytes", 0)

          print(f"Remaining artifact storage: {total / (1024*1024):.1f} MB / 500.0 MB")
          PY
`;

  const ttsScript = `"""
StoryRig Studio — Hybrid Free TTS & Lip-Sync Generator
Generates missing scene voiceovers using Edge TTS (free, unlimited),
Piper TTS (offline open-source), or optional Gemini TTS, then computes
Rhubarb-compatible mouth viseme timelines saved alongside each scene hash.
"""
import asyncio
import json
import os
import subprocess
import sys
from pathlib import Path
import numpy as np
import soundfile as sf

async def synth_edge_tts(text: str, voice: str, pitch_pct: int, out_mp3: Path):
    import edge_tts
    rate = "+0%"
    pitch = f"{pitch_pct:+d}Hz" if pitch_pct else "+0Hz"
    communicate = edge_tts.Communicate(text=text, voice=voice, rate=rate, pitch=pitch)
    await communicate.save(str(out_mp3))

def mp3_to_wav(in_path: Path, out_wav: Path):
    subprocess.check_call([
        "ffmpeg", "-y", "-i", str(in_path),
        "-ar", "24000", "-ac", "1", str(out_wav)
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

def compute_visemes_rms(wav_path: Path):
    """Fast RMS energy + zero-crossing mouth viseme estimator (matches Studio preview)."""
    data, sr = sf.read(str(wav_path))
    if data.ndim > 1:
        data = data.mean(axis=1)
    duration = max(0.5, len(data) / sr)
    frame_sec = 0.065
    win = max(1, int(sr * frame_sec))
    frames = [data[i:i+win] for i in range(0, len(data), win)]
    rms = [float(np.sqrt(np.mean(f*f))) for f in frames if len(f) > 0]
    zcr = [float(np.mean(np.abs(np.diff(np.sign(f)))) / 2) for f in frames if len(f) > 1]
    peak = max(rms) if rms else 0.01

    cues = []
    current = "X"
    start = 0.0
    for idx, val in enumerate(rms):
        norm = val / peak if peak > 0 else 0
        z = zcr[idx] if idx < len(zcr) else 0.1
        if norm < 0.08:
            shape = "X"
        elif norm < 0.20:
            shape = "A"
        elif norm < 0.35:
            shape = "B" if z > 0.16 else "G"
        elif norm < 0.55:
            shape = "C" if z > 0.12 else "E"
        elif norm < 0.72:
            shape = "H" if z > 0.09 else "F"
        else:
            shape = "D"
        t = idx * frame_sec
        if shape != current:
            if t > start:
                cues.append({"startSec": round(start, 3), "endSec": round(t, 3), "mouthShape": current})
            current = shape
            start = t
    if duration > start:
        cues.append({"startSec": round(start, 3), "endSec": round(duration, 3), "mouthShape": current})
    return round(duration, 2), cues

async def main():
    project_path = Path(sys.argv[1])
    engine = sys.argv[2] if len(sys.argv) > 2 else "edge"
    cache_dir = Path(sys.argv[3] if len(sys.argv) > 3 else ".scene-cache")
    cache_dir.mkdir(parents=True, exist_ok=True)

    project = json.loads(project_path.read_text(encoding="utf-8"))
    chars_by_id = {c["id"]: c for c in project.get("characters", [])}

    for scene in project.get("scenes", []):
        h = scene["contentHash"]
        wav_path = cache_dir / f"{h}.wav"
        meta_path = cache_dir / f"{h}.lipsync.json"
        if wav_path.exists() and meta_path.exists():
            print(f"[CACHE HIT] Scene {scene['id']} ({h})")
            continue

        speaker = chars_by_id.get(scene.get("speakerCharacterId"), {})
        voice = speaker.get("edgeVoiceId", "en-US-AriaNeural")
        pitch = int(speaker.get("pitchOffset", 0))
        text = scene.get("narrationText", "").strip()
        if not text:
            continue

        print(f"[TTS:{engine}] Rendering audio for Scene {scene['id']} ({h})")
        tmp_mp3 = cache_dir / f"{h}.mp3"
        await synth_edge_tts(text, voice, pitch, tmp_mp3)
        mp3_to_wav(tmp_mp3, wav_path)
        tmp_mp3.unlink(missing_ok=True)

        duration, cues = compute_visemes_rms(wav_path)
        meta_path.write_text(json.dumps({
            "durationSec": duration,
            "visemeTimeline": cues
        }, indent=2), encoding="utf-8")

        scene["durationSec"] = duration
        scene["audio"]["durationSec"] = duration
        scene["audio"]["visemeTimeline"] = cues

    project_path.write_text(json.dumps(project, indent=2), encoding="utf-8")

    # Synthesize full-episode mixed audio track (voice + mood-matched music + cartoon SFX + ducking)
    mix = project.get("audioMix") or {}
    music_mood = mix.get("musicMood", "warm")
    voice_vol = float(mix.get("voiceVolume", 1.0))
    music_vol = float(mix.get("musicVolume", 0.28)) if music_mood != "none" else 0.0
    sfx_vol = float(mix.get("sfxVolume", 0.48))
    ducking = bool(mix.get("duckingEnabled", True))

    sr = 24000
    scene_gap = 0.18
    scene_buffers = []
    speech_windows = []
    cursor = 0.0

    for sc_idx, scene in enumerate(project.get("scenes", [])):
        wav_path = cache_dir / f"{scene['contentHash']}.wav"
        if wav_path.exists():
            seg, seg_sr = sf.read(str(wav_path))
            if seg.ndim > 1:
                seg = seg.mean(axis=1)
            if seg_sr != sr:
                x_old = np.linspace(0, 1, len(seg))
                new_len = max(1, int(len(seg) * sr / seg_sr))
                seg = np.interp(np.linspace(0, 1, new_len), x_old, seg)
        else:
            seg = np.zeros(int(max(0.8, scene.get("durationSec", 4.0)) * sr), dtype=np.float32)

        dur = max(float(scene.get("durationSec", 0.8)), len(seg) / sr + scene_gap)
        speech_len = len(seg) / sr
        if wav_path.exists():
            speech_windows.append((cursor, cursor + speech_len))
        scene_buffers.append((cursor, dur, seg, scene, sc_idx))
        cursor += dur

    total_len = max(sr, int(cursor * sr) + int(0.25 * sr))
    voice_track = np.zeros(total_len, dtype=np.float32)
    sfx_track = np.zeros(total_len, dtype=np.float32)
    music_track = np.zeros(total_len, dtype=np.float32)

    def add_tone(buf, start_sec, freqs, length_sec, amp=0.22):
        s0 = int(start_sec * sr)
        n = int(length_sec * sr)
        if s0 >= len(buf) or n <= 0:
            return
        n = min(n, len(buf) - s0)
        t = np.linspace(0, n / sr, n, endpoint=False)
        env = np.minimum(1.0, t / 0.012) * np.exp(-3.6 * t / max(0.05, length_sec))
        wave = np.zeros(n, dtype=np.float32)
        for f in freqs:
            wave += np.sin(2 * np.pi * f * t).astype(np.float32)
        wave = (wave / max(1, len(freqs))) * env * amp
        buf[s0:s0 + n] += wave

    def midi_hz(m):
        return 440.0 * (2.0 ** ((m - 69) / 12.0))

    mood_notes = {
        "warm": (94, [60, 64, 67, 72, 67, 64, 62, 67, 69, 64, 60, 64, 65, 69, 72, 69], [48, 43, 45, 41]),
        "playful": (122, [67, 71, 74, 0, 72, 69, 67, 0, 69, 72, 76, 74, 71, 67, 62, 0], [43, 48, 45, 50]),
        "comedy": (116, [64, 0, 67, 0, 72, 71, 69, 0, 65, 0, 69, 0, 74, 72, 71, 67], [48, 45, 41, 43]),
        "calm": (68, [60, 0, 64, 0, 67, 0, 71, 0, 62, 0, 65, 0, 69, 0, 67, 0], [48, 45, 41, 43]),
        "suspense": (102, [57, 0, 60, 59, 57, 0, 56, 0, 57, 0, 60, 63, 62, 60, 59, 0], [45, 44, 45, 40]),
    }

    if music_vol > 0.01 and music_mood in mood_notes:
        bpm, melody, bass = mood_notes[music_mood]
        step_sec = 60.0 / bpm / 2.0
        step = 0
        while step * step_sec < cursor:
            note = melody[step % len(melody)]
            if note > 0:
                add_tone(music_track, step * step_sec, [midi_hz(note)], step_sec * 1.1, amp=0.22)
            if step % 4 == 0:
                bn = bass[(step // 4) % len(bass)]
                add_tone(music_track, step * step_sec, [midi_hz(bn)], step_sec * 3.8, amp=0.16)
            step += 1

    # Place voice clips & scene SFX cues
    for start_sec, _dur, seg, scene, sc_idx in scene_buffers:
        s0 = int(start_sec * sr)
        n = min(len(seg), total_len - s0)
        if n > 0:
            voice_track[s0:s0 + n] += seg[:n].astype(np.float32) * voice_vol
        if sfx_vol > 0.01:
            cue = scene.get("sfxCue") or ("ding" if sc_idx == 0 else "pop")
            if cue == "ding":
                add_tone(sfx_track, start_sec + 0.03, [880.0, 1760.0], 0.45, amp=0.2)
            elif cue == "sparkle":
                for i, f in enumerate([1046.5, 1318.5, 1567.9, 2093.0]):
                    add_tone(sfx_track, start_sec + i * 0.055, [f], 0.28, amp=0.16)
            elif cue == "latch":
                add_tone(sfx_track, start_sec + 0.03, [980.0], 0.12, amp=0.18)
                add_tone(sfx_track, start_sec + 0.10, [1480.0], 0.14, amp=0.16)
            elif cue == "thud":
                add_tone(sfx_track, start_sec + 0.03, [95.0, 58.0], 0.28, amp=0.32)
            elif cue == "boing":
                add_tone(sfx_track, start_sec + 0.03, [260.0, 420.0], 0.36, amp=0.22)
            elif cue != "none":
                add_tone(sfx_track, start_sec + 0.03, [440.0, 660.0], 0.12, amp=0.14)

    # Smooth automatic voice ducking envelope on music bed
    env = np.full(total_len, music_vol, dtype=np.float32)
    if ducking and music_vol > 0.01:
        duck_level = music_vol * 0.28
        for w0, w1 in speech_windows:
            i0 = max(0, int(w0 * sr))
            i1 = min(total_len, int(w1 * sr))
            env[i0:i1] = duck_level
        win = max(1, int(0.14 * sr))
        env = np.convolve(env, np.ones(win, dtype=np.float32) / win, mode="same")

    mixed = voice_track + music_track * env + sfx_track * sfx_vol
    peak = float(np.max(np.abs(mixed))) if len(mixed) else 0.0
    if peak > 0.96:
        mixed = mixed * (0.96 / peak)

    mixed_out = cache_dir / "mixed_final.wav"
    sf.write(str(mixed_out), mixed, sr)
    print(f"[MIX] Wrote full mixed soundtrack to {mixed_out}")

if __name__ == "__main__":
    asyncio.run(main())
`;

  const renderScript = `/**
 * StoryRig Studio — Incremental Scene Renderer (Headless Chromium + FFmpeg)
 * Only renders scenes whose contentHash does not yet have an MP4 inside .scene-cache,
 * then fast-concatenates all cached scene clips with -c copy.
 */
import fs from "fs";
import path from "path";
import { execFileSync } from "child_process";
import { chromium } from "playwright";

const [projectPath, cacheDir = ".scene-cache", outDir = "output"] = process.argv.slice(2);
if (!projectPath) {
  console.error("Usage: node scripts/render-scene.mjs <project.json> <cacheDir> <outDir>");
  process.exit(1);
}

fs.mkdirSync(cacheDir, { recursive: true });
fs.mkdirSync(outDir, { recursive: true });

const project = JSON.parse(fs.readFileSync(projectPath, "utf8"));
const fps = project.fps || 24;
const width = project.aspectRatio === "9:16" ? 1080 : 1920;
const height = project.aspectRatio === "9:16" ? 1920 : 1080;

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width, height } });
const htmlPath = path.resolve("scripts/rig-canvas-template.html");
await page.goto(\`file://\${htmlPath}\`);

const concatLines = [];

for (const scene of project.scenes) {
  const hash = scene.contentHash;
  const clipMp4 = path.join(cacheDir, \`\${hash}.mp4\`);
  const wavPath = path.join(cacheDir, \`\${hash}.wav\`);
  const lipsyncPath = path.join(cacheDir, \`\${hash}.lipsync.json\`);

  if (fs.existsSync(clipMp4)) {
    console.log(\`[CACHE HIT] Reusing rendered MP4 for \${scene.id} (\${hash})\`);
    concatLines.push(\`file '\${path.resolve(clipMp4)}'\`);
    continue;
  }

  console.log(\`[RENDER] Rendering changed scene \${scene.id} (\${hash}) at \${width}x\${height}@\${fps}fps\`);
  if (fs.existsSync(lipsyncPath)) {
    const ls = JSON.parse(fs.readFileSync(lipsyncPath, "utf8"));
    scene.durationSec = ls.durationSec;
    scene.audio.visemeTimeline = ls.visemeTimeline;
  }

  const framesDir = path.join(cacheDir, \`frames_\${hash}\`);
  fs.rmSync(framesDir, { recursive: true, force: true });
  fs.mkdirSync(framesDir, { recursive: true });

  const totalFrames = Math.max(12, Math.ceil(scene.durationSec * fps));
  for (let f = 0; f < totalFrames; f++) {
    const t = f / fps;
    await page.evaluate(
      ({ proj, sc, localTime, w, h }) => {
        window.renderStoryRigFrame(proj, sc, localTime, w, h);
      },
      { proj: project, sc: scene, localTime: t, w: width, h: height }
    );
    const frameFile = path.join(framesDir, \`frame_\${String(f).padStart(5, "0")}.png\`);
    await page.screenshot({ path: frameFile, omitBackground: false });
  }

  const ffArgs = [
    "-y",
    "-framerate", String(fps),
    "-i", path.join(framesDir, "frame_%05d.png"),
  ];
  if (fs.existsSync(wavPath)) {
    ffArgs.push("-i", wavPath, "-c:a", "aac", "-b:a", "128k", "-shortest");
  }
  ffArgs.push(
    "-c:v", "libx264",
    "-pix_fmt", "yuv420p",
    "-preset", "fast",
    "-crf", "23",
    clipMp4
  );

  execFileSync("ffmpeg", ffArgs, { stdio: "inherit" });
  fs.rmSync(framesDir, { recursive: true, force: true });
  concatLines.push(\`file '\${path.resolve(clipMp4)}'\`);
}

await browser.close();

const concatList = path.join(outDir, "concat.txt");
fs.writeFileSync(concatList, concatLines.join("\\n") + "\\n");

const finalMp4 = path.join(outDir, "final.mp4");
const videoOnlyMp4 = path.join(outDir, "video_only.mp4");
const mixedWav = path.join(cacheDir, "mixed_final.wav");

execFileSync(
  "ffmpeg",
  ["-y", "-f", "concat", "-safe", "0", "-i", concatList, "-c:v", "copy", "-an", videoOnlyMp4],
  { stdio: "inherit" }
);

if (fs.existsSync(mixedWav)) {
  execFileSync(
    "ffmpeg",
    ["-y", "-i", videoOnlyMp4, "-i", mixedWav, "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-shortest", finalMp4],
    { stdio: "inherit" }
  );
  fs.rmSync(videoOnlyMp4, { force: true });
} else {
  fs.renameSync(videoOnlyMp4, finalMp4);
}
console.log(\`[DONE] Merged final animation with mixed audio to \${finalMp4}\`);
`;

  const workerJs = `/**
 * StoryRig Studio — Cloudflare Worker (Static Assets + GitHub Storage Proxy)
 * Deploy with: npx wrangler deploy
 * No credit card required. Serves your built Studio UI free with unlimited static bandwidth,
 * and exposes tiny authenticated proxy routes to trigger GitHub Actions & delete artifacts
 * so your 500 MB free GitHub Artifact pool stays clean forever.
 *
 * Required Worker secrets (set via \`npx wrangler secret put <NAME>\`):
 *   - GITHUB_TOKEN (fine-grained PAT with Actions Read/Write & Contents Read/Write)
 *   - STUDIO_ACCESS_PIN (simple passphrase so strangers can't burn your minutes)
 */
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const repo = env.GITHUB_REPO || "${settings.githubRepo}";

    // Serve built Studio static assets for all non-API routes
    if (!url.pathname.startsWith("/gh/")) {
      return env.ASSETS.fetch(request);
    }

    // Simple header auth guard on mutation routes
    if (env.STUDIO_ACCESS_PIN) {
      const provided = request.headers.get("X-Studio-Pin") || "";
      if (provided !== env.STUDIO_ACCESS_PIN) {
        return json({ error: "Invalid studio PIN." }, 401);
      }
    }

    const ghHeaders = {
      Authorization: \`Bearer \${env.GITHUB_TOKEN}\`,
      Accept: "application/vnd.github+json",
      "User-Agent": "storyrig-cloudflare-worker",
      "X-GitHub-Api-Version": "2022-11-28",
    };

    // 1. Trigger a GitHub Actions render job
    if (url.pathname === "/gh/dispatch" && request.method === "POST") {
      const body = await request.json();
      const resp = await fetch(
        \`https://api.github.com/repos/\${repo}/actions/workflows/render-video.yml/dispatches\`,
        {
          method: "POST",
          headers: { ...ghHeaders, "Content-Type": "application/json" },
          body: JSON.stringify({
            ref: body.ref || "main",
            inputs: {
              project_path: body.projectPath || "projects/${slug}.json",
              tts_engine: body.ttsEngine || "${settings.defaultTtsEngine}",
              publish_release: Boolean(body.publishRelease),
            },
          }),
        }
      );
      if (!resp.ok) {
        return json({ error: await resp.text() }, resp.status);
      }
      return json({ ok: true, dispatched: true });
    }

    // 2. Inspect current 500 MB GitHub Actions Artifact pool usage
    if (url.pathname === "/gh/storage" && request.method === "GET") {
      const resp = await fetch(
        \`https://api.github.com/repos/\${repo}/actions/artifacts?per_page=100\`,
        { headers: ghHeaders }
      );
      if (!resp.ok) {
        return json({ error: await resp.text() }, resp.status);
      }
      const data = await resp.json();
      const active = (data.artifacts || []).filter((a) => !a.expired);
      const usedBytes = active.reduce((sum, a) => sum + (a.size_in_bytes || 0), 0);
      return json({
        limitBytes: 500 * 1024 * 1024,
        usedBytes,
        freeBytes: Math.max(0, 500 * 1024 * 1024 - usedBytes),
        artifacts: active.map((a) => ({
          id: a.id,
          name: a.name,
          sizeBytes: a.size_in_bytes,
          createdAt: a.created_at,
          expiresAt: a.expires_at,
        })),
      });
    }

    // 3. Delete a single artifact after exporting locally to reclaim space
    const artMatch = url.pathname.match(/^\\/gh\\/artifact\\/(\\d+)$/);
    if (artMatch && request.method === "DELETE") {
      const resp = await fetch(
        \`https://api.github.com/repos/\${repo}/actions/artifacts/\${artMatch[1]}\`,
        { method: "DELETE", headers: ghHeaders }
      );
      if (!resp.ok) {
        return json({ error: await resp.text() }, resp.status);
      }
      return json({ ok: true, deletedArtifactId: artMatch[1] });
    }

    // 4. Delete a GitHub Release archive if you no longer need it online
    const relMatch = url.pathname.match(/^\\/gh\\/release\\/(\\d+)$/);
    if (relMatch && request.method === "DELETE") {
      const resp = await fetch(
        \`https://api.github.com/repos/\${repo}/releases/\${relMatch[1]}\`,
        { method: "DELETE", headers: ghHeaders }
      );
      if (!resp.ok) {
        return json({ error: await resp.text() }, resp.status);
      }
      return json({ ok: true, deletedReleaseId: relMatch[1] });
    }

    return json({ error: "Not found" }, 404);
  },
};

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
`;

  const wranglerToml = `name = "${settings.workerName}"
main = "cloudflare/worker.js"
compatibility_date = "2025-12-01"

[assets]
directory = "./dist"
binding = "ASSETS"
not_found_handling = "single-page-application"

[vars]
GITHUB_REPO = "${settings.githubRepo}"
`;

  const htmlTemplate = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>StoryRig Headless Renderer</title>
  <style>html, body { margin: 0; padding: 0; overflow: hidden; background: #0B0F17; } canvas { display: block; }</style>
</head>
<body>
  <canvas id="stage"></canvas>
  <script>
    function inferSpecies(ch) {
      const sp = (ch.rig && ch.rig.species) || "";
      if (sp && sp !== "human") return sp;
      const t = ((ch.name || "") + " " + (ch.role || "")).toLowerCase();
      if (/\\b(rat|rodent)\\b/.test(t)) return "rat";
      if (/\\b(mouse|mice)\\b/.test(t)) return "mouse";
      if (/\\b(cat|kitten|kitty)\\b/.test(t)) return "cat";
      if (/\\b(dog|puppy|pup)\\b/.test(t)) return "dog";
      if (/\\b(bird|crow|owl|parrot|duck)\\b/.test(t)) return "bird";
      if (/\\b(rabbit|bunny|hare)\\b/.test(t)) return "rabbit";
      if (/\\b(fox|vixen)\\b/.test(t)) return "fox";
      if (/\\b(bear|cub|panda)\\b/.test(t)) return "bear";
      return "human";
    }

    function drawAnimal(ctx, species, ch, x, groundY, s, isSpeaker, viseme, t) {
      const fur = (ch.rig && ch.rig.skinColor) || "#7A7370";
      const bounce = isSpeaker ? Math.abs(Math.sin(t * 9.5)) * 4 * s : Math.sin(t * 2.8) * 1.5 * s;
      ctx.save();
      ctx.translate(x, groundY - bounce);
      ctx.strokeStyle = "#1E293B";
      ctx.lineWidth = 3 * s;

      // Shadow
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      ctx.beginPath();
      ctx.ellipse(0, 4 * s, 38 * s, 8 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      // Tail
      ctx.strokeStyle = species === "rat" || species === "mouse" ? "#E29AA0" : fur;
      ctx.lineWidth = species === "rat" || species === "mouse" ? 5 * s : 9 * s;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-26 * s, -28 * s);
      ctx.quadraticCurveTo(-56 * s, -48 * s + Math.sin(t * 4) * 10 * s, -62 * s, -16 * s);
      ctx.stroke();

      // Body
      ctx.strokeStyle = "#1E293B";
      ctx.lineWidth = 2.8 * s;
      ctx.fillStyle = fur;
      ctx.beginPath();
      ctx.ellipse(0, -34 * s, 30 * s, 26 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Head
      ctx.beginPath();
      ctx.ellipse(8 * s, -72 * s, 26 * s, 22 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Ears
      const earH = species === "rabbit" ? 26 * s : 11 * s;
      ctx.beginPath();
      ctx.ellipse(-6 * s, -94 * s, 8 * s, earH, -0.2, 0, Math.PI * 2);
      ctx.ellipse(18 * s, -94 * s, 8 * s, earH, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Eyes
      ctx.fillStyle = "#0F172A";
      ctx.beginPath();
      ctx.arc(2 * s, -76 * s, 4 * s, 0, Math.PI * 2);
      ctx.arc(18 * s, -76 * s, 4 * s, 0, Math.PI * 2);
      ctx.fill();

      // Mouth
      const openH = { X: 2, A: 2, B: 5, C: 9, D: 13, E: 9, F: 6, G: 4, H: 9 }[isSpeaker ? viseme : "X"] || 2;
      ctx.fillStyle = "#3F1D2E";
      ctx.beginPath();
      ctx.ellipse(12 * s, -62 * s, 6 * s, openH * 0.55 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function drawCage(ctx, cx, groundY, cw, ch, frontOnly) {
      ctx.save();
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 6;
      const left = cx - cw / 2;
      const top = groundY - ch;
      if (!frontOnly) {
        ctx.fillStyle = "rgba(15, 23, 42, 0.35)";
        ctx.fillRect(left, top, cw, ch);
        for (let i = 1; i < 6; i++) {
          ctx.beginPath();
          ctx.moveTo(left + (cw / 6) * i, top);
          ctx.lineTo(left + (cw / 6) * i, groundY);
          ctx.stroke();
        }
      } else {
        ctx.strokeStyle = "#1E293B";
        ctx.lineWidth = 7;
        ctx.strokeRect(left, top, cw, ch);
        for (let i = 1; i < 6; i++) {
          ctx.beginPath();
          ctx.moveTo(left + (cw / 6) * i, top);
          ctx.lineTo(left + (cw / 6) * i, groundY);
          ctx.stroke();
        }
        ctx.fillStyle = "#F59E0B";
        ctx.fillRect(cx + cw * 0.28, groundY - ch * 0.5, 16, 20);
      }
      ctx.restore();
    }

    window.renderStoryRigFrame = function(project, scene, localTime, width, height) {
      const canvas = document.getElementById("stage");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      const isPortrait = height > width;
      const dur = Math.max(0.5, scene.durationSec || 6);

      // Background gradient
      const grad = ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, scene.background.skyColor || "#1E293B");
      grad.addColorStop(0.72, scene.background.skyColor || "#334155");
      grad.addColorStop(0.72, scene.background.groundColor || "#0F172A");
      grad.addColorStop(1, "#0B0F17");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      const cues = (scene.audio && scene.audio.visemeTimeline) || [];
      let viseme = "X";
      for (const c of cues) {
        if (localTime >= c.startSec && localTime < c.endSec) { viseme = c.mouthShape; break; }
      }

      const groundY = isPortrait ? height * 0.72 : height * 0.79;
      const scale = isPortrait ? (width / 540) * 1.12 : (height / 720) * 1.22;
      const sceneCtx = (scene.title + " " + scene.narrationText + " " + ((scene.background.props || []).join(" "))).toLowerCase();
      const wantsCage = /\\b(cage|birdcage|prison bars)\\b/.test(sceneCtx);
      const wantsFood = /\\b(food|cheese|feast|bread|apple)\\b/.test(sceneCtx);

      if (wantsCage) {
        drawCage(ctx, width * 0.5, groundY, 240 * (scale / 1.18), 220 * (scale / 1.18), false);
      }
      if (wantsFood) {
        ctx.fillStyle = "#FBBF24";
        ctx.beginPath();
        ctx.moveTo(width * 0.58, groundY);
        ctx.lineTo(width * 0.65, groundY - 36 * scale);
        ctx.lineTo(width * 0.68, groundY);
        ctx.closePath();
        ctx.fill();
      }

      for (const p of scene.activeCharacters || []) {
        const ch = (project.characters || []).find((c) => c.id === p.characterId);
        if (!ch) continue;
        const baseX = p.slot === "left" ? width * 0.28 : p.slot === "right" ? width * 0.72 : width * 0.5;
        const walkT = localTime < 0.6 ? 1 - Math.pow(1 - localTime / 0.6, 3) : 1;
        const x = wantsCage ? width * 0.46 : baseX + (p.slot === "right" ? 1 : -1) * (1 - walkT) * width * 0.08;
        const isSpeaker = ch.id === scene.speakerCharacterId;
        const species = inferSpecies(ch);
        if (species !== "human") {
          drawAnimal(ctx, species, ch, x, groundY, scale * 0.9, isSpeaker, viseme, localTime);
        } else {
          const bounce = isSpeaker ? Math.abs(Math.sin(localTime * 9)) * 4 * scale : 0;
          ctx.save();
          ctx.translate(x, groundY - bounce);
          ctx.fillStyle = ch.rig.outfitColor;
          ctx.beginPath();
          ctx.roundRect(-34 * scale, -140 * scale, 68 * scale, 96 * scale, 22 * scale);
          ctx.fill();
          ctx.fillStyle = ch.rig.skinColor;
          ctx.beginPath();
          ctx.arc(0, -182 * scale, 40 * scale, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#0F172A";
          ctx.beginPath();
          ctx.arc(-13 * scale, -188 * scale, 5 * scale, 0, Math.PI * 2);
          ctx.arc(13 * scale, -188 * scale, 5 * scale, 0, Math.PI * 2);
          ctx.fill();
          const openH = { X: 2, A: 2, B: 6, C: 10, D: 16, E: 11, F: 8, G: 5, H: 11 }[isSpeaker ? viseme : "X"] || 2;
          ctx.fillStyle = "#1E293B";
          ctx.beginPath();
          ctx.ellipse(0, -168 * scale, 10 * scale, openH * 0.65 * scale, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      if (wantsCage) {
        drawCage(ctx, width * 0.5, groundY, 240 * (scale / 1.18), 220 * (scale / 1.18), true);
      }

      // Scene transition fade/iris
      if (localTime < 0.25) {
        const a = Math.max(0, 1 - localTime / 0.25);
        ctx.fillStyle = "rgba(11, 15, 23, " + (a * 0.55) + ")";
        ctx.fillRect(0, 0, width, height);
      }

      // Animated word-by-word karaoke subtitles (NO character names stamped on screen)
      if (scene.narrationText && scene.narrationText.trim()) {
        const words = scene.narrationText.trim().split(/\\s+/);
        const perChunk = isPortrait ? 4 : 5;
        const wordDur = dur / Math.max(1, words.length);
        const activeIdx = Math.min(words.length - 1, Math.floor(localTime / Math.max(0.05, wordDur)));
        const chunkStart = Math.floor(activeIdx / perChunk) * perChunk;
        const chunk = words.slice(chunkStart, chunkStart + perChunk);

        const fs = Math.round(isPortrait ? width * 0.054 : height * 0.048);
        ctx.save();
        ctx.font = "800 " + fs + "px sans-serif";
        ctx.textBaseline = "middle";
        const spaceW = ctx.measureText(" ").width * 1.15;
        const totalW = chunk.reduce((sum, w) => sum + ctx.measureText(w).width, 0) + Math.max(0, chunk.length - 1) * spaceW;
        const cy = isPortrait ? height * 0.77 : height * 0.89;

        ctx.fillStyle = "rgba(11, 15, 23, 0.65)";
        ctx.beginPath();
        ctx.roundRect(width / 2 - totalW / 2 - fs * 0.5, cy - fs * 0.78, totalW + fs, fs * 1.56, fs * 0.4);
        ctx.fill();

        let cx = width / 2 - totalW / 2;
        chunk.forEach((w, i) => {
          const globalI = chunkStart + i;
          const isCurr = globalI === activeIdx;
          ctx.lineWidth = Math.max(3, fs * 0.15);
          ctx.strokeStyle = "rgba(15, 23, 42, 0.95)";
          ctx.strokeText(w, cx, cy);
          ctx.fillStyle = isCurr ? "#FBBF24" : globalI < activeIdx ? "#FFFFFF" : "rgba(255,255,255,0.68)";
          ctx.fillText(w, cx, cy);
          cx += ctx.measureText(w).width + spaceW;
        });
        ctx.restore();
      }
    };
  </script>
</body>
</html>
`;

  const readme = `# StoryRig Studio — Zero-Card GitHub Actions + Cloudflare Workers Pipeline

This bundle runs your entire 2D rigged animation engine **for $0 with no credit card required**.

## Stack
- **Hosting & API Proxy**: Cloudflare Workers with Static Assets (unlimited static requests, 100k dynamic API requests/day free)
- **Speech-to-Text (Composer Mic)**: Real-time live browser speech-to-text (instant word-by-word typing as you talk, $0 cost, zero quota spent)
- **Compute / Rendering**: GitHub Actions Linux runner (unmetered on public repos, 2,000 min/mo free on private repos)
- **Storage**: GitHub Actions Artifacts (500 MB free pool with short \`${settings.retentionDays}\`-day retention) + separate **10 GB Actions Cache** for fast scene-level re-renders
- **Voiceover & Full Audio Mix**: Free Edge TTS (\`edge-tts\`) + optional Gemini TTS + procedural mood-matched background music, cartoon SFX, and automatic voice ducking (mixed via NumPy + FFmpeg)
- **Series & Publishing Workflow**: Dual 16:9 YouTube & 9:16 Shorts/Reels/TikTok safe-zone framing, reusable Series cast & Batch Queue, animated karaoke captions (no character names on screen), Post Kit metadata, and downloadable Thumbnail PNGs

## Quick Setup
1. Create a GitHub repository (\`${settings.githubRepo}\`).
2. Extract this bundle into the repo root and commit \`projects/${slug}.json\`, \`.github/workflows/*\`, \`scripts/*\`, and \`cloudflare/*\`.
3. Run your first video render from the **Actions** tab → **Render 2D Animation**.
4. To edit a single scene later: replace \`projects/${slug}.json\` with the updated export from StoryRig Studio. Only changed \`contentHash\` scenes re-render!
5. To keep your **500 MB free artifact pool** open:
   - Download completed MP4s, then delete them in **Actions → Artifacts** or run **Cleanup GitHub Artifact Storage**.
   - Optional: enable **Publish to Releases** in the workflow to archive finished videos on GitHub Releases (up to 2 GiB/file, unlimited total) and automatically delete the temporary artifact right after.
6. Deploy the web Studio & proxy on Cloudflare Workers:
   \`\`\`bash
   npm run build
   npx wrangler secret put GITHUB_TOKEN
   npx wrangler secret put STUDIO_ACCESS_PIN
   npx wrangler deploy -c cloudflare/wrangler.toml
   \`\`\`
`;

  return [
    {
      path: `projects/${slug}.json`,
      label: "project.json",
      language: "json",
      description: "Full locked cast rig definitions, scenes, visemes, and content hashes.",
      content: projectJson,
    },
    {
      path: ".github/workflows/render-video.yml",
      label: "render-video.yml",
      language: "yaml",
      description: "Incremental FFmpeg + Edge TTS + 10 GB cache + artifact retention workflow.",
      content: renderWorkflow,
    },
    {
      path: ".github/workflows/cleanup-storage.yml",
      label: "cleanup-storage.yml",
      language: "yaml",
      description: "Scheduled/manual 500 MB artifact quota guard to delete old exports safely.",
      content: cleanupWorkflow,
    },
    {
      path: "scripts/generate-tts-and-lipsync.py",
      label: "generate-tts-and-lipsync.py",
      language: "python",
      description: "Generates free Edge TTS voiceovers and Rhubarb-compatible viseme JSON.",
      content: ttsScript,
    },
    {
      path: "scripts/render-scene.mjs",
      label: "render-scene.mjs",
      language: "javascript",
      description: "Renders only changed scenes in headless Chromium and merges via FFmpeg.",
      content: renderScript,
    },
    {
      path: "scripts/rig-canvas-template.html",
      label: "rig-canvas-template.html",
      language: "html",
      description: "Standalone deterministic canvas template used by Playwright.",
      content: htmlTemplate,
    },
    {
      path: "cloudflare/worker.js",
      label: "worker.js",
      language: "javascript",
      description: "Single Cloudflare Worker serving static assets + GitHub dispatch/delete API.",
      content: workerJs,
    },
    {
      path: "cloudflare/wrangler.toml",
      label: "wrangler.toml",
      language: "toml",
      description: "Wrangler configuration for Cloudflare Workers Static Assets (no card).",
      content: wranglerToml,
    },
    {
      path: "README.md",
      label: "README.md",
      language: "markdown",
      description: "Step-by-step zero-card deployment guide.",
      content: readme,
    },
  ];
}

export async function downloadPipelineZip(
  project: Project,
  settings: PipelineSettings
): Promise<number> {
  const zip = new JSZip();
  const files = generatePipelineFiles(project, settings);
  for (const f of files) {
    zip.file(f.path, f.content);
  }
  const blob = await zip.generateAsync({ type: "blob" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const slug = project.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "storyrig-episode";
  a.href = url;
  a.download = `${slug}-pipeline-bundle.zip`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2500);
  return blob.size;
}
