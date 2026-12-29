import express from "express";
import { GoogleGenAI } from "@google/genai";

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
  "office_desk",
  "market_street",
  "bank_vault",
  "classroom_board",
] as const;
const VALID_TIMES = ["morning", "day", "sunset", "night"] as const;
const VALID_SHOT_TYPES = [
  "wide",
  "medium",
  "closeup",
  "two-shot",
  "over_the_shoulder",
  "insert",
] as const;
const VALID_PAN_DIRS = ["none", "left", "right", "in", "out"] as const;
const VALID_VIEWS = ["front", "three_quarter"] as const;
const VALID_GENDERS = ["female", "male", "neutral"] as const;
const VALID_AGE_GROUPS = ["child", "teen", "adult", "elder"] as const;
const VALID_BEAT_ACTIONS = [
  "walk",
  "run",
  "sit",
  "stand_up",
  "turn",
  "look_at",
  "pick_up",
  "hold_object",
  "open_close",
  "hand_over",
  "point",
  "react",
  "think",
  "surprise",
  "fear",
  "sadness",
  "excitement",
  "interact",
] as const;
const VALID_BEAT_POSITIONS = ["far_left", "left", "center", "right", "far_right"] as const;
const VALID_EXPLAINER_TYPES = [
  "coin_jar",
  "wallet",
  "price_tag",
  "bar_chart",
  "line_chart",
  "balance_scale",
  "brain",
  "thought_bubble",
  "before_after_split",
  "large_number",
  "checklist",
] as const;
const VALID_EXPLAINER_PLACEMENTS = [
  "top_right",
  "top_left",
  "center_stage",
  "overlay_card",
] as const;
const VALID_CUSTOM_PROP_PLACEMENTS = [
  "ground_left",
  "ground_center",
  "ground_right",
  "hand_held",
  "table_top",
] as const;
const VALID_CUSTOM_SHAPE_KINDS = ["rect", "circle", "ellipse", "triangle", "line"] as const;
const VALID_CUSTOM_PART_ROLES = [
  "base",
  "movable_lid",
  "movable_arm",
  "movable_wheel",
  "fill_level",
  "glow",
] as const;
const VALID_CUSTOM_MOTION_TYPES = [
  "none",
  "lid_open",
  "spin",
  "swing",
  "fill_rise",
  "pulse",
] as const;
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

const FEMALE_GEMINI_VOICES = ["Kore", "Zephyr"] as const;
const MALE_GEMINI_VOICES = ["Puck", "Charon", "Fenrir"] as const;
const FEMALE_KOKORO_VOICES = ["af_heart", "af_bella", "af_sarah", "bf_emma"] as const;
const MALE_KOKORO_VOICES = ["am_adam", "am_michael", "am_fenrir", "bm_george"] as const;
const FEMALE_EDGE_VOICES = ["en-US-AriaNeural", "en-US-JennyNeural", "en-GB-SoniaNeural"] as const;
const MALE_EDGE_VOICES = ["en-US-GuyNeural", "en-US-DavisNeural", "en-GB-RyanNeural"] as const;

const VOICE_TO_KOKORO: Record<string, string> = {
  Kore: "af_heart",
  Puck: "am_adam",
  Charon: "am_michael",
  Fenrir: "bm_george",
  Zephyr: "af_sarah",
};

function inferGenderServer(name: string, role: string, rawGender: unknown): "female" | "male" | "neutral" {
  const g = String(rawGender ?? "").trim().toLowerCase();
  if (g === "female" || g === "woman" || g === "girl" || g === "she") return "female";
  if (g === "male" || g === "man" || g === "boy" || g === "he") return "male";
  if (g === "neutral") return "neutral";
  const text = `${name} ${role}`.toLowerCase();
  if (
    /\b(she|her|woman|girl|mother|mom|mama|sister|aunt|grandma|queen|princess|lady|wife|daughter|nurse|actress|waitress|maya|elena|aria|emma|lily|sarah|clara|nora|zoe|sophia|olivia|chloe)\b/.test(
      text
    )
  ) {
    return "female";
  }
  if (
    /\b(he|him|man|boy|father|dad|papa|brother|uncle|grandpa|king|prince|gentleman|husband|son|waiter|guy|marcus|leo|david|liam|noah|alex|max|sam|jake|john|tom|ben|finn)\b/.test(
      text
    )
  ) {
    return "male";
  }
  return "neutral";
}

function isRetryableServerError(err: unknown): boolean {
  const e = err as { status?: number; code?: number; message?: string };
  const status = typeof e?.status === "number" ? e.status : typeof e?.code === "number" ? e.code : 0;
  const msg = String(e?.message || "").toUpperCase();
  return (
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.includes("UNAVAILABLE") ||
    msg.includes("ECONNRESET") ||
    msg.includes("ETIMEDOUT")
  );
}

function isRateLimitError(err: unknown): boolean {
  const e = err as { status?: number; code?: number; message?: string };
  const status = typeof e?.status === "number" ? e.status : typeof e?.code === "number" ? e.code : 0;
  const msg = String(e?.message || "");
  return status === 429 || /\b(429|RESOURCE_EXHAUSTED|rate limit|quota)\b/i.test(msg);
}

