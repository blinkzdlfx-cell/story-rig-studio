import type {
  Character,
  PipelineDefaults,
  Project,
  Scene,
} from "../types";
import { buildEstimatedWordTimestamps, computeSceneHash, estimateSpeechDuration } from "./timeline";

export const PROJECTS_KEY = "storyrig_v3_projects";
export const CHARACTERS_KEY = "storyrig_v3_characters";
export const PIPELINE_KEY = "storyrig_v3_pipeline";
export const UI_NAV_KEY = "storyrig_v3_ui";

export const STARTER_CHARACTERS: Character[] = [
  {
    id: "char_king",
    name: "King Musa",
    role: "Proud royal ruler",
    gender: "male",
    ageGroup: "adult",
    personality: "Bold, dramatic, reacts strongly to every word spoken in his throne room.",
    voiceName: "Fenrir",
    edgeVoiceId: "en-US-DavisNeural",
    speakingRate: 1.0,
    pitchOffset: 0,
    rig: {
      species: "human",
      bodyShape: "regular",
      heightScale: 1.04,
      skinColor: "#B37A55",
      hairStyle: "crown",
      hairColor: "#2B1928",
      outfitStyle: "royal_robe",
      outfitColor: "#C82D32",
      accentColor: "#FACC15",
      eyeStyle: "round",
      accessory: "beads",
      defaultView: "front",
    },
  },
  {
    id: "char_amara",
    name: "Amara",
    role: "Wise elder storyteller",
    gender: "female",
    ageGroup: "elder",
    personality: "Gentle, expressive elder with curly white hair and bright yellow spectacles.",
    voiceName: "Kore",
    edgeVoiceId: "en-US-AriaNeural",
    speakingRate: 0.96,
    pitchOffset: 0,
    rig: {
      species: "human",
      bodyShape: "compact",
      heightScale: 0.96,
      skinColor: "#B97D56",
      hairStyle: "elder_curly",
      hairColor: "#F8FAFC",
      outfitStyle: "robe",
      outfitColor: "#2589BD",
      accentColor: "#FACC15",
      eyeStyle: "round",
      accessory: "yellow_glasses",
      defaultView: "front",
    },
  },
  {
    id: "char_zuri",
    name: "Zuri",
    role: "Clever royal advisor",
    gender: "male",
    ageGroup: "adult",
    personality: "Quick-thinking diplomat who chooses every word carefully.",
    voiceName: "Puck",
    edgeVoiceId: "en-US-GuyNeural",
    speakingRate: 1.02,
    pitchOffset: 0,
    rig: {
      species: "human",
      bodyShape: "regular",
      heightScale: 1.0,
      skinColor: "#C68E68",
      hairStyle: "turban",
      hairColor: "#2B1928",
      outfitStyle: "robe",
      outfitColor: "#149E63",
      accentColor: "#FACC15",
      eyeStyle: "round",
      accessory: "none",
      defaultView: "three_quarter",
    },
  },
  {
    id: "char_talia",
    name: "Talia",
    role: "Joyful young villager",
    gender: "female",
    ageGroup: "child",
    personality: "Bright, cheerful, loves cheering during happy story endings.",
    voiceName: "Zephyr",
    edgeVoiceId: "en-GB-SoniaNeural",
    speakingRate: 1.05,
    pitchOffset: 3,
    rig: {
      species: "human",
      bodyShape: "slim",
      heightScale: 0.84,
      skinColor: "#C98D68",
      hairStyle: "buns",
      hairColor: "#2B1928",
      outfitStyle: "spotted_dress",
      outfitColor: "#E87058",
      accentColor: "#FFFFFF",
      eyeStyle: "round",
      accessory: "none",
      defaultView: "front",
    },
  },
  {
    id: "char_guard",
    name: "Guard",
    role: "Palace spear guard",
    gender: "male",
    ageGroup: "adult",
    personality: "Steady sentinel flanking the royal throne.",
    voiceName: "Charon",
    edgeVoiceId: "en-GB-RyanNeural",
    speakingRate: 0.95,
    pitchOffset: -2,
    rig: {
      species: "human",
      bodyShape: "broad",
      heightScale: 1.02,
      skinColor: "#A96E4B",
      hairStyle: "headwrap",
      hairColor: "#2B1928",
      outfitStyle: "robe",
      outfitColor: "#D9912E",
      accentColor: "#F59E0B",
      eyeStyle: "sharp",
      accessory: "spear",
      defaultView: "front",
    },
  },
  {
    id: "char_snowy",
    name: "Snowy",
    role: "Gentle fable sheep",
    gender: "female",
    ageGroup: "child",
    personality: "Sweet curly sheep wearing a bright red collar and golden bell.",
    voiceName: "Zephyr",
    edgeVoiceId: "en-US-JennyNeural",
    speakingRate: 1.0,
    pitchOffset: 2,
    rig: {
      species: "sheep",
      bodyShape: "compact",
      heightScale: 0.95,
      skinColor: "#FAF8F2",
      hairStyle: "curly",
      hairColor: "#FAF8F2",
      outfitStyle: "tunic",
      outfitColor: "#FAF8F2",
      accentColor: "#EF4444",
      eyeStyle: "round",
      accessory: "bell_collar",
      defaultView: "three_quarter",
    },
  },
];

