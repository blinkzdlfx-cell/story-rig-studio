import { inferSceneChoreography } from "./choreography";
import type {
  AudioMixSettings,
  MusicMood,
  Project,
  Scene,
  SceneBeat,
  SceneTransition,
  SfxCue,
  WordTimestamp,
} from "../types";
import { hasCageProp, inferCharacterSpecies } from "./propCoordinates";

export const RENDERER_VERSION = "2026.12.29.p9";
export const SCENE_TAIL_GAP_SEC = 0.18;

export interface SceneTimelineEntry {
  sceneId: string;
  sceneIndex: number;
  isFirstScene: boolean;
  isLastScene: boolean;
  startFrame: number;
  frameCount: number;
  endFrame: number;
  startSec: number;
  durationSec: number;
  endSec: number;
  voiceStartSec: number;
  voiceDurationSec: number;
  voiceEndSec: number;
  captionStartSec: number;
  captionEndSec: number;
  sfxCue: SfxCue;
  sfxAtSec: number;
  transition: SceneTransition;
  transitionInSec: number;
  transitionOutSec: number;
}

export interface ProjectTimeline {
  fps: 24 | 30;
  totalFrames: number;
  totalDurationSec: number;
  scenes: SceneTimelineEntry[];
  speechWindows: { startOffset: number; endOffset: number }[];
}

export function resolveTimelineTransition(
  scene: Pick<Scene, "transition">,
  sceneIndex: number,
  totalScenes: number
): SceneTransition {
  if (scene.transition) return scene.transition;
  if (sceneIndex === 0 || sceneIndex === totalScenes - 1) return "iris";
  return sceneIndex % 2 === 0 ? "fade" : "wipe";
}

export function resolveTimelineSfx(
  scene: Scene,
  project?: Pick<Project, "characters">,
  sceneIndex = 0
): SfxCue {
  if (scene.sfxCue) return scene.sfxCue;

  const ctxText = `${scene.title} ${scene.narrationText} ${scene.background.props.join(" ")}`.toLowerCase();
  if (scene.background.preset === "rainy_alley" || /\b(rain|storm|drizzle)\b/.test(ctxText)) {
    return "rain";
  }
  if (
    hasCageProp(scene.background.props) ||
    /\b(cage|lock|latch|bars|door shut|trapped)\b/.test(ctxText)
  ) {
    return "latch";
  }
  if (
    scene.activeCharacters.some((c) => c.pose === "excited") ||
    scene.beats?.some((b) => b.action === "excitement") ||
    /\b(jump|hop|bounce|boing|leap)\b/.test(ctxText)
  ) {
    return "boing";
  }
  if (
    scene.activeCharacters.some((c) => c.emotion === "surprised") ||
    scene.beats?.some((b) => b.action === "surprise") ||
    (scene.explainerVisuals && scene.explainerVisuals.length > 0) ||
    /\b(magic|sparkle|shine|wow|discover|gold|treasure|coin)\b/.test(ctxText)
  ) {
    return "sparkle";
  }
  if (
    scene.activeCharacters.some((c) => c.pose === "walk") ||
    scene.beats?.some((b) => b.action === "walk" || b.action === "run")
  ) {
    return "footstep";
  }
  if (/\b(fall|crash|bang|boom|drop|slam|thud)\b/.test(ctxText)) {
    return "thud";
  }
  if (
    (scene.background.preset === "forest_clearing" || scene.background.preset === "meadow_hills") &&
    scene.background.timeOfDay !== "night"
  ) {
    return "birds";
  }
  if (
    project?.characters.some((c) => inferCharacterSpecies(c) === "bird") &&
    scene.activeCharacters.some((a) => {
      const ch = project.characters.find((c) => c.id === a.characterId);
      return ch && inferCharacterSpecies(ch) === "bird";
    })
  ) {
    return "birds";
  }
  if (sceneIndex === 0) return "ding";
  if (scene.activeCharacters.some((c) => c.emotion === "happy")) return "pop";
  return "whoosh";
}

export function resolveTimelineMusicMood(
  project: Pick<Project, "title" | "synopsis" | "prompt" | "audioMix">
): MusicMood {
  if (project.audioMix?.musicMood) return project.audioMix.musicMood;
  const text = `${project.title} ${project.synopsis} ${project.prompt}`.toLowerCase();
  if (/\b(mystery|secret|dark|scary|danger|trap|prison|cage|escape|chase|storm|night)\b/.test(text)) {
    return "suspense";
  }
  if (/\b(funny|silly|laugh|joke|prank|goofy|comedy|cheese|clumsy|oops)\b/.test(text)) {
    return "comedy";
  }
  if (/\b(happy|adventure|play|fun|party|dance|friend|cartoon|magic|puppy|kitten)\b/.test(text)) {
    return "playful";
  }
  if (/\b(calm|peace|sleep|nature|documentary|history|learn|science|gentle|money|habit|budget)\b/.test(text)) {
    return "calm";
  }
  return "warm";
}

