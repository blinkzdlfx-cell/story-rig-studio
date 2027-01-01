import type { CharacterPose, ViewAngle } from "../types";
import { getGaitFrame } from "./actingMotion";
import { evaluatePerformanceBeat } from "./performanceEngine";

export interface Point2D {
  x: number;
  y: number;
}

export interface TwoBoneIKResult {
  joint: Point2D;
  end: Point2D;
}

/**
 * Analytical 2-bone Inverse Kinematics solver for articulated 2D elbows & knees.
 * Keeps limbs naturally bent along bendDirection (+1 or -1) without hyperextension popping.
 */
export function solveTwoBoneIK(
  root: Point2D,
  target: Point2D,
  len1: number,
  len2: number,
  bendDirection: 1 | -1 = 1
): TwoBoneIKResult {
  const dx = target.x - root.x;
  const dy = target.y - root.y;
  const rawDist = Math.hypot(dx, dy);
  const maxReach = Math.max(0.01, len1 + len2 - 0.5);
  const minReach = Math.max(2, Math.abs(len1 - len2) + 0.5);
  const d = Math.max(minReach, Math.min(maxReach, rawDist || minReach));

  const baseAngle = Math.atan2(dy, dx);
  const cosAngle1 = Math.max(
    -1,
    Math.min(1, (len1 * len1 + d * d - len2 * len2) / (2 * len1 * d))
  );
  const angle1Offset = Math.acos(cosAngle1) * bendDirection;
  const theta1 = baseAngle + angle1Offset;

  const joint: Point2D = {
    x: root.x + Math.cos(theta1) * len1,
    y: root.y + Math.sin(theta1) * len1,
  };

  const clampScale = rawDist > maxReach && rawDist > 0 ? maxReach / rawDist : 1;
  const end: Point2D = {
    x: root.x + dx * clampScale,
    y: root.y + dy * clampScale,
  };

  return { joint, end };
}

/** Smooth spring-overshoot easing (anticipation + follow-through curve). */
export function easeOutBack(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(clamped - 1, 3) + c1 * Math.pow(clamped - 1, 2);
}

export function easeInOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export interface ArmTargets {
  backHandTarget: Point2D;
  frontHandTarget: Point2D;
  backBend: 1 | -1;
  frontBend: 1 | -1;
}

/**
 * Converts a world-space target point (e.g. a stage prop, character hand, or explainer card)
 * into a character-local IK hand coordinate clamped to natural arm reach radius.
 */
export function worldToShoulderLocalTarget(
  worldTarget: Point2D,
  charX: number,
  charOriginY: number,
  facing: "left" | "right",
  scale: number,
  shoulderLocalX: number,
  shoulderLocalY: number,
  maxReachPx: number
): Point2D {
  const flip = facing === "left" ? -1 : 1;
  const localX = (worldTarget.x - charX) * flip;
  const localY = worldTarget.y - charOriginY;
  const dx = localX - shoulderLocalX;
  const dy = localY - shoulderLocalY;
  const dist = Math.hypot(dx, dy);
  if (dist <= maxReachPx || dist < 1e-4) {
    return { x: localX, y: localY };
  }
  const ratio = maxReachPx / dist;
  return {
    x: shoulderLocalX + dx * ratio,
    y: shoulderLocalY + dy * ratio,
  };
}

/**
 * Computes hand IK targets relative to shoulder center in character-local coordinates,
 * accounting for pose, beat action, live beat progress, and world-space reach targets.
 */
