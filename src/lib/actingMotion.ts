import type { BeatAction, CharacterEmotion } from "../types";
import { evaluatePerformanceBeat } from "./performanceEngine";

export interface FootStep { x: number; y: number; }
export interface GaitFrame {
  phase: number; frontFoot: FootStep; backFoot: FootStep;
  rootLift: number; armSwing: number; leanDeg: number;
}
export interface ActingMotion { leanDeg: number; headTiltDeg: number; rootLift: number; tremble: number; crouch: number; torsoTwistDeg: number; shoulderLift: number; }

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
const smoothstep = (value: number) => { const t = clamp01(value); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const fract = (value: number) => value - Math.floor(value);

function sampleFoot(phase: number, stride: number, lift: number): FootStep {
  const stance = 0.62;
  if (phase < stance) {
    const t = phase / stance;
    return { x: lerp(stride * 0.48, -stride * 0.48, t), y: 0 };
  }
  const t = (phase - stance) / (1 - stance);
  return { x: lerp(-stride * 0.48, stride * 0.48, smoothstep(t)), y: -lift * Math.sin(Math.PI * t) };
}

/** Alternating grounded gait shared by preview and final render. */
export function getGaitFrame(timeSec: number, action?: "walk" | "run"): GaitFrame {
  if (!action) return { phase: 0, frontFoot: { x: 0, y: 0 }, backFoot: { x: 0, y: 0 }, rootLift: 0, armSwing: 0, leanDeg: 0 };
  const running = action === "run";
  const cadence = running ? 12.6 : 7.8;
  const stride = running ? 31 : 23;
  const lift = running ? 18 : 11;
  const phase = fract((timeSec * cadence) / (Math.PI * 2));
  const frontFoot = sampleFoot(phase, stride, lift);
  const backFoot = sampleFoot(fract(phase + 0.5), stride, lift);
  return {
    phase, frontFoot, backFoot,
    rootLift: Math.abs(Math.sin(phase * Math.PI * 4)) * (running ? 3.8 : 2.1),
    armSwing: Math.sin(phase * Math.PI * 2),
    leanDeg: running ? 10.5 : 4,
  };
}

/**
 * Produces body mechanics from named acting phases rather than one generic
 * sine-wave arc. Anticipation, contact, recoil and settling now have distinct
 * timing and amplitude for each action.
 */
export function getActingMotion(
  action: BeatAction | undefined,
  progress: number,
  timeSec: number,
  emotion: CharacterEmotion,
  isSpeaking: boolean
): ActingMotion {
  const p = clamp01(progress);
  const phase = evaluatePerformanceBeat(action, p);
  const idleSway = Math.sin(timeSec * 1.65) * 0.75;
  let leanDeg = idleSway;
  let headTiltDeg = isSpeaking ? Math.sin(timeSec * 4.1) * 1.8 : 0;
  let rootLift = 0;
  let tremble = 0;
  let crouch = 0;
  let torsoTwistDeg = 0;
  let shoulderLift = 0;

  switch (action) {
    case "pick_up":
      leanDeg += 2.5 * phase.anticipation + 8 * phase.drive + 3 * phase.contact - 2.5 * phase.recovery;
      headTiltDeg += 2 * phase.anticipation + 5 * phase.drive + 2 * phase.contact - 2 * phase.settle;
      crouch = 0.26 * phase.drive + 0.12 * phase.contact;
      torsoTwistDeg = 3.5 * phase.drive - 1.5 * phase.recovery;
      shoulderLift = 1.5 * phase.contact;
      break;
    case "hand_over":
      leanDeg += 2 * phase.anticipation + 5.5 * phase.drive + 2 * phase.contact - 2 * phase.recovery;
      headTiltDeg -= 2.5 * phase.drive + 1.5 * phase.contact;
      torsoTwistDeg = 4.5 * phase.drive + 1.5 * phase.contact;
      shoulderLift = 1.8 * phase.contact;
      break;
    case "open_close":
      leanDeg += 1.5 * phase.anticipation + 4.5 * phase.drive + 2.5 * phase.contact;
      break;
    case "walk": leanDeg += 4; break;
    case "run": leanDeg += 10.5; rootLift += Math.abs(Math.sin(timeSec * 12.6)) * 1.5; break;
    case "turn":
      leanDeg += 2 * phase.anticipation + 3 * Math.sin(p * Math.PI * 2) * (1 - phase.settle);
      headTiltDeg += 3 * phase.drive;
      torsoTwistDeg = 7 * phase.drive + 2 * phase.contact;
      break;
    case "look_at": headTiltDeg += 4 * phase.drive + 1.5 * phase.contact; break;
    case "point":
      leanDeg += 1.5 * phase.anticipation + 3.2 * phase.drive + 1.8 * phase.contact;
      headTiltDeg -= 2 * phase.drive;
      break;
    case "surprise":
      leanDeg -= 7 * phase.overshoot + 2 * phase.contact;
      headTiltDeg -= 6 * phase.overshoot + 2 * phase.contact;
      rootLift += 3.5 * phase.overshoot;
      shoulderLift = 4 * phase.overshoot;
      torsoTwistDeg = -2.5 * phase.overshoot;
      break;
    case "fear":
      leanDeg -= 5 * phase.anticipation + 2 * phase.contact;
      headTiltDeg -= 3.5;
      tremble = Math.sin(timeSec * 23) * 1.7 * (0.35 + phase.recovery);
      shoulderLift = 3 + 1.5 * phase.anticipation;
      torsoTwistDeg = Math.sin(timeSec * 9) * 1.6;
      break;
    case "sadness": leanDeg += 5 + 2 * phase.settle; headTiltDeg += 6 + 2 * phase.settle; break;
    case "excitement":
      leanDeg -= 2 * phase.overshoot;
      headTiltDeg -= 2.5 * phase.overshoot;
      rootLift += Math.max(0, Math.sin(timeSec * 10)) * 3.5 * (0.35 + phase.overshoot);
      break;
    case "sit": leanDeg += 3 * phase.drive; crouch = 0.32 * phase.drive + 0.08 * phase.settle; break;
    case "stand_up": leanDeg -= 4 * phase.drive + phase.contact; rootLift += 2 * Math.sin(Math.PI * p); crouch = 0.3 * (1 - phase.drive); break;
    case "think": headTiltDeg -= 6 + phase.contact; leanDeg += 1.2; break;
    case "react": leanDeg -= 3 * phase.overshoot; headTiltDeg += 2.5 * phase.overshoot; break;
    case "interact": leanDeg += 3 * phase.drive + 2 * phase.contact; break;
    case "hold_object": leanDeg += 1.5 + 1.2 * phase.contact; break;
    default:
      if (emotion === "sad") { leanDeg += 5; headTiltDeg += 6; }
      else if (emotion === "surprised") { leanDeg -= 4; headTiltDeg -= 4; }
      else if (emotion === "angry") { leanDeg += 2; headTiltDeg -= 2; }
      else if (emotion === "happy") headTiltDeg += Math.sin(timeSec * 2.2) * 1.5;
  }
  return { leanDeg, headTiltDeg, rootLift, tremble, crouch, torsoTwistDeg, shoulderLift };
}
