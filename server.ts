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

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

const TEXT_MODELS = ["gemini-helium", "gemini-3.5-flash-lite"] as const;
const TTS_MODELS = ["gemini-3.8-flash-lite-tts", "gemini-3.8-flash-tts"] as const;

const VALID_VOICES = ["Kore", "Puck", "Charon", "Fenrir", "Zephyr"] as const;
const VALID_EDGE_VOICES = [
  "en-US-AriaNeural",
  "en-US-JennyNeural",
  "en-US-GuyNeural",
  "en-US-DavisNeural",
  "en-GB-SoniaNeural",
  "en-GB-RyanNeural",
] as const;
const VALID_SPECIES = ["human", "fox", "cat", "dog", "sheep", "wolf", "rabbit", "bear", "bird", "robot"] as const;
const VALID_BODY_SHAPES = ["slim", "regular", "broad", "compact"] as const;
const VALID_HAIR_STYLES = [
  "short",
  "spiky",
  "bob",
  "ponytail",
  "curly",
  "elder_curly",
  "buns",
  "crown",
  "turban",
  "headwrap",
  "cap",
  "robot_dome",
  "fox_ears",
] as const;
const VALID_OUTFITS = [
  "hoodie",
  "jacket",
  "apron",
  "tunic",
  "suit",
  "jumpsuit",
  "royal_robe",
  "robe",
  "spotted_dress",
  "guard",
] as const;
const VALID_EYES = ["round", "sharp", "sleepy", "glasses", "visor"] as const;
const VALID_ACCESSORIES = [
  "none",
  "scarf",
  "glasses",
  "yellow_glasses",
  "headphones",
  "bow",
  "badge",
  "beads",
  "bell_collar",
  "spear",
  "antenna",
] as const;
const VALID_VIEW_ANGLES = ["front", "three_quarter", "back"] as const;
const VALID_POSES = ["idle", "wave", "point", "excited", "thinking", "sad", "walk", "present", "shrug"] as const;
const VALID_EMOTIONS = ["neutral", "happy", "surprised", "angry", "sad", "focused"] as const;
const VALID_VERBS = [
  "walk",
  "run",
  "crouch",
  "jump",
  "sit",
  "stand_up",
  "turn",
  "look_at",
  "pick_up",
  "hold_object",
  "open_close",
  "hand_over",
  "point",
  "present_chart",
  "react",
  "think",
  "surprise",
  "celebrate",
  "shrug",
  "fear",
  "sadness",
] as const;
const VALID_BACKGROUNDS = [
  "throne_room",
  "sofa_night",
  "sunny_counter",
  "barn_night",
  "moonlit_hill",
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
const VALID_SHOTS = ["wide", "medium", "closeup", "extreme_closeup", "two-shot", "over_the_shoulder", "insert"] as const;
const VALID_PANS = ["none", "left", "right", "in", "out"] as const;
const VALID_OVERLAYS = [
  "none",
  "prison_bars",
  "chat_bubbles",
  "thought_bubble",
  "label_pill",
  "coin_jar",
  "tether_metaphor",
  "heart_badge",
  "moon_silhouette",
] as const;
const VALID_THOUGHT_ICONS = ["teeth", "coins", "heart", "bulb", "key", "crown", "star", "clock"] as const;
const VALID_SFX = ["none", "whoosh", "boing", "sparkle", "pop", "footstep", "latch", "thud", "ding", "rain", "birds"] as const;
const VALID_TRANSITIONS = ["fade", "wipe", "iris"] as const;
const VALID_EXPLAINERS = [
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

function pick<T extends string>(val: unknown, allowed: readonly T[], fallback: T): T {
  const s = String(val ?? "").trim().toLowerCase();
  return allowed.find((a) => a.toLowerCase() === s) ?? fallback;
}

function clamp(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function safeHex(val: unknown, fallback: string): string {
  const s = String(val ?? "").trim();
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s : fallback;
}

function ensureKey(res: express.Response): boolean {
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: "GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.",
    });
    return false;
  }
  return true;
}

function parseApiError(err: unknown): { status: number; message: string } {
  const e = err as { status?: number; code?: number; message?: string };
  const raw = e?.message || "Unexpected AI service error.";
  const status = typeof e?.status === "number" ? e.status : typeof e?.code === "number" ? e.code : 500;
  if (status === 403 || /PERMISSION_DENIED|API_KEY_INVALID/i.test(raw)) {
    return { status: 403, message: "Please verify your GEMINI_API_KEY in Settings > Secrets." };
  }
  if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(raw)) {
    return { status: 429, message: "AI service is temporarily busy. Please try again in a few seconds." };
  }
  return { status: status >= 400 && status < 600 ? status : 500, message: raw };
}

