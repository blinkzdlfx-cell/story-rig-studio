import type { BeatAction, CharacterEmotion } from "../types";

export interface FootStep {
  x: number;
  y: number;
}

export interface GaitFrame {
  phase: number;
  frontFoot: FootStep;
  backFoot: FootStep;
  rootLift: number;
  armSwing: number;
  leanDeg: number;
}

export interface ActingMotion {
  leanDeg: number;
  headTiltDeg: number;
  rootLift: number;
  tremble: number;
}

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
const smoothstep = (value: number) => {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const fract = (value: number) => value - Math.floor(value);

function sampleFoot(phase: number, stride: number, lift: number): FootStep {
  const stance = 0.62;
  if (phase < stance) {
    const t = phase / stance;
    return { x: lerp(stride * 0.48, -stride * 0.48, t), y: 0 };
  }
  const t = (phase - stance) / (1 - stance);
  return {
    x: lerp(-stride * 0.48, stride * 0.48, smoothstep(t)),
    y: -lift * Math.sin(Math.PI * t),
  };
}

/**
 * A grounded alternating gait: the stance foot travels back under the body while
 * the swing foot lifts and recovers. This avoids the old mirrored "bicycle legs".
 */
export function getGaitFrame(timeSec: number, action?: "walk" | "run"): GaitFrame {
  if (!action) {
    return {
      phase: 0,
      frontFoot: { x: 0, y: 0 },
      backFoot: { x: 0, y: 0 },
      rootLift: 0,
      armSwing: 0,
      leanDeg: 0,
    };
  }

  const running = action === "run";
  const cadence = running ? 12.6 : 7.8;
  const stride = running ? 31 : 23;
  const lift = running ? 18 : 11;
  const phase = fract((timeSec * cadence) / (Math.PI * 2));
  const opposite = fract(phase + 0.5);
  const frontFoot = sampleFoot(phase, stride, lift);
  const backFoot = sampleFoot(opposite, stride, lift);

  return {
    phase,
    frontFoot,
    backFoot,
    rootLift: Math.abs(Math.sin(phase * Math.PI * 4)) * (running ? 3.8 : 2.1),
    armSwing: Math.sin(phase * Math.PI * 2),
    leanDeg: running ? 10.5 : 4,
  };
}

/**
 * Adds anticipation, weight shift, recoil and settle to a beat. Beat progress is
 * deterministic, so the same frame renders identically in preview and export.
 */
export function getActingMotion(
  action: BeatAction | undefined,
  progress: number,
  timeSec: number,
  emotion: CharacterEmotion,
  isSpeaking: boolean
): ActingMotion {
  const p = clamp01(progress);
  const anticipation = 1 - smoothstep(p / 0.24);
  const settle = smoothstep((p - 0.72) / 0.28);
  const actionArc = Math.sin(Math.PI * p);
  const idleSway = Math.sin(timeSec * 1.65) * 1.15;

  let leanDeg = idleSway;
  let headTiltDeg = isSpeaking ? Math.sin(timeSec * 4.1) * 2.4 : 0;
  let rootLift = 0;
  let tremble = 0;

  switch (action) {
    case "pick_up":
      leanDeg += 8.5 * actionArc + 2 * settle;
      headTiltDeg += 5 * actionArc - 2 * settle;
      break;
    case "hand_over":
      leanDeg += 5.5 * actionArc;
      headTiltDeg += -3 * actionArc;
      break;
    case "open_close":
      leanDeg += 5 * actionArc;
      headTiltDeg += 2.5 * actionArc;
      break;
    case "walk":
      leanDeg += 4;
      break;
    case "run":
      leanDeg += 10.5;
      rootLift += Math.abs(Math.sin(timeSec * 12.6)) * 1.5;
      break;
    case "turn":
      leanDeg += Math.sin(p * Math.PI * 2) * 3;
      headTiltDeg += (1 - settle) * 3;
      break;
    case "look_at":
      headTiltDeg += 4 * (1 - settle);
      break;
    case "point":
      leanDeg += 2.8 * actionArc;
      headTiltDeg += -2 * actionArc;
      break;
    case "surprise":
      leanDeg -= 8 * actionArc;
      headTiltDeg -= 7 * actionArc;
      rootLift += 4 * actionArc;
      break;
    case "fear":
      leanDeg -= 6 * (0.45 + anticipation * 0.55);
      headTiltDeg -= 4;
      tremble = Math.sin(timeSec * 23) * 1.7 * (1 - settle * 0.35);
      break;
    case "sadness":
      leanDeg += 7;
      headTiltDeg += 8;
      break;
    case "excitement":
      leanDeg -= 2.5 * actionArc;
      headTiltDeg -= 3 * actionArc;
      rootLift += Math.max(0, Math.sin(timeSec * 10)) * 4 * (0.35 + actionArc * 0.65);
      break;
    case "sit":
      leanDeg += 3 * (1 - settle);
      break;
    case "stand_up":
      leanDeg -= 5 * (1 - settle);
      rootLift += 2 * Math.sin(Math.PI * p);
      break;
    case "think":
      headTiltDeg -= 7;
      leanDeg += 1.5;
      break;
    case "react":
      leanDeg -= 4 * actionArc;
      headTiltDeg += 3 * actionArc;
      break;
    case "interact":
      leanDeg += 4.5 * actionArc;
      break;
    case "hold_object":
      leanDeg += 1.8;
      break;
    default:
      if (emotion === "sad") {
        leanDeg += 5;
        headTiltDeg += 6;
      } else if (emotion === "surprised") {
        leanDeg -= 4;
        headTiltDeg -= 4;
      } else if (emotion === "angry") {
        leanDeg += 2;
        headTiltDeg -= 2;
      } else if (emotion === "happy") {
        headTiltDeg += Math.sin(timeSec * 2.2) * 1.5;
      }
  }

  return { leanDeg, headTiltDeg, rootLift, tremble };
}
