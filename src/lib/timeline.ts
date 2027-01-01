import type {
  ActingBeat,
  Character,
  Project,
  Scene,
  WordTimestamp,
} from "../types";

export const SCENE_TAIL_GAP_SEC = 0.22;
export const RENDERER_VERSION = "2.0-gsap-layered";

export interface TimelineSceneEntry {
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
  sfxCue: NonNullable<Scene["sfxCue"]>;
  sfxAtSec: number;
  transition: NonNullable<Scene["transition"]>;
  transitionInSec: number;
  transitionOutSec: number;
}

export interface ProjectTimeline {
  fps: 24 | 30;
  totalFrames: number;
  totalDurationSec: number;
  scenes: TimelineSceneEntry[];
  speechWindows: { startOffset: number; endOffset: number }[];
}

export function estimateSpeechDuration(text: string): number {
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  return Math.max(3.2, Number((words / 2.45 + 0.55).toFixed(2)));
}

/**
 * Generates proportional word timestamps when real Whisper/audio timing is not yet available.
 */
export function buildEstimatedWordTimestamps(
  text: string,
  durationSec: number
): WordTimestamp[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const speechStart = 0.08;
  const speechEnd = Math.max(speechStart + 0.4, durationSec - 0.16);
  const weights = words.map((w) => {
    const letters = w.replace(/[^a-zA-Z0-9]/g, "").length;
    const pause = /[.!?]$/.test(w) ? 2.6 : /[,;:—-]$/.test(w) ? 1.3 : 0;
    return Math.max(1.6, letters + 1.1 + pause);
  });
  const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;
  const span = Math.max(0.4, speechEnd - speechStart);
  let cursor = speechStart;
  return words.map((word, idx) => {
    const seg = (weights[idx] / totalWeight) * span;
    const item = {
      word,
      startSec: Number(cursor.toFixed(3)),
      endSec: Number((cursor + seg).toFixed(3)),
    };
    cursor += seg;
    return item;
  });
}