async function runTextInteraction<T>(fn: (model: string) => Promise<T>): Promise<T> {
  let lastErr: unknown;
  for (const model of TEXT_MODELS) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        return await fn(model);
      } catch (err) {
        lastErr = err;
        const msg = String((err as { message?: string })?.message || "");
        if (/429|RESOURCE_EXHAUSTED/i.test(msg)) break;
        if (attempt < 2) await new Promise((r) => setTimeout(r, 900));
      }
    }
  }
  throw lastErr;
}

// ============================================================================
// SCHEMAS
// ============================================================================

const ENHANCE_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string" },
    logline: { type: "string" },
    hook: { type: "string" },
    visualNotes: { type: "string" },
    characterConcepts: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          role: { type: "string" },
          personality: { type: "string" },
          species: { type: "string" },
          gender: { type: "string" },
        },
        required: ["name", "role", "personality", "species", "gender"],
      },
    },
    beats: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          purpose: { type: "string", description: "hook, setup, turning_point, explanation, or payoff" },
          narrationText: { type: "string" },
          suggestedAction: { type: "string", description: "Concrete physical acting, not just talking or waving." },
          suggestedProps: { type: "array", items: { type: "string" } },
          estimatedSec: { type: "number" },
        },
        required: ["title", "purpose", "narrationText", "suggestedAction", "suggestedProps", "estimatedSec"],
      },
    },
  },
  required: ["title", "logline", "hook", "visualNotes", "characterConcepts", "beats"],
};

const SCENE_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string" },
    durationSec: { type: "number" },
    narrationText: { type: "string" },
    speakerCharacterId: { type: "string" },
    voiceStyle: { type: "string" },
    sfxCue: { type: "string" },
    transition: { type: "string" },
    activeCharacters: {
      type: "array",
      items: {
        type: "object",
        properties: {
          characterId: { type: "string" },
          slot: { type: "string" },
          xNormalized: { type: "number" },
          facing: { type: "string" },
          pose: { type: "string" },
          emotion: { type: "string" },
          viewAngle: { type: "string" },
          heldProp: { type: "string" },
        },
        required: ["characterId", "slot", "facing", "pose", "emotion"],
      },
    },
    beats: {
      type: "array",
      items: {
        type: "object",
        properties: {
          startSec: { type: "number" },
          endSec: { type: "number" },
          cuePhrase: { type: "string", description: "Exact 2-4 words copied from narrationText that trigger this physical action." },
          actionDescription: { type: "string" },
          actorId: { type: "string" },
          action: { type: "string" },
          emotion: { type: "string" },
          targetPropId: { type: "string" },
          heldProp: { type: "string" },
          endXNormalized: { type: "number" },
          shotType: { type: "string" },
        },
        required: ["startSec", "endSec", "cuePhrase", "actionDescription", "actorId", "action", "emotion"],
      },
    },
    background: {
      type: "object",
      properties: {
        preset: { type: "string" },
        timeOfDay: { type: "string" },
        skyColor: { type: "string" },
        groundColor: { type: "string" },
        props: { type: "array", items: { type: "string" } },
      },
      required: ["preset", "timeOfDay", "skyColor", "groundColor", "props"],
    },
    camera: {
      type: "object",
      properties: {
        shotType: { type: "string" },
        panDirection: { type: "string" },
        zoomStart: { type: "number" },
        zoomEnd: { type: "number" },
      },
      required: ["shotType", "panDirection", "zoomStart", "zoomEnd"],
    },
    visualOverlay: {
      type: "object",
      properties: {
        type: { type: "string", description: "none, prison_bars, chat_bubbles, thought_bubble, label_pill, coin_jar, tether_metaphor, heart_badge, or moon_silhouette" },
        label: { type: "string", description: "Short 1-3 word uppercase pill label when relevant (e.g. SAVE, HOW IT FEELS, THE TRAP)" },
        messages: { type: "array", items: { type: "string" }, description: "1-2 short text bubbles for chat_bubbles overlay" },
        icon: { type: "string", description: "teeth, coins, heart, bulb, key, crown, star, or clock for thought_bubble" },
      },
      required: ["type"],
    },
    explainerVisuals: {
      type: "array",
      items: {
        type: "object",
        properties: {
          type: { type: "string" },
          title: { type: "string" },
          valueLabel: { type: "string" },
          secondaryLabel: { type: "string" },
          placement: { type: "string" },
          startSec: { type: "number" },
          endSec: { type: "number" },
        },
        required: ["type", "title", "startSec", "endSec"],
      },
    },
    customProps: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          label: { type: "string" },
          placement: { type: "string" },
          xNormalized: { type: "number" },
          scale: { type: "number" },
          shapes: {
            type: "array",
            items: {
              type: "object",
              properties: {
                kind: { type: "string" },
                x: { type: "number" },
                y: { type: "number" },
                w: { type: "number" },
                h: { type: "number" },
                r: { type: "number" },
                fill: { type: "string" },
                partRole: { type: "string" },
                motionType: { type: "string" },
              },
              required: ["kind", "x", "y", "fill"],
            },
          },
        },
        required: ["id", "label", "placement", "shapes"],
      },
    },
  },
  required: ["title", "durationSec", "narrationText", "speakerCharacterId", "activeCharacters", "beats", "background", "camera"],
};