function parseRetryDelayMs(err: unknown): number | null {
  const e = err as {
    message?: string;
    headers?: { get?: (name: string) => string | null; [k: string]: unknown };
  };
  const headerVal =
    typeof e?.headers?.get === "function"
      ? e.headers.get("retry-after")
      : typeof e?.headers?.["retry-after"] === "string"
      ? (e.headers["retry-after"] as string)
      : null;
  if (headerVal) {
    const secs = Number(headerVal);
    if (Number.isFinite(secs) && secs > 0) {
      return Math.min(30000, Math.max(1500, Math.ceil(secs * 1000)));
    }
  }
  const msg = String(e?.message || "");
  const secMatch = msg.match(/retry(?:\s+in|\s+after|\s*delay["']?\s*[:=]\s*["']?)\s*([\d.]+)\s*s/i);
  if (secMatch) {
    const secs = Number(secMatch[1]);
    if (Number.isFinite(secs) && secs > 0) {
      return Math.min(30000, Math.max(1500, Math.ceil(secs * 1000)));
    }
  }
  const msMatch = msg.match(/retry\s+in\s+([\d.]+)\s*ms/i);
  if (msMatch) {
    const ms = Number(msMatch[1]);
    if (Number.isFinite(ms) && ms > 0) {
      return Math.min(30000, Math.max(1500, Math.ceil(ms)));
    }
  }
  return null;
}

const modelCooldownUntil = new Map<string, number>();

function markModelCooldown(model: string, err: unknown, fallbackMs = 8000): number {
  const delayMs = parseRetryDelayMs(err) ?? fallbackMs;
  modelCooldownUntil.set(model, Date.now() + delayMs);
  return delayMs;
}

function getModelCooldownRemainingMs(model: string): number {
  const until = modelCooldownUntil.get(model) ?? 0;
  return Math.max(0, until - Date.now());
}

const TEXT_MODEL_CHAIN = ["gemini-helium", "gemini-3.5-flash-lite"] as const;
const TTS_MODEL_CHAIN = ["gemini-3.8-flash-lite-tts", "gemini-3.8-flash-tts"] as const;

// Global TTS pacer: caps concurrency at 2 and spaces starts by >=850ms to prevent free-tier RPM spikes
const MAX_TTS_CONCURRENCY = 2;
const MIN_TTS_SPACING_MS = 850;
let activeTtsCalls = 0;
let lastTtsStartMs = 0;
const ttsWaitQueue: Array<() => void> = [];

async function acquireTtsSlot(): Promise<void> {
  if (activeTtsCalls >= MAX_TTS_CONCURRENCY) {
    await new Promise<void>((resolve) => ttsWaitQueue.push(resolve));
  }
  activeTtsCalls += 1;
  const elapsed = Date.now() - lastTtsStartMs;
  if (elapsed < MIN_TTS_SPACING_MS) {
    await new Promise((r) => setTimeout(r, MIN_TTS_SPACING_MS - elapsed));
  }
  lastTtsStartMs = Date.now();
}

function releaseTtsSlot(): void {
  activeTtsCalls = Math.max(0, activeTtsCalls - 1);
  const next = ttsWaitQueue.shift();
  if (next) next();
}

async function runWithModelFallback<T>(
  preferredModels: string[],
  runner: (model: string) => Promise<T>,
  options: { maxRounds?: number; maxWaitMs?: number } = {}
): Promise<T> {
  const maxRounds = options.maxRounds ?? 2;
  const maxWaitMs = options.maxWaitMs ?? 25000;
  let lastErr: unknown;

  for (let round = 1; round <= maxRounds; round++) {
    // Prefer models not currently in cooldown; otherwise try the one expiring soonest
    const readyModels = preferredModels.filter((m) => getModelCooldownRemainingMs(m) === 0);
    const ordered =
      readyModels.length > 0
        ? readyModels
        : [...preferredModels].sort(
            (a, b) => getModelCooldownRemainingMs(a) - getModelCooldownRemainingMs(b)
          );

    if (readyModels.length === 0) {
      const waitMs = Math.min(maxWaitMs, getModelCooldownRemainingMs(ordered[0]));
      if (waitMs > 0) {
        await new Promise((r) => setTimeout(r, waitMs + 250));
      }
    }

    for (const model of ordered) {
      try {
        return await withServerRetry(() => runner(model), 2);
      } catch (err) {
        lastErr = err;
        if (!isRateLimitError(err)) {
          throw err;
        }
        markModelCooldown(model, err, round === 1 ? 8000 : 14000);
      }
    }

    if (round < maxRounds) {
      const shortestMs = Math.min(
        ...preferredModels.map((m) => getModelCooldownRemainingMs(m))
      );
      const waitMs = Math.min(maxWaitMs, Math.max(2500, shortestMs + 300));
      await new Promise((r) => setTimeout(r, waitMs));
    }
  }

  throw lastErr;
}

async function withTextModelFallback<T>(
  runner: (model: string) => Promise<T>
): Promise<T> {
  return runWithModelFallback([...TEXT_MODEL_CHAIN], runner, {
    maxRounds: 2,
    maxWaitMs: 20000,
  });
}

async function withServerRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      // Rate limits (429) bubble up immediately to the model-fallback / cooldown scheduler
      if (isRateLimitError(err) || attempt >= maxAttempts || !isRetryableServerError(err)) {
        throw err;
      }
      const delayMs = Math.min(6000, 800 * Math.pow(2, attempt - 1) + Math.floor(Math.random() * 350));
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  throw lastErr;
}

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
    reuseSceneFromOrder: {
      type: "integer",
      description:
        "Optional 0-based index of an earlier scene if this scene takes place in the exact same room/setup and reuses its props/background for a new action.",
    },
    activeCharacters: {
      type: "array",
      items: {
        type: "object",
        properties: {
          characterId: { type: "string" },
          slot: { type: "string", description: "One of: left, center, right." },
          xNormalized: { type: "number", description: "Horizontal stage position 0.12 to 0.88." },
          facing: { type: "string", description: "One of: left, right." },
          pose: { type: "string", description: "One of: idle, wave, point, excited, thinking, sad, walk." },
          emotion: { type: "string", description: "One of: neutral, happy, surprised, angry, sad, focused." },
          viewAngle: { type: "string", description: "Optional: front or three_quarter." },
          heldProp: { type: "string", description: "Optional prop ID/name held in hand." },
          lookAtCharacterId: { type: "string", description: "Optional exact character ID this character should watch or respond to." },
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
            "One of: bakery_interior, city_street, forest_clearing, cozy_room, rainy_alley, rooftop_skyline, meadow_hills, library_hall, office_desk, market_street, bank_vault, classroom_board.",
        },
        timeOfDay: { type: "string", description: "One of: morning, day, sunset, night." },
        skyColor: { type: "string", description: "Hex color code." },
        groundColor: { type: "string", description: "Hex color code." },
        props: { type: "array", items: { type: "string" } },
      },
      required: ["preset", "timeOfDay", "skyColor", "groundColor", "props"],
    },
    customProps: {
      type: "array",
      description:
        "Optional 0-3 custom multi-part 2D vector props needed for this story (each built from simple shapes with optional movable_lid, movable_arm, movable_wheel, fill_level, glow parts).",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          label: { type: "string" },
          placement: {
            type: "string",
            description: "One of: ground_left, ground_center, ground_right, hand_held, table_top.",
          },
          xNormalized: { type: "number" },
          scale: { type: "number" },
          shapes: {
            type: "array",
            items: {
              type: "object",
              properties: {
                kind: { type: "string", description: "rect, circle, ellipse, triangle, or line" },
                x: { type: "number" },
                y: { type: "number" },
                w: { type: "number" },
                h: { type: "number" },
                r: { type: "number" },
                x2: { type: "number" },
                y2: { type: "number" },
                fill: { type: "string" },
                stroke: { type: "string" },
                partRole: {
                  type: "string",
                  description: "base, movable_lid, movable_arm, movable_wheel, fill_level, glow",
                },
                pivotX: { type: "number" },
                pivotY: { type: "number" },
                motionType: {
                  type: "string",
                  description: "none, lid_open, spin, swing, fill_rise, pulse",
                },
              },
              required: ["kind", "x", "y", "fill"],
            },
          },
        },
        required: ["id", "label", "placement", "shapes"],
      },
    },
    camera: {
      type: "object",
      properties: {
        shotType: {
          type: "string",
          description: "One of: wide, medium, closeup, two-shot, over_the_shoulder, insert.",
        },
        panDirection: { type: "string", description: "One of: none, left, right, in, out." },
        zoomStart: { type: "number", description: "Number between 1.0 and 1.35." },
        zoomEnd: { type: "number", description: "Number between 1.0 and 1.35." },
      },
      required: ["shotType", "panDirection", "zoomStart", "zoomEnd"],
    },
    beats: {
      type: "array",
      description:
        "4-7 distinct, non-overlapping word-locked physical choreography beats matching narrationText when scene length allows (actions: walk, run, sit, stand_up, turn, look_at, pick_up, hold_object, open_close, hand_over, point, react, think, surprise, fear, sadness, excitement, interact). Each beat must describe a visible change in body, hands, gaze, position, or prop.",
      items: {
        type: "object",
        properties: {
          startSec: { type: "number" },
          endSec: { type: "number" },
          cuePhrase: { type: "string", description: "Exact short spoken phrase from narrationText triggering this action." },
          actionDescription: { type: "string" },
          actorId: { type: "string" },
          action: { type: "string" },
          targetPropId: { type: "string" },
          heldProp: { type: "string" },
          targetCharacterId: { type: "string" },
          emotion: { type: "string" },
          moveToPosition: { type: "string", description: "Legacy alias for endPosition." },
          startPosition: { type: "string", description: "Optional stage slot: far_left, left, center, right, far_right." },
          endPosition: { type: "string", description: "Optional destination slot: far_left, left, center, right, far_right." },
          startFacing: { type: "string", description: "Optional initial facing: left or right." },
          endFacing: { type: "string", description: "Optional final facing: left or right." },
        },
        required: ["startSec", "endSec", "actorId", "action"],
      },
    },
    explainerVisuals: {
      type: "array",
      description:
        "Optional 0-2 animated visual explainer cards (coin_jar, wallet, price_tag, bar_chart, line_chart, balance_scale, brain, thought_bubble, before_after_split, large_number, checklist).",
      items: {
        type: "object",
        properties: {
          type: { type: "string" },
          title: { type: "string" },
          valueLabel: { type: "string" },
          secondaryLabel: { type: "string" },
          placement: { type: "string", description: "top_right, top_left, center_stage, overlay_card" },
          startSec: { type: "number" },
          endSec: { type: "number" },
        },
        required: ["type", "title", "startSec", "endSec"],
      },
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
          gender: { type: "string", description: "One of: female, male, neutral." },
          ageGroup: { type: "string", description: "One of: child, teen, adult, elder." },
          personality: { type: "string", description: "1 short phrase of personality quirks." },
          voiceName: { type: "string", description: "Female: Kore/Zephyr. Male: Puck/Charon/Fenrir." },
          edgeVoiceId: { type: "string", description: "e.g. en-US-AriaNeural, en-US-GuyNeural." },
          kokoroVoiceId: { type: "string", description: "Female: af_heart/af_bella/af_sarah/bf_emma. Male: am_adam/am_michael/am_fenrir/bm_george." },
          speakingRate: { type: "number", description: "Number between 0.85 and 1.2." },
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
              defaultView: {
                type: "string",
                description: "One of: front, three_quarter.",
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
  const idStr = String(raw.id || `char_${idx + 1}`)
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "_")
    .slice(0, 32);

  const name = String(raw.name || `Character ${idx + 1}`).trim().slice(0, 40);
  const role = String(raw.role || "Main character").trim().slice(0, 80);
  const species = inferSpeciesServer(name, role, rawRig.species);
  const gender = inferGenderServer(name, role, raw.gender);
  const ageGroup = pickOne(raw.ageGroup, VALID_AGE_GROUPS, "adult");

  let voice: (typeof VALID_VOICES)[number];
  if (gender === "female") {
    const candidate = idx === 0 && preferredVoice ? preferredVoice : raw.voiceName;
    voice = pickOne(candidate, FEMALE_GEMINI_VOICES, FEMALE_GEMINI_VOICES[idx % FEMALE_GEMINI_VOICES.length]);
  } else if (gender === "male") {
    const candidate = idx === 0 && preferredVoice ? preferredVoice : raw.voiceName;
    voice = pickOne(candidate, MALE_GEMINI_VOICES, MALE_GEMINI_VOICES[idx % MALE_GEMINI_VOICES.length]);
  } else {
    voice =
      idx === 0 && preferredVoice
        ? pickOne(preferredVoice, VALID_VOICES, "Kore")
        : pickOne(raw.voiceName, VALID_VOICES, VALID_VOICES[idx % VALID_VOICES.length]);
  }

  const defaultKokoro =
    gender === "female"
      ? FEMALE_KOKORO_VOICES[idx % FEMALE_KOKORO_VOICES.length]
      : gender === "male"
      ? MALE_KOKORO_VOICES[idx % MALE_KOKORO_VOICES.length]
      : VOICE_TO_KOKORO[voice] || "af_heart";

  const rawKokoro = String(raw.kokoroVoiceId || "").trim();
  const validKokoro =
    gender === "female" && (FEMALE_KOKORO_VOICES as readonly string[]).includes(rawKokoro)
      ? rawKokoro
      : gender === "male" && (MALE_KOKORO_VOICES as readonly string[]).includes(rawKokoro)
      ? rawKokoro
      : gender === "neutral" && rawKokoro
      ? rawKokoro
      : defaultKokoro;

  const defaultEdge =
    gender === "female"
      ? FEMALE_EDGE_VOICES[idx % FEMALE_EDGE_VOICES.length]
      : MALE_EDGE_VOICES[idx % MALE_EDGE_VOICES.length];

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

  const ageHeightFallback =
    ageGroup === "child" ? 0.84 : ageGroup === "teen" ? 0.94 : 1.0;

  return {
    id: idStr || `char_${idx + 1}`,
    name,
    role,
    gender,
    ageGroup,
    personality: raw.personality ? String(raw.personality).trim().slice(0, 120) : undefined,
    voiceName: voice,
    edgeVoiceId: String(raw.edgeVoiceId || defaultEdge).trim() || defaultEdge,
    kokoroVoiceId: validKokoro,
    speakingRate: Number(clampNum(raw.speakingRate, 0.85, 1.2, ageGroup === "elder" ? 0.93 : 1.0).toFixed(2)),
    pitchOffset: Math.round(clampNum(raw.pitchOffset, -15, 15, ageGroup === "child" ? 6 : 0)),
    rig: {
      species,
      bodyShape: pickOne(rawRig.bodyShape, VALID_BODY_SHAPES, gender === "female" ? "slim" : "regular"),
      heightScale: Number(clampNum(rawRig.heightScale, 0.78, 1.14, ageHeightFallback).toFixed(2)),
      skinColor: safeHex(rawRig.skinColor, defaultSkin),
      hairStyle: pickOne(
        rawRig.hairStyle,
        VALID_HAIR_STYLES,
        gender === "female" ? "ponytail" : "short"
      ),
      hairColor: safeHex(rawRig.hairColor, "#1E293B"),
      outfitStyle: pickOne(rawRig.outfitStyle, VALID_OUTFIT_STYLES, "hoodie"),
      outfitColor: safeHex(rawRig.outfitColor, "#3B82F6"),
      accentColor: safeHex(rawRig.accentColor, "#F59E0B"),
      eyeStyle: pickOne(rawRig.eyeStyle, VALID_EYE_STYLES, "round"),
      accessory: pickOne(rawRig.accessory, VALID_ACCESSORIES, "none"),
      defaultView: pickOne(rawRig.defaultView, VALID_VIEWS, "three_quarter"),
    },
  };
}

