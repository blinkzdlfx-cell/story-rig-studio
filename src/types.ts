export type AspectRatio = "16:9" | "9:16";
export type StylePreset = "storybook" | "flat_editorial" | "comic_bold" | "night_noir";
export type TtsEngine = "kokoro" | "gemini" | "edge" | "piper";
export type GeminiTtsModel = "gemini-3.8-flash-lite-tts" | "gemini-3.8-flash-tts";

export type BodyShape = "slim" | "regular" | "broad" | "compact";
export type HairStyle = "short" | "spiky" | "bob" | "ponytail" | "curly" | "cap" | "robot_dome" | "fox_ears";
export type OutfitStyle = "hoodie" | "jacket" | "apron" | "tunic" | "suit" | "jumpsuit";
export type EyeStyle = "round" | "sharp" | "sleepy" | "glasses" | "visor";
export type Accessory = "none" | "scarf" | "glasses" | "headphones" | "bow" | "badge" | "antenna";
export type ViewAngle = "front" | "three_quarter";

export type CharacterPose = "idle" | "wave" | "point" | "excited" | "thinking" | "sad" | "walk";
export type CharacterEmotion = "neutral" | "happy" | "surprised" | "angry" | "sad" | "focused";
export type ShotType =
  | "wide"
  | "medium"
  | "closeup"
  | "two-shot"
  | "over_the_shoulder"
  | "insert";
export type PanDirection = "none" | "left" | "right" | "in" | "out";
export type BackgroundPreset =
  | "bakery_interior"
  | "city_street"
  | "forest_clearing"
  | "cozy_room"
  | "rainy_alley"
  | "rooftop_skyline"
  | "meadow_hills"
  | "library_hall"
  | "office_desk"
  | "market_street"
  | "bank_vault"
  | "classroom_board";
export type TimeOfDay = "morning" | "day" | "sunset" | "night";

export type VisemeShape = "X" | "A" | "B" | "C" | "D" | "E" | "F" | "G" | "H";

export interface VisemeCue {
  startSec: number;
  endSec: number;
  mouthShape: VisemeShape;
}

export interface WordTimestamp {
  word: string;
  startSec: number;
  endSec: number;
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

export interface RigPivotOverrides {
  neckYOffset?: number;
  shoulderWidthRatio?: number;
  armLengthScale?: number;
  legLengthScale?: number;
}

export interface RigPartAssetOverrides {
  headSvg?: string;
  torsoSvg?: string;
  propSvg?: string;
}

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
  defaultView?: ViewAngle;
  pivots?: RigPivotOverrides;
  partAssets?: RigPartAssetOverrides;
}

export type CharacterGender = "female" | "male" | "neutral";
export type CharacterAgeGroup = "child" | "teen" | "adult" | "elder";

export interface Character {
  id: string;
  name: string;
  role: string;
  gender?: CharacterGender;
  ageGroup?: CharacterAgeGroup;
  personality?: string;
  voiceName: "Kore" | "Puck" | "Charon" | "Fenrir" | "Zephyr";
  kokoroVoiceId?: string;
  speakingRate?: number; // 0.85 - 1.2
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
  viewAngle?: ViewAngle;
  lookAtCharacterId?: string;
  heldProp?: string;
  xNormalized?: number; // optional fine horizontal coordinate 0.08..0.92
  depthLayer?: "back" | "mid" | "front";
}

export type BeatAction =
  | "walk"
  | "run"
  | "sit"
  | "stand_up"
  | "turn"
  | "look_at"
  | "pick_up"
  | "hold_object"
  | "open_close"
  | "hand_over"
  | "point"
  | "react"
  | "think"
  | "surprise"
  | "fear"
  | "sadness"
  | "excitement"
  | "interact";

export interface BeatPosition {
  slot?: "left" | "center" | "right";
  xNormalized?: number; // 0.1..0.9
  yOffset?: number; // negative raises, positive lowers (sit)
  facing?: "left" | "right";
  viewAngle?: ViewAngle;
}

