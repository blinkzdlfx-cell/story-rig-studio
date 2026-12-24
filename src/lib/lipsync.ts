import type { AspectRatio, Character, Project, Scene, VisemeCue, VisemeShape } from "../types";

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
    // Brief word separation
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

export function computeSceneHash(
  scene: Pick<
    Scene,
    | "narrationText"
    | "speakerCharacterId"
    | "voiceStyle"
    | "activeCharacters"
    | "background"
    | "camera"
    | "durationSec"
  >,
  characters: Character[],
  aspectRatio: AspectRatio
): string {
  const speaker = characters.find((c) => c.id === scene.speakerCharacterId);
  const castSignatures = scene.activeCharacters.map((placement) => {
    const ch = characters.find((c) => c.id === placement.characterId);
    return { placement, rig: ch?.rig };
  });

  const payload = JSON.stringify({
    aspectRatio,
    narrationText: scene.narrationText,
    speakerVoice: speaker ? `${speaker.voiceName}:${speaker.edgeVoiceId}:${speaker.pitchOffset}` : "",
    voiceStyle: scene.voiceStyle || "",
    durationSec: Number(scene.durationSec.toFixed(2)),
    castSignatures,
    background: scene.background,
    camera: scene.camera,
  });

  return fnv1aHash(payload);
}

/** Estimates rendered H.264 1080p MP4 size (bytes) for 2D vector animation (~1.4 Mbps avg). */
export function estimateSceneMp4Bytes(durationSec: number, aspectRatio: AspectRatio, fps: 24 | 30): number {
  const bitrateBps = aspectRatio === "16:9" ? 1_450_000 : 1_350_000;
  const fpsFactor = fps === 30 ? 1.12 : 1.0;
  return Math.round(((bitrateBps * fpsFactor) / 8) * Math.max(1, durationSec));
}

export function estimateProjectMp4Bytes(project: Pick<Project, "scenes" | "aspectRatio" | "fps">): number {
  const sum = project.scenes.reduce(
    (acc, s) => acc + estimateSceneMp4Bytes(s.durationSec, project.aspectRatio, project.fps),
    0
  );
  // Add small container + audio stream overhead (~6%)
  return Math.round(sum * 1.06);
}

export function getProjectTotalDuration(project: Pick<Project, "scenes">): number {
  return project.scenes.reduce((acc, s) => acc + Math.max(0.5, s.durationSec), 0);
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
  // ~2.45 words/sec natural storytelling cadence + brief lead-in/out pad
  return Number(Math.max(3.5, Math.min(18, words / 2.45 + 1.0)).toFixed(1));
}