function normalizeBeatAction(rawAction: unknown): (typeof VALID_BEAT_ACTIONS)[number] {
  const s = String(rawAction ?? "").trim().toLowerCase();
  const aliases: Record<string, (typeof VALID_BEAT_ACTIONS)[number]> = {
    enter: "walk",
    exit: "walk",
    speak: "react",
    point_at_prop: "point",
    celebrate: "excitement",
    grab: "pick_up",
    give: "hand_over",
    hold: "hold_object",
    open: "open_close",
    close: "open_close",
  };
  if (aliases[s]) return aliases[s];
  return pickOne(s, VALID_BEAT_ACTIONS, "react");
}

function normalizeExplainerType(rawType: unknown): (typeof VALID_EXPLAINER_TYPES)[number] {
  const s = String(rawType ?? "").trim().toLowerCase();
  const aliases: Record<string, (typeof VALID_EXPLAINER_TYPES)[number]> = {
    percentage_badge: "large_number",
    checklist_card: "checklist",
    comparison_scale: "balance_scale",
    brain_graphic: "brain",
    lightbulb_idea: "thought_bubble",
  };
  if (aliases[s]) return aliases[s];
  return pickOne(s, VALID_EXPLAINER_TYPES, "bar_chart");
}

function sanitizeCustomProps(rawList: unknown) {
  if (!Array.isArray(rawList)) return [];
  return rawList.slice(0, 3).map((item, pIdx) => {
    const obj = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
    const rawShapes = Array.isArray(obj.shapes) ? obj.shapes : [];
    const shapes = rawShapes.slice(0, 10).map((sh) => {
      const s = (sh && typeof sh === "object" ? sh : {}) as Record<string, unknown>;
      return {
        kind: pickOne(s.kind, VALID_CUSTOM_SHAPE_KINDS, "rect"),
        x: Math.round(clampNum(s.x, -70, 70, -18)),
        y: Math.round(clampNum(s.y, -110, 25, -24)),
        w: s.w !== undefined ? Math.round(clampNum(s.w, 4, 140, 36)) : undefined,
        h: s.h !== undefined ? Math.round(clampNum(s.h, 4, 120, 24)) : undefined,
        r: s.r !== undefined ? Math.round(clampNum(s.r, 2, 60, 10)) : undefined,
        x2: s.x2 !== undefined ? Math.round(clampNum(s.x2, -70, 70, 20)) : undefined,
        y2: s.y2 !== undefined ? Math.round(clampNum(s.y2, -110, 25, 0)) : undefined,
        fill: safeHex(s.fill, "#F59E0B"),
        stroke: s.stroke ? safeHex(s.stroke, "#0F172A") : "#0F172A",
        radius: s.radius !== undefined ? Math.round(clampNum(s.radius, 0, 24, 4)) : undefined,
        rotationDeg:
          s.rotationDeg !== undefined ? Math.round(clampNum(s.rotationDeg, -180, 180, 0)) : undefined,
        partRole: s.partRole ? pickOne(s.partRole, VALID_CUSTOM_PART_ROLES, "base") : undefined,
        pivotX: s.pivotX !== undefined ? Math.round(clampNum(s.pivotX, -70, 70, 0)) : undefined,
        pivotY: s.pivotY !== undefined ? Math.round(clampNum(s.pivotY, -110, 25, 0)) : undefined,
        motionType: s.motionType ? pickOne(s.motionType, VALID_CUSTOM_MOTION_TYPES, "none") : undefined,
      };
    });
    const label = String(obj.label || `Prop ${pIdx + 1}`).trim().slice(0, 36);
    const id =
      String(obj.id || label)
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, "_")
        .slice(0, 32) || `prop_${pIdx + 1}`;
    return {
      id,
      label,
      placement: pickOne(obj.placement, VALID_CUSTOM_PROP_PLACEMENTS, "ground_center"),
      xNormalized:
        obj.xNormalized !== undefined
          ? Number(clampNum(obj.xNormalized, 0.08, 0.92, 0.5).toFixed(2))
          : undefined,
      scale:
        obj.scale !== undefined ? Number(clampNum(obj.scale, 0.5, 1.8, 1.0).toFixed(2)) : 1.0,
      shapes,
    };
  }).filter((p) => p.shapes.length > 0);
}