const DIRECT_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string" },
    characters: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          name: { type: "string" },
          role: { type: "string" },
          gender: { type: "string" },
          ageGroup: { type: "string" },
          personality: { type: "string" },
          voiceName: { type: "string" },
          edgeVoiceId: { type: "string" },
          rig: {
            type: "object",
            properties: {
              species: { type: "string" },
              bodyShape: { type: "string" },
              heightScale: { type: "number" },
              skinColor: { type: "string" },
              hairStyle: { type: "string" },
              hairColor: { type: "string" },
              outfitStyle: { type: "string" },
              outfitColor: { type: "string" },
              accentColor: { type: "string" },
              eyeStyle: { type: "string" },
              accessory: { type: "string" },
              defaultView: { type: "string" },
            },
            required: ["species", "bodyShape", "heightScale", "skinColor", "hairStyle", "hairColor", "outfitStyle", "outfitColor", "accentColor", "eyeStyle", "accessory"],
          },
        },
        required: ["id", "name", "role", "gender", "personality", "voiceName", "edgeVoiceId", "rig"],
      },
    },
    scenes: {
      type: "array",
      items: SCENE_SCHEMA,
    },
  },
  required: ["title", "characters", "scenes"],
};

function sanitizeCharacter(raw: Record<string, unknown>, idx: number) {
  const rig = (raw.rig && typeof raw.rig === "object" ? raw.rig : {}) as Record<string, unknown>;
  const gender = pick(raw.gender, ["female", "male", "neutral"] as const, idx % 2 === 0 ? "female" : "male");
  const defaultVoice = gender === "female" ? "Kore" : "Puck";
  const defaultEdge = gender === "female" ? "en-US-AriaNeural" : "en-US-GuyNeural";
  return {
    id: String(raw.id || `char_${idx + 1}`).toLowerCase().replace(/[^a-z0-9_]/g, "_").slice(0, 28) || `char_${idx + 1}`,
    name: String(raw.name || `Character ${idx + 1}`).trim().slice(0, 32),
    role: String(raw.role || "Explainer character").trim().slice(0, 72),
    gender,
    ageGroup: pick(raw.ageGroup, ["child", "teen", "adult", "elder"] as const, "adult"),
    personality: String(raw.personality || "Expressive and engaging.").trim().slice(0, 120),
    voiceName: pick(raw.voiceName, VALID_VOICES, defaultVoice),
    edgeVoiceId: pick(raw.edgeVoiceId, VALID_EDGE_VOICES, defaultEdge),
    speakingRate: 1.0,
    pitchOffset: 0,
    rig: {
      species: pick(rig.species, VALID_SPECIES, "human"),
      bodyShape: pick(rig.bodyShape, VALID_BODY_SHAPES, "regular"),
      heightScale: Number(clamp(rig.heightScale, 0.82, 1.1, 1.0).toFixed(2)),
      skinColor: safeHex(rig.skinColor, "#E8B896"),
      hairStyle: pick(rig.hairStyle, VALID_HAIR_STYLES, "short"),
      hairColor: safeHex(rig.hairColor, "#1E293B"),
      outfitStyle: pick(rig.outfitStyle, VALID_OUTFITS, "jacket"),
      outfitColor: safeHex(rig.outfitColor, "#0F766E"),
      accentColor: safeHex(rig.accentColor, "#F59E0B"),
      eyeStyle: pick(rig.eyeStyle, VALID_EYES, "round"),
      accessory: pick(rig.accessory, VALID_ACCESSORIES, "none"),
      defaultView: pick(rig.defaultView, ["front", "three_quarter"] as const, "three_quarter"),
    },
  };
}