function normalizeToken(word: string): string {
  return word.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/**
 * Finds exact spoken start/end time of a cue phrase inside Whisper or estimated word timestamps.
 */
export function resolveCuePhraseWindow(
  cuePhrase: string | undefined,
  words: WordTimestamp[] | undefined
): { startSec: number; endSec: number } | null {
  if (!cuePhrase || !words || words.length === 0) return null;
  const cueTokens = cuePhrase.split(/\s+/).map(normalizeToken).filter(Boolean);
  if (cueTokens.length === 0) return null;
  const wordTokens = words.map((w) => normalizeToken(w.word));

  for (let i = 0; i <= wordTokens.length - cueTokens.length; i++) {
    let matched = true;
    for (let j = 0; j < cueTokens.length; j++) {
      if (wordTokens[i + j] !== cueTokens[j]) {
        matched = false;
        break;
      }
    }
    if (matched) {
      const startSec = words[i].startSec;
      const endSec = words[Math.min(words.length - 1, i + cueTokens.length - 1)].endSec;
      return { startSec, endSec };
    }
  }

  // Fallback: match the longest meaningful cue word
  const longest = [...cueTokens].sort((a, b) => b.length - a.length)[0];
  if (longest && longest.length >= 3) {
    const hitIdx = wordTokens.findIndex((t) => t === longest || t.startsWith(longest));
    if (hitIdx >= 0) {
      return { startSec: words[hitIdx].startSec, endSec: words[hitIdx].endSec };
    }
  }
  return null;
}

export function buildProjectTimeline(
  project: Project,
  audioDurationOverrides?: (number | null)[]
): ProjectTimeline {
  const fps: 24 | 30 = project.fps === 30 ? 30 : 24;
  const scenes: TimelineSceneEntry[] = [];
  const speechWindows: { startOffset: number; endOffset: number }[] = [];
  let cursorFrame = 0;

  for (let i = 0; i < project.scenes.length; i++) {
    const scene = project.scenes[i];
    const override = audioDurationOverrides?.[i] ?? null;
    const hasAudio =
      (override !== null && override > 0.05) ||
      (scene.audio.source !== "preview" && scene.audio.durationSec > 0.05);
    const voiceDur = hasAudio
      ? Math.max(0.05, override ?? scene.audio.durationSec)
      : 0;
    const minRequired = hasAudio
      ? Math.max(scene.durationSec || 1, voiceDur + SCENE_TAIL_GAP_SEC, 1.0)
      : Math.max(scene.durationSec || 1, 1.0);

    const frameCount = Math.max(12, Math.ceil(minRequired * fps - 1e-3));
    const startFrame = cursorFrame;
    const endFrame = startFrame + frameCount;
    const startSec = startFrame / fps;
    const durationSec = frameCount / fps;
    const endSec = endFrame / fps;
    const voiceStartSec = startSec;
    const voiceEndSec = hasAudio ? Math.min(endSec, voiceStartSec + voiceDur) : startSec;

    if (hasAudio) {
      speechWindows.push({ startOffset: voiceStartSec, endOffset: voiceEndSec });
    }

    const transition = scene.transition || (i === 0 ? "iris" : i % 2 === 0 ? "fade" : "wipe");
    const transitionInSec = transition === "iris" ? 0.36 : transition === "wipe" ? 0.28 : 0.2;
    const transitionOutSec = transition === "iris" ? 0.3 : transition === "wipe" ? 0.22 : 0.16;
    const sfxCue = scene.sfxCue || "none";

    scenes.push({
      sceneId: scene.id,
      sceneIndex: i,
      isFirstScene: i === 0,
      isLastScene: i === project.scenes.length - 1,
      startFrame,
      frameCount,
      endFrame,
      startSec,
      durationSec,
      endSec,
      voiceStartSec,
      voiceDurationSec: voiceDur,
      voiceEndSec,
      sfxCue,
      sfxAtSec: startSec + 0.04,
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
    scenes,
    speechWindows,
  };
}

export function findTimelineSceneAtTime(
  project: Project,
  timeline: ProjectTimeline,
  globalTimeSec: number
): { entry: TimelineSceneEntry; scene: Scene; localTimeSec: number } | null {
  if (timeline.scenes.length === 0 || project.scenes.length === 0) return null;
  const clamped = Math.max(0, Math.min(Math.max(0, timeline.totalDurationSec - 0.001), globalTimeSec));
  const entry =
    timeline.scenes.find((s) => clamped >= s.startSec && clamped < s.endSec) ??
    timeline.scenes[timeline.scenes.length - 1];
  const scene = project.scenes[entry.sceneIndex] ?? project.scenes[0];
  if (!scene) return null;
  return {
    entry,
    scene,
    localTimeSec: Math.max(0, Math.min(entry.durationSec, clamped - entry.startSec)),
  };
}

export interface ResolvedActingBeat {
  beat: ActingBeat;
  resolvedStartSec: number;
  resolvedEndSec: number;
  progress: number; // 0..1 inside this beat
}

/**
 * Resolves all acting beats for a scene, snapping any beat with a `cuePhrase`
 * directly onto exact word timestamps.
 */
export function resolveSceneBeats(scene: Scene, sceneDurationSec: number): ResolvedActingBeat[] {
  const words =
    scene.audio.wordTimestamps && scene.audio.wordTimestamps.length > 0
      ? scene.audio.wordTimestamps
      : buildEstimatedWordTimestamps(scene.narrationText, sceneDurationSec);

  return (scene.beats || []).map((beat) => {
    const windowMatch = resolveCuePhraseWindow(beat.cuePhrase, words);
    const span = Math.max(0.9, beat.endSec - beat.startSec);
    const startSec = windowMatch
      ? Math.max(0, Math.min(sceneDurationSec - 0.4, windowMatch.startSec))
      : Math.max(0, Math.min(sceneDurationSec - 0.4, beat.startSec));
    const endSec = windowMatch
      ? Math.min(sceneDurationSec, Math.max(windowMatch.endSec + 0.65, startSec + Math.min(span, 2.4)))
      : Math.min(sceneDurationSec, Math.max(startSec + 0.6, beat.endSec));
    return {
      beat,
      resolvedStartSec: startSec,
      resolvedEndSec: endSec,
      progress: 0,
    };
  });
}

export function resolveActiveBeatAtTime(
  scene: Scene,
  localTimeSec: number,
  sceneDurationSec: number
): ResolvedActingBeat | null {
  const resolved = resolveSceneBeats(scene, sceneDurationSec);
  if (resolved.length === 0) return null;
  const hit = resolved.find(
    (b) => localTimeSec >= b.resolvedStartSec && localTimeSec <= b.resolvedEndSec
  );
  if (hit) {
    const len = Math.max(0.15, hit.resolvedEndSec - hit.resolvedStartSec);
    return {
      ...hit,
      progress: Math.max(0, Math.min(1, (localTimeSec - hit.resolvedStartSec) / len)),
    };
  }
  return null;
}

export function fnv1a(text: string): string {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

export function computeSceneHash(scene: Scene, characters: Character[], aspectRatio: string): string {
  const payload = JSON.stringify({
    v: RENDERER_VERSION,
    ratio: aspectRatio,
    title: scene.title,
    text: scene.narrationText,
    dur: scene.durationSec,
    bg: scene.background,
    cam: scene.camera,
    actors: scene.activeCharacters,
    beats: scene.beats,
    props: scene.customProps,
    exp: scene.explainerVisuals,
    chars: characters
      .filter((c) => scene.activeCharacters.some((a) => a.characterId === c.id))
      .map((c) => ({ id: c.id, rig: c.rig })),
  });
  return fnv1a(payload);
}

export function computeAudioHash(scene: Scene, speaker?: Character, engine = "edge"): string {
  return fnv1a(
    JSON.stringify({
      text: scene.narrationText,
      style: scene.voiceStyle,
      voice: speaker?.voiceName ?? "",
      edge: speaker?.edgeVoiceId ?? "",
      rate: speaker?.speakingRate ?? 1,
      pitch: speaker?.pitchOffset ?? 0,
      engine,
    })
  );
}

export function resolveCaptionWordTimings(
  text: string,
  capStart: number,
  capEnd: number,
  wordTimestamps?: WordTimestamp[]
): WordTimestamp[] {
  if (wordTimestamps && wordTimestamps.length > 0) return wordTimestamps;
  const span = Math.max(0.5, capEnd - capStart);
  return buildEstimatedWordTimestamps(text, span).map((w) => ({
    ...w,
    startSec: w.startSec + capStart,
    endSec: w.endSec + capStart,
  }));
}