function posTokenToCoord(token: unknown): { slot: "left" | "center" | "right"; xNormalized: number } | null {
  const s = String(token ?? "").trim().toLowerCase();
  if (s === "far_left") return { slot: "left", xNormalized: 0.16 };
  if (s === "left") return { slot: "left", xNormalized: 0.27 };
  if (s === "center") return { slot: "center", xNormalized: 0.5 };
  if (s === "right") return { slot: "right", xNormalized: 0.73 };
  if (s === "far_right") return { slot: "right", xNormalized: 0.84 };
  return null;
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
  const spreadNorms = [0.22, 0.78, 0.42, 0.58, 0.13, 0.87];
  const seenCharIds = new Set<string>();
  const activeCharacters = rawActive
    .map((entry, entryIdx) => {
      const a = (entry && typeof entry === "object" ? entry : {}) as Record<string, unknown>;
      const charId = validSet.has(String(a.characterId)) ? String(a.characterId) : fallbackChar;
      const defaultSlot = entryIdx === 0 ? "left" : entryIdx === 1 ? "right" : "center";
      const xNorm =
        typeof a.xNormalized === "number" && Number.isFinite(a.xNormalized)
          ? Number(clampNum(a.xNormalized, 0.1, 0.9, 0.5).toFixed(2))
          : rawActive.length > 3
          ? spreadNorms[entryIdx % spreadNorms.length]
          : undefined;
      return {
        characterId: charId,
        slot: pickOne(a.slot, VALID_SLOTS, defaultSlot),
        xNormalized: xNorm,
        facing: pickOne(a.facing, VALID_FACINGS, entryIdx % 2 === 0 ? "right" : "left"),
        pose: pickOne(a.pose, VALID_POSES, "idle"),
        emotion: pickOne(a.emotion, VALID_EMOTIONS, "neutral"),
        viewAngle: a.viewAngle ? pickOne(a.viewAngle, VALID_VIEWS, "three_quarter") : undefined,
        heldProp: a.heldProp ? String(a.heldProp).trim().slice(0, 36) : undefined,
        lookAtCharacterId: validSet.has(String(a.lookAtCharacterId)) ? String(a.lookAtCharacterId) : undefined,
      };
    })
    .filter((entry) => {
      if (seenCharIds.has(entry.characterId)) return false;
      seenCharIds.add(entry.characterId);
      return true;
    })
    .slice(0, 6);

  if (activeCharacters.length === 0) {
    activeCharacters.push({
      characterId: speakerCharacterId,
      slot: "center",
      xNormalized: undefined,
      facing: "right",
      pose: "wave",
      emotion: "happy",
      viewAngle: "three_quarter",
      heldProp: undefined,
      lookAtCharacterId: undefined,
    });
  }

  const rawBg = (raw.background && typeof raw.background === "object"
    ? raw.background
    : {}) as Record<string, unknown>;
  const rawCam = (raw.camera && typeof raw.camera === "object"
    ? raw.camera
    : {}) as Record<string, unknown>;
  const sceneDur = Number(clampNum(raw.durationSec, 3, 60, defaultDurationSec).toFixed(1));

  const rawBeats = Array.isArray(raw.beats) ? raw.beats : [];
  const beats = rawBeats
    .slice(0, 7)
    .map((b, bIdx) => {
      const obj = (b && typeof b === "object" ? b : {}) as Record<string, unknown>;
      const actorId = validSet.has(String(obj.actorId)) ? String(obj.actorId) : speakerCharacterId;
      const targetCharacterId =
        obj.targetCharacterId && validSet.has(String(obj.targetCharacterId)) && activeCharacters.some((a) => a.characterId === String(obj.targetCharacterId))
          ? String(obj.targetCharacterId)
          : undefined;
      const normalizedAction = normalizeBeatAction(obj.action);
      const action = normalizedAction === "hand_over" && !targetCharacterId ? "hold_object" : normalizedAction;
      const rawStart = obj.startSec ?? obj.atSec ?? bIdx * 1.4;
      const startSec = Number(clampNum(rawStart, 0, Math.max(0.4, sceneDur - 0.5), bIdx * 1.4).toFixed(2));
      const rawEnd =
        obj.endSec !== undefined
          ? obj.endSec
          : startSec + Number(clampNum(obj.durationSec, 0.6, sceneDur, 1.8).toFixed(2));
      const endSec = Number(clampNum(rawEnd, startSec + 0.35, sceneDur, Math.min(sceneDur, startSec + 1.8)).toFixed(2));
      const startTarget = posTokenToCoord(obj.startPosition);
      const moveTarget = posTokenToCoord(obj.endPosition ?? obj.moveToPosition);

      return {
        id: `beat_${idx + 1}_${bIdx + 1}`,
        startSec,
        endSec,
        cuePhrase: obj.cuePhrase ? String(obj.cuePhrase).trim().slice(0, 64) : undefined,
        actionDescription: String(obj.actionDescription || "").trim().slice(0, 90),
        actorId,
        action,
        targetPropId: obj.targetPropId
          ? String(obj.targetPropId).trim().slice(0, 40)
          : obj.targetProp
          ? String(obj.targetProp).trim().slice(0, 40)
          : undefined,
        heldProp: obj.heldProp ? String(obj.heldProp).trim().slice(0, 40) : undefined,
        targetCharacterId,
        emotion: obj.emotion ? pickOne(obj.emotion, VALID_EMOTIONS, "happy") : "happy",
        startPosition: startTarget
          ? { slot: startTarget.slot, xNormalized: startTarget.xNormalized, facing: obj.startFacing ? pickOne(obj.startFacing, VALID_FACINGS, "right") : undefined }
          : undefined,
        endPosition: moveTarget
          ? { slot: moveTarget.slot, xNormalized: moveTarget.xNormalized, facing: obj.endFacing ? pickOne(obj.endFacing, VALID_FACINGS, "right") : undefined }
          : undefined,
      };
    })
    .filter((b) => Boolean(b.actorId));

  const rawExplainers = Array.isArray(raw.explainerVisuals) ? raw.explainerVisuals : [];
  const explainerVisuals = rawExplainers
    .slice(0, 2)
    .map((v, vIdx) => {
      const obj = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
      const startSec = Number(clampNum(obj.startSec, 0, Math.max(0.4, sceneDur - 0.6), 0.35).toFixed(2));
      const endSec =
        obj.endSec !== undefined
          ? Number(clampNum(obj.endSec, startSec + 0.8, sceneDur, sceneDur).toFixed(2))
          : Number(
              clampNum(
                startSec + Number(clampNum(obj.durationSec, 1.0, sceneDur, Math.max(2.2, sceneDur - 0.6))),
                startSec + 0.8,
                sceneDur,
                sceneDur
              ).toFixed(2)
            );
      const xPct = Number(obj.xPct);
      const defaultPlacement =
        Number.isFinite(xPct) && xPct < 38
          ? "top_left"
          : Number.isFinite(xPct) && xPct >= 38 && xPct <= 62
          ? "center_stage"
          : "top_right";

      return {
        id: `exp_${idx + 1}_${vIdx + 1}`,
        type: normalizeExplainerType(obj.type),
        title: String(obj.title || "Key Takeaway").trim().slice(0, 64),
        valueLabel: obj.valueLabel
          ? String(obj.valueLabel).trim().slice(0, 28)
          : obj.metricText
          ? String(obj.metricText).trim().slice(0, 28)
          : undefined,
        secondaryLabel: obj.secondaryLabel
          ? String(obj.secondaryLabel).trim().slice(0, 48)
          : obj.subtitle
          ? String(obj.subtitle).trim().slice(0, 48)
          : undefined,
        placement: pickOne(obj.placement, VALID_EXPLAINER_PLACEMENTS, defaultPlacement),
        startSec,
        endSec,
      };
    });

  const customProps = sanitizeCustomProps(raw.customProps);
  const rawReuse = raw.reuseSceneFromOrder;
  const reuseSceneFromOrder =
    typeof rawReuse === "number" && Number.isInteger(rawReuse) && rawReuse >= 0 && rawReuse < idx
      ? rawReuse
      : undefined;

  return {
    title: String(raw.title || `Scene ${idx + 1}`).trim().slice(0, 80),
    durationSec: sceneDur,
    narrationText: String(raw.narrationText || "").trim(),
    speakerCharacterId,
    voiceStyle: String(raw.voiceStyle || defaultStyle).trim().slice(0, 120),
    reuseSceneFromOrder,
    activeCharacters,
    background: {
      preset: pickOne(rawBg.preset, VALID_BACKGROUNDS, VALID_BACKGROUNDS[idx % VALID_BACKGROUNDS.length]),
      timeOfDay: pickOne(rawBg.timeOfDay, VALID_TIMES, "day"),
      skyColor: safeHex(rawBg.skyColor, "#1E293B"),
      groundColor: safeHex(rawBg.groundColor, "#0F172A"),
      props: Array.isArray(rawBg.props)
        ? rawBg.props.slice(0, 8).map((p) => String(p).trim()).filter(Boolean)
        : [],
    },
    customProps: customProps.length > 0 ? customProps : undefined,
    camera: {
      shotType: pickOne(rawCam.shotType, VALID_SHOT_TYPES, "medium"),
      panDirection: pickOne(rawCam.panDirection, VALID_PAN_DIRS, "none"),
      zoomStart: Number(clampNum(rawCam.zoomStart, 1.0, 1.35, 1.0).toFixed(2)),
      zoomEnd: Number(clampNum(rawCam.zoomEnd, 1.0, 1.35, 1.08).toFixed(2)),
    },
    beats: beats.length > 0 ? beats : undefined,
    explainerVisuals: explainerVisuals.length > 0 ? explainerVisuals : undefined,
    sfxCue: pickOne(raw.sfxCue, VALID_SFX_CUES, "none"),
    transition: pickOne(raw.transition, VALID_TRANSITIONS, idx === 0 ? "iris" : idx % 2 === 0 ? "fade" : "wipe"),
  };
}

