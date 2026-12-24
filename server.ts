import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";

// Shared Gemini client for text/script/scene JSON generation
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { "User-Agent": "aistudio-build" },
  },
});

// Dedicated v1beta client for Gemini 3.8 TTS models
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: { "User-Agent": "aistudio-build" },
  },
});

// Canonical allowed values enforced server-side (keeps Gemini JSON schema tiny & error-free)
const VALID_VOICES = ["Kore", "Puck", "Charon", "Fenrir", "Zephyr"] as const;
const VALID_SPECIES = [
  "human",
  "rat",
  "mouse",
  "cat",
  "dog",
  "bird",
  "rabbit",
  "fox",
  "bear",
  "robot",
] as const;
const VALID_BODY_SHAPES = ["slim", "regular", "broad", "compact"] as const;
const VALID_HAIR_STYLES = [
  "short",
  "spiky",
  "bob",
  "ponytail",
  "curly",
  "cap",
  "robot_dome",
  "fox_ears",
] as const;
const VALID_OUTFIT_STYLES = ["hoodie", "jacket", "apron", "tunic", "suit", "jumpsuit"] as const;
const VALID_EYE_STYLES = ["round", "sharp", "sleepy", "glasses", "visor"] as const;
const VALID_ACCESSORIES = [
  "none",
  "scarf",
  "glasses",
  "headphones",
  "bow",
  "badge",
  "antenna",
] as const;
const VALID_SLOTS = ["left", "center", "right"] as const;
const VALID_FACINGS = ["left", "right"] as const;
const VALID_POSES = ["idle", "wave", "point", "excited", "thinking", "sad", "walk"] as const;
const VALID_EMOTIONS = ["neutral", "happy", "surprised", "angry", "sad", "focused"] as const;
const VALID_BACKGROUNDS = [
  "bakery_interior",
  "city_street",
  "forest_clearing",
  "cozy_room",
  "rainy_alley",
  "rooftop_skyline",
  "meadow_hills",
  "library_hall",
] as const;
const VALID_TIMES = ["morning", "day", "sunset", "night"] as const;
const VALID_SHOT_TYPES = ["wide", "medium", "closeup", "two-shot"] as const;
const VALID_PAN_DIRS = ["none", "left", "right", "in", "out"] as const;
const VALID_SFX_CUES = [
  "none",
  "whoosh",
  "boing",
  "sparkle",
  "pop",
  "footstep",
  "latch",
  "thud",
  "ding",
  "rain",
  "birds",
] as const;
const VALID_TRANSITIONS = ["fade", "wipe", "iris"] as const;

const SCENE_ITEM_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string", description: "Short 2-5 word scene title." },
    durationSec: { type: "number", description: "Target scene length in seconds." },
    narrationText: { type: "string", description: "Spoken dialogue or narration line for this scene." },
    speakerCharacterId: { type: "string", description: "Exact id from characters[]." },
    voiceStyle: { type: "string", description: "Short vocal delivery note." },
    sfxCue: {
      type: "string",
      description:
        "Optional cartoon sound effect: none, whoosh, boing, sparkle, pop, footstep, latch, thud, ding, rain, birds.",
    },
    transition: {
      type: "string",
      description: "Optional scene transition: fade, wipe, iris.",
    },
    activeCharacters: {
      type: "array",
      items: {
        type: "object",
        properties: {
          characterId: { type: "string" },
          slot: { type: "string", description: "One of: left, center, right." },
          facing: { type: "string", description: "One of: left, right." },
          pose: { type: "string", description: "One of: idle, wave, point, excited, thinking, sad, walk." },
          emotion: { type: "string", description: "One of: neutral, happy, surprised, angry, sad, focused." },
        },
        required: ["characterId", "slot", "facing", "pose", "emotion"],
      },
    },
    background: {
      type: "object",
      properties: {
        preset: {
          type: "string",
          description:
            "One of: bakery_interior, city_street, forest_clearing, cozy_room, rainy_alley, rooftop_skyline, meadow_hills, library_hall.",
        },
        timeOfDay: { type: "string", description: "One of: morning, day, sunset, night." },
        skyColor: { type: "string", description: "Hex color code." },
        groundColor: { type: "string", description: "Hex color code." },
        props: { type: "array", items: { type: "string" } },
      },
      required: ["preset", "timeOfDay", "skyColor", "groundColor", "props"],
    },
    camera: {
      type: "object",
      properties: {
        shotType: { type: "string", description: "One of: wide, medium, closeup, two-shot." },
        panDirection: { type: "string", description: "One of: none, left, right, in, out." },
        zoomStart: { type: "number", description: "Number between 1.0 and 1.35." },
        zoomEnd: { type: "number", description: "Number between 1.0 and 1.35." },
      },
      required: ["shotType", "panDirection", "zoomStart", "zoomEnd"],
    },
  },
  required: [
    "title",
    "durationSec",
    "narrationText",
    "speakerCharacterId",
    "voiceStyle",
    "activeCharacters",
    "background",
    "camera",
  ],
};