export function computeArmTargets(
  pose: CharacterPose,
  beatAction: string | undefined,
  t: number,
  s: number,
  shoulderY: number,
  torsoWidth: number,
  viewAngle: ViewAngle,
  reachTarget?: Point2D | null,
  beatProgress = 0.5
): ArmTargets {
  const viewShift = viewAngle === "three_quarter" ? 0.25 : 0;
  const backAnchorX = -torsoWidth * (0.48 - viewShift * 0.2);
  const frontAnchorX = torsoWidth * (0.46 + viewShift * 0.08);
  const idleSway = Math.sin(t * 2.4) * 3 * s;

  if (beatAction === "pick_up") {
    const phases = evaluatePerformanceBeat("pick_up", beatProgress);
    const reachCurve = Math.sin(Math.min(1, beatProgress / 0.78) * Math.PI);
    const defaultHand = {
      x: frontAnchorX + (26 + reachCurve * 14) * s,
      y: shoulderY + (36 + reachCurve * 24) * s,
    };
    return {
      backHandTarget: { x: backAnchorX - 6 * s, y: shoulderY + 52 * s },
      frontHandTarget: reachTarget
        ? {
            x: lerp(frontAnchorX + 12 * s, reachTarget.x, easeInOutCubic(Math.min(1, beatProgress / 0.58)) * (1 - phases.settle * 0.58)),
            y: lerp(shoulderY + 38 * s, reachTarget.y, easeInOutCubic(Math.min(1, beatProgress / 0.58)) * (1 - phases.settle * 0.58)),
          }
        : defaultHand,
      backBend: 1,
      frontBend: -1,
    };
  }

  if (beatAction === "hand_over" || beatAction === "hold_object" || beatAction === "open_close" || beatAction === "interact") {
    const extend = beatAction === "hand_over" ? 46 * s : beatAction === "interact" ? 38 * s : 30 * s;
    const actionWave =
      beatAction === "open_close"
        ? Math.sin(t * 7.5) * 9 * s
        : beatAction === "interact"
        ? Math.sin(t * 6.5) * 6 * s
        : 0;
    const fallbackHand = {
      x: frontAnchorX + extend,
      y: shoulderY + 22 * s + actionWave,
    };
    const ramp = easeInOutCubic(Math.min(1, beatProgress / (beatAction === "hand_over" || beatAction === "interact" ? 0.84 : 0.72)));
    const settle = beatAction === "hand_over" || beatAction === "interact"
      ? evaluatePerformanceBeat(beatAction, beatProgress).settle
      : 0;
    const reachWeight = ramp * (1 - settle * 0.72);
    return {
      backHandTarget: { x: backAnchorX - 4 * s, y: shoulderY + 48 * s },
      frontHandTarget: reachTarget
        ? {
            x: lerp(frontAnchorX + 12 * s, reachTarget.x, reachWeight),
            y: lerp(shoulderY + 30 * s, reachTarget.y + actionWave * 0.5, reachWeight),
          }
        : fallbackHand,
      backBend: 1,
      frontBend: 1,
    };
  }

  if (beatAction === "point" && reachTarget) {
    const ramp = easeOutBack(Math.min(1, beatProgress * 1.6));
    return {
      backHandTarget: { x: backAnchorX - 6 * s, y: shoulderY + 52 * s },
      frontHandTarget: {
        x: lerp(frontAnchorX + 10 * s, reachTarget.x, Math.min(1, ramp)),
        y: lerp(shoulderY + 24 * s, reachTarget.y, Math.min(1, ramp)),
      },
      backBend: 1,
      frontBend: 1,
    };
  }

  if (beatAction === "fear") {
    const tremble = Math.sin(t * 22) * 2.5 * s;
    return {
      backHandTarget: { x: backAnchorX + 8 * s + tremble, y: shoulderY + 8 * s },
      frontHandTarget: { x: frontAnchorX - 4 * s - tremble, y: shoulderY + 6 * s },
      backBend: 1,
      frontBend: -1,
    };
  }

  if (reachTarget) {
    return {
      backHandTarget: { x: backAnchorX - 5 * s, y: shoulderY + 52 * s },
      frontHandTarget: reachTarget,
      backBend: 1,
      frontBend: 1,
    };
  }

  switch (pose) {
    case "wave":
      return {
        backHandTarget: { x: backAnchorX - 6 * s, y: shoulderY + 54 * s },
        frontHandTarget: {
          x: frontAnchorX + (26 + Math.sin(t * 9) * 14) * s,
          y: shoulderY - 26 * s + Math.cos(t * 9) * 7 * s,
        },
        backBend: 1,
        frontBend: 1,
      };
    case "point":
      return {
        backHandTarget: { x: backAnchorX - 6 * s, y: shoulderY + 52 * s },
        frontHandTarget: { x: frontAnchorX + 52 * s, y: shoulderY + 8 * s },
        backBend: 1,
        frontBend: 1,
      };
    case "excited":
      return {
        backHandTarget: {
          x: backAnchorX - 18 * s,
          y: shoulderY - 28 * s + Math.sin(t * 8) * 9 * s,
        },
        frontHandTarget: {
          x: frontAnchorX + 22 * s,
          y: shoulderY - 28 * s - Math.sin(t * 8) * 9 * s,
        },
        backBend: -1,
        frontBend: 1,
      };
    case "thinking":
      return {
        backHandTarget: { x: backAnchorX + 10 * s, y: shoulderY + 46 * s },
        frontHandTarget: { x: 10 * s, y: shoulderY - 12 * s },
        backBend: 1,
        frontBend: 1,
      };
    case "sad":
      return {
        backHandTarget: { x: backAnchorX + 2 * s, y: shoulderY + 58 * s },
        frontHandTarget: { x: frontAnchorX - 2 * s, y: shoulderY + 58 * s },
        backBend: 1,
        frontBend: 1,
      };
    case "walk": {
      const gait = getGaitFrame(t, beatAction === "run" ? "run" : "walk");
      const swing = gait.armSwing;
      const amplitude = beatAction === "run" ? 29 : 22;
      return {
        backHandTarget: {
          x: backAnchorX + swing * amplitude * s,
          y: shoulderY + 52 * s - Math.abs(swing) * 7 * s,
        },
        frontHandTarget: {
          x: frontAnchorX - swing * amplitude * s,
          y: shoulderY + 52 * s - Math.abs(swing) * 7 * s,
        },
        backBend: 1,
        frontBend: 1,
      };
    }
    default:
      return {
        backHandTarget: { x: backAnchorX - 4 * s, y: shoulderY + 54 * s + idleSway * 0.4 },
        frontHandTarget: { x: frontAnchorX + 4 * s, y: shoulderY + 54 * s - idleSway * 0.4 },
        backBend: 1,
        frontBend: 1,
      };
  }
}