function applySceneContinuityServer<
  T extends {
    reuseSceneFromOrder?: number;
    background: { preset: string; timeOfDay: string; skyColor: string; groundColor: string; props: string[] };
    customProps?: ReturnType<typeof sanitizeCustomProps>;
    activeCharacters: Array<{ characterId: string; xNormalized?: number }>;
  }
>(scenes: T[]): T[] {
  const out: T[] = [];
  for (let i = 0; i < scenes.length; i++) {
    const cur = scenes[i];
    const refIdx = cur.reuseSceneFromOrder;
    const src =
      typeof refIdx === "number" && Number.isInteger(refIdx) && refIdx >= 0 && refIdx < i
        ? out[refIdx]
        : undefined;
    if (!src) {
      out.push(cur);
      continue;
    }
    const mergedProps = Array.from(new Set([...src.background.props, ...cur.background.props])).slice(0, 8);
    const customMap = new Map<string, ReturnType<typeof sanitizeCustomProps>[number]>();
    for (const cp of src.customProps || []) customMap.set(cp.id, cp);
    for (const cp of cur.customProps || []) customMap.set(cp.id, cp);
    const srcPos = new Map(src.activeCharacters.map((c) => [c.characterId, c.xNormalized]));
    out.push({
      ...cur,
      background: {
        ...cur.background,
        preset: src.background.preset,
        skyColor: src.background.skyColor,
        groundColor: src.background.groundColor,
        props: mergedProps,
      },
      customProps: customMap.size > 0 ? Array.from(customMap.values()) : undefined,
      activeCharacters: cur.activeCharacters.map((c) => ({
        ...c,
        xNormalized: c.xNormalized ?? srcPos.get(c.characterId),
      })),
    });
  }
  return out;
}

function extractApiError(
  err: unknown,
  opts: { isTts?: boolean } = {}
): { status: number; message: string; retryAfterSec?: number } {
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
    const retryMs = parseRetryDelayMs(err) ?? 10000;
    const retryAfterSec = Math.max(2, Math.min(30, Math.ceil(retryMs / 1000)));
    return {
      status: 429,
      retryAfterSec,
      message: opts.isTts
        ? `Voice service is temporarily busy. Retrying automatically in about ${retryAfterSec}s…`
        : `Gemini API is temporarily busy. Please try again in about ${retryAfterSec}s.`,
    };
  }
  return { status: status >= 400 && status < 600 ? status : 500, message: rawMessage };
}

function ensureApiKey(res: express.Response): boolean {
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: "GEMINI_API_KEY is not configured. Add it as a Cloudflare Worker secret named GEMINI_API_KEY, then retry.",
    });
    return false;
  }
  return true;
}