// Lightweight flat schema without minItems/maxItems or nested enums to avoid state-limit 400 errors
const STORY_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string", description: "Short, punchy episode title." },
    synopsis: { type: "string", description: "1-2 sentence summary of the story." },
    characters: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string", description: "Lowercase slug ID, e.g. char_finn." },
          name: { type: "string" },
          role: { type: "string", description: "Short role description." },
          voiceName: { type: "string", description: "One of: Kore, Puck, Charon, Fenrir, Zephyr." },
          edgeVoiceId: { type: "string", description: "e.g. en-US-AriaNeural, en-US-GuyNeural." },
          pitchOffset: { type: "integer", description: "Integer between -15 and 15." },
          rig: {
            type: "object",
            properties: {
              species: {
                type: "string",
                description:
                  "Character type. One of: human, rat, mouse, cat, dog, bird, rabbit, fox, bear, robot.",
              },
              bodyShape: { type: "string", description: "One of: slim, regular, broad, compact." },
              heightScale: { type: "number", description: "Number between 0.8 and 1.12." },
              skinColor: { type: "string", description: "Hex color code (fur/feather/skin tone)." },
              hairStyle: {
                type: "string",
                description:
                  "One of: short, spiky, bob, ponytail, curly, cap, robot_dome, fox_ears.",
              },
              hairColor: { type: "string", description: "Hex color code." },
              outfitStyle: {
                type: "string",
                description: "One of: hoodie, jacket, apron, tunic, suit, jumpsuit.",
              },
              outfitColor: { type: "string", description: "Hex color code." },
              accentColor: { type: "string", description: "Hex color code." },
              eyeStyle: {
                type: "string",
                description: "One of: round, sharp, sleepy, glasses, visor.",
              },
              accessory: {
                type: "string",
                description: "One of: none, scarf, glasses, headphones, bow, badge, antenna.",
              },
            },
            required: [
              "species",
              "bodyShape",
              "heightScale",
              "skinColor",
              "hairStyle",
              "hairColor",
              "outfitStyle",
              "outfitColor",
              "accentColor",
              "eyeStyle",
              "accessory",
            ],
          },
        },
        required: ["id", "name", "role", "voiceName", "edgeVoiceId", "pitchOffset", "rig"],
      },
    },
    scenes: {
      type: "array",
      items: SCENE_ITEM_SCHEMA,
    },
  },
  required: ["title", "synopsis", "characters", "scenes"],
};

const EDIT_SCENE_SCHEMA = SCENE_ITEM_SCHEMA;

function pickOne<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  const s = String(value ?? "").trim().toLowerCase();
  const exact = allowed.find((a) => a.toLowerCase() === s);
  return exact ?? fallback;
}