export function dedupeCharactersByName(list: Character[]): Character[] {
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const out: Character[] = [];
  for (const c of list) {
    if (!c?.id || !c?.name) continue;
    const key = c.name.trim().toLowerCase();
    if (seenIds.has(c.id) || seenNames.has(key)) continue;
    seenIds.add(c.id);
    seenNames.add(key);
    out.push(c);
  }
  return out;
}

export function createStarterProject(
  defaults?: Partial<PipelineDefaults>,
  seedCast: Character[] = STARTER_CHARACTERS
): Project {
  const now = new Date().toISOString();
  const king = seedCast[0] ?? STARTER_CHARACTERS[0];
  const amara = seedCast[1] ?? STARTER_CHARACTERS[1];
  const zuri = seedCast[2] ?? STARTER_CHARACTERS[2];
  const talia = seedCast[3] ?? STARTER_CHARACTERS[3];
  const guard = seedCast[4] ?? STARTER_CHARACTERS[4];
  const snowy = seedCast[5] ?? STARTER_CHARACTERS[5];
  const id = "proj_demo";

  const lines = [
    "The king dreamed that every single tooth had fallen out.",
    "One advisor stood before him and spoke the cold truth.",
    "Tears filled her eyes behind cold iron bars.",
    "Another smiled and turned the exact same truth into gold.",
    "Because gentle words protect the heart when darkness falls.",
    "Your family will live longer than all others, he said!",
  ];
  const durs = lines.map((l) => Math.max(3.2, estimateSpeechDuration(l)));

  const baseScenes: Scene[] = [
    {
      id: `${id}_s1`,
      order: 0,
      title: "The Royal Dream",
      durationSec: durs[0],
      narrationText: lines[0],
      speakerCharacterId: king.id,
      voiceStyle: "Dramatic warm storyteller",
      sfxCue: "ding",
      transition: "iris",
      activeCharacters: [
        {
          characterId: king.id,
          slot: "center",
          facing: "right",
          pose: "thinking",
          emotion: "focused",
          viewAngle: "front",
          xNormalized: 0.5,
        },
      ],
      beats: [
        {
          id: "b1_1",
          startSec: 0.1,
          endSec: durs[0],
          cuePhrase: "every single tooth",
          actionDescription: "King Musa frowns thoughtfully as floating teeth fill his thought bubble.",
          actorId: king.id,
          action: "think",
          emotion: "focused",
          shotType: "closeup",
        },
      ],
      explainerVisuals: [],
      customProps: [],
      visualOverlay: { type: "thought_bubble", icon: "teeth" },
      background: {
        preset: "throne_room",
        timeOfDay: "day",
        skyColor: "#D95D14",
        groundColor: "#B45309",
        props: [],
      },
      camera: { shotType: "closeup", panDirection: "in", zoomStart: 1.0, zoomEnd: 1.1 },
      audio: {
        mimeType: "audio/wav",
        durationSec: durs[0],
        byteSize: 0,
        source: "preview",
        wordTimestamps: buildEstimatedWordTimestamps(lines[0], durs[0]),
      },
      contentHash: "",
    },
    {
      id: `${id}_s2`,
      order: 1,
      title: "Before The Furious King",
      durationSec: durs[1],
      narrationText: lines[1],
      speakerCharacterId: zuri.id,
      voiceStyle: "Suspenseful storyteller",
      sfxCue: "thud",
      transition: "wipe",
      activeCharacters: [
        {
          characterId: guard.id,
          slot: "left",
          facing: "right",
          pose: "idle",
          emotion: "focused",
          viewAngle: "front",
          xNormalized: 0.14,
        },
        {
          characterId: king.id,
          slot: "center",
          facing: "right",
          pose: "idle",
          emotion: "angry",
          viewAngle: "front",
          xNormalized: 0.52,
        },
        {
          characterId: zuri.id,
          slot: "left",
          facing: "right",
          pose: "idle",
          emotion: "neutral",
          viewAngle: "back",
          xNormalized: 0.3,
        },
      ],
      beats: [
        {
          id: "b2_1",
          startSec: 0.1,
          endSec: durs[1],
          cuePhrase: "cold truth",
          actionDescription: "King glares fiercely while Zuri faces him from the foreground.",
          actorId: king.id,
          action: "react",
          emotion: "angry",
        },
      ],
      explainerVisuals: [],
      customProps: [],
      visualOverlay: { type: "none" },
      background: {
        preset: "throne_room",
        timeOfDay: "day",
        skyColor: "#D95D14",
        groundColor: "#B45309",
        props: [],
      },
      camera: { shotType: "medium", panDirection: "in", zoomStart: 1.0, zoomEnd: 1.08 },
      audio: {
        mimeType: "audio/wav",
        durationSec: durs[1],
        byteSize: 0,
        source: "preview",
        wordTimestamps: buildEstimatedWordTimestamps(lines[1], durs[1]),
      },
      contentHash: "",
    },
    {
      id: `${id}_s3`,
      order: 2,
      title: "Punished Behind Bars",
      durationSec: durs[2],
      narrationText: lines[2],
      speakerCharacterId: amara.id,
      voiceStyle: "Somber empathetic tone",
      sfxCue: "latch",
      transition: "fade",
      activeCharacters: [
        {
          characterId: amara.id,
          slot: "center",
          facing: "right",
          pose: "sad",
          emotion: "sad",
          viewAngle: "front",
          xNormalized: 0.5,
        },
      ],
      beats: [
        {
          id: "b3_1",
          startSec: 0.1,
          endSec: durs[2],
          cuePhrase: "iron bars",
          actionDescription: "Amara weeps glistening blue tears behind heavy vertical iron bars.",
          actorId: amara.id,
          action: "sadness",
          emotion: "sad",
          shotType: "closeup",
        },
      ],
      explainerVisuals: [],
      customProps: [],
      visualOverlay: { type: "prison_bars" },
      background: {
        preset: "sofa_night",
        timeOfDay: "night",
        skyColor: "#1E1B3A",
        groundColor: "#131126",
        props: [],
      },
      camera: { shotType: "closeup", panDirection: "in", zoomStart: 1.04, zoomEnd: 1.12 },
      audio: {
        mimeType: "audio/wav",
        durationSec: durs[2],
        byteSize: 0,
        source: "preview",
        wordTimestamps: buildEstimatedWordTimestamps(lines[2], durs[2]),
      },
      contentHash: "",
    },
    {
      id: `${id}_s4`,
      order: 3,
      title: "Rewarded With Gold",
      durationSec: durs[3],
      narrationText: lines[3],
      speakerCharacterId: zuri.id,
      voiceStyle: "Warm uplifting storyteller",
      sfxCue: "sparkle",
      transition: "wipe",
      activeCharacters: [
        {
          characterId: zuri.id,
          slot: "left",
          facing: "right",
          pose: "present",
          emotion: "happy",
          viewAngle: "three_quarter",
          xNormalized: 0.25,
        },
        {
          characterId: talia.id,
          slot: "right",
          facing: "left",
          pose: "excited",
          emotion: "happy",
          viewAngle: "three_quarter",
          xNormalized: 0.76,
        },
      ],
      beats: [
        {
          id: "b4_1",
          startSec: 0.1,
          endSec: durs[3],
          cuePhrase: "into gold",
          actionDescription: "Zuri presents the shimmering coin jar as golden coins drop inside.",
          actorId: zuri.id,
          action: "present_chart",
          emotion: "happy",
        },
      ],
      explainerVisuals: [],
      customProps: [],
      visualOverlay: { type: "coin_jar", label: "SAVE" },
      background: {
        preset: "sunny_counter",
        timeOfDay: "day",
        skyColor: "#E6CFA8",
        groundColor: "#9A6035",
        props: [],
      },
      camera: { shotType: "medium", panDirection: "in", zoomStart: 1.0, zoomEnd: 1.05 },
      audio: {
        mimeType: "audio/wav",
        durationSec: durs[3],
        byteSize: 0,
        source: "preview",
        wordTimestamps: buildEstimatedWordTimestamps(lines[3], durs[3]),
      },
      contentHash: "",
    },
    {
      id: `${id}_s5`,
      order: 4,
      title: "When Darkness Falls",
      durationSec: durs[4],
      narrationText: lines[4],
      speakerCharacterId: snowy.id,
      voiceStyle: "Gentle reflective tone",
      sfxCue: "whoosh",
      transition: "fade",
      activeCharacters: [
        {
          characterId: snowy.id,
          slot: "left",
          facing: "right",
          pose: "idle",
          emotion: "sad",
          viewAngle: "three_quarter",
          xNormalized: 0.34,
        },
      ],
      beats: [
        {
          id: "b5_1",
          startSec: 0.1,
          endSec: durs[4],
          cuePhrase: "darkness falls",
          actionDescription: "Snowy looks up beneath the luminous full moon and watchful silhouette.",
          actorId: snowy.id,
          action: "look_at",
          emotion: "sad",
        },
      ],
      explainerVisuals: [],
      customProps: [],
      visualOverlay: { type: "moon_silhouette" },
      background: {
        preset: "moonlit_hill",
        timeOfDay: "night",
        skyColor: "#1D2847",
        groundColor: "#2C4A47",
        props: [],
      },
      camera: { shotType: "wide", panDirection: "left", zoomStart: 1.02, zoomEnd: 1.08 },
      audio: {
        mimeType: "audio/wav",
        durationSec: durs[4],
        byteSize: 0,
        source: "preview",
        wordTimestamps: buildEstimatedWordTimestamps(lines[4], durs[4]),
      },
      contentHash: "",
    },
    {
      id: `${id}_s6`,
      order: 5,
      title: "The Whole Palace Cheers",
      durationSec: durs[5],
      narrationText: lines[5],
      speakerCharacterId: king.id,
      voiceStyle: "Joyful triumphant finish",
      sfxCue: "sparkle",
      transition: "iris",
      activeCharacters: [
        {
          characterId: king.id,
          slot: "center",
          facing: "right",
          pose: "excited",
          emotion: "happy",
          viewAngle: "front",
          xNormalized: 0.5,
        },
        {
          characterId: amara.id,
          slot: "left",
          facing: "right",
          pose: "happy" as "wave",
          emotion: "happy",
          viewAngle: "front",
          xNormalized: 0.2,
        },
        {
          characterId: talia.id,
          slot: "right",
          facing: "left",
          pose: "excited",
          emotion: "happy",
          viewAngle: "front",
          xNormalized: 0.8,
        },
      ],
      beats: [
        {
          id: "b6_1",
          startSec: 0.1,
          endSec: durs[5],
          cuePhrase: "live longer",
          actionDescription: "King Musa, Amara, and Talia smile joyfully with hands raised in celebration.",
          actorId: talia.id,
          action: "celebrate",
          emotion: "happy",
        },
      ],
      explainerVisuals: [],
      customProps: [],
      visualOverlay: { type: "heart_badge" },
      background: {
        preset: "throne_room",
        timeOfDay: "day",
        skyColor: "#D95D14",
        groundColor: "#B45309",
        props: [],
      },
      camera: { shotType: "wide", panDirection: "out", zoomStart: 1.06, zoomEnd: 1.0 },
      audio: {
        mimeType: "audio/wav",
        durationSec: durs[5],
        byteSize: 0,
        source: "preview",
        wordTimestamps: buildEstimatedWordTimestamps(lines[5], durs[5]),
      },
      contentHash: "",
    },
  ];

  // Clean pose fallback for Amara in s6
  baseScenes[5].activeCharacters[1].pose = "wave";

  const chars = [king, amara, zuri, talia, guard, snowy];
  const aspectRatio = defaults?.aspectRatio ?? "9:16";
  const scenes = baseScenes.map((s) => ({
    ...s,
    contentHash: computeSceneHash(s, chars, aspectRatio),
  }));

  return {
    id,
    title: "Same Truth, Better Words",
    prompt:
      "Tell the fable of the king who dreamed his teeth fell out — one advisor spoke coldly and was jailed, the other framed the exact same truth with kindness and earned gold.",
    tone: defaults?.tone ?? "Warm, vivid, friendly storyteller",
    aspectRatio,
    fps: 24,
    targetDurationSec: 45,
    narratorVoice: defaults?.narratorVoice ?? "Kore",
    narratorEdgeVoice: defaults?.defaultEdgeVoice ?? "en-US-AriaNeural",
    step: "preview",
    script: {
      title: "Same Truth, Better Words",
      logline: "Two advisors tell the king the exact same truth — one is jailed, one gets gold.",
      hook: lines[0],
      tone: "Warm, vivid, friendly storyteller",
      visualNotes: "Bold plum-outlined characters, throne room sun disc, thought bubble teeth, iron bars, coin jar, moonlit wolf silhouette, happy celebration.",
      characterConcepts: chars.map((c) => ({
        name: c.name,
        role: c.role,
        personality: c.personality,
        species: c.rig.species,
        gender: c.gender,
      })),
      beats: baseScenes.map((s, idx) => ({
        id: `sb_${idx + 1}`,
        order: idx,
        title: s.title,
        purpose: idx === 0 ? "hook" : idx === 5 ? "payoff" : "explanation",
        narrationText: s.narrationText,
        suggestedAction: s.beats[0]?.actionDescription || "",
        suggestedProps: [],
        estimatedSec: Math.round(s.durationSec),
      })),
      updatedAt: now,
    },
    characters: chars,
    scenes,
    audioMix: {
      musicMood: "warm",
      voiceVolume: 1,
      musicVolume: 0.22,
      sfxVolume: 0.45,
      duckingEnabled: true,
    },
    createdAt: now,
    updatedAt: now,
  };
}