const app = express();
// Cloudflare's Node HTTP adapter supplies a streaming IncomingMessage. Parse JSON
// directly instead of loading body-parser/raw-body, whose stream polyfill is not
// compatible with the Workers runtime bundle.
app.use((req, res, next) => {
  if (!["POST", "PUT", "PATCH"].includes(req.method)) {
    req.body = {};
    next();
    return;
  }

  const contentType = String(req.headers["content-type"] || "").toLowerCase();
  if (!contentType.includes("application/json")) {
    req.body = {};
    next();
    return;
  }

  let body = "";
  let tooLarge = false;
  req.setEncoding("utf8");
  req.on("data", (chunk: string) => {
    if (tooLarge) return;
    body += chunk;
    if (body.length > 4 * 1024 * 1024) {
      tooLarge = true;
      res.status(413).json({ error: "Request body exceeds the 4 MB limit." });
    }
  });
  req.on("end", () => {
    if (tooLarge) return;
    if (!body.trim()) {
      req.body = {};
      next();
      return;
    }
    try {
      req.body = JSON.parse(body);
      next();
    } catch {
      res.status(400).json({ error: "Request body must contain valid JSON." });
    }
  });
  req.on("error", next);
});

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

    const safeDurationSec = Math.round(clampNum(targetDurationSec, 15, 600, 60));
    const approxScenes =
      typeof sceneCount === "number" && Number.isFinite(sceneCount)
        ? Math.round(clampNum(sceneCount, 3, 40, 6))
        : Math.max(3, Math.min(40, Math.round(safeDurationSec / 12)));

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

    const interaction = await withTextModelFallback((modelName) =>
      ai.interactions.create({
        model: modelName,
        system_instruction:
          "You are a 2D cartoon animation showrunner and storyboard director. Output ONLY valid JSON matching the requested schema. " +
          `Generate EXACTLY ${approxScenes} scenes. ` +
          "AUTO-CASTING RULE: Do NOT limit yourself to one or two stock characters—design EVERY distinct person, child, elder, male, female, creature, animal, or robot needed to bring the entire story to life (2 to 10 characters as required, unless locked cast is explicitly provided). " +
          "Set gender accurately (female, male, neutral) and match voiceName/kokoroVoiceId/edgeVoiceId to that gender (Female: Kore/Zephyr + af_heart/af_bella/af_sarah; Male: Puck/Charon/Fenrir + am_adam/am_michael/am_fenrir/bm_george), plus accurate rig.species (human, rat, mouse, cat, dog, bird, rabbit, fox, bear, robot) and ageGroup (child, teen, adult, elder). " +
          voiceNote +
          styleNote +
          `Target total runtime is ${safeDurationSec} seconds, so aim for roughly ${avgSceneSec} seconds (~${targetWordsPerScene} spoken words) per scene. ` +
          "ACTING QUALITY RULE: Every scene must feel like a directed 2D cutout-cartoon performance, not static portraits. Create 4-7 distinct, non-overlapping beats per scene when narration length allows. Do not plan lip sync or mouth-shape cues; prioritize full-body acting and visual storytelling. Each beat needs an exact cuePhrase copied verbatim from narrationText, an actorId, a supported action, and a concrete actionDescription that explains the physical sequence (anticipation, movement, contact/action, reaction, settle). " +
          "Do not use the same generic point/wave/idle pose repeatedly. Match gestures to meaning: explain with open palms, disagree with a head turn and recoil, think with gaze away and hand to chin, notice with a quick eye/head lead, pick up with reach-bend-grasp-lift, hand over with reach-transfer-release, sit with bend-lower-settle, stand with lean-forward-push-rise, walk/run with a clear destination and opposite arm/leg swing. " +
          "Use targetPropId only when it exactly matches an existing background prop name or a customProps[].id. For pick_up, set targetPropId and do not set heldProp; the renderer attaches the object only after the grasp. For hold_object, use heldProp or targetPropId. For hand_over, include targetCharacterId and the prop identity; stage both people reaching toward one shared transfer point, the receiver closing their hand, the giver releasing, and the receiver settling with the prop. The receiving character must visibly react and reach, not remain idle. " +
          "Give actors explicit startPosition/endPosition and startFacing/endFacing when movement is needed. Stage the listener with a clear response action and lookAtCharacterId. Preserve screen direction, character spacing, foot contact and scene continuity; avoid teleporting, floating feet, frozen listeners, and repeated generic pointing. For walk/run, show a destination, opposite arm/leg swing, planted stance and arrival settle. For pickup, show crouch, reach, grasp, lift and recovery. For sit/stand, show weight shift and leg/hip movement. " +
          "When the story needs a special object (a glowing magic box, safe door, delivery package, bubbling pot, lever machine, bicycle, cart, chalkboard, etc.), define it inside scene.customProps[] with simple shapes and named movable parts (`partRole: movable_lid | movable_arm | movable_wheel | fill_level | glow`) so parts actually open, spin, swing, rise, or glow synced to the beat! " +
          "SCENE CONTINUITY RULE: Whenever two scenes take place in the same room/setting to show a follow-up action or explanation, set `reuseSceneFromOrder` to the 0-based index of the earlier scene so background colors, props, and cast positions remain seamless. " +
          "Never write speaker name prefixes (like 'BOB:') inside narrationText — write clean natural spoken sentences only. " +
          "Add explainerVisuals[] cards whenever illustrating numbers, comparisons, or educational takeaways.",
        input:
          `Create a ${safeDurationSec}-second (EXACTLY ${approxScenes} scenes, ~${avgSceneSec}s / ~${targetWordsPerScene} words per scene) ${String(
            stylePreset
          ).replace("_", " ")} 2D animated video storyboard formatted for ${aspectRatio}.\n` +
          `Story request: "${prompt.trim()}"\n` +
          suggestionsBlock +
          lockNote,
        store: false,
        generation_config: { thinking_level: "low" },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: STORY_SCHEMA,
        },
      })
    );

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      res.status(502).json({ error: "The story generator returned an empty response. Please retry." });
      return;
    }

    const parsed = JSON.parse(jsonText) as Record<string, unknown>;
    const rawChars = Array.isArray(parsed.characters) ? parsed.characters.slice(0, 12) : [];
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
    const rawScenes = Array.isArray(parsed.scenes) ? parsed.scenes.slice(0, 40) : [];
    const safeScenes = applySceneContinuityServer(
      rawScenes.map((sc, idx) =>
        sanitizeScene(
          (sc && typeof sc === "object" ? sc : {}) as Record<string, unknown>,
          idx,
          validCharIds,
          avgSceneSec,
          typeof speakingStyle === "string" && speakingStyle.trim()
            ? speakingStyle.trim()
            : "Warm, engaging animated storyteller"
        )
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
    const {
      projectTitle,
      characters,
      previousScene,
      targetScene,
      nextScene,
      instruction,
      preserveVisualSetup = false,
    } = req.body ?? {};

    if (!targetScene || !instruction || typeof instruction !== "string" || !instruction.trim()) {
      res.status(400).json({ error: "Scene data and a revision instruction are required." });
      return;
    }

    const continuityRule = preserveVisualSetup
      ? "CRITICAL SCENE REUSE RULE: Keep the exact same background (preset, timeOfDay, skyColor, groundColor), keep existing customProps[] and background.props, and keep character positions consistent so this looks like the next moment inside the exact same scene. Only change dialogue, poses, emotions, beats, and any newly requested props/actions."
      : "Preserve visual continuity (background, customProps, character slots) unless the instruction specifically asks to change location or props.";

    const interaction = await withTextModelFallback((modelName) =>
      ai.interactions.create({
        model: modelName,
        system_instruction:
          "You are a 2D animation editor revising ONE SINGLE scene inside an existing episode. " +
          "Keep character IDs, names, voices, and story continuity consistent with the locked cast and neighboring scenes. " +
          continuityRule +
          " Include word-locked beats[] (`cuePhrase` from narrationText + canonical actions like walk, sit, pick_up, open_close, hand_over, point, react, excitement) and return ONLY valid JSON for the updated scene.",
        input:
          `Episode: ${projectTitle || "Untitled Episode"}\n` +
          `Locked Cast:\n${JSON.stringify(characters ?? [])}\n\n` +
          `Previous Scene (for continuity): ${previousScene ? JSON.stringify(previousScene) : "None (first scene)"}\n` +
          `Scene To Revise:\n${JSON.stringify(targetScene)}\n` +
          `Next Scene (for continuity): ${nextScene ? JSON.stringify(nextScene) : "None (last scene)"}\n\n` +
          `User's change instruction: "${instruction.trim()}"`,
        store: false,
        generation_config: { thinking_level: "low" },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: EDIT_SCENE_SCHEMA,
        },
      })
    );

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
      Number(targetScene.order) || 0,
      validCharIds.length > 0 ? validCharIds : ["char_1"],
      Number(targetScene.durationSec) || 8,
      String(targetScene.voiceStyle || "Warm, engaging animated storyteller")
    );

    if (preserveVisualSetup && targetScene.background) {
      safeRevised.background = {
        ...targetScene.background,
        props: Array.from(
          new Set([...(targetScene.background.props || []), ...(safeRevised.background.props || [])])
        ).slice(0, 8),
      };
      if (Array.isArray(targetScene.customProps) && targetScene.customProps.length > 0) {
        const merged = new Map<string, ReturnType<typeof sanitizeCustomProps>[number]>();
        for (const cp of sanitizeCustomProps(targetScene.customProps)) merged.set(cp.id, cp);
        for (const cp of safeRevised.customProps || []) merged.set(cp.id, cp);
        safeRevised.customProps = Array.from(merged.values());
      }
      if (typeof targetScene.reuseSceneFromOrder === "number") {
        safeRevised.reuseSceneFromOrder = targetScene.reuseSceneFromOrder;
      }
    }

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

    const preferredOrder =
      safeModel === "gemini-3.8-flash-tts"
        ? ["gemini-3.8-flash-tts", "gemini-3.8-flash-lite-tts"]
        : [...TTS_MODEL_CHAIN];

    let usedModel = safeModel;
    await acquireTtsSlot();
    let interaction;
    try {
      interaction = await runWithModelFallback(
        preferredOrder,
        (candidateModel) => {
          usedModel = candidateModel;
          return audioAi.interactions.create({
            model: candidateModel,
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
        },
        { maxRounds: 2, maxWaitMs: 25000 }
      );
    } finally {
      releaseTtsSlot();
    }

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
      modelUsed: usedModel,
    });
  } catch (err) {
    const { status, message, retryAfterSec } = extractApiError(err, { isTts: true });
    if (retryAfterSec) {
      res.setHeader("Retry-After", String(retryAfterSec));
    }
    res.status(status).json({ error: message, ...(retryAfterSec ? { retryAfterSec } : {}) });
  }
});