function sanitizeScene(
  raw: Record<string, unknown>,
  idx: number,
  validIds: string[],
  defaultStyle: string
) {
  const fallbackId = validIds[0] || "char_1";
  const idSet = new Set(validIds);
  const text = String(raw.narrationText || "").trim();
  const estDur = Math.max(3.2, Number((text.split(/\s+/).filter(Boolean).length / 2.45 + 0.6).toFixed(2)));
  const durationSec = Number(clamp(raw.durationSec, 3, 45, estDur).toFixed(2));

  const activeCharacters = (Array.isArray(raw.activeCharacters) ? raw.activeCharacters : [])
    .slice(0, 4)
    .map((item, i) => {
      const a = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
      return {
        characterId: idSet.has(String(a.characterId)) ? String(a.characterId) : fallbackId,
        slot: pick(a.slot, ["left", "center", "right"] as const, i === 0 ? "left" : "right"),
        xNormalized:
          typeof a.xNormalized === "number"
            ? Number(clamp(a.xNormalized, 0.14, 0.86, i === 0 ? 0.3 : 0.72).toFixed(2))
            : i === 0
            ? 0.3
            : 0.72,
        facing: pick(a.facing, ["left", "right"] as const, i % 2 === 0 ? "right" : "left"),
        pose: pick(a.pose, VALID_POSES, "present"),
        emotion: pick(a.emotion, VALID_EMOTIONS, "happy"),
        viewAngle: pick(a.viewAngle, VALID_VIEW_ANGLES, "three_quarter"),
        heldProp: a.heldProp ? String(a.heldProp).trim().slice(0, 32) : undefined,
      };
    });

  if (activeCharacters.length === 0) {
    activeCharacters.push({
      characterId: fallbackId,
      slot: "center",
      xNormalized: 0.45,
      facing: "right",
      pose: "present",
      emotion: "happy",
      viewAngle: "three_quarter",
      heldProp: undefined,
    });
  }

  const beats = (Array.isArray(raw.beats) ? raw.beats : []).slice(0, 4).map((b, bIdx) => {
    const obj = (b && typeof b === "object" ? b : {}) as Record<string, unknown>;
    const startSec = Number(clamp(obj.startSec, 0, Math.max(0.5, durationSec - 0.5), bIdx * 1.8).toFixed(2));
    const endSec = Number(clamp(obj.endSec, startSec + 0.5, durationSec, Math.min(durationSec, startSec + 2.0)).toFixed(2));
    return {
      id: `beat_${idx + 1}_${bIdx + 1}`,
      startSec,
      endSec,
      cuePhrase: obj.cuePhrase ? String(obj.cuePhrase).trim().slice(0, 64) : undefined,
      actionDescription: String(obj.actionDescription || "Acts out the spoken beat.").trim().slice(0, 120),
      actorId: idSet.has(String(obj.actorId)) ? String(obj.actorId) : activeCharacters[0].characterId,
      action: pick(obj.action, VALID_VERBS, "present_chart"),
      emotion: pick(obj.emotion, VALID_EMOTIONS, "happy"),
      targetPropId: obj.targetPropId ? String(obj.targetPropId).trim().slice(0, 36) : undefined,
      heldProp: obj.heldProp ? String(obj.heldProp).trim().slice(0, 36) : undefined,
      endPosition:
        typeof obj.endXNormalized === "number"
          ? { xNormalized: Number(clamp(obj.endXNormalized, 0.14, 0.86, 0.5).toFixed(2)) }
          : undefined,
      shotType: obj.shotType ? pick(obj.shotType, VALID_SHOTS, "medium") : undefined,
    };
  });

  const bg = (raw.background && typeof raw.background === "object" ? raw.background : {}) as Record<string, unknown>;
  const cam = (raw.camera && typeof raw.camera === "object" ? raw.camera : {}) as Record<string, unknown>;

  const explainerVisuals = (Array.isArray(raw.explainerVisuals) ? raw.explainerVisuals : [])
    .slice(0, 2)
    .map((v, vIdx) => {
      const obj = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
      const startSec = Number(clamp(obj.startSec, 0, Math.max(0.4, durationSec - 0.5), 0.3).toFixed(2));
      const endSec = Number(clamp(obj.endSec, startSec + 0.6, durationSec, durationSec).toFixed(2));
      return {
        id: `exp_${idx + 1}_${vIdx + 1}`,
        type: pick(obj.type, VALID_EXPLAINERS, "bar_chart"),
        title: String(obj.title || "Key Point").trim().slice(0, 48),
        valueLabel: obj.valueLabel ? String(obj.valueLabel).trim().slice(0, 24) : undefined,
        secondaryLabel: obj.secondaryLabel ? String(obj.secondaryLabel).trim().slice(0, 44) : undefined,
        placement: pick(obj.placement, ["top_right", "top_left", "center_stage", "overlay_card"] as const, "top_right"),
        startSec,
        endSec,
      };
    });

  const customProps = (Array.isArray(raw.customProps) ? raw.customProps : [])
    .slice(0, 2)
    .map((p, pIdx) => {
      const obj = (p && typeof p === "object" ? p : {}) as Record<string, unknown>;
      const shapes = (Array.isArray(obj.shapes) ? obj.shapes : []).slice(0, 8).map((sh) => {
        const s = (sh && typeof sh === "object" ? sh : {}) as Record<string, unknown>;
        return {
          kind: pick(s.kind, ["rect", "circle", "ellipse", "triangle", "line"] as const, "rect"),
          x: Math.round(clamp(s.x, -60, 60, -16)),
          y: Math.round(clamp(s.y, -90, 20, -24)),
          w: s.w !== undefined ? Math.round(clamp(s.w, 6, 120, 32)) : undefined,
          h: s.h !== undefined ? Math.round(clamp(s.h, 6, 100, 24)) : undefined,
          r: s.r !== undefined ? Math.round(clamp(s.r, 3, 50, 12)) : undefined,
          fill: safeHex(s.fill, "#F59E0B"),
          stroke: "#0F172A",
          partRole: s.partRole
            ? pick(s.partRole, ["base", "movable_lid", "movable_arm", "movable_wheel", "fill_level", "glow"] as const, "base")
            : "base",
          motionType: s.motionType
            ? pick(s.motionType, ["none", "lid_open", "spin", "swing", "fill_rise", "pulse"] as const, "none")
            : "none",
        };
      });
      const label = String(obj.label || `Prop ${pIdx + 1}`).trim().slice(0, 32);
      return {
        id: String(obj.id || label).toLowerCase().replace(/[^a-z0-9_]/g, "_").slice(0, 28) || `prop_${pIdx + 1}`,
        label,
        placement: pick(obj.placement, ["ground_left", "ground_center", "ground_right", "hand_held", "table_top"] as const, "ground_center"),
        xNormalized: typeof obj.xNormalized === "number" ? Number(clamp(obj.xNormalized, 0.12, 0.88, 0.5).toFixed(2)) : undefined,
        scale: 1.0,
        shapes,
      };
    })
    .filter((p) => p.shapes.length > 0);

  return {
    id: `scene_${idx + 1}_${Date.now().toString(36)}`,
    order: idx,
    title: String(raw.title || `Scene ${idx + 1}`).trim().slice(0, 64),
    durationSec,
    narrationText: text,
    speakerCharacterId: idSet.has(String(raw.speakerCharacterId)) ? String(raw.speakerCharacterId) : fallbackId,
    voiceStyle: String(raw.voiceStyle || defaultStyle).trim().slice(0, 100),
    sfxCue: pick(raw.sfxCue, VALID_SFX, idx === 0 ? "ding" : "pop"),
    transition: pick(raw.transition, VALID_TRANSITIONS, idx === 0 ? "iris" : idx % 2 === 0 ? "fade" : "wipe"),
    activeCharacters,
    beats,
    explainerVisuals,
    customProps,
    visualOverlay:
      raw.visualOverlay && typeof raw.visualOverlay === "object"
        ? {
            type: pick((raw.visualOverlay as Record<string, unknown>).type, VALID_OVERLAYS, "none"),
            label: (raw.visualOverlay as Record<string, unknown>).label
              ? String((raw.visualOverlay as Record<string, unknown>).label).trim().slice(0, 28)
              : undefined,
            messages: Array.isArray((raw.visualOverlay as Record<string, unknown>).messages)
              ? ((raw.visualOverlay as Record<string, unknown>).messages as unknown[])
                  .slice(0, 2)
                  .map((m) => String(m).trim().slice(0, 28))
                  .filter(Boolean)
              : undefined,
            icon: (raw.visualOverlay as Record<string, unknown>).icon
              ? pick((raw.visualOverlay as Record<string, unknown>).icon, VALID_THOUGHT_ICONS, "bulb")
              : undefined,
          }
        : undefined,
    background: {
      preset: pick(bg.preset, VALID_BACKGROUNDS, VALID_BACKGROUNDS[idx % VALID_BACKGROUNDS.length]),
      timeOfDay: pick(bg.timeOfDay, VALID_TIMES, "day"),
      skyColor: safeHex(bg.skyColor, "#1E293B"),
      groundColor: safeHex(bg.groundColor, "#0F172A"),
      props: Array.isArray(bg.props) ? bg.props.slice(0, 6).map((p) => String(p).trim()).filter(Boolean) : [],
    },
    camera: {
      shotType: pick(cam.shotType, VALID_SHOTS, "medium"),
      panDirection: pick(cam.panDirection, VALID_PANS, "in"),
      zoomStart: Number(clamp(cam.zoomStart, 1.0, 1.65, 1.0).toFixed(2)),
      zoomEnd: Number(clamp(cam.zoomEnd, 1.0, 1.72, 1.06).toFixed(2)),
    },
    audio: {
      mimeType: "audio/wav",
      durationSec,
      byteSize: 0,
      source: "preview",
      wordTimestamps: [],
    },
    contentHash: "",
  };
}