function clampNum(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function safeHex(value: unknown, fallback: string): string {
  const s = String(value ?? "").trim();
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s : fallback;
}

function inferSpeciesServer(name: string, role: string, rawSpecies: unknown) {
  const explicit = String(rawSpecies ?? "").trim().toLowerCase();
  if ((VALID_SPECIES as readonly string[]).includes(explicit) && explicit !== "human") {
    return explicit as (typeof VALID_SPECIES)[number];
  }
  const text = `${name} ${role}`.toLowerCase();
  if (/\b(rat|rodent)\b/.test(text)) return "rat";
  if (/\b(mouse|mice)\b/.test(text)) return "mouse";
  if (/\b(cat|kitten|kitty|feline)\b/.test(text)) return "cat";
  if (/\b(dog|puppy|pup|hound)\b/.test(text)) return "dog";
  if (/\b(bird|crow|owl|parrot|sparrow|pigeon|duck|chick|eagle)\b/.test(text)) return "bird";
  if (/\b(rabbit|bunny|hare)\b/.test(text)) return "rabbit";
  if (/\b(fox|vixen)\b/.test(text)) return "fox";
  if (/\b(bear|cub|panda)\b/.test(text)) return "bear";
  if (/\b(robot|bot|android|mech)\b/.test(text)) return "robot";
  return pickOne(rawSpecies, VALID_SPECIES, "human");
}

function sanitizeCharacter(raw: Record<string, unknown>, idx: number, preferredVoice?: string) {
  const rawRig = (raw.rig && typeof raw.rig === "object" ? raw.rig : {}) as Record<string, unknown>;
  const voice =
    idx === 0 && preferredVoice
      ? pickOne(preferredVoice, VALID_VOICES, "Kore")
      : pickOne(raw.voiceName, VALID_VOICES, VALID_VOICES[idx % VALID_VOICES.length]);

  const idStr = String(raw.id || `char_${idx + 1}`)
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "_")
    .slice(0, 32);

  const name = String(raw.name || `Character ${idx + 1}`).trim().slice(0, 40);
  const role = String(raw.role || "Main character").trim().slice(0, 80);
  const species = inferSpeciesServer(name, role, rawRig.species);

  const defaultSkin =
    species === "rat"
      ? "#7A7370"
      : species === "mouse"
      ? "#A8A29E"
      : species === "cat"
      ? "#E68A3E"
      : species === "dog"
      ? "#C68642"
      : species === "bird"
      ? "#38BDF8"
      : species === "rabbit"
      ? "#E7E5E4"
      : species === "fox"
      ? "#EA580C"
      : species === "bear"
      ? "#78350F"
      : "#F1C7A3";

  return {
    id: idStr || `char_${idx + 1}`,
    name,
    role,
    voiceName: voice,
    edgeVoiceId: String(raw.edgeVoiceId || "en-US-AriaNeural").trim(),
    pitchOffset: Math.round(clampNum(raw.pitchOffset, -15, 15, 0)),
    rig: {
      species,
      bodyShape: pickOne(rawRig.bodyShape, VALID_BODY_SHAPES, "regular"),
      heightScale: Number(clampNum(rawRig.heightScale, 0.8, 1.12, 1.0).toFixed(2)),
      skinColor: safeHex(rawRig.skinColor, defaultSkin),
      hairStyle: pickOne(rawRig.hairStyle, VALID_HAIR_STYLES, "short"),
      hairColor: safeHex(rawRig.hairColor, "#1E293B"),
      outfitStyle: pickOne(rawRig.outfitStyle, VALID_OUTFIT_STYLES, "hoodie"),
      outfitColor: safeHex(rawRig.outfitColor, "#3B82F6"),
      accentColor: safeHex(rawRig.accentColor, "#F59E0B"),
      eyeStyle: pickOne(rawRig.eyeStyle, VALID_EYE_STYLES, "round"),
      accessory: pickOne(rawRig.accessory, VALID_ACCESSORIES, "none"),
    },
  };
}