const CHAT_INTENT_SCHEMA = {
  type: "object",
  properties: {
    intent: {
      type: "string",
      description: "One of: create_story, edit_scene, reuse_scene, change_aspect, reply.",
    },
    reply: {
      type: "string",
      description: "Friendly, concise 1-sentence conversational response to the user.",
    },
    targetSceneNumber: {
      type: "integer",
      description: "1-based scene number to edit (or source scene to reuse). Use 0 if unsure.",
    },
    editInstruction: {
      type: "string",
      description: "Clear instruction for revising the target scene or describing the reused follow-up action.",
    },
    aspectRatio: {
      type: "string",
      description: "One of: 16:9, 9:16.",
    },
    durationSec: {
      type: "integer",
      description: "Suggested total duration in seconds between 15 and 600 if creating a story.",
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

    const interaction = await withTextModelFallback((modelName) =>
      ai.interactions.create({
        model: modelName,
        system_instruction:
          "You are a warm, simple animation producer inside a chat app. Decide what the user wants:\n" +
          "- 'create_story': if they ask for a new story/video or describe a brand-new plot.\n" +
          "- 'reuse_scene': if they ask to reuse an existing scene/room/setting for a new follow-up action or continuation without rebuilding the background.\n" +
          "- 'edit_scene': if they ask to change, rewrite, replace, make funnier, shorten, or adjust a specific scene/part/opening/ending of the current video.\n" +
          "- 'change_aspect': if they only ask to switch between vertical/portrait/9:16/shorts and landscape/wide/16:9.\n" +
          "- 'reply': if they greet you or ask a general question.\n" +
          "Keep 'reply' natural, human, short (max 18 words), with zero technical jargon.",
        input:
          `Current video: "${currentProject?.title || "None"}" (${currentProject?.aspectRatio || "16:9"})\n` +
          `Scenes:\n${sceneList}\n\n` +
          `User message: "${message.trim()}"`,
        store: false,
        generation_config: { thinking_level: "low" },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: CHAT_INTENT_SCHEMA,
        },
      })
    );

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
    const {
      seriesName = "Untitled Series",
      premise = "",
      audience = "",
      tone = "",
      storytellingRules = "",
      episodeHistory = [],
      castSummary = "",
      count = 5,
    } = req.body ?? {};
    const safeCount = Math.round(clampNum(count, 3, 10, 5));
    const historyBlock =
      Array.isArray(episodeHistory) && episodeHistory.length > 0
        ? `\nPreviously produced episodes (DO NOT repeat these topics or hooks):\n${episodeHistory
            .slice(-15)
            .map((h: { title?: string; topic?: string; topicSummary?: string }) => `- ${h?.title || ""}: ${h?.topic || h?.topicSummary || ""}`)
            .join("\n")}`
        : "";

    const interaction = await withTextModelFallback((modelName) =>
      ai.interactions.create({
        model: modelName,
        system_instruction:
          "You are a 2D cartoon showrunner pitching bite-sized, engaging episodes ready for Shorts and YouTube. " +
          `Generate EXACTLY ${safeCount} distinct, self-contained episode ideas that feature visual props, clear emotional turns, and fun dialogue. ` +
          "Never repeat previously produced topics from episodeHistory. Return ONLY valid JSON matching the schema.",
        input:
          `Series: ${String(seriesName).trim()}\n` +
          `Premise: ${String(premise).trim() || "Lighthearted animated adventures"}\n` +
          (audience ? `Target audience: ${String(audience).trim()}\n` : "") +
          (tone ? `Tone: ${String(tone).trim()}\n` : "") +
          (storytellingRules ? `Show Bible rules: ${String(storytellingRules).trim()}\n` : "") +
          `Recurring cast: ${String(castSummary).trim() || "Create fun animal or human characters"}\n` +
          historyBlock +
          `\nNumber of episode pitches: ${safeCount}`,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: PITCH_EPISODES_SCHEMA,
        },
      })
    );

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

// Multi-stage Story Workshop endpoints (Outline -> Script + Claims -> Critic -> Shot List)
const STORY_OUTLINE_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string" },
    hook: { type: "string", description: "Attention-grabbing first 5 seconds hook." },
    targetAudience: { type: "string" },
    coreTakeaway: { type: "string" },
    beats: {
      type: "array",
      items: { type: "string" },
    },
    estimatedWordCount: { type: "integer" },
  },
  required: ["title", "hook", "targetAudience", "coreTakeaway", "beats", "estimatedWordCount"],
};

app.post("/api/story-outline", async (req, res) => {
  if (!ensureApiKey(res)) return;
  try {
    const {
      topic = "",
      seriesBible = {},
      targetDurationSec = 180,
      castSummary = "",
    } = req.body ?? {};
    if (!String(topic).trim()) {
      res.status(400).json({ error: "Please enter a topic or episode idea first." });
      return;
    }
    const dur = Math.round(clampNum(targetDurationSec, 30, 600, 180));
    const estWords = Math.round((dur / 60) * 140);

    const interaction = await withTextModelFallback((modelName) =>
      ai.interactions.create({
        model: modelName,
        system_instruction:
          "You are an animation head writer building a structured story outline before drafting dialogue. " +
          "Design a hook that lands under 5 seconds, 4-8 clear narrative beats, and a memorable closing takeaway. Return ONLY valid JSON.",
        input:
          `Topic: ${String(topic).trim()}\n` +
          `Target runtime: ${dur}s (~${estWords} spoken words)\n` +
          `Show Bible: ${JSON.stringify(seriesBible)}\n` +
          `Cast: ${String(castSummary || "Reusable studio cast")}`,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: STORY_OUTLINE_SCHEMA,
        },
      })
    );
    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      res.status(502).json({ error: "Empty outline response." });
      return;
    }
    res.json(JSON.parse(jsonText));
  } catch (err) {
    const { status, message } = extractApiError(err);
    res.status(status).json({ error: message });
  }
});

const STORY_SCRIPT_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string" },
    fullScript: { type: "string" },
    wordCount: { type: "integer" },
    estimatedDurationSec: { type: "number" },
    claims: {
      type: "array",
      items: {
        type: "object",
        properties: {
          statement: { type: "string" },
          riskLevel: { type: "string", description: "low, medium, or high" },
          verified: { type: "boolean" },
          note: { type: "string" },
        },
        required: ["statement", "riskLevel", "verified", "note"],
      },
    },
    disclaimerNeeded: { type: "boolean" },
    suggestedDisclaimer: { type: "string" },
  },
  required: ["title", "fullScript", "wordCount", "estimatedDurationSec", "claims", "disclaimerNeeded"],
};

app.post("/api/story-script", async (req, res) => {
  if (!ensureApiKey(res)) return;
  try {
    const { outline, seriesBible = {}, targetDurationSec = 180, castSummary = "" } = req.body ?? {};
    if (!outline) {
      res.status(400).json({ error: "An outline is required to draft the script." });
      return;
    }
    const dur = Math.round(clampNum(targetDurationSec, 30, 600, 180));
    const targetWords = dur >= 150 && dur <= 210 ? 425 : Math.max(60, Math.round((dur / 60) * 140));

    const interaction = await withTextModelFallback((modelName) =>
      ai.interactions.create({
        model: modelName,
        system_instruction:
          "You are a 2D animation scriptwriter & factual safety reviewer. Write crisp, conversational dialogue/narration with zero filler. " +
          "Do NOT give personalized financial, medical, or legal advice—use general educational framing and set disclaimerNeeded=true if sensitive advice topics appear. " +
          "List any factual/numerical claims in claims[] with an honest note. Return ONLY valid JSON.",
        input:
          `Target spoken word count: ~${targetWords} words (~${dur}s).\n` +
          `Outline: ${JSON.stringify(outline)}\n` +
          `Show Bible: ${JSON.stringify(seriesBible)}\n` +
          `Cast: ${String(castSummary)}`,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: STORY_SCRIPT_SCHEMA,
        },
      })
    );
    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      res.status(502).json({ error: "Empty script draft response." });
      return;
    }
    const parsed = JSON.parse(jsonText) as Record<string, unknown>;
    const words = String(parsed.fullScript || "").trim().split(/\s+/).filter(Boolean).length;
    res.json({
      title: String(parsed.title || "Draft Script"),
      fullScript: String(parsed.fullScript || ""),
      wordCount: words || Number(parsed.wordCount) || targetWords,
      estimatedDurationSec: Number(parsed.estimatedDurationSec) || Math.round((words || targetWords) / 2.35),
      claims: Array.isArray(parsed.claims) ? parsed.claims : [],
      disclaimerNeeded: Boolean(parsed.disclaimerNeeded),
      suggestedDisclaimer: parsed.suggestedDisclaimer ? String(parsed.suggestedDisclaimer) : undefined,
    });
  } catch (err) {
    const { status, message } = extractApiError(err);
    res.status(status).json({ error: message });
  }
});