const app = express();
app.use(express.json({ limit: "4mb" }));

// Step 2: Dedicated Story Enhancer
app.post("/api/enhance", async (req, res) => {
  if (!ensureKey(res)) return;
  try {
    const {
      prompt,
      targetDurationSec = 60,
      tone = "Curious, clear, engaging explainer",
      polishNote = "",
      existingScript = null,
    } = req.body ?? {};

    if (!prompt || typeof prompt !== "string" || prompt.trim().length < 5) {
      res.status(400).json({ error: "Please enter a story idea (at least 5 characters)." });
      return;
    }

    const safeDur = Math.round(clamp(targetDurationSec, 20, 240, 60));
    const beatCount = Math.max(3, Math.min(12, Math.round(safeDur / 10)));
    const avgWords = Math.max(12, Math.round((safeDur / beatCount) * 2.4));

    const polishBlock =
      existingScript && polishNote
        ? `\nExisting script to revise:\n${JSON.stringify(existingScript)}\n\nRevision note from creator: ${polishNote}\n`
        : "";

    const interaction = await runTextInteraction((model) =>
      ai.interactions.create({
        model,
        system_instruction:
          "You are a senior 2D explainer scriptwriter and story editor. " +
          "Your ONLY job is to elevate the user's raw story into a crisp, memorable, voiceover-ready script broken into concrete visual beats. " +
          `Aim for ${beatCount} beats (~${avgWords} spoken words per beat, total ~${safeDur}s). ` +
          "Every beat MUST describe a concrete physical acting moment (e.g. crouch and pick up a heavy box, point directly at a climbing chart, step back in shock) — NEVER generic 'waves hands' or 'talks'. " +
          "Suggest specific, vivid story props and visual metaphors for every beat. " +
          "Propose a lean, unique cast (1 to 4 distinct characters max). Output ONLY valid JSON matching the schema.",
        input: `Raw story idea:\n${prompt.trim()}\n\nDesired tone: ${tone}\nTarget duration: ${safeDur} seconds.${polishBlock}`,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: ENHANCE_SCHEMA,
        },
      })
    );

    const parsed = JSON.parse(interaction.output_text?.trim() || "{}");
    const beats = (Array.isArray(parsed.beats) ? parsed.beats : []).map((b: Record<string, unknown>, idx: number) => ({
      id: `sb_${idx + 1}_${Date.now().toString(36)}`,
      order: idx,
      title: String(b.title || `Beat ${idx + 1}`).trim().slice(0, 64),
      purpose: pick(b.purpose, ["hook", "setup", "turning_point", "explanation", "payoff"] as const, idx === 0 ? "hook" : "explanation"),
      narrationText: String(b.narrationText || "").trim(),
      suggestedAction: String(b.suggestedAction || "").trim(),
      suggestedProps: Array.isArray(b.suggestedProps) ? b.suggestedProps.map(String).filter(Boolean).slice(0, 5) : [],
      estimatedSec: Math.round(clamp(b.estimatedSec, 4, 30, Math.round(safeDur / beatCount))),
    }));

    const script = {
      title: String(parsed.title || "Enhanced Story").trim().slice(0, 80),
      logline: String(parsed.logline || "").trim().slice(0, 220),
      hook: String(parsed.hook || beats[0]?.narrationText || "").trim(),
      tone,
      visualNotes: String(parsed.visualNotes || "").trim().slice(0, 320),
      characterConcepts: (Array.isArray(parsed.characterConcepts) ? parsed.characterConcepts : []).slice(0, 4).map((c: Record<string, unknown>, idx: number) => ({
        name: String(c.name || `Character ${idx + 1}`).trim(),
        role: String(c.role || "Story character").trim(),
        personality: String(c.personality || "Expressive").trim(),
        species: pick(c.species, VALID_SPECIES, "human"),
        gender: pick(c.gender, ["female", "male", "neutral"] as const, idx % 2 === 0 ? "female" : "male"),
      })),
      beats,
      updatedAt: new Date().toISOString(),
    };

    res.json({ script });
  } catch (err) {
    const { status, message } = parseApiError(err);
    res.status(status).json({ error: message });
  }
});