function sanitizeScene(
  raw: Record<string, unknown>,
  idx: number,
  validCharIds: string[],
  defaultDurationSec: number,
  defaultStyle: string
) {
  const fallbackChar = validCharIds[0] || "char_1";
  const validSet = new Set(validCharIds);
  const rawSpeaker = String(raw.speakerCharacterId || fallbackChar);
  const speakerCharacterId = validSet.has(rawSpeaker) ? rawSpeaker : fallbackChar;

  const rawActive = Array.isArray(raw.activeCharacters) ? raw.activeCharacters : [];
  const activeCharacters = rawActive
    .slice(0, 4)
    .map((entry, entryIdx) => {
      const a = (entry && typeof entry === "object" ? entry : {}) as Record<string, unknown>;
      const charId = validSet.has(String(a.characterId)) ? String(a.characterId) : fallbackChar;
      const defaultSlot = entryIdx === 0 ? "left" : entryIdx === 1 ? "right" : "center";
      return {
        characterId: charId,
        slot: pickOne(a.slot, VALID_SLOTS, defaultSlot),
        facing: pickOne(a.facing, VALID_FACINGS, entryIdx === 0 ? "right" : "left"),
        pose: pickOne(a.pose, VALID_POSES, "idle"),
        emotion: pickOne(a.emotion, VALID_EMOTIONS, "neutral"),
      };
    });

  if (activeCharacters.length === 0) {
    activeCharacters.push({
      characterId: speakerCharacterId,
      slot: "center",
      facing: "right",
      pose: "wave",
      emotion: "happy",
    });
  }

  const rawBg = (raw.background && typeof raw.background === "object"
    ? raw.background
    : {}) as Record<string, unknown>;
  const rawCam = (raw.camera && typeof raw.camera === "object"
    ? raw.camera
    : {}) as Record<string, unknown>;

  return {
    title: String(raw.title || `Scene ${idx + 1}`).trim().slice(0, 80),
    durationSec: Number(clampNum(raw.durationSec, 3, 60, defaultDurationSec).toFixed(1)),
    narrationText: String(raw.narrationText || "").trim(),
    speakerCharacterId,
    voiceStyle: String(raw.voiceStyle || defaultStyle).trim().slice(0, 120),
    activeCharacters,
    background: {
      preset: pickOne(rawBg.preset, VALID_BACKGROUNDS, VALID_BACKGROUNDS[idx % VALID_BACKGROUNDS.length]),
      timeOfDay: pickOne(rawBg.timeOfDay, VALID_TIMES, "day"),
      skyColor: safeHex(rawBg.skyColor, "#1E293B"),
      groundColor: safeHex(rawBg.groundColor, "#0F172A"),
      props: Array.isArray(rawBg.props)
        ? rawBg.props.slice(0, 6).map((p) => String(p).trim()).filter(Boolean)
        : [],
    },
    camera: {
      shotType: pickOne(rawCam.shotType, VALID_SHOT_TYPES, "medium"),
      panDirection: pickOne(rawCam.panDirection, VALID_PAN_DIRS, "none"),
      zoomStart: Number(clampNum(rawCam.zoomStart, 1.0, 1.35, 1.0).toFixed(2)),
      zoomEnd: Number(clampNum(rawCam.zoomEnd, 1.0, 1.35, 1.08).toFixed(2)),
    },
    sfxCue: pickOne(raw.sfxCue, VALID_SFX_CUES, "none"),
    transition: pickOne(raw.transition, VALID_TRANSITIONS, idx === 0 ? "iris" : idx % 2 === 0 ? "fade" : "wipe"),
  };
}

function extractApiError(err: unknown): { status: number; message: string } {
  const e = err as { status?: number; code?: number; message?: string };
  const rawMessage = e?.message || "Unexpected error calling AI service.";
  const status = typeof e?.status === "number" ? e.status : typeof e?.code === "number" ? e.code : 500;

  if (status === 403 || rawMessage.includes("PERMISSION_DENIED") || rawMessage.includes("API_KEY_INVALID")) {
    return {
      status: 403,
      message: "API key permission error. Please verify GEMINI_API_KEY in Settings > Secrets.",
    };
  }
  if (status === 429 || rawMessage.includes("RESOURCE_EXHAUSTED")) {
    return {
      status: 429,
      message: "Rate limit reached on the Gemini API key. Wait a moment and retry, or switch to Edge TTS in GitHub Actions.",
    };
  }
  return { status: status >= 400 && status < 600 ? status : 500, message: rawMessage };
}

function ensureApiKey(res: express.Response): boolean {
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: "GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.",
    });
    return false;
  }
  return true;
}

const app = express();
app.use(express.json({ limit: "4mb" }));