export function resolveTimelineAudioMix(project: Project): AudioMixSettings {
  return {
    musicMood: resolveTimelineMusicMood(project),
    voiceVolume: project.audioMix?.voiceVolume ?? 1,
    musicVolume: project.audioMix?.musicVolume ?? 0.28,
    sfxVolume: project.audioMix?.sfxVolume ?? 0.48,
    duckingEnabled: project.audioMix?.duckingEnabled ?? true,
  };
}

/**
 * Normalizes word-level caption timestamps cleanly inside the scene's speaking window.
 */
export function resolveCaptionWordTimings(
  text: string,
  speakingStartSec: number,
  speakingEndSec: number,
  wordTimestamps?: WordTimestamp[]
): { word: string; startSec: number; endSec: number }[] {
  const cleanWords = text.trim().split(/\s+/).filter(Boolean);
  if (cleanWords.length === 0) return [];

  if (wordTimestamps && wordTimestamps.length > 0) {
    const rawMin = wordTimestamps[0].startSec;
    const rawMax = Math.max(rawMin + 0.1, wordTimestamps[wordTimestamps.length - 1].endSec);
    const targetSpan = Math.max(0.45, speakingEndSec - speakingStartSec);
    const scale = targetSpan / Math.max(0.1, rawMax - rawMin);

    if (wordTimestamps.length === cleanWords.length) {
      return wordTimestamps.map((wt, i) => ({
        word: cleanWords[i],
        startSec: speakingStartSec + Math.max(0, wt.startSec - rawMin) * scale,
        endSec: speakingStartSec + Math.max(0.05, wt.endSec - rawMin) * scale,
      }));
    }

    return wordTimestamps.map((wt) => ({
      word: wt.word,
      startSec: speakingStartSec + Math.max(0, wt.startSec - rawMin) * scale,
      endSec: speakingStartSec + Math.max(0.05, wt.endSec - rawMin) * scale,
    }));
  }

  const totalSpan = Math.max(0.6, speakingEndSec - speakingStartSec);
  const weights = cleanWords.map((w) => {
    const cleanLen = w.replace(/[^a-zA-Z0-9]/g, "").length;
    const pauseBonus = /[.!?]$/.test(w) ? 3.2 : /[,;:—-]$/.test(w) ? 1.6 : 0;
    return Math.max(1.8, cleanLen + 1.2 + pauseBonus);
  });
  const totalWeight = weights.reduce((a, b) => a + b, 0);

  const timedWords: { word: string; startSec: number; endSec: number }[] = [];
  let cursor = speakingStartSec;
  for (let i = 0; i < cleanWords.length; i++) {
    const dur = (weights[i] / totalWeight) * totalSpan;
    timedWords.push({
      word: cleanWords[i],
      startSec: cursor,
      endSec: cursor + dur,
    });
    cursor += dur;
  }
  return timedWords;
}

function normalizeCueTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s']/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

/**
 * Matches a beat's spoken cuePhrase against normalized audio wordTimestamps so
 * character acting triggers at the exact spoken words rather than estimated timing.
 */
