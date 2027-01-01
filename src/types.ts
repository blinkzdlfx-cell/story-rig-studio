export type AppSection = "studio" | "projects" | "characters" | "pipeline";
export type StudioStep = "brief" | "enhance" | "direct" | "preview";

export type AspectRatio = "16:9" | "9:16";
export type VoiceName = "Kore" | "Puck" | "Charon" | "Fenrir" | "Zephyr";
export type EdgeVoiceId =
  | "en-US-AriaNeural"
  | "en-US-JennyNeural"
  | "en-US-GuyNeural"
  | "en-US-DavisNeural"
  | "en-GB-SoniaNeural"
  | "en-GB-RyanNeural";
export type WhisperModelSize = "tiny" | "base" | "small";
export type TtsEngine = "edge" | "gemini";

export type CharacterSpecies =
  | "human"
  | "fox"
  | "cat"
  | "dog"
  | "sheep"
  | "wolf"
  | "rabbit"
  | "bear"
  | "bird"
  | "robot";
export type BodyShape = "slim" | "regular" | "broad" | "compact";
export type HairStyle =
  | "short"
  | "spiky"
  | "bob"
  | "ponytail"
  | "curly"
  | "elder_curly"
  | "buns"
  | "crown"
  | "turban"
  | "headwrap"
  | "cap"
  | "robot_dome"
  | "fox_ears";
export type OutfitStyle =
  | "hoodie"
  | "jacket"
  | "apron"
  | "tunic"
  | "suit"
  | "jumpsuit"
  | "royal_robe"
  | "robe"
  | "spotted_dress"
  | "guard";
export type EyeStyle = "round" | "sharp" | "sleepy" | "glasses" | "visor";
export type Accessory =
  | "none"
  | "scarf"
  | "glasses"
  | "yellow_glasses"
  | "headphones"
  | "bow"
  | "badge"
  | "beads"
  | "bell_collar"
  | "spear"
  | "antenna";
export type ViewAngle = "front" | "three_quarter" | "back";

export type CharacterEmotion = "neutral" | "happy" | "surprised" | "angry" | "sad" | "focused";
export type CharacterPose =
  | "idle"
  | "wave"
  | "point"
  | "excited"
  | "thinking"
  | "sad"
  | "walk"
  | "present"
  | "shrug";

export type ActingVerb =
  | "walk"
  | "run"
  | "crouch"
  | "jump"
  | "sit"
  | "stand_up"
  | "turn"
  | "look_at"
  | "pick_up"
  | "hold_object"
  | "open_close"
  | "hand_over"
  | "point"
  | "present_chart"
  | "react"
  | "think"
  | "surprise"
  | "celebrate"
  | "shrug"
  | "fear"
  | "sadness";

export type ShotType =
  | "wide"
  | "medium"
  | "closeup"
  | "extreme_closeup"
  | "two-shot"
  | "over_the_shoulder"
  | "insert";
export type PanDirection = "none" | "left" | "right" | "in" | "out";
export type BackgroundPreset =
  | "throne_room"
  | "sofa_night"
  | "sunny_counter"
  | "barn_night"
  | "moonlit_hill"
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

export interface WordTimestamp {
  word: string;
  startSec: number;
  endSec: number;
}

export interface RigConfig {
  species: CharacterSpecies;
  bodyShape: BodyShape;
  heightScale: number; // 0.80 - 1.12
  skinColor: string;
  hairStyle: HairStyle;
  hairColor: string;
  outfitStyle: OutfitStyle;
  outfitColor: string;
  accentColor: string;
  eyeStyle: EyeStyle;
  accessory: Accessory;
  defaultView: ViewAngle;
}

export interface Character {
  id: string;
  name: string;
  role: string;
  gender: "female" | "male" | "neutral";
  ageGroup: "child" | "teen" | "adult" | "elder";
  personality: string;
  voiceName: VoiceName;
  edgeVoiceId: EdgeVoiceId;
  speakingRate: number;
  pitchOffset: number;
  rig: RigConfig;
}

export interface ScriptBeat {
  id: string;
  order: number;
  title: string;
  purpose: "hook" | "setup" | "turning_point" | "explanation" | "payoff";
  narrationText: string;
  suggestedAction: string;
  suggestedProps: string[];
  estimatedSec: number;
}

export interface StoryCharacterConcept {
  name: string;
  role: string;
  personality: string;
  species: CharacterSpecies;
  gender: "female" | "male" | "neutral";
}

export interface StoryScript {
  title: string;
  logline: string;
  hook: string;
  tone: string;
  beats: ScriptBeat[];
  characterConcepts: StoryCharacterConcept[];
  visualNotes: string;
  updatedAt: string;
}

export interface SceneCharacterPlacement {
  characterId: string;
  slot: "left" | "center" | "right";
  facing: "left" | "right";
  pose: CharacterPose;
  emotion: CharacterEmotion;
  viewAngle: ViewAngle;
  heldProp?: string;
  xNormalized?: number;
}

export interface BeatPosition {
  slot?: "left" | "center" | "right";
  xNormalized?: number;
  facing?: "left" | "right";
  viewAngle?: ViewAngle;
}