app.post("/api/story", async (req, res) => {
  if (!ensureApiKey(res)) return;
  try {
    const {
      prompt,
      aspectRatio = "16:9",
      targetDurationSec = 60,
      sceneCount,
      preferredVoice,
      speakingStyle,
      customSuggestions = [],
      stylePreset = "storybook",
      existingCharacters = [],
    } = req.body ?? {};

    if (!prompt || typeof prompt !== "string" || prompt.trim().length < 5) {
      res.status(400).json({ error: "Please enter a short story prompt (at least 5 characters)." });
      return;
    }

    const safeDurationSec = Math.round(clampNum(targetDurationSec, 15, 300, 60));
    const approxScenes =
      typeof sceneCount === "number" && Number.isFinite(sceneCount)
        ? Math.round(clampNum(sceneCount, 3, 24, 6))
        : Math.max(3, Math.min(24, Math.round(safeDurationSec / 12)));

    const avgSceneSec = Math.max(4, Math.round(safeDurationSec / approxScenes));
    const targetWordsPerScene = Math.max(10, Math.min(95, Math.round(avgSceneSec * 2.4)));

    const voiceNote =
      preferredVoice && (VALID_VOICES as readonly string[]).includes(String(preferredVoice))
        ? `Set the primary narrator/lead character's voiceName to "${preferredVoice}". `
        : "";
    const styleNote =
      speakingStyle && typeof speakingStyle === "string" && speakingStyle.trim()
        ? `Use "${speakingStyle.trim()}" as the primary voiceStyle across the scenes. `
        : "";
    const suggestionsBlock =
      Array.isArray(customSuggestions) && customSuggestions.length > 0
        ? `\nUser's extra creative preferences from Q&A:\n${customSuggestions
            .map((s) => `- ${String(s).trim()}`)
            .filter((s) => s.length > 2)
            .join("\n")}\n`
        : "";

    const lockNote =
      Array.isArray(existingCharacters) && existingCharacters.length > 0
        ? `\nIMPORTANT: Reuse these exact existing character IDs, names, voices, and visual rig definitions unchanged:\n${JSON.stringify(
            existingCharacters,
            null,
            2
          )}\n`
        : "";

    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      system_instruction:
        "You are a 2D cartoon animation showrunner and storyboard director. Output ONLY valid JSON matching the requested schema. " +
        `Generate EXACTLY ${approxScenes} scenes. Design 2 to 5 visually distinct characters covering EVERY creature, animal, or person mentioned in the story (unless locked cast is provided). ` +
        "Set rig.species accurately (human, rat, mouse, cat, dog, bird, rabbit, fox, bear, robot) whenever an animal, pet, or robot appears in the story — NEVER draw a rat, bird, cat, or dog as a human! " +
        "Give each character a distinct voiceName so dialogue feels lively and acted. " +
        voiceNote +
        styleNote +
        `Target total runtime is ${safeDurationSec} seconds, so aim for roughly ${avgSceneSec} seconds (~${targetWordsPerScene} spoken words) per scene. ` +
        "Every scene's activeCharacters and speakerCharacterId MUST reference exact IDs from characters[]. Show 2+ characters interacting whenever the story calls for it, and put the exact concrete visual objects mentioned in the story inside background.props (for example: cage, cheese, food pile, water bowl, wooden table, books, lamp, treasure chest, flowers, ball, crate). " +
        "Never write speaker name prefixes (like 'BOB:') inside narrationText — write clean natural spoken sentences only. " +
        "Only use the allowed preset names described in each schema field. " +
        "Vary background presets, shot types, poses, emotions, and camera pans to make every scene feel directed, expressive, and entertaining like a real 2D cartoon.",
      input:
        `Create a ${safeDurationSec}-second (EXACTLY ${approxScenes} scenes, ~${avgSceneSec}s / ~${targetWordsPerScene} words per scene) ${String(
          stylePreset
        ).replace("_", " ")} 2D animated video storyboard formatted for ${aspectRatio}.\n` +
        `Story request: "${prompt.trim()}"\n` +
        suggestionsBlock +
        lockNote,
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: STORY_SCHEMA,
      },
    });

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      res.status(502).json({ error: "The story generator returned an empty response. Please retry." });
      return;
    }

    const parsed = JSON.parse(jsonText) as Record<string, unknown>;
    const rawChars = Array.isArray(parsed.characters) ? parsed.characters.slice(0, 5) : [];
    const safeCharacters =
      Array.isArray(existingCharacters) && existingCharacters.length > 0
        ? existingCharacters
        : rawChars.length > 0
        ? rawChars.map((c, idx) =>
            sanitizeCharacter(
              (c && typeof c === "object" ? c : {}) as Record<string, unknown>,
              idx,
              preferredVoice
            )
          )
        : [sanitizeCharacter({ name: "Pip", role: "Lead storyteller" }, 0, preferredVoice)];

    const validCharIds = safeCharacters.map((c: { id: string }) => c.id);
    const rawScenes = Array.isArray(parsed.scenes) ? parsed.scenes.slice(0, 24) : [];
    const safeScenes = rawScenes.map((sc, idx) =>
      sanitizeScene(
        (sc && typeof sc === "object" ? sc : {}) as Record<string, unknown>,
        idx,
        validCharIds,
        avgSceneSec,
        typeof speakingStyle === "string" && speakingStyle.trim()
          ? speakingStyle.trim()
          : "Warm, engaging animated storyteller"
      )
    );

    if (safeScenes.length === 0) {
      res.status(502).json({ error: "No scenes were generated. Please try again." });
      return;
    }

    res.json({
      title: String(parsed.title || "Untitled Story").trim(),
      synopsis: String(parsed.synopsis || prompt.trim()).trim(),
      characters: safeCharacters,
      scenes: safeScenes,
    });
  } catch (err) {
    const { status, message } = extractApiError(err);
    res.status(status).json({ error: message });
  }
});