// Step 3: Dedicated Visual Director & Prop Choreographer
app.post("/api/direct", async (req, res) => {
  if (!ensureKey(res)) return;
  try {
    const {
      script,
      availableCharacters,
      existingCharacters,
      tone = "Curious, clear, engaging explainer",
    } = req.body ?? {};
    const seedCast = Array.isArray(availableCharacters)
      ? availableCharacters
      : Array.isArray(existingCharacters)
      ? existingCharacters
      : [];
    if (!script || !Array.isArray(script.beats) || script.beats.length === 0) {
      res.status(400).json({ error: "Approved script beats are required before directing." });
      return;
    }

    const interaction = await runTextInteraction((model) =>
      ai.interactions.create({
        model,
        system_instruction:
          "You are an elite viral 2D storybook Short director (like @PhindOut) directing expressive chibi-outlined characters and animal fables with literal visual storytelling. " +
          "GOLDEN RULE: Visually illustrate 60-70%+ of what EVERY spoken line says! Turn EVERY script beat into one punchy directed shot (exact 1:1 count and narration text preserved). " +
          "Use bold, unmistakable `visualOverlay` choices matching the literal spoken words: " +
          "• `thought_bubble` (with icon: teeth, coins, heart, bulb, key, crown, star, clock) when someone imagines/dreams/remembers something; " +
          "• `chat_bubbles` (with 1-2 short text messages) when someone gets a text or phone message; " +
          "• `coin_jar` (with label like SAVE) when money/savings/gold is mentioned; " +
          "• `tether_metaphor` (with label like HOW IT FEELS or HOLDING BACK) for control/trap/habit metaphors; " +
          "• `prison_bars` for punishment, jail, or feeling trapped (pair with emotion: sad for glistening tears!); " +
          "• `heart_badge` for kindness, comfort, or healing; " +
          "• `moon_silhouette` for darkness, wolves, danger, or night mystery; " +
          "• `label_pill` (1-3 uppercase words) for key takeaways. " +
          "Choose rich matching backgrounds: `throne_room` (kings, palaces, power, fables), `sofa_night` (phone texting/cozy night), `sunny_counter` (saving money/everyday tips), `barn_night` (animals/farms), `moonlit_hill` (night danger/wolves), plus city/forest/office sets. " +
          "Use expressive species (`human`, `sheep`, `dog`, `wolf`, `fox`, `cat`, `rabbit`, `bear`, `robot`) and charming outfits/hair (`crown`, `turban`, `headwrap`, `elder_curly`, `buns`, `royal_robe`, `robe`, `spotted_dress`, `beads`, `yellow_glasses`, `bell_collar`). " +
          "Mix dramatic camera framing (`wide`, `medium`, `closeup`, `extreme_closeup`, `over_the_shoulder` with viewAngle `back` on foreground character!). " +
          "Output ONLY valid JSON matching the schema.",
        input: `Approved script:\n${JSON.stringify(script)}\n\nReusable studio characters:\n${JSON.stringify(
          seedCast.slice(0, 6)
        )}\n\nTone: ${tone}`,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: DIRECT_SCHEMA,
        },
      })
    );

    const parsed = JSON.parse(interaction.output_text?.trim() || "{}");
    const seenNames = new Set<string>();
    const characters = (Array.isArray(parsed.characters) ? parsed.characters : [])
      .map((c: Record<string, unknown>, idx: number) => sanitizeCharacter(c, idx))
      .filter((c: ReturnType<typeof sanitizeCharacter>) => {
        const k = c.name.toLowerCase();
        if (seenNames.has(k)) return false;
        seenNames.add(k);
        return true;
      })
      .slice(0, 5);

    const validIds = characters.map((c: ReturnType<typeof sanitizeCharacter>) => c.id);
    const scenes = (Array.isArray(parsed.scenes) ? parsed.scenes : []).map(
      (s: Record<string, unknown>, idx: number) => sanitizeScene(s, idx, validIds, tone)
    );

    res.json({
      title: String(parsed.title || script.title || "Directed Story").trim(),
      characters,
      scenes,
    });
  } catch (err) {
    const { status, message } = parseApiError(err);
    res.status(status).json({ error: message });
  }
});