export interface SceneBeat {
  id: string;
  startSec: number;
  endSec: number;
  cuePhrase?: string; // Exact spoken phrase in narrationText to snap this beat onto wordTimestamps
  actionDescription: string;
  actorId: string;
  targetCharacterId?: string;
  targetPropId?: string;
  heldProp?: string;
  action: BeatAction;
  emotion: CharacterEmotion;
  startPosition?: BeatPosition;
  endPosition?: BeatPosition;
  shotType?: ShotType;
  visualEmphasis?: string;
}

export type CustomPropPartRole =
  | "base"
  | "movable_lid"
  | "movable_arm"
  | "movable_wheel"
  | "fill_level"
  | "glow";

export type CustomPropMotionType =
  | "none"
  | "lid_open"
  | "spin"
  | "swing"
  | "fill_rise"
  | "pulse";

export interface CustomPropShape {
  kind: "rect" | "circle" | "ellipse" | "triangle" | "line";
  x: number;
  y: number;
  w?: number;
  h?: number;
  r?: number;
  x2?: number;
  y2?: number;
  fill: string;
  stroke?: string;
  radius?: number;
  rotationDeg?: number;
  partRole?: CustomPropPartRole;
  pivotX?: number;
  pivotY?: number;
  motionType?: CustomPropMotionType;
}

export interface CustomPropSpec {
  id: string;
  label: string;
  placement: "ground_left" | "ground_center" | "ground_right" | "hand_held" | "table_top";
  xNormalized?: number;
  scale?: number;
  shapes: CustomPropShape[];
}

export type ExplainerVisualType =
  | "coin_jar"
  | "wallet"
  | "price_tag"
  | "bar_chart"
  | "line_chart"
  | "balance_scale"
  | "brain"
  | "thought_bubble"
  | "before_after_split"
  | "large_number"
  | "checklist";