app.post("/api/edit-scene", async (req, res) => {
  if (!ensureApiKey(res)) return;
  try {
    const { projectTitle, characters, previousScene, targetScene, nextScene, instruction } =
      req.body ?? {};

    if (!targetScene || !instruction || typeof instruction !== "string" || !instruction.trim()) {
      res.status(400).json({ error: "Scene data and a revision instruction are required." });
      return;
    }

    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      system_instruction:
        "You are a 2D animation editor revising ONE SINGLE scene inside an existing episode. " +
        "Keep character IDs, names, voices, and story continuity consistent with the locked cast and neighboring scenes. " +
        "Apply the user's requested change faithfully (dialogue, emotion, pose, background, camera, duration) and return ONLY valid JSON for the updated scene.",
      input:
        `Episode: ${projectTitle || "Untitled Episode"}\n` +
        `Locked Cast:\n${JSON.stringify(characters ?? [])}\n\n` +
        `Previous Scene (for continuity): ${previousScene ? JSON.stringify(previousScene) : "None (first scene)"}\n` +
        `Scene To Revise:\n${JSON.stringify(targetScene)}\n` +
        `Next Scene (for continuity): ${nextScene ? JSON.stringify(nextScene) : "None (last scene)"}\n\n` +
        `User's change instruction: "${instruction.trim()}"`,
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: EDIT_SCENE_SCHEMA,
      },
    });

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      res.status(502).json({ error: "The scene editor returned an empty response. Please retry." });
      return;
    }
    const parsed = JSON.parse(jsonText) as Record<string, unknown>;
    const validCharIds = Array.isArray(characters)
      ? characters.map((c: { id?: string }) => String(c?.id || "")).filter(Boolean)
      : [String(targetScene.speakerCharacterId || "char_1")];
    const safeRevised = sanitizeScene(
      parsed,
      0,
      validCharIds.length > 0 ? validCharIds : ["char_1"],
      Number(targetScene.durationSec) || 8,
      String(targetScene.voiceStyle || "Warm, engaging animated storyteller")
    );
    res.json(safeRevised);
  } catch (err) {
    const { status, message } = extractApiError(err);
    res.status(status).json({ error: message });
  }
});

