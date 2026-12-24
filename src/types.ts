export type AspectRatio = "16:9" | "9:16";
export type StylePreset = "storybook" | "flat_editorial" | "comic_bold" | "night_noir";
export type TtsEngine = "gemini" | "edge" | "piper";
export type GeminiTtsModel = "gemini-3.8-flash-lite-tts" | "gemini-3.8-flash-tts";

export type BodyShape = "slim" | "regular" | "broad" | "compact";
export type HairStyle = "short" | "spiky" | "bob" | "ponytail" | "curly" | "cap" | "robot_dome" | "fox_ears";
export type OutfitStyle = "hoodie" | "jacket" | "apron" | "tunic" | "suit" | "jumpsuit";
export type EyeStyle = "round" | "sharp" | "sleepy" | "glasses" | "visor";
export type Accessory = "none" | "scarf" | "glasses" | "headphones" | "bow" | "badge" | "antenna";

export type CharacterPose = "idle" | "wave" | "point" | "excited" | "thinking" | "sad" | "walk";
export type CharacterEmotion = "neutral" | "happy" | "surprised" | "angry" | "sad" | "focused";
export type ShotType = "wide" | "medium" | "closeup" | "two-shot";
export type PanDirection = "none" | "left" | "right" | "in" | "out";
export type BackgroundPreset =
  | "bakery_interior"
  | "city_street"
  | "forest_clearing"
  | "cozy_room"
  | "rainy_alley"
  | "rooftop_skyline"
  | "meadow_hills"
  | "library_hall";
export type TimeOfDay = "morning" | "day" | "sunset" | "night";

export type VisemeShape = "X" | "A" | "B" | "C" | "D" | "E" | "F" | "G" | "H";

export interface VisemeCue {
  startSec: number;
  endSec: number;
  mouthShape: VisemeShape;
}

export type CharacterSpecies =
  | "human"
  | "rat"
  | "mouse"
  | "cat"
  | "dog"
  | "bird"
  | "rabbit"
  | "fox"
  | "bear"
  | "robot";

export interface RigConfig {
  species?: CharacterSpecies;
  bodyShape: BodyShape;
  heightScale: number; // 0.78 - 1.15
  skinColor: string;
  hairStyle: HairStyle;
  hairColor: string;
  outfitStyle: OutfitStyle;
  outfitColor: string;
  accentColor: string;
  eyeStyle: EyeStyle;
  accessory: Accessory;
}

export interface Character {
  id: string;
  name: string;
  role: string;
  voiceName: "Kore" | "Puck" | "Charon" | "Fenrir" | "Zephyr";
  edgeVoiceId: string;
  pitchOffset: number; // -20 to +20 (%)
  rig: RigConfig;
}

export interface SceneCharacterPlacement {
  characterId: string;
  slot: "left" | "center" | "right";
  facing: "left" | "right";
  pose: CharacterPose;
  emotion: CharacterEmotion;
}

export interface BackgroundConfig {
  preset: BackgroundPreset;
  timeOfDay: TimeOfDay;
  skyColor: string;
  groundColor: string;
  props: string[];
}

export interface CameraConfig {
  shotType: ShotType;
  panDirection: PanDirection;
  zoomStart: number;
  zoomEnd: number;
}

export interface SceneAudio {
  mimeType: string;
  durationSec: number;
  blobKey?: string;
  byteSize: number;
  source: "gemini" | "preview";
  visemeTimeline: VisemeCue[];
}

export type SceneRenderStatus = "draft" | "cached" | "dirty" | "rendering" | "error";

export type MusicMood = "none" | "warm" | "playful" | "calm" | "comedy" | "suspense";
export type SfxCue =
  | "none"
  | "whoosh"
  | "boing"
  | "sparkle"
  | "pop"
  | "footstep"
  | "latch"
  | "thud"
  | "ding"
  | "rain"
  | "birds";
export type SceneTransition = "fade" | "wipe" | "iris";

export interface AudioMixSettings {
  musicMood: MusicMood;
  voiceVolume: number; // 0..1
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
  duckingEnabled: boolean;
}

export const DEFAULT_AUDIO_MIX: AudioMixSettings = {
  musicMood: "warm",
  voiceVolume: 1,
  musicVolume: 0.28,
  sfxVolume: 0.48,
  duckingEnabled: true,
};