export interface ExplainerVisual {
  id: string;
  type: ExplainerVisualType;
  title?: string;
  valueLabel?: string;
  secondaryLabel?: string;
  values?: number[];
  items?: string[];
  placement?: "top_right" | "top_left" | "center_stage" | "overlay_card";
  startSec?: number;
  endSec?: number;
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
  wordTimestamps?: WordTimestamp[];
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

export interface ShortsCutSuggestion {
  title: string;
  hook: string;
  startSceneIndex: number;
  endSceneIndex: number;
  estimatedDurationSec: number;
}

export interface PostKit {
  title: string;
  hook: string;
  description: string;
  hashtags: string[];
  thumbnailSceneIndex: number;
  thumbnailHeadline: string;
  shortsCuts?: ShortsCutSuggestion[];
  generatedAt: string;
}

export interface SeriesEpisodeRecord {
  id: string;
  title: string;
  topic: string;
  hook?: string;
  coreConcept?: string;
  projectId?: string;
  createdAt: string;
}

export interface StoryClaimCheck {
  statement: string;
  riskLevel: "low" | "medium" | "high" | string;
  verified: boolean;
  note: string;
}

export interface StoryOutline {
  title: string;
  hook: string;
  targetAudience: string;
  coreTakeaway: string;
  beats: string[];
  estimatedWordCount: number;
}

export interface StoryScriptDraft {
  title: string;
  fullScript: string;
  wordCount: number;
  estimatedDurationSec: number;
  claims: StoryClaimCheck[];
  disclaimerNeeded: boolean;
  suggestedDisclaimer?: string;
}

export interface StoryCriticReport {
  overallScore: number; // 1..10
  hookUnder5s: boolean;
  clarityScore: number;
  pacingScore: number;
  claimsSafe: boolean;
  strengths: string[];
  issues: string[];
  recommendedFixes: string[];
  approvedForShotList: boolean;
}

export interface Series {
  id: string;
  name: string;
  premise: string;
  audience?: string;
  tone?: string;
  visualStyle?: string;
  storytellingRules?: string;
  defaultFormat: AspectRatio | "both";
  defaultDurationSec: number;
  defaultSceneCount: number;
  defaultSpeakingStyle: string;
  musicMood: MusicMood;
  sfxEnabled: boolean;
  characters: Character[];
  episodeHistory?: SeriesEpisodeRecord[];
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

export interface BatchCheckpoint {
  stage: "story" | "voicing" | "postkit" | "done";
  projectId?: string;
  completedSceneIndices?: number[];
  totalScenes?: number;
  updatedAt: string;
}

export interface BatchQueueItem {
  id: string;
  seriesId: string;
  prompt: string;
  aspectRatio: AspectRatio;
  status: BatchItemStatus;
  progressLabel?: string;
  error?: string;
  projectId?: string;
  scriptApproved?: boolean;
  checkpoint?: BatchCheckpoint;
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
  reuseSceneFromOrder?: number;
  activeCharacters: SceneCharacterPlacement[];
  beats?: SceneBeat[];
  explainerVisuals?: ExplainerVisual[];
  customProps?: CustomPropSpec[];
  background: BackgroundConfig;
  camera: CameraConfig;
  audio: SceneAudio;
  audioHash?: string;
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
  scriptApproved?: boolean;
  claims?: StoryClaimCheck[];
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
export const MAX_DURATION_SEC = 600; // 10 minutes
export const MIN_SCENE_COUNT = 3;
export const MAX_SCENE_COUNT = 40; // Supports up to 40-scene episodes cleanly

export interface StudioSettings {
  mode: StudioMode;
  aspectRatio: AspectRatio;
  durationSec: number; // 15 - 600
  sceneCount: number; // 3 - 40
  voiceName: VoiceName;
  speakingStyle: string;
  keepSameCharacters: boolean;
  ttsModel: GeminiTtsModel;
}

export interface GuidedDraft {
  aspectRatio: AspectRatio;
  durationSec: number; // 15 - 600
  sceneCount: number; // 3 - 40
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
  { sec: 180, label: "3 min", sub: "Full episode" },
  { sec: 300, label: "5 min", sub: "Deep dive" },
];

export const SCENE_COUNT_PRESETS: number[] = [4, 8, 12, 20, 32, 40];

export type WorkflowStepStatus = "pending" | "active" | "done" | "cancelled" | "error";

export interface WorkflowActivityStep {
  id: string;
  label: string;
  detail?: string;
  status: WorkflowStepStatus;
}

export interface WorkflowActivitySceneItem {
  sceneIndex: number;
  sceneId?: string;
  title: string;
  speakerName?: string;
  narrationPreview?: string;
  durationSec?: number;
  status: "pending" | "active" | "done";
}

export type WorkflowKind =
  | "thinking"
  | "story_create"
  | "scene_edit"
  | "voice_synth"
  | "postkit"
  | "workshop"
  | "batch_item"
  | "voice_audition";

export interface WorkflowActivityState {
  id: string;
  kind: WorkflowKind;
  headline: string;
  sublabel?: string;
  startedAtMs: number;
  projectId?: string;
  aspectRatio?: AspectRatio;
  expectedSceneCount?: number;
  steps: WorkflowActivityStep[];
  sceneItems?: WorkflowActivitySceneItem[];
}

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
  const approxWords = Math.max(8, Math.round(perSceneSec * 2.45));
  return `${formatDurationLabel(totalSec)} across ${safeScenes} scenes ≈ ${perSceneSec}s (~${approxWords} words) per scene`;
}

/** Parses inputs like "90", "90s", "2m", "2m 30s", "2:30", "3 minutes" into seconds clamped 15..600. */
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

/** Parses scene count inputs like "10" or "24 scenes" clamped 3..40. */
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

export const KOKORO_VOICE_OPTIONS: { id: string; label: string; tone: string }[] = [
  { id: "af_heart", label: "af_heart", tone: "Warm expressive storyteller (Female US)" },
  { id: "af_bella", label: "af_bella", tone: "Bright cheerful friend (Female US)" },
  { id: "af_sarah", label: "af_sarah", tone: "Calm thoughtful mentor (Female US)" },
  { id: "am_adam", label: "am_adam", tone: "Energetic curious creator (Male US)" },
  { id: "am_michael", label: "am_michael", tone: "Steady grounded narrator (Male US)" },
  { id: "am_fenrir", label: "am_fenrir", tone: "Bold dramatic voice (Male US)" },
  { id: "bf_emma", label: "bf_emma", tone: "Crisp British explainer (Female UK)" },
  { id: "bm_george", label: "bm_george", tone: "Classic documentary host (Male UK)" },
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