app.post("/api/tts", async (req, res) => {
  if (!ensureApiKey(res)) return;
  try {
    const {
      text,
      voice = "Kore",
      style = "Clear, warm animated storyteller",
      model = "gemini-3.8-flash-lite-tts",
    } = req.body ?? {};

    if (!text || typeof text !== "string" || !text.trim()) {
      res.status(400).json({ error: "Dialogue text is required to generate voiceover." });
      return;
    }

    const safeVoice = ["Kore", "Puck", "Charon", "Fenrir", "Zephyr"].includes(voice) ? voice : "Kore";
    const safeModel =
      model === "gemini-3.8-flash-tts" ? "gemini-3.8-flash-tts" : "gemini-3.8-flash-lite-tts";

    const interaction = await audioAi.interactions.create({
      model: safeModel,
      input: [
        {
          type: "text",
          text: text.trim(),
          annotations: [
            {
              type: "speech_metadata",
              style: String(style || "Clear, warm animated storyteller"),
            },
          ],
        },
      ],
      response_format: { type: "audio" },
      generation_config: {
        speech_config: [
          {
            language: "en-US",
            voice: safeVoice,
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(502).json({ error: "Voice synthesis returned no audio data. Please retry." });
      return;
    }

    const buffer = Buffer.from(audio.data, "base64");
    res.json({
      mimeType: audio.mime_type || "audio/wav",
      base64: audio.data,
      byteSize: buffer.byteLength,
    });
  } catch (err) {
    const { status, message } = extractApiError(err);
    res.status(status).json({ error: message });
  }
});

const CHAT_INTENT_SCHEMA = {
  type: "object",
  properties: {
    intent: {
      type: "string",
      description: "One of: create_story, edit_scene, change_aspect, reply.",
    },
    reply: {
      type: "string",
      description: "Friendly, concise 1-sentence conversational response to the user.",
    },
    targetSceneNumber: {
      type: "integer",
      description: "1-based scene number to edit when intent is edit_scene. Use 0 if unsure.",
    },
    editInstruction: {
      type: "string",
      description: "Clear instruction for revising the target scene when intent is edit_scene.",
    },
    aspectRatio: {
      type: "string",
      description: "One of: 16:9, 9:16.",
    },
    durationSec: {
      type: "integer",
      description: "Suggested total duration in seconds between 15 and 300 if creating a story.",
    },
  },
  required: ["intent", "reply", "targetSceneNumber", "editInstruction", "aspectRatio", "durationSec"],
};

app.post("/api/chat-intent", async (req, res) => {
  if (!ensureApiKey(res)) return;
  try {
    const { message, currentProject } = req.body ?? {};
    if (!message || typeof message !== "string" || !message.trim()) {
      res.status(400).json({ error: "Please enter a message." });
      return;
    }

    const sceneList = Array.isArray(currentProject?.scenes)
      ? currentProject.scenes
          .map(
            (s: { title?: string; narrationText?: string }, i: number) =>
              `Scene ${i + 1}: "${s.title}" — ${s.narrationText}`
          )
          .join("\n")
      : "No scenes yet.";

    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      system_instruction:
        "You are a warm, simple animation producer inside a chat app. Decide what the user wants:\n" +
        "- 'create_story': if they ask for a new story/video or describe a brand-new plot.\n" +
        "- 'edit_scene': if they ask to change, rewrite, replace, make funnier, shorten, or adjust a specific scene/part/opening/ending of the current video.\n" +
        "- 'change_aspect': if they only ask to switch between vertical/portrait/9:16/shorts and landscape/wide/16:9.\n" +
        "- 'reply': if they greet you or ask a general question.\n" +
        "Keep 'reply' natural, human, short (max 18 words), with zero technical jargon.",
      input:
        `Current video: "${currentProject?.title || "None"}" (${currentProject?.aspectRatio || "16:9"})\n` +
        `Scenes:\n${sceneList}\n\n` +
        `User message: "${message.trim()}"`,
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: CHAT_INTENT_SCHEMA,
      },
    });

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      res.status(502).json({ error: "Empty response from chat assistant." });
      return;
    }
    res.json(JSON.parse(jsonText));
  } catch (err) {
    const { status, message } = extractApiError(err);
    res.status(status).json({ error: message });
  }
});

const PITCH_EPISODES_SCHEMA = {
  type: "object",
  properties: {
    ideas: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string", description: "Short punchy episode title (3-6 words)." },
          prompt: { type: "string", description: "1-2 sentence cartoon episode plot prompt." },
        },
        required: ["title", "prompt"],
      },
    },
  },
  required: ["ideas"],
};