export interface ActingBeat {
  id: string;
  startSec: number;
  endSec: number;
  cuePhrase?: string;
  actionDescription: string;
  actorId: string;
  action: ActingVerb;
  emotion: CharacterEmotion;
  targetPropId?: string;
  targetCharacterId?: string;
  heldProp?: string;
  endPosition?: BeatPosition;
  shotType?: ShotType;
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
  source: "gemini" | "uploaded" | "preview";
  wordTimestamps: WordTimestamp[];
}

export type StoryOverlayType =
  | "none"
  | "prison_bars"
  | "chat_bubbles"
  | "thought_bubble"
  | "label_pill"
  | "coin_jar"
  | "tether_metaphor"
  | "heart_badge"
  | "moon_silhouette";

export type ThoughtIconType = "teeth" | "coins" | "heart" | "bulb" | "key" | "crown" | "star" | "clock";

export interface SceneVisualOverlay {
  type: StoryOverlayType;
  label?: string;
  messages?: string[];
  icon?: ThoughtIconType;
  accentColor?: string;
}

export interface Scene {
  id: string;
  order: number;
  title: string;
  durationSec: number;
  narrationText: string;
  speakerCharacterId: string;
  voiceStyle: string;
  sfxCue: SfxCue;
  transition: SceneTransition;
  activeCharacters: SceneCharacterPlacement[];
  beats: ActingBeat[];
  explainerVisuals: ExplainerVisual[];
  customProps: CustomPropSpec[];
  visualOverlay?: SceneVisualOverlay;
  background: BackgroundConfig;
  camera: CameraConfig;
  audio: SceneAudio;
  contentHash: string;
  lastError?: string;
}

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
  musicVolume: 0.24,
  sfxVolume: 0.45,
  duckingEnabled: true,
};

export interface Project {
  id: string;
  title: string;
  prompt: string;
  tone: string;
  aspectRatio: AspectRatio;
  fps: 24 | 30;
  targetDurationSec: number;
  narratorVoice: VoiceName;
  narratorEdgeVoice: EdgeVoiceId;
  step: StudioStep;
  script: StoryScript | null;
  characters: Character[];
  scenes: Scene[];
  audioMix: AudioMixSettings;
  downloadedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PipelineDefaults {
  aspectRatio: AspectRatio;
  targetDurationSec: number;
  tone: string;
  narratorVoice: VoiceName;
  defaultEdgeVoice: EdgeVoiceId;
  ttsEngine: TtsEngine;
  whisperModel: WhisperModelSize;
  ffmpegCrf: 18 | 21 | 23;
  githubRepo: string;
  retentionDays: 3 | 7 | 14;
  publishRelease: boolean;
}

export const DEFAULT_PIPELINE_DEFAULTS: PipelineDefaults = {
  aspectRatio: "16:9",
  targetDurationSec: 60,
  tone: "Curious, clear, engaging explainer",
  narratorVoice: "Kore",
  defaultEdgeVoice: "en-US-AriaNeural",
  ttsEngine: "edge",
  whisperModel: "base",
  ffmpegCrf: 21,
  githubRepo: "your-username/storyrig-studio",
  retentionDays: 7,
  publishRelease: false,
};

export const VOICE_OPTIONS: { id: VoiceName; label: string; description: string }[] = [
  { id: "Kore", label: "Kore", description: "Warm, clear storyteller" },
  { id: "Puck", label: "Puck", description: "Playful & upbeat" },
  { id: "Charon", label: "Charon", description: "Deep, calm narrator" },
  { id: "Fenrir", label: "Fenrir", description: "Bold & dramatic" },
  { id: "Zephyr", label: "Zephyr", description: "Light & friendly" },
];

export const EDGE_VOICE_OPTIONS: { id: EdgeVoiceId; label: string; gender: string }[] = [
  { id: "en-US-AriaNeural", label: "Aria (US)", gender: "Female" },
  { id: "en-US-JennyNeural", label: "Jenny (US)", gender: "Female" },
  { id: "en-US-GuyNeural", label: "Guy (US)", gender: "Male" },
  { id: "en-US-DavisNeural", label: "Davis (US)", gender: "Male" },
  { id: "en-GB-SoniaNeural", label: "Sonia (UK)", gender: "Female" },
  { id: "en-GB-RyanNeural", label: "Ryan (UK)", gender: "Male" },
];

export const TONE_OPTIONS: { id: string; label: string; value: string }[] = [
  { id: "explainer", label: "Clear explainer", value: "Curious, clear, engaging explainer" },
  { id: "storyteller", label: "Warm storyteller", value: "Warm, vivid, friendly storyteller" },
  { id: "playful", label: "Playful cartoon", value: "Energetic, witty, playful cartoon style" },
  { id: "calm", label: "Calm documentary", value: "Calm, thoughtful documentary pacing" },
  { id: "dramatic", label: "Dramatic arc", value: "Suspenseful, cinematic dramatic narration" },
];

export const DURATION_PRESETS: { sec: number; label: string }[] = [
  { sec: 30, label: "30s" },
  { sec: 45, label: "45s" },
  { sec: 60, label: "1 min" },
  { sec: 90, label: "90s" },
  { sec: 120, label: "2 min" },
];

export function formatDuration(sec: number): string {
  const safe = Math.max(0, Math.round(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function formatDurationLabel(sec: number): string {
  const safe = Math.max(1, Math.round(sec));
  if (safe < 60) return `${safe}s`;
  const m = Math.floor(safe / 60);
  const rem = safe % 60;
  return rem === 0 ? `${m}m` : `${m}m ${rem}s`;
}

export function countWords(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}