const STORY_CRITIC_SCHEMA = {
  type: "object",
  properties: {
    overallScore: { type: "number", description: "Score 1 to 10." },
    hookUnder5s: { type: "boolean" },
    clarityScore: { type: "number" },
    pacingScore: { type: "number" },
    claimsSafe: { type: "boolean" },
    strengths: { type: "array", items: { type: "string" } },
    issues: { type: "array", items: { type: "string" } },
    recommendedFixes: { type: "array", items: { type: "string" } },
    approvedForShotList: { type: "boolean" },
  },
  required: [
    "overallScore",
    "hookUnder5s",
    "clarityScore",
    "pacingScore",
    "claimsSafe",
    "strengths",
    "issues",
    "recommendedFixes",
    "approvedForShotList",
  ],
};

app.post("/api/story-critic", async (req, res) => {
  if (!ensureApiKey(res)) return;
  try {
    const { scriptDraft, seriesBible = {} } = req.body ?? {};
    if (!scriptDraft || !scriptDraft.fullScript) {
      res.status(400).json({ error: "Script draft is required for critic review." });
      return;
    }

    const interaction = await withTextModelFallback((modelName) =>
      ai.interactions.create({
        model: modelName,
        system_instruction:
          "You are a harsh but constructive animation story editor reviewing a script before production. " +
          "Evaluate whether the hook lands within 5 seconds, pacing holds attention visually, claims are safe & non-advisory, and dialogue sounds natural. Return ONLY valid JSON.",
        input:
          `Show Bible: ${JSON.stringify(seriesBible)}\nScript Draft:\n${JSON.stringify(scriptDraft)}`,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: STORY_CRITIC_SCHEMA,
        },
      })
    );
    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      res.status(502).json({ error: "Empty critic response." });
      return;
    }
    res.json(JSON.parse(jsonText));
  } catch (err) {
    const { status, message } = extractApiError(err);
    res.status(status).json({ error: message });
  }
});

app.post("/api/story-shotlist", async (req, res) => {
  if (!ensureApiKey(res)) return;
  try {
    const {
      scriptDraft,
      seriesBible = {},
      aspectRatio = "16:9",
      sceneCount = 12,
      existingCharacters = [],
    } = req.body ?? {};
    if (!scriptDraft || !scriptDraft.fullScript) {
      res.status(400).json({ error: "Approved script draft is required." });
      return;
    }

    const safeScenesCount = Math.round(clampNum(sceneCount, 3, 40, 10));
    const safeDur = Math.round(clampNum(scriptDraft.estimatedDurationSec || 180, 15, 600, 180));
    const avgSceneSec = Math.max(4, Math.round(safeDur / safeScenesCount));

    const interaction = await withTextModelFallback((modelName) =>
      ai.interactions.create({
        model: modelName,
        system_instruction:
          "You are a professional 2D cutout-animation storyboard director. Convert the approved script into timed scenes with readable staging, character blocking, motivated camera shots, word-locked physical beats, object continuity and partner reactions. Prioritize actions the audience can understand at a glance; avoid static characters, repeated generic gestures, and lip-sync instructions. " +
          `Generate EXACTLY ${safeScenesCount} scenes covering the full script cleanly. Auto-cast as many characters (up to 10) with accurate gender/ageGroup/species/voices if existingCharacters is empty, or reuse exact existing character IDs if provided. ` +
          "Return ONLY valid JSON matching STORY_SCHEMA.",
        input:
          `Title: ${scriptDraft.title}\nFormat: ${aspectRatio}\nScenes requested: ${safeScenesCount}\nShow Bible: ${JSON.stringify(
            seriesBible
          )}\nLocked Cast: ${JSON.stringify(existingCharacters)}\nFull Approved Script:\n${scriptDraft.fullScript}`,
        store: false,
        generation_config: { thinking_level: "low" },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: STORY_SCHEMA,
        },
      })
    );

    const jsonText = interaction.output_text?.trim();
    if (!jsonText) {
      res.status(502).json({ error: "Empty shot list response." });
      return;
    }
    const parsed = JSON.parse(jsonText) as Record<string, unknown>;
    const rawChars = Array.isArray(parsed.characters) ? parsed.characters.slice(0, 12) : [];
    const safeCharacters =
      Array.isArray(existingCharacters) && existingCharacters.length > 0
        ? existingCharacters
        : rawChars.length > 0
        ? rawChars.map((c, idx) =>
            sanitizeCharacter((c && typeof c === "object" ? c : {}) as Record<string, unknown>, idx)
          )
        : [sanitizeCharacter({ name: "Maya", role: "Host" }, 0)];

    const validCharIds = safeCharacters.map((c: { id: string }) => c.id);
    const rawScenes = Array.isArray(parsed.scenes) ? parsed.scenes.slice(0, 40) : [];
    const safeScenes = applySceneContinuityServer(
      rawScenes.map((sc, idx) =>
        sanitizeScene(
          (sc && typeof sc === "object" ? sc : {}) as Record<string, unknown>,
          idx,
          validCharIds,
          avgSceneSec,
          String(seriesBible?.defaultSpeakingStyle || "Warm, engaging animated storyteller")
        )
      )
    );
    res.json({
      title: String(parsed.title || scriptDraft.title || "New Episode").trim(),
      synopsis: String(parsed.synopsis || scriptDraft.fullScript.slice(0, 160)).trim(),
      characters: safeCharacters,
      scenes: safeScenes,
    });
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
    shortsCuts: {
      type: "array",
      description: "2-3 standalone high-retention 15-45s vertical Shorts slice suggestions from contiguous scene ranges.",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          hook: { type: "string" },
          startSceneIndex: { type: "integer" },
          endSceneIndex: { type: "integer" },
          estimatedDurationSec: { type: "number" },
        },
        required: ["title", "hook", "startSceneIndex", "endSceneIndex", "estimatedDurationSec"],
      },
    },
  },
  required: ["title", "hook", "description", "hashtags", "thumbnailSceneIndex", "thumbnailHeadline", "shortsCuts"],
};

app.post("/api/post-kit", async (req, res) => {
  if (!ensureApiKey(res)) return;
  try {
    const { title = "Untitled", synopsis = "", aspectRatio = "16:9", scenes = [] } = req.body ?? {};
    const sceneLines = Array.isArray(scenes)
      ? scenes
          .slice(0, 40)
          .map(
            (s: { title?: string; narrationText?: string }, i: number) =>
              `[${i}] ${String(s?.title || `Scene ${i + 1}`)}: ${String(s?.narrationText || "").slice(0, 140)}`
          )
          .join("\n")
      : "";

    const interaction = await withTextModelFallback((modelName) =>
      ai.interactions.create({
        model: modelName,
        system_instruction:
          "You are a social video strategist packaging a finished 2D cartoon episode for YouTube, Shorts, TikTok, and Reels. " +
          "Write crisp, curiosity-driven copy with zero fluff, 5 to 8 relevant hashtags, and 2-3 standalone Shorts cut suggestions (shortsCuts[]) picking punchy contiguous scene ranges. Return ONLY valid JSON.",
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
      })
    );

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

    const rawCuts = Array.isArray(parsed.shortsCuts) ? parsed.shortsCuts : [];
    const shortsCuts = rawCuts.slice(0, 3).map((cut, cIdx) => {
      const obj = (cut && typeof cut === "object" ? cut : {}) as Record<string, unknown>;
      const startSceneIndex = Math.round(clampNum(obj.startSceneIndex, 0, maxIdx, 0));
      const endSceneIndex = Math.round(clampNum(obj.endSceneIndex, startSceneIndex, maxIdx, startSceneIndex));
      return {
        title: String(obj.title || `Shorts Clip ${cIdx + 1}`).trim().slice(0, 72),
        hook: String(obj.hook || parsed.hook || "").trim().slice(0, 140),
        startSceneIndex,
        endSceneIndex,
        estimatedDurationSec: Math.round(clampNum(obj.estimatedDurationSec, 8, 59, 25)),
      };
    });

    res.json({
      title: String(parsed.title || title).trim().slice(0, 90),
      hook: String(parsed.hook || "").trim().slice(0, 180),
      description: String(parsed.description || synopsis).trim().slice(0, 600),
      hashtags,
      thumbnailSceneIndex: Math.round(clampNum(parsed.thumbnailSceneIndex, 0, maxIdx, 0)),
      thumbnailHeadline: String(parsed.thumbnailHeadline || title).trim().slice(0, 32).toUpperCase(),
      shortsCuts: shortsCuts.length > 0 ? shortsCuts : undefined,
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    const { status, message } = extractApiError(err);
    res.status(status).json({ error: message });
  }
});

export { app };