// Scoped single-scene re-direction
app.post("/api/direct-scene", async (req, res) => {
  if (!ensureKey(res)) return;
  try {
    const { scene, characters = [], instruction = "", sceneIndex = 0, tone = "" } = req.body ?? {};
    if (!scene) {
      res.status(400).json({ error: "Scene data is required." });
      return;
    }

    const interaction = await runTextInteraction((model) =>
      ai.interactions.create({
        model,
        system_instruction:
          "You are a 2D explainer director revising ONE single scene according to the creator's note. " +
          "Keep the characters' exact IDs. Choreograph crisp cue-phrase-locked physical acting beats and relevant props/explainer visuals. Output ONLY valid JSON matching the scene schema.",
        input: `Current scene:\n${JSON.stringify(scene)}\n\nCast:\n${JSON.stringify(characters)}\n\nDirector note: ${instruction || "Make the acting more expressive and add clearer matching props."}`,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: SCENE_SCHEMA,
        },
      })
    );

    const parsed = JSON.parse(interaction.output_text?.trim() || "{}");
    const validIds = Array.isArray(characters)
      ? characters.map((c: { id?: string }) => String(c.id || "")).filter(Boolean)
      : [];
    const revised = sanitizeScene(parsed, Number(sceneIndex) || 0, validIds, tone || "Clear explainer");
    revised.id = String(scene.id || revised.id);
    res.json({ scene: revised });
  } catch (err) {
    const { status, message } = parseApiError(err);
    res.status(status).json({ error: message });
  }
});

