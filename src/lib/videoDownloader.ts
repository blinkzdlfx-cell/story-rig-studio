import type { Project } from "../types";
import { getAudioClip } from "./audioDb";
import {
  applyVoiceDucking,
  scheduleProceduralMusic,
  triggerSfxCue,
} from "./audioEngine";
import { drawFrame } from "./svgRasterizer";
import { buildProjectTimeline } from "./timeline";

export interface DownloadVideoResult {
  blob: Blob;
  filename: string;
  extension: "mp4" | "webm";
}

function pickRecorderFormat(): { mimeType: string; extension: "mp4" | "webm" } {
  if (typeof MediaRecorder === "undefined") {
    return { mimeType: "video/webm", extension: "webm" };
  }
  const candidates: Array<{ mimeType: string; extension: "mp4" | "webm" }> = [
    { mimeType: "video/mp4;codecs=avc1.42E01E,mp4a.40.2", extension: "mp4" },
    { mimeType: "video/mp4", extension: "mp4" },
    { mimeType: "video/webm;codecs=vp9,opus", extension: "webm" },
    { mimeType: "video/webm;codecs=vp8,opus", extension: "webm" },
    { mimeType: "video/webm", extension: "webm" },
  ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mimeType)) return c;
  }
  return { mimeType: "video/webm", extension: "webm" };
}

/**
 * Renders the finished Remotion + GSAP stage with synced voiceover, ducked music, and SFX
 * directly in the browser and immediately triggers a file download.
 */
export async function renderAndDownloadProjectVideo(
  project: Project,
  options: {
    showCaptions: boolean;
    signal?: AbortSignal;
    onProgress?: (pct: number) => void;
  }
): Promise<DownloadVideoResult> {
  const width = project.aspectRatio === "9:16" ? 720 : 1280;
  const height = project.aspectRatio === "9:16" ? 1280 : 720;
  const fps: 24 | 30 = project.fps === 30 ? 30 : 24;

  const offscreen = document.createElement("canvas");
  offscreen.width = width;
  offscreen.height = height;
  const ctx = offscreen.getContext("2d");
  if (!ctx) {
    throw new Error("Could not create video rendering canvas.");
  }

  const canvasStream = offscreen.captureStream(fps);
  const mix = project.audioMix;

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  const dest = audioCtx.createMediaStreamDestination();

  const voiceGain = audioCtx.createGain();
  voiceGain.gain.setValueAtTime(mix.voiceVolume, audioCtx.currentTime);
  voiceGain.connect(dest);

  const musicGain = audioCtx.createGain();
  musicGain.gain.setValueAtTime(mix.musicMood === "none" ? 0 : mix.musicVolume, audioCtx.currentTime);
  musicGain.connect(dest);

  const sfxGain = audioCtx.createGain();
  sfxGain.gain.setValueAtTime(mix.sfxVolume, audioCtx.currentTime);
  sfxGain.connect(dest);

  let hasAnyVoice = false;
  const decodedClips: (AudioBuffer | null)[] = [];
  const durationOverrides: (number | null)[] = [];

  for (const scene of project.scenes) {
    if (options.signal?.aborted) {
      await audioCtx.close().catch(() => undefined);
      throw new DOMException("Download cancelled", "AbortError");
    }
    let decoded: AudioBuffer | null = null;
    if (scene.audio.blobKey) {
      const blob = await getAudioClip(scene.audio.blobKey).catch(() => null);
      if (blob) {
        try {
          decoded = await audioCtx.decodeAudioData(await blob.arrayBuffer());
          hasAnyVoice = true;
        } catch {
          decoded = null;
        }
      }
    }
    decodedClips.push(decoded);
    durationOverrides.push(decoded ? decoded.duration : null);
  }

  const timeline = buildProjectTimeline(project, durationOverrides);
  const totalDuration = Math.max(0.5, timeline.totalDurationSec);
  const includeAudio =
    hasAnyVoice || (mix.musicMood !== "none" && mix.musicVolume > 0.01) || mix.sfxVolume > 0.01;

  const combined = includeAudio
    ? new MediaStream([...canvasStream.getVideoTracks(), ...dest.stream.getAudioTracks()])
    : canvasStream;

  const { mimeType, extension } = pickRecorderFormat();
  const recorder = new MediaRecorder(combined, {
    mimeType,
    videoBitsPerSecond: 3_000_000,
  });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  const stopPromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () =>
      resolve(new Blob(chunks, { type: extension === "mp4" ? "video/mp4" : "video/webm" }));
    recorder.onerror = () => reject(new Error("Video encoding failed in this browser."));
  });

  recorder.start(100);

  const startAt = audioCtx.currentTime + 0.08;
  for (let i = 0; i < timeline.scenes.length; i++) {
    const entry = timeline.scenes[i];
    if (mix.sfxVolume > 0.01 && entry.sfxCue !== "none") {
      try {
        triggerSfxCue(audioCtx, sfxGain, entry.sfxCue, startAt + entry.sfxAtSec);
      } catch {
        // ignore single SFX failure
      }
    }
    const decoded = decodedClips[i];
    if (decoded) {
      try {
        const src = audioCtx.createBufferSource();
        src.buffer = decoded;
        src.connect(voiceGain);
        src.start(startAt + entry.voiceStartSec);
      } catch {
        // ignore single voice clip failure
      }
    }
  }

  if (mix.musicMood !== "none" && mix.musicVolume > 0.01) {
    try {
      scheduleProceduralMusic(audioCtx, musicGain, mix.musicMood, startAt, totalDuration + 0.25);
      applyVoiceDucking(
        musicGain.gain,
        mix.musicVolume,
        mix.duckingEnabled,
        startAt,
        timeline.speechWindows
      );
    } catch {
      // ignore music bed failure
    }
  }

  const t0 = performance.now();
  try {
    await new Promise<void>((resolve, reject) => {
      let busy = false;
      const tick = async () => {
        if (options.signal?.aborted) {
          reject(new DOMException("Download cancelled", "AbortError"));
          return;
        }
        const elapsed = (performance.now() - t0) / 1000;
        const clamped = Math.min(totalDuration, elapsed);
        if (!busy) {
          busy = true;
          try {
            await drawFrame(ctx, project, clamped, width, height, {
              showCaptions: options.showCaptions,
              timeline,
            });
          } catch {
            // keep recording smooth
          }
          busy = false;
        }
        options.onProgress?.(Math.min(99, Math.round((clamped / totalDuration) * 100)));
        if (elapsed >= totalDuration) {
          resolve();
          return;
        }
        requestAnimationFrame(() => void tick());
      };
      requestAnimationFrame(() => void tick());
    });
  } catch (err) {
    if (recorder.state !== "inactive") recorder.stop();
    await audioCtx.close().catch(() => undefined);
    throw err;
  }

  recorder.stop();
  const blob = await stopPromise;
  await audioCtx.close().catch(() => undefined);
  options.onProgress?.(100);

  const slug =
    project.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "storyrig-video";
  const filename = `${slug}-${project.aspectRatio.replace(":", "x")}.${extension}`;

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);

  return { blob, filename, extension };
}