export interface PostKit {
  title: string;
  hook: string;
  description: string;
  hashtags: string[];
  thumbnailSceneIndex: number;
  thumbnailHeadline: string;
  generatedAt: string;
}

export interface Series {
  id: string;
  name: string;
  premise: string;
  defaultFormat: AspectRatio | "both";
  defaultDurationSec: number;
  defaultSceneCount: number;
  defaultSpeakingStyle: string;
  musicMood: MusicMood;
  sfxEnabled: boolean;
  characters: Character[];
  createdAt: string;
  updatedAt: string;
}

export type BatchItemStatus =
  | "queued"
  | "writing"
  | "voicing"
  | "postkit"
  | "done"
  | "failed"
  | "cancelled";

export interface BatchQueueItem {
  id: string;
  seriesId: string;
  prompt: string;
  aspectRatio: AspectRatio;
  status: BatchItemStatus;
  progressLabel?: string;
  error?: string;
  projectId?: string;
  createdAt: string;
}

export interface Scene {
  id: string;
  order: number;
  title: string;
  durationSec: number;
  narrationText: string;
  speakerCharacterId: string;
  voiceStyle?: string;
  sfxCue?: SfxCue;
  transition?: SceneTransition;
  activeCharacters: SceneCharacterPlacement[];
  background: BackgroundConfig;
  camera: CameraConfig;
  audio: SceneAudio;
  contentHash: string;
  renderStatus: SceneRenderStatus;
  lastError?: string;
}

export interface ProjectStorageMeta {
  exported: boolean;
  exportedAt?: string;
  estimatedMp4Bytes: number;
  remoteArtifactName?: string;
  retentionDays: number;
  publishRelease: boolean;
}

export interface Project {
  id: string;
  seriesId?: string;
  title: string;
  synopsis: string;
  prompt: string;
  aspectRatio: AspectRatio;
  fps: 24 | 30;
  stylePreset: StylePreset;
  targetDurationSec: number;
  ttsEngine: TtsEngine;
  geminiTtsModel: GeminiTtsModel;
  audioMix?: AudioMixSettings;
  postKit?: PostKit;
  characters: Character[];
  scenes: Scene[];
  storage: ProjectStorageMeta;
  createdAt: string;
  updatedAt: string;
}

export interface PipelineSettings {
  githubRepo: string; // e.g. "your-user/storyrig-engine"
  repoVisibility: "public" | "private";
  retentionDays: 1 | 3 | 7 | 14 | 30;
  publishToReleases: boolean;
  autoDeleteArtifactsAfterRelease: boolean;
  workerName: string;
  defaultTtsEngine: TtsEngine;
}

export type ActiveView = "studio" | "series" | "cast" | "pipeline" | "projects";

export type StudioMode = "guided" | "manual";
export type VoiceName = "Kore" | "Puck" | "Charon" | "Fenrir" | "Zephyr";
export type GuidedStep = "ratio" | "duration" | "scenes" | "voice" | "style";

export const MIN_DURATION_SEC = 15;
export const MAX_DURATION_SEC = 300; // 5 minutes
export const MIN_SCENE_COUNT = 3;
export const MAX_SCENE_COUNT = 24;

export interface StudioSettings {
  mode: StudioMode;
  aspectRatio: AspectRatio;
  durationSec: number; // 15 - 300
  sceneCount: number; // 3 - 24
  voiceName: VoiceName;
  speakingStyle: string;
  keepSameCharacters: boolean;
  ttsModel: GeminiTtsModel;
}

export interface GuidedDraft {
  aspectRatio: AspectRatio;
  durationSec: number; // 15 - 300
  sceneCount: number; // 3 - 24
  voiceName: VoiceName;
  speakingStyle: string;
  customSuggestions: string[];
}

export interface GuidedSession {
  active: boolean;
  step: GuidedStep;
  prompt: string;
  draft: GuidedDraft;
}

export const DURATION_PRESETS: { sec: number; label: string; sub: string }[] = [
  { sec: 30, label: "30s", sub: "Quick clip" },
  { sec: 60, label: "1 min", sub: "Short story" },
  { sec: 120, label: "2 min", sub: "Standard" },
  { sec: 180, label: "3 min", sub: "Full story" },
  { sec: 300, label: "5 min", sub: "Long episode" },
];