// Step 4: Gemini 3.8 TTS voiceover preview (unary WAV)
app.post("/api/tts", async (req, res) => {
  if (!ensureKey(res)) return;
  try {
    const {
      text,
      voice,
      voiceName,
      style,
      stylePrompt,
    } = req.body ?? {};
    if (!text || typeof text !== "string" || !text.trim()) {
      res.status(400).json({ error: "Narration text is required for voiceover generation." });
      return;
    }
    const safeVoice = pick(voice ?? voiceName, VALID_VOICES, "Kore");
    const safeStyle = String(style ?? stylePrompt ?? "Warm, clear explainer narrator").slice(0, 120);
    let lastErr: unknown;

    for (const model of TTS_MODELS) {
      try {
        const interaction = await audioAi.interactions.create({
          model,
          input: [
            {
              type: "text",
              text: text.trim(),
              annotations: [
                {
                  type: "speech_metadata",
                  style: safeStyle,
                },
              ],
            },
          ],
          response_format: { type: "audio" },
          generation_config: {
            speech_config: [{ language: "en-US", voice: safeVoice }],
          },
          store: false,
        });
        const audio = interaction.output_audio;
        if (audio?.data) {
          res.json({
            mimeType: audio.mime_type || "audio/wav",
            audioBase64: audio.data,
            base64: audio.data,
          });
          return;
        }
        throw new Error("Voiceover model returned no audio data.");
      } catch (err) {
        lastErr = err;
        const msg = String((err as { message?: string })?.message || "");
        if (!/429|RESOURCE_EXHAUSTED|503|UNAVAILABLE/i.test(msg)) break;
        await new Promise((r) => setTimeout(r, 1200));
      }
    }
    throw lastErr;
  } catch (err) {
    const { status, message } = parseApiError(err);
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
