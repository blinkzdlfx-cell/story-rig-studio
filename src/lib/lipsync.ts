import type {
  AspectRatio,
  Character,
  Project,
  Scene,
  VisemeCue,
  VisemeShape,
  WordTimestamp,
} from "../types";
import { RENDERER_VERSION, buildProjectTimeline } from "./timeline";

export { RENDERER_VERSION };

/**
 * Generates deterministic Rhubarb-compatible mouth visemes straight from text
 * so animated previews lip-sync naturally even before real TTS audio is synthesized.
 */
export function generateTextVisemes(text: string, durationSec: number): VisemeCue[] {
  const clean = text.trim().toLowerCase();
  if (!clean) {
    return [{ startSec: 0, endSec: Math.max(0.5, durationSec), mouthShape: "X" }];
  }

  const tokens = clean.match(/[a-z']+|[.,!?;:]/g) || [];
  if (tokens.length === 0) {
    return [{ startSec: 0, endSec: Math.max(0.5, durationSec), mouthShape: "X" }];
  }

  const units: { shape: VisemeShape; weight: number }[] = [];

  for (const token of tokens) {
    if (/^[.,!?;:]$/.test(token)) {
      units.push({ shape: "X", weight: token === "," ? 2.2 : 3.6 });
      continue;
    }

    for (let i = 0; i < token.length; i++) {
      const ch = token[i];
      const next = token[i + 1] || "";

      if (ch === "m" || ch === "b" || ch === "p") {
        units.push({ shape: "A", weight: 1 });
      } else if (ch === "f" || ch === "v") {
        units.push({ shape: "G", weight: 1 });
      } else if (ch === "o" && next === "o") {
        units.push({ shape: "F", weight: 1.5 });
        i++;
      } else if (ch === "e" && next === "e") {
        units.push({ shape: "B", weight: 1.3 });
        i++;
      } else if (ch === "a") {
        units.push({ shape: "D", weight: 1.4 });
      } else if (ch === "o") {
        units.push({ shape: "E", weight: 1.35 });
      } else if (ch === "u" || ch === "w") {
        units.push({ shape: "F", weight: 1.2 });
      } else if (ch === "e" || ch === "i" || ch === "y") {
        units.push({ shape: "C", weight: 1.2 });
      } else if (ch === "l" || ch === "r") {
        units.push({ shape: "H", weight: 1.0 });
      } else if (ch === "s" || ch === "z" || ch === "c" || ch === "t" || ch === "d" || ch === "n") {
        units.push({ shape: "B", weight: 0.9 });
      }
    }
    units.push({ shape: "X", weight: 0.6 });
  }

  const totalWeight = units.reduce((acc, u) => acc + u.weight, 0) || 1;
  const usableDuration = Math.max(0.5, durationSec - 0.35);
  const startPad = 0.15;

  const cues: VisemeCue[] = [];
  if (startPad > 0) {
    cues.push({ startSec: 0, endSec: startPad, mouthShape: "X" });
  }

  let cursor = startPad;
  for (const unit of units) {
    const seg = (unit.weight / totalWeight) * usableDuration;
    const prev = cues[cues.length - 1];
    if (prev && prev.mouthShape === unit.shape) {
      prev.endSec = Number((cursor + seg).toFixed(3));
    } else {
      cues.push({
        startSec: Number(cursor.toFixed(3)),
        endSec: Number((cursor + seg).toFixed(3)),
        mouthShape: unit.shape,
      });
    }
    cursor += seg;
  }

  if (cursor < durationSec) {
    cues.push({
      startSec: Number(cursor.toFixed(3)),
      endSec: Number(durationSec.toFixed(3)),
      mouthShape: "X",
    });
  }

  return cues;
}

/**
 * Computes word timestamps aligned proportionally against active audio speech regions
 * or clean natural cadence when waveforms aren't yet synthesized.
 */
export function alignWordsToVisemes(
  text: string,
  durationSec: number,
  visemes: VisemeCue[]
): WordTimestamp[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const speechWindows = visemes.filter((v) => v.mouthShape !== "X" && v.endSec > v.startSec);
  const speechStart = speechWindows.length > 0 ? speechWindows[0].startSec : 0.08;
  const speechEnd =
    speechWindows.length > 0
      ? Math.max(speechStart + 0.35, speechWindows[speechWindows.length - 1].endSec)
      : Math.max(0.45, durationSec - 0.15);

  const weights = words.map((w) => {
    const letters = w.replace(/[^a-zA-Z0-9]/g, "").length;
    const pause = /[.!?]$/.test(w) ? 2.8 : /[,;:—-]$/.test(w) ? 1.4 : 0;
    return Math.max(1.8, letters + 1.2 + pause);
  });
  const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;
  const span = Math.max(0.4, speechEnd - speechStart);

  let cursor = speechStart;
  return words.map((word, idx) => {
    const seg = (weights[idx] / totalWeight) * span;
    const item: WordTimestamp = {
      word,
      startSec: Number(cursor.toFixed(3)),
      endSec: Number((cursor + seg).toFixed(3)),
    };
    cursor += seg;
    return item;
  });
}

export function getActiveViseme(cues: VisemeCue[], localTimeSec: number): VisemeShape {
  if (!cues || cues.length === 0) return "X";
  for (let i = 0; i < cues.length; i++) {
    const c = cues[i];
    if (localTimeSec >= c.startSec && localTimeSec < c.endSec) {
      return c.mouthShape;
    }
  }
  return "X";
}

export function fnv1aHash(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

export interface SceneHashOptions {
  fps?: 24 | 30;
  sceneIndex?: number;
  totalScenes?: number;
  ttsEngine?: string;
  geminiTtsModel?: string;
  showCaptions?: boolean;
}

export function computeAudioHash(
  scene: Pick<Scene, "narrationText" | "speakerCharacterId" | "voiceStyle">,
  characters: Character[],
  ttsEngine = "kokoro",
  geminiTtsModel = ""
): string {
  const speaker = characters.find((c) => c.id === scene.speakerCharacterId);
  const payload = JSON.stringify({
    narrationText: scene.narrationText,
    speakerVoice: speaker
      ? `${speaker.voiceName}:${speaker.kokoroVoiceId || "af_heart"}:${speaker.speakingRate ?? 1}:${speaker.edgeVoiceId}:${speaker.pitchOffset}`
      : "",
    voiceStyle: scene.voiceStyle || "",
    ttsEngine,
    geminiTtsModel: ttsEngine === "gemini" ? geminiTtsModel : "",
  });
  return fnv1aHash(payload);
}

export function computeSceneHash(
  scene: Pick<
    Scene,
    | "order"
    | "title"
    | "narrationText"
    | "speakerCharacterId"
    | "voiceStyle"
    | "sfxCue"
    | "transition"
    | "activeCharacters"
    | "beats"
    | "explainerVisuals"
    | "customProps"
    | "reuseSceneFromOrder"
    | "background"
    | "camera"
    | "durationSec"
    | "audio"
  >,
  characters: Character[],
  aspectRatio: AspectRatio,
  options: SceneHashOptions = {}
): string {
  const speaker = characters.find((c) => c.id === scene.speakerCharacterId);
  const castSignatures = scene.activeCharacters.map((placement) => {
    const ch = characters.find((c) => c.id === placement.characterId);
    return {
      placement,
      name: ch?.name || "",
      role: ch?.role || "",
      gender: ch?.gender || "",
      ageGroup: ch?.ageGroup || "",
      rig: ch?.rig,
    };
  });

  const sceneIndex = options.sceneIndex ?? scene.order ?? 0;
  const totalScenes = options.totalScenes ?? Math.max(sceneIndex + 1, 1);
  const isLastScene = sceneIndex === totalScenes - 1;
  const visemeDigest = fnv1aHash(JSON.stringify(scene.audio?.visemeTimeline || []));
  const wordsDigest = fnv1aHash(JSON.stringify(scene.audio?.wordTimestamps || []));

  const payload = JSON.stringify({
    rendererVersion: RENDERER_VERSION,
    aspectRatio,
    fps: options.fps === 30 ? 30 : 24,
    sceneIndex,
    isLastScene,
    title: scene.title,
    narrationText: scene.narrationText,
    speakerVoice: speaker
      ? `${speaker.voiceName}:${speaker.kokoroVoiceId || "af_heart"}:${speaker.speakingRate ?? 1}:${speaker.edgeVoiceId}:${speaker.pitchOffset}`
      : "",
    voiceStyle: scene.voiceStyle || "",
    ttsEngine: options.ttsEngine || "",
    geminiTtsModel: options.ttsEngine === "gemini" ? options.geminiTtsModel || "" : "",
    durationSec: Number(scene.durationSec.toFixed(3)),
    audioDigest: {
      source: scene.audio?.source || "preview",
      durationSec: Number((scene.audio?.durationSec || 0).toFixed(3)),
      byteSize: scene.audio?.byteSize || 0,
      visemeDigest,
      wordsDigest,
    },
    castSignatures,
    beats: scene.beats || [],
    explainerVisuals: scene.explainerVisuals || [],
    customProps: scene.customProps || [],
    reuseSceneFromOrder: scene.reuseSceneFromOrder ?? null,
    background: scene.background,
    camera: scene.camera,
    sfxCue: scene.sfxCue || "",
    transition: scene.transition || "",
    showCaptions: options.showCaptions !== false,
  });

  return fnv1aHash(payload);
}

export function refreshSceneHashes(
  scene: Scene,
  project: Pick<Project, "characters" | "aspectRatio" | "fps" | "ttsEngine" | "geminiTtsModel" | "scenes">,
  sceneIndex?: number
): Scene {
  const totalScenes = Math.max(project.scenes.length, 1);
  const idx = sceneIndex ?? Math.max(0, project.scenes.findIndex((s) => s.id === scene.id));
  return {
    ...scene,
    audioHash: computeAudioHash(
      scene,
      project.characters,
      project.ttsEngine,
      project.geminiTtsModel
    ),
    contentHash: computeSceneHash(scene, project.characters, project.aspectRatio, {
      fps: project.fps,
      sceneIndex: idx,
      totalScenes,
      ttsEngine: project.ttsEngine,
      geminiTtsModel: project.geminiTtsModel,
    }),
  };
}

export function refreshProjectHashes<
  T extends Pick<Project, "characters" | "aspectRatio" | "fps" | "ttsEngine" | "geminiTtsModel" | "scenes">
>(project: T): T {
  const totalScenes = Math.max(project.scenes.length, 1);
  return {
    ...project,
    scenes: project.scenes.map((scene, idx) => ({
      ...scene,
      order: idx,
      audioHash: computeAudioHash(
        scene,
        project.characters,
        project.ttsEngine,
        project.geminiTtsModel
      ),
      contentHash: computeSceneHash(scene, project.characters, project.aspectRatio, {
        fps: project.fps,
        sceneIndex: idx,
        totalScenes,
        ttsEngine: project.ttsEngine,
        geminiTtsModel: project.geminiTtsModel,
      }),
    })),
  };
}

/** Estimates rendered H.264 1080p MP4 size (bytes) for 2D vector animation (~1.4 Mbps avg). */
export function estimateSceneMp4Bytes(durationSec: number, aspectRatio: AspectRatio, fps: 24 | 30): number {
  const bitrateBps = aspectRatio === "16:9" ? 1_450_000 : 1_350_000;
  const fpsFactor = fps === 30 ? 1.12 : 1.0;
  return Math.round(((bitrateBps * fpsFactor) / 8) * Math.max(1, durationSec));
}

export function estimateProjectMp4Bytes(
  project: Pick<Project, "scenes" | "aspectRatio" | "fps" | "characters">
): number {
  const timeline = buildProjectTimeline(project);
  const sum = timeline.scenes.reduce(
    (acc, entry) => acc + estimateSceneMp4Bytes(entry.durationSec, project.aspectRatio, timeline.fps),
    0
  );
  return Math.round(sum * 1.06);
}

export function getProjectTotalDuration(project: Pick<Project, "scenes" | "fps" | "characters">): number {
  return buildProjectTimeline(project).totalDurationSec;
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(0)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatTime(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  const tenths = Math.floor((clamped % 1) * 10);
  return `${mins}:${String(secs).padStart(2, "0")}.${tenths}`;
}

export function estimateSpeechDuration(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Number(Math.max(3.5, Math.min(25, words / 2.45 + 1.0)).toFixed(1));
}