export function createBlankProject(
  defaults: PipelineDefaults,
  seedCharacters: Character[]
): Project {
  const now = new Date().toISOString();
  return {
    id: `proj_${Date.now().toString(36)}`,
    title: "New Story",
    prompt: "",
    tone: defaults.tone,
    aspectRatio: "9:16",
    fps: 24,
    targetDurationSec: defaults.targetDurationSec,
    narratorVoice: defaults.narratorVoice,
    narratorEdgeVoice: defaults.defaultEdgeVoice,
    step: "brief",
    script: null,
    characters: seedCharacters.slice(0, 4),
    scenes: [],
    audioMix: {
      musicMood: "warm",
      voiceVolume: 1,
      musicVolume: 0.22,
      sfxVolume: 0.45,
      duckingEnabled: true,
    },
    createdAt: now,
    updatedAt: now,
  };
}

export function refreshProjectHashes(proj: Project): Project {
  const scenes = proj.scenes.map((s, idx) => ({
    ...s,
    order: idx,
    contentHash: computeSceneHash(s, proj.characters, proj.aspectRatio),
  }));
  return { ...proj, scenes };
}

export function getProjectDurationSec(proj: Project): number {
  return proj.scenes.reduce((sum, s) => sum + Math.max(0.5, s.durationSec || 0), 0);
}

export function countVoicedScenes(proj: Project): number {
  return proj.scenes.filter((s) => s.audio.source !== "preview" && s.audio.blobKey).length;
}