app.post("/api/pitch-episodes", async (req, res) => {
  if (!ensureApiKey(res)) return;
  try {
    const { seriesName = "Untitled Series", premise = "", castSummary = "", count = 5 } = req.body ?? {};
    const safeCount = Math.round(clampNum(count, 3, 10, 5));

    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      system_instruction:
        "You are a 2D cartoon showrunner pitching bite-sized, engaging episodes ready for Shorts and YouTube. " +
        `Generate EXACTLY ${safeCount} distinct, self-contained episode ideas that feature visual props, clear emotional turns, and fun dialogue. ` +
        "Return ONLY valid JSON matching the schema.",
      input:
        `Series: ${String(seriesName).trim()}\n` +
        `Premise: ${String(premise).trim() || "Lighthearted animated adventures"}\n` +
        `Recurring cast: ${String(castSummary).trim() || "Create fun animal or human characters"}\n` +
        `Number of episode pitches: ${safeCount}`,
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: PITCH_EPISODES_SCHEMA,
      },
    });

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      res.status(502).json({ error: "No episode ideas returned. Please retry." });
      return;
    }
    const parsed = JSON.parse(jsonText) as { ideas?: Array<{ title?: string; prompt?: string }> };
    const ideas = (Array.isArray(parsed.ideas) ? parsed.ideas : [])
      .slice(0, safeCount)
      .map((item, idx) => ({
        title: String(item?.title || `Episode ${idx + 1}`).trim().slice(0, 70),
        prompt: String(item?.prompt || "").trim().slice(0, 320),
      }))
      .filter((item) => item.prompt.length >= 6);

    if (ideas.length === 0) {
      res.status(502).json({ error: "No valid episode pitches generated." });
      return;
    }
    res.json({ ideas });
  } catch (err) {
    const { status, message } = extractApiError(err);
    res.status(status).json({ error: message });
  }
});

const POST_KIT_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string", description: "High-CTR YouTube / Shorts title under 70 chars." },
    hook: { type: "string", description: "Punchy opening caption hook (1 short sentence)." },
    description: { type: "string", description: "2-3 sentence engaging video description." },
    hashtags: {
      type: "array",
      items: { type: "string", description: "Hashtag including # sign." },
    },
    thumbnailSceneIndex: {
      type: "integer",
      description: "0-based index of the most visually dramatic scene for the thumbnail.",
    },
    thumbnailHeadline: {
      type: "string",
      description: "Bold 2-4 word thumbnail text overlay (no punctuation clutter).",
    },
  },
  required: ["title", "hook", "description", "hashtags", "thumbnailSceneIndex", "thumbnailHeadline"],
};

app.post("/api/post-kit", async (req, res) => {
  if (!ensureApiKey(res)) return;
  try {
    const { title = "Untitled", synopsis = "", aspectRatio = "16:9", scenes = [] } = req.body ?? {};
    const sceneLines = Array.isArray(scenes)
      ? scenes
          .slice(0, 20)
          .map(
            (s: { title?: string; narrationText?: string }, i: number) =>
              `[${i}] ${String(s?.title || `Scene ${i + 1}`)}: ${String(s?.narrationText || "").slice(0, 140)}`
          )
          .join("\n")
      : "";

    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      system_instruction:
        "You are a social video strategist packaging a finished 2D cartoon episode for YouTube, Shorts, TikTok, and Reels. " +
        "Write crisp, curiosity-driven copy with zero fluff and 5 to 8 relevant hashtags. Return ONLY valid JSON.",
      input:
        `Format: ${aspectRatio === "9:16" ? "Vertical Shorts / Reels / TikTok (9:16)" : "YouTube Landscape (16:9)"}\n` +
        `Episode title: ${String(title).trim()}\n` +
        `Synopsis: ${String(synopsis).trim()}\n` +
        `Scenes:\n${sceneLines}`,
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: POST_KIT_SCHEMA,
      },
    });

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      res.status(502).json({ error: "Could not build post kit. Please retry." });
      return;
    }
    const parsed = JSON.parse(jsonText) as Record<string, unknown>;
    const maxIdx = Math.max(0, (Array.isArray(scenes) ? scenes.length : 1) - 1);
    const hashtags = (Array.isArray(parsed.hashtags) ? parsed.hashtags : [])
      .map((h) => {
        const clean = String(h).trim().replace(/\s+/g, "");
        return clean.startsWith("#") ? clean : clean ? `#${clean}` : "";
      })
      .filter(Boolean)
      .slice(0, 10);

    res.json({
      title: String(parsed.title || title).trim().slice(0, 90),
      hook: String(parsed.hook || "").trim().slice(0, 180),
      description: String(parsed.description || synopsis).trim().slice(0, 600),
      hashtags,
      thumbnailSceneIndex: Math.round(clampNum(parsed.thumbnailSceneIndex, 0, maxIdx, 0)),
      thumbnailHeadline: String(parsed.thumbnailHeadline || title).trim().slice(0, 32).toUpperCase(),
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    const { status, message } = extractApiError(err);
    res.status(status).json({ error: message });
  }
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distPath, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`StoryRig Studio server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
