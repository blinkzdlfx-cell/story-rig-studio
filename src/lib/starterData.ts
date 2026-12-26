import type { Character, PipelineSettings, Project, Scene } from "../types";
import { computeAudioHash, computeSceneHash, estimateProjectMp4Bytes, generateTextVisemes } from "./lipsync";

export const STARTER_PROMPTS = [
  "A clever fox baker and a sleepy robot compete to invent the fluffiest midnight croissant before sunrise.",
  "Two young explorers discover a glowing library hidden beneath a rainy city alley.",
  "A proud backyard squirrel tries to launch a tiny acorn rocket while her calm turtle neighbor keeps notes.",
];

export const DEFAULT_PIPELINE_SETTINGS: PipelineSettings = {
  githubRepo: "your-username/storyrig-engine",
  repoVisibility: "public",
  retentionDays: 3,
  publishToReleases: false,
  autoDeleteArtifactsAfterRelease: true,
  workerName: "storyrig-studio-worker",
  defaultTtsEngine: "kokoro",
};

export function createStarterProject(): Project {
  const characters: Character[] = [
    {
      id: "char_pip",
      name: "Pip",
      role: "Cheerful fox head baker",
      personality: "Upbeat, quick-thinking perfectionist",
      voiceName: "Puck",
      edgeVoiceId: "en-US-AriaNeural",
      kokoroVoiceId: "am_adam",
      speakingRate: 1.02,
      pitchOffset: 4,
      rig: {
        species: "fox",
        bodyShape: "slim",
        heightScale: 0.96,
        skinColor: "#F97316",
        hairStyle: "fox_ears",
        hairColor: "#EA580C",
        outfitStyle: "apron",
        outfitColor: "#1E293B",
        accentColor: "#FEF3C7",
        eyeStyle: "round",
        accessory: "scarf",
        defaultView: "three_quarter",
      },
    },
    {
      id: "char_volt",
      name: "Volt",
      role: "Calm sleepy robot barista",
      personality: "Deadpan, ultra-precise math nerd",
      voiceName: "Charon",
      edgeVoiceId: "en-US-GuyNeural",
      kokoroVoiceId: "am_michael",
      speakingRate: 0.95,
      pitchOffset: -6,
      rig: {
        species: "robot",
        bodyShape: "broad",
        heightScale: 1.04,
        skinColor: "#CBD5E1",
        hairStyle: "robot_dome",
        hairColor: "#64748B",
        outfitStyle: "jumpsuit",
        outfitColor: "#334155",
        accentColor: "#38BDF8",
        eyeStyle: "visor",
        accessory: "antenna",
        defaultView: "three_quarter",
      },
    },
  ];

  const rawScenes: Omit<Scene, "contentHash" | "renderStatus">[] = [
    {
      id: "scene_1",
      order: 0,
      title: "Midnight Oven Check",
      durationSec: 5.8,
      narrationText:
        "Good news, Volt! The midnight dough finally rose twice as tall as last Tuesday.",
      speakerCharacterId: "char_pip",
      voiceStyle: "Bright, excited storyteller",
      activeCharacters: [
        { characterId: "char_pip", slot: "left", facing: "right", pose: "excited", emotion: "happy", viewAngle: "three_quarter" },
        { characterId: "char_volt", slot: "right", facing: "left", pose: "idle", emotion: "neutral", viewAngle: "three_quarter" },
      ],
      background: {
        preset: "bakery_interior",
        timeOfDay: "night",
        skyColor: "#3B2F2F",
        groundColor: "#4A3728",
        props: ["oven", "bread_rack", "hanging_lamps"],
      },
      camera: {
        shotType: "two-shot",
        panDirection: "in",
        zoomStart: 1.0,
        zoomEnd: 1.06,
      },
      audio: {
        mimeType: "audio/wav",
        durationSec: 5.8,
        byteSize: 0,
        source: "preview",
        visemeTimeline: generateTextVisemes(
          "Good news, Volt! The midnight dough finally rose twice as tall as last Tuesday.",
          5.8
        ),
      },
    },
    {
      id: "scene_2",
      order: 1,
      title: "Volt Measures Precisely",
      durationSec: 5.4,
      narrationText:
        "My sensors say that croissant has a forty percent chance of floating right off the tray.",
      speakerCharacterId: "char_volt",
      voiceStyle: "Dry, sleepy, deadpan humor",
      activeCharacters: [
        { characterId: "char_pip", slot: "left", facing: "right", pose: "thinking", emotion: "surprised", viewAngle: "three_quarter" },
        { characterId: "char_volt", slot: "right", facing: "left", pose: "point", emotion: "focused", viewAngle: "three_quarter" },
      ],
      background: {
        preset: "bakery_interior",
        timeOfDay: "night",
        skyColor: "#3B2F2F",
        groundColor: "#4A3728",
        props: ["pastry_counter", "timer"],
      },
      camera: {
        shotType: "medium",
        panDirection: "right",
        zoomStart: 1.02,
        zoomEnd: 1.08,
      },
      beats: [
        {
          id: "beat_s2_1",
          startSec: 0.6,
          endSec: 2.8,
          actionDescription: "Volt points at the glowing oven timer.",
          actorId: "char_volt",
          targetPropId: "timer",
          action: "point",
          emotion: "focused",
        },
        {
          id: "beat_s2_2",
          startSec: 2.8,
          endSec: 4.4,
          actionDescription: "Pip reacts with surprised amusement.",
          actorId: "char_pip",
          action: "react",
          emotion: "surprised",
        },
      ],
      explainerVisuals: [
        {
          id: "exp_s2_lift",
          type: "large_number",
          title: "Float Odds",
          valueLabel: "40%",
          placement: "top_left",
          startSec: 0.8,
          endSec: 4.9,
        },
      ],
      audio: {
        mimeType: "audio/wav",
        durationSec: 5.4,
        byteSize: 0,
        source: "preview",
        visemeTimeline: generateTextVisemes(
          "My sensors say that croissant has a forty percent chance of floating right off the tray.",
          5.4
        ),
      },
    },
    {
      id: "scene_3",
      order: 2,
      title: "First Customer Arrives",
      durationSec: 5.6,
      narrationText:
        "Wait—someone just knocked at the alley window! Grab the warm cinnamon glaze before they leave.",
      speakerCharacterId: "char_pip",
      voiceStyle: "Urgent playful whisper",
      activeCharacters: [
        { characterId: "char_pip", slot: "center", facing: "right", pose: "wave", emotion: "surprised", viewAngle: "three_quarter" },
      ],
      background: {
        preset: "rainy_alley",
        timeOfDay: "night",
        skyColor: "#1E293B",
        groundColor: "#0F172A",
        props: ["streetlamp", "rain_puddles"],
      },
      camera: {
        shotType: "closeup",
        panDirection: "left",
        zoomStart: 1.0,
        zoomEnd: 1.08,
      },
      audio: {
        mimeType: "audio/wav",
        durationSec: 5.6,
        byteSize: 0,
        source: "preview",
        visemeTimeline: generateTextVisemes(
          "Wait—someone just knocked at the alley window! Grab the warm cinnamon glaze before they leave.",
          5.6
        ),
      },
    },
    {
      id: "scene_4",
      order: 3,
      title: "Sunrise Over The Block",
      durationSec: 5.2,
      narrationText:
        "Sold out before dawn. Same time tomorrow, partner—and this time we make a double batch.",
      speakerCharacterId: "char_volt",
      voiceStyle: "Warm, proud, relaxed closing",
      activeCharacters: [
        { characterId: "char_pip", slot: "left", facing: "right", pose: "excited", emotion: "happy", viewAngle: "three_quarter" },
        { characterId: "char_volt", slot: "right", facing: "left", pose: "wave", emotion: "happy", viewAngle: "three_quarter" },
      ],
      background: {
        preset: "rooftop_skyline",
        timeOfDay: "sunset",
        skyColor: "#334155",
        groundColor: "#1F2937",
        props: ["skyline", "warm_glow"],
      },
      camera: {
        shotType: "wide",
        panDirection: "out",
        zoomStart: 1.1,
        zoomEnd: 1.0,
      },
      audio: {
        mimeType: "audio/wav",
        durationSec: 5.2,
        byteSize: 0,
        source: "preview",
        visemeTimeline: generateTextVisemes(
          "Sold out before dawn. Same time tomorrow, partner—and this time we make a double batch.",
          5.2
        ),
      },
    },
  ];

  const scenes: Scene[] = rawScenes.map((s, idx) => ({
    ...s,
    audioHash: computeAudioHash(s, characters, "kokoro", "gemini-3.8-flash-lite-tts"),
    contentHash: computeSceneHash(s, characters, "16:9", {
      fps: 24,
      sceneIndex: idx,
      totalScenes: rawScenes.length,
      ttsEngine: "kokoro",
      geminiTtsModel: "gemini-3.8-flash-lite-tts",
    }),
    renderStatus: "cached",
  }));

  const now = new Date().toISOString();
  const base: Project = {
    id: "proj_midnight_bakery",
    title: "The Midnight Bakery",
    synopsis:
      "A cheerful fox baker and her sleepy robot partner race to bake a gravity-defying batch of croissants before sunrise.",
    prompt: STARTER_PROMPTS[0],
    aspectRatio: "16:9",
    fps: 24,
    stylePreset: "storybook",
    targetDurationSec: 30,
    ttsEngine: "kokoro",
    geminiTtsModel: "gemini-3.8-flash-lite-tts",
    scriptApproved: true,
    characters,
    scenes,
    storage: {
      exported: false,
      estimatedMp4Bytes: 0,
      retentionDays: 3,
      publishRelease: false,
    },
    createdAt: now,
    updatedAt: now,
  };

  base.storage.estimatedMp4Bytes = estimateProjectMp4Bytes(base);
  return base;
}
