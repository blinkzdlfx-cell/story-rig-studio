import type { Project } from "../types";
import { getAudioClip } from "./audioDb";
import {
  applyVoiceDuckingEnvelope,
  inferSceneSfx,
  resolveAudioMix,
  scheduleProceduralMusic,
  triggerCartoonSfx,
} from "./audioEngine";
import { drawFrame } from "./rigRenderer";

const SCENE_GAP_SEC = 0.18;

/**
 * Exports a real playable WebM preview directly in the browser by stepping
 * the deterministic 2D rig renderer and scheduling decoded WAV scene clips
 * strictly sequentially alongside mood-matched procedural music, cartoon SFX,
 * and automatic voice ducking.
 */
export async function exportProjectWebM(
  project: Project,
  options: { showCaptions: boolean },
  onProgress?: (pct: number) => void
): Promise<{ blob: Blob; filename: string }> {
  const width = project.aspectRatio === "9:16" ? 720 : 1280;
  const height = project.aspectRatio === "9:16" ? 1280 : 720;
  const fps = 24;

  const offscreen = document.createElement("canvas");
  offscreen.width = width;
  offscreen.height = height;
  const ctx = offscreen.getContext("2d");
  if (!ctx) {
    throw new Error("Could not initialize offscreen canvas for WebM export.");
  }

  const canvasStream = offscreen.captureStream(fps);
  const mix = resolveAudioMix(project);

  // Decode all scene WAV clips FIRST so each scene's real duration prevents overlapping voices
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  const dest = audioCtx.createMediaStreamDestination();

  const masterGain = audioCtx.createGain();
  masterGain.gain.setValueAtTime(1, audioCtx.currentTime);
  masterGain.connect(dest);

  const voiceGain = audioCtx.createGain();
  voiceGain.gain.setValueAtTime(mix.voiceVolume, audioCtx.currentTime);
  voiceGain.connect(masterGain);

  const musicGain = audioCtx.createGain();
  musicGain.gain.setValueAtTime(mix.musicMood === "none" ? 0 : mix.musicVolume, audioCtx.currentTime);
  musicGain.connect(masterGain);

  const sfxGain = audioCtx.createGain();
  sfxGain.gain.setValueAtTime(mix.sfxVolume, audioCtx.currentTime);
  sfxGain.connect(masterGain);

  let hasAnyVoice = false;
  const decodedPerScene: (AudioBuffer | null)[] = [];
  const customDurations: number[] = [];

  for (const scene of project.scenes) {
    let decoded: AudioBuffer | null = null;
    if (scene.audio.blobKey) {
      const blob = await getAudioClip(scene.audio.blobKey).catch(() => null);
      if (blob) {
        try {
          const buf = await blob.arrayBuffer();
          decoded = await audioCtx.decodeAudioData(buf);
          hasAnyVoice = true;
        } catch {
          decoded = null;
        }
      }
    }
    decodedPerScene.push(decoded);
    const realDur = decoded
      ? Math.max(scene.durationSec, decoded.duration + SCENE_GAP_SEC)
      : Math.max(0.8, scene.durationSec);
    customDurations.push(realDur);
  }

  const totalDuration = Math.max(0.5, customDurations.reduce((sum, d) => sum + d, 0));
  const includeAudioTrack =
    hasAnyVoice || (mix.musicMood !== "none" && mix.musicVolume > 0.01) || mix.sfxVolume > 0.01;

  const combined = includeAudioTrack
    ? new MediaStream([...canvasStream.getVideoTracks(), ...dest.stream.getAudioTracks()])
    : canvasStream;

  const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
    ? "video/webm;codecs=vp9,opus"
    : MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")
    ? "video/webm;codecs=vp8,opus"
    : "video/webm";

  const recorder = new MediaRecorder(combined, {
    mimeType,
    videoBitsPerSecond: 2_500_000,
  });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  const stopPromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: "video/webm" }));
    recorder.onerror = () => reject(new Error("WebM recording failed in this browser."));
  });

  recorder.start(100);

  // Schedule decoded voiceover clips strictly back-to-back with soft 20ms click-free fades
  const startAudioTime = audioCtx.currentTime + 0.08;
  const speechWindows: { startOffset: number; endOffset: number }[] = [];
  let sceneCursor = 0;

  for (let i = 0; i < project.scenes.length; i++) {
    const scene = project.scenes[i];
    const decoded = decodedPerScene[i];

    // Trigger scene-opening cartoon SFX cue
    if (mix.sfxVolume > 0.01) {
      try {
        const cue = inferSceneSfx(scene, project, i);
        triggerCartoonSfx(audioCtx, sfxGain, cue, startAudioTime + sceneCursor + 0.04);
      } catch {
        // ignore SFX scheduling error
      }
    }

    if (decoded) {
      speechWindows.push({
        startOffset: sceneCursor,
        endOffset: sceneCursor + decoded.duration,
      });
      try {
        const src = audioCtx.createBufferSource();
        src.buffer = decoded;
        const gain = audioCtx.createGain();
        const tStart = startAudioTime + sceneCursor;
        const tEnd = tStart + decoded.duration;
        gain.gain.setValueAtTime(0.001, tStart);
        gain.gain.linearRampToValueAtTime(1, tStart + Math.min(0.02, decoded.duration * 0.1));
        gain.gain.setValueAtTime(1, Math.max(tStart + 0.02, tEnd - 0.025));
        gain.gain.linearRampToValueAtTime(0.001, tEnd);
        src.connect(gain);
        gain.connect(voiceGain);
        src.start(tStart);
      } catch {
        // ignore voice scheduling error
      }
    }
    sceneCursor += customDurations[i];
  }

  // Schedule procedural background music bed with smooth automatic voice ducking
  if (mix.musicMood !== "none" && mix.musicVolume > 0.01) {
    try {
      scheduleProceduralMusic(audioCtx, musicGain, mix.musicMood, startAudioTime, totalDuration + 0.25);
      applyVoiceDuckingEnvelope(
        musicGain.gain,
        mix.musicVolume,
        mix.duckingEnabled,
        startAudioTime,
        speechWindows
      );
    } catch {
      // ignore music scheduling error
    }
  }

  const t0 = performance.now();
  await new Promise<void>((resolve) => {
    const tick = () => {
      const elapsed = (performance.now() - t0) / 1000;
      const clamped = Math.min(totalDuration, elapsed);
      drawFrame(ctx, project, clamped, width, height, {
        showCaptions: options.showCaptions,
        customDurations,
      });
      onProgress?.(Math.min(99, Math.round((clamped / totalDuration) * 100)));
      if (elapsed >= totalDuration) {
        resolve();
        return;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

  recorder.stop();
  const blob = await stopPromise;
  await audioCtx.close().catch(() => undefined);
  onProgress?.(100);

  const slug =
    project.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "storyrig";
  return { blob, filename: `${slug}-${project.aspectRatio.replace(":", "x")}.webm` };
}