export const SCENE_COUNT_PRESETS: number[] = [4, 6, 8, 12, 16];

export function formatDurationLabel(sec: number): string {
  const safe = Math.max(1, Math.round(sec));
  if (safe < 60) return `${safe}s`;
  const m = Math.floor(safe / 60);
  const rem = safe % 60;
  return rem === 0 ? `${m}m` : `${m}m ${rem}s`;
}

export function describePacing(totalSec: number, sceneCount: number): string {
  const safeScenes = Math.max(1, sceneCount);
  const perSceneSec = Math.max(1, Math.round(totalSec / safeScenes));
  const approxWords = Math.max(8, Math.round(perSceneSec * 2.4));
  return `${formatDurationLabel(totalSec)} across ${safeScenes} scenes ≈ ${perSceneSec}s (~${approxWords} words) per scene`;
}

/** Parses inputs like "90", "90s", "2m", "2m 30s", "2:30", "3 minutes" into seconds clamped 15..300. */
export function parseDurationInput(raw: string): { seconds: number; clamped: boolean } | null {
  const text = raw.trim().toLowerCase();
  if (!text) return null;

  let seconds: number | null = null;
  const colonMatch = text.match(/(\d+)\s*:\s*(\d{1,2})/);
  if (colonMatch) {
    seconds = Number(colonMatch[1]) * 60 + Number(colonMatch[2]);
  } else {
    const minMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:m|min|mins|minute|minutes)\b/);
    const secMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:s|sec|secs|second|seconds)\b/);
    if (minMatch || secMatch) {
      seconds =
        (minMatch ? Number(minMatch[1]) * 60 : 0) + (secMatch ? Number(secMatch[1]) : 0);
    } else {
      const plain = text.match(/(\d+(?:\.\d+)?)/);
      if (plain) {
        seconds = Number(plain[1]);
      }
    }
  }

  if (seconds === null || !Number.isFinite(seconds) || seconds <= 0) return null;
  const rounded = Math.round(seconds);
  const clampedVal = Math.max(MIN_DURATION_SEC, Math.min(MAX_DURATION_SEC, rounded));
  return { seconds: clampedVal, clamped: clampedVal !== rounded };
}

/** Parses scene count inputs like "10" or "12 scenes" clamped 3..24. */
export function parseSceneCountInput(raw: string): { count: number; clamped: boolean } | null {
  const match = raw.trim().match(/(\d+)/);
  if (!match) return null;
  const num = Math.round(Number(match[1]));
  if (!Number.isFinite(num) || num <= 0) return null;
  const clampedVal = Math.max(MIN_SCENE_COUNT, Math.min(MAX_SCENE_COUNT, num));
  return { count: clampedVal, clamped: clampedVal !== num };
}

export const VOICE_OPTIONS: { id: VoiceName; label: string; description: string }[] = [
  { id: "Kore", label: "Kore", description: "Warm, clear storyteller" },
  { id: "Puck", label: "Puck", description: "Playful & upbeat" },
  { id: "Charon", label: "Charon", description: "Deep, calm narrator" },
  { id: "Fenrir", label: "Fenrir", description: "Bold & dramatic" },
  { id: "Zephyr", label: "Zephyr", description: "Light & friendly" },
];

export const SPEAKING_STYLE_OPTIONS: { id: string; label: string; value: string }[] = [
  { id: "storyteller", label: "Warm storyteller", value: "Warm, engaging animated storyteller" },
  { id: "playful", label: "Playful & energetic", value: "Playful, cheerful, lively cartoon energy" },
  { id: "calm", label: "Calm documentary", value: "Calm, thoughtful, gentle documentary tone" },
  { id: "deadpan", label: "Dry humor", value: "Deadpan, witty, light comedic timing" },
  { id: "dramatic", label: "Dramatic narrator", value: "Suspenseful, cinematic dramatic narration" },
];

export const DEFAULT_STUDIO_SETTINGS: StudioSettings = {
  mode: "guided",
  aspectRatio: "16:9",
  durationSec: 60,
  sceneCount: 6,
  voiceName: "Kore",
  speakingStyle: "Warm, engaging animated storyteller",
  keepSameCharacters: false,
  ttsModel: "gemini-3.8-flash-lite-tts",
};

export const GITHUB_FREE_ARTIFACT_LIMIT_BYTES = 500 * 1024 * 1024; // 500 MB