export function resolveBeatPhraseWindow(
  cuePhrase: string | undefined,
  wordTimestamps: WordTimestamp[] | undefined,
  narrationText: string,
  fallbackStartSec: number,
  fallbackEndSec: number,
  authoredDur: number,
  sceneDurationSec: number
): { startSec: number; endSec: number } {
  const safeSceneDur = Number.isFinite(sceneDurationSec) && sceneDurationSec > 0 ? sceneDurationSec : 1;
  const safeAuthoredDur = Number.isFinite(authoredDur) && authoredDur > 0.5 ? authoredDur : safeSceneDur;
  const safeFallbackStart = Number.isFinite(fallbackStartSec) ? Math.max(0, fallbackStartSec) : 0;
  const safeFallbackEnd = Number.isFinite(fallbackEndSec)
    ? Math.max(safeFallbackStart + 0.15, fallbackEndSec)
    : safeFallbackStart + Math.max(0.5, safeAuthoredDur);

  const scale = safeSceneDur / Math.max(0.5, safeAuthoredDur);
  const scaledStart = Math.max(0, Math.min(safeSceneDur - 0.15, safeFallbackStart * scale));
  const scaledEnd = Math.min(safeSceneDur, Math.max(scaledStart + 0.15, safeFallbackEnd * scale));

  if (!cuePhrase || !cuePhrase.trim()) {
    return { startSec: scaledStart, endSec: scaledEnd };
  }

  const cueTokens = normalizeCueTokens(cuePhrase);
  if (cueTokens.length === 0) {
    return { startSec: scaledStart, endSec: scaledEnd };
  }

  const timedWords = resolveCaptionWordTimings(
    narrationText,
    0.04,
    Math.max(0.6, safeSceneDur - 0.12),
    wordTimestamps
  );
  if (timedWords.length === 0) {
    return { startSec: scaledStart, endSec: scaledEnd };
  }

  const normWords = timedWords.map((w) =>
    w.word.toLowerCase().replace(/[^a-z0-9']/g, "")
  );

  // Exact contiguous token match first
  for (let i = 0; i <= normWords.length - cueTokens.length; i++) {
    let matched = true;
    for (let j = 0; j < cueTokens.length; j++) {
      if (normWords[i + j] !== cueTokens[j]) {
        matched = false;
        break;
      }
    }
    if (matched) {
      const startRaw = Number.isFinite(timedWords[i].startSec) ? timedWords[i].startSec : scaledStart;
      const endWordRaw = Number.isFinite(timedWords[i + cueTokens.length - 1].endSec)
        ? timedWords[i + cueTokens.length - 1].endSec
        : scaledEnd;
      const start = Math.max(0, Math.min(safeSceneDur - 0.15, startRaw - 0.06));
      const minDur = Math.max(0.75, Math.min(1.6, scaledEnd - scaledStart));
      const rawEnd = endWordRaw + 0.28;
      const end = Math.min(safeSceneDur, Math.max(start + minDur, rawEnd));
      return { startSec: start, endSec: end };
    }
  }

  // Fallback: first significant token (>= 4 chars) match
  const significantCue = cueTokens.find((t) => t.length >= 4) || cueTokens[0];
  const singleIdx = normWords.findIndex((w) => w === significantCue);
  if (singleIdx !== -1) {
    const startRaw = Number.isFinite(timedWords[singleIdx].startSec) ? timedWords[singleIdx].startSec : scaledStart;
    const start = Math.max(0, Math.min(safeSceneDur - 0.15, startRaw - 0.06));
    const span = Math.max(0.85, scaledEnd - scaledStart);
    const end = Math.min(safeSceneDur, start + span);
    return { startSec: start, endSec: end };
  }

  return { startSec: scaledStart, endSec: scaledEnd };
}

/**
 * Resolves the active story beat (locked to cuePhrase wordTimestamps when available,
 * otherwise scaled cleanly to the quantized scene duration).
 */
export function resolveBeatAtLocalTime(
  scene: Scene,
  localTimeSec: number,
  sceneDurationSec: number
): { beat: SceneBeat; beatProgress: number; beatElapsedSec: number } | null {
  const beats = scene.beats && scene.beats.length > 0 ? scene.beats : inferSceneChoreography(scene);
  if (beats.length === 0) return null;

  const safeSceneDur = Number.isFinite(sceneDurationSec) && sceneDurationSec > 0 ? sceneDurationSec : 1;
  const safeLocalTime = Number.isFinite(localTimeSec) ? Math.max(0, Math.min(safeSceneDur, localTimeSec)) : 0;

  const lastBeatEnd = beats[beats.length - 1]?.endSec;
  const rawAuthoredEnd = Number.isFinite(lastBeatEnd) && lastBeatEnd > 0
    ? lastBeatEnd
    : Number.isFinite(scene.durationSec) && scene.durationSec > 0
    ? scene.durationSec
    : safeSceneDur;
  const authoredEnd = Math.max(0.5, rawAuthoredEnd);

  // Compute monotonic phrase-locked windows
  const windows = beats.map((b) =>
    resolveBeatPhraseWindow(
      b.cuePhrase,
      scene.audio?.wordTimestamps,
      scene.narrationText,
      b.startSec,
      b.endSec,
      authoredEnd,
      safeSceneDur
    )
  );
  for (let i = 1; i < windows.length; i++) {
    if (windows[i].startSec < windows[i - 1].startSec + 0.15) {
      windows[i].startSec = Math.max(0, Math.min(safeSceneDur - 0.15, windows[i - 1].startSec + 0.15));
    }
    if (windows[i - 1].endSec > windows[i].startSec) {
      windows[i - 1].endSec = windows[i].startSec;
    }
    if (windows[i].endSec < windows[i].startSec + 0.15) {
      windows[i].endSec = Math.min(safeSceneDur, windows[i].startSec + 0.15);
    }
  }
  windows[windows.length - 1].endSec = safeSceneDur;

  for (let i = 0; i < beats.length; i++) {
    const startSec = Number.isFinite(windows[i].startSec) ? windows[i].startSec : 0;
    const endSec = Number.isFinite(windows[i].endSec) ? windows[i].endSec : safeSceneDur;
    if (safeLocalTime <= endSec || i === beats.length - 1) {
      const span = Math.max(0.15, endSec - startSec);
      const elapsed = Math.max(0, safeLocalTime - startSec);
      const progress = Math.max(0, Math.min(1, elapsed / span));
      return {
        beat: beats[i],
        beatElapsedSec: Number.isFinite(elapsed) ? elapsed : 0,
        beatProgress: Number.isFinite(progress) ? progress : 0,
      };
    }
  }
  return null;
}

/**
 * Single authoritative timeline shared by Studio live preview, WebM export,
 * Thumbnail export, and the GitHub Actions Python/Chromium/FFmpeg pipeline.
 */
export function buildProjectTimeline(
  project: Pick<Project, "fps" | "scenes" | "characters">,
  audioDurationsOverride?: (number | null | undefined)[]
): ProjectTimeline {
  const fps: 24 | 30 = project.fps === 30 ? 30 : 24;
  const scenes = project.scenes || [];
  const entries: SceneTimelineEntry[] = [];
  const speechWindows: { startOffset: number; endOffset: number }[] = [];

  let cursorFrame = 0;

  for (let i = 0; i < scenes.length; i++) {
    const scene = scenes[i];
    const override = audioDurationsOverride?.[i];
    const hasRecordedVoice =
      (override !== null && override !== undefined && override > 0) ||
      Boolean((scene.audio.blobKey || scene.audio.source === "gemini") && scene.audio.durationSec > 0.05);

    const voiceDurationSec = hasRecordedVoice
      ? Math.max(0.05, override && override > 0 ? override : scene.audio.durationSec)
      : 0;

    const minRequiredSec = hasRecordedVoice
      ? Math.max(scene.durationSec || 0.8, voiceDurationSec + SCENE_TAIL_GAP_SEC, 0.8)
      : Math.max(scene.durationSec || 0.8, 0.8);

    const frameCount = Math.max(12, Math.ceil(minRequiredSec * fps - 1e-3));
    const startFrame = cursorFrame;
    const endFrame = startFrame + frameCount;
    const startSec = startFrame / fps;
    const durationSec = frameCount / fps;
    const endSec = endFrame / fps;

    const voiceStartSec = startSec;
    const voiceEndSec = hasRecordedVoice ? Math.min(endSec, voiceStartSec + voiceDurationSec) : startSec;

    if (hasRecordedVoice) {
      speechWindows.push({
        startOffset: voiceStartSec,
        endOffset: voiceEndSec,
      });
    }

    const captionStartSec = startSec + 0.08;
    const captionEndSec = hasRecordedVoice
      ? Math.max(captionStartSec + 0.4, voiceEndSec - 0.08)
      : Math.max(captionStartSec + 0.4, endSec - 0.14);

    const transition = resolveTimelineTransition(scene, i, scenes.length);
    const transitionInSec = transition === "iris" ? 0.38 : transition === "wipe" ? 0.28 : 0.18;
    const transitionOutSec = transition === "iris" ? 0.32 : transition === "wipe" ? 0.22 : 0.15;

    const sfxCue = resolveTimelineSfx(scene, project, i);
    const sfxAtSec = sfxCue === "none" ? startSec : startSec + 0.03;

    entries.push({
      sceneId: scene.id,
      sceneIndex: i,
      isFirstScene: i === 0,
      isLastScene: i === scenes.length - 1,
      startFrame,
      frameCount,
      endFrame,
      startSec,
      durationSec,
      endSec,
      voiceStartSec,
      voiceDurationSec,
      voiceEndSec,
      captionStartSec,
      captionEndSec,
      sfxCue,
      sfxAtSec,
      transition,
      transitionInSec,
      transitionOutSec,
    });

    cursorFrame = endFrame;
  }

  return {
    fps,
    totalFrames: cursorFrame,
    totalDurationSec: cursorFrame / fps,
    scenes: entries,
    speechWindows,
  };
}

export function findTimelineSceneAtTime(
  project: Pick<Project, "fps" | "scenes" | "characters">,
  timeline: ProjectTimeline,
  globalTimeSec: number
): { entry: SceneTimelineEntry; scene: Scene; localTimeSec: number } | null {
  if (!timeline.scenes.length || !project.scenes.length) return null;
  const clampedGlobal = Math.max(0, globalTimeSec);

  for (let i = 0; i < timeline.scenes.length; i++) {
    const entry = timeline.scenes[i];
    if (clampedGlobal < entry.endSec - 1e-6 || i === timeline.scenes.length - 1) {
      const scene = project.scenes[i];
      if (!scene) return null;
      return {
        entry,
        scene,
        localTimeSec: Math.max(0, Math.min(entry.durationSec, clampedGlobal - entry.startSec)),
      };
    }
  }
  return null;
}
