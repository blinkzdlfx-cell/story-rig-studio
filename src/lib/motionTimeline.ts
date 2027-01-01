import gsap from "gsap";
import type {
  ActingVerb,
  CharacterEmotion,
  CharacterPose,
  ViewAngle,
} from "../types";

export interface Point2D {
  x: number;
  y: number;
}

export interface TwoBoneIKResult {
  joint: Point2D;
  end: Point2D;
}

/**
 * Analytical 2-bone Inverse Kinematics solver keeping elbows and knees naturally bent.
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
  const maxReach = Math.max(0.1, len1 + len2 - 0.5);
  const minReach = Math.max(2, Math.abs(len1 - len2) + 0.5);
  const d = Math.max(minReach, Math.min(maxReach, rawDist || minReach));

  const baseAngle = Math.atan2(dy, dx);
  const cosAngle1 = Math.max(
    -1,
    Math.min(1, (len1 * len1 + d * d - len2 * len2) / (2 * len1 * d))
  );
  const theta1 = baseAngle + Math.acos(cosAngle1) * bendDirection;

  const joint: Point2D = {
    x: root.x + Math.cos(theta1) * len1,
    y: root.y + Math.sin(theta1) * len1,
  };

  const clampScale = rawDist > maxReach && rawDist > 0 ? maxReach / rawDist : 1;
  return {
    joint,
    end: {
      x: root.x + dx * clampScale,
      y: root.y + dy * clampScale,
    },
  };
}

export interface EvaluatedRigMotion {
  offsetX: number;
  offsetY: number;
  scaleX: number;
  scaleY: number;
  torsoLeanDeg: number;
  headTiltDeg: number;
  headBobY: number;
  hipBounceY: number;
  leftFootOffset: Point2D;
  rightFootOffset: Point2D;
  backHandTarget: Point2D;
  frontHandTarget: Point2D;
  backBend: 1 | -1;
  frontBend: 1 | -1;
  lookX: number;
  lookY: number;
  blinkAmount: number; // 0 open -> 1 closed
  mouthMood: CharacterEmotion;
  emotionIntensity: number; // 0..1
  viewAngle: ViewAngle;
  squashShadowScale: number;
}

interface MotionKeyframeTarget {
  offsetX: number;
  offsetY: number;
  scaleX: number;
  scaleY: number;
  torsoLeanDeg: number;
  headTiltDeg: number;
  headBobY: number;
  backHandX: number;
  backHandY: number;
  frontHandX: number;
  frontHandY: number;
  lookX: number;
  lookY: number;
}

function getBasePoseState(pose: CharacterPose, s: number): MotionKeyframeTarget {
  switch (pose) {
    case "wave":
      return {
        offsetX: 0,
        offsetY: 0,
        scaleX: 1,
        scaleY: 1,
        torsoLeanDeg: -3,
        headTiltDeg: 4,
        headBobY: 0,
        backHandX: -20 * s,
        backHandY: -36 * s,
        frontHandX: 44 * s,
        frontHandY: -120 * s,
        lookX: 2.2,
        lookY: -0.6,
      };
    case "point":
      return {
        offsetX: 0,
        offsetY: 0,
        scaleX: 1.01,
        scaleY: 0.99,
        torsoLeanDeg: 8,
        headTiltDeg: 2,
        headBobY: 0,
        backHandX: -24 * s,
        backHandY: -42 * s,
        frontHandX: 60 * s,
        frontHandY: -94 * s,
        lookX: 3.4,
        lookY: -0.4,
      };
    case "present":
      return {
        offsetX: 0,
        offsetY: 0,
        scaleX: 1.02,
        scaleY: 0.99,
        torsoLeanDeg: 4,
        headTiltDeg: -3,
        headBobY: -2 * s,
        backHandX: -30 * s,
        backHandY: -76 * s,
        frontHandX: 54 * s,
        frontHandY: -102 * s,
        lookX: 2.8,
        lookY: -0.8,
      };
    case "thinking":
      return {
        offsetX: 0,
        offsetY: 0,
        scaleX: 0.99,
        scaleY: 1.01,
        torsoLeanDeg: -4,
        headTiltDeg: -8,
        headBobY: 1 * s,
        backHandX: -12 * s,
        backHandY: -50 * s,
        frontHandX: 18 * s,
        frontHandY: -106 * s,
        lookX: 1.4,
        lookY: -2.4,
      };
    case "excited":
      return {
        offsetX: 0,
        offsetY: -8 * s,
        scaleX: 0.95,
        scaleY: 1.06,
        torsoLeanDeg: -5,
        headTiltDeg: 5,
        headBobY: -3 * s,
        backHandX: -38 * s,
        backHandY: -126 * s,
        frontHandX: 46 * s,
        frontHandY: -130 * s,
        lookX: 1.5,
        lookY: -1.5,
      };
    case "shrug":
      return {
        offsetX: 0,
        offsetY: 0,
        scaleX: 1.03,
        scaleY: 0.97,
        torsoLeanDeg: 0,
        headTiltDeg: 9,
        headBobY: 2 * s,
        backHandX: -40 * s,
        backHandY: -78 * s,
        frontHandX: 42 * s,
        frontHandY: -78 * s,
        lookX: 0.6,
        lookY: -0.5,
      };
    case "sad":
      return {
        offsetX: 0,
        offsetY: 6 * s,
        scaleX: 1.02,
        scaleY: 0.96,
        torsoLeanDeg: 10,
        headTiltDeg: 12,
        headBobY: 5 * s,
        backHandX: -16 * s,
        backHandY: -30 * s,
        frontHandX: 20 * s,
        frontHandY: -32 * s,
        lookX: 0.5,
        lookY: 2.2,
      };
    case "walk":
      return {
        offsetX: 0,
        offsetY: 0,
        scaleX: 1,
        scaleY: 1,
        torsoLeanDeg: 9,
        headTiltDeg: -2,
        headBobY: 0,
        backHandX: -18 * s,
        backHandY: -42 * s,
        frontHandX: 28 * s,
        frontHandY: -44 * s,
        lookX: 2.8,
        lookY: 0,
      };
    case "idle":
    default:
      return {
        offsetX: 0,
        offsetY: 0,
        scaleX: 1,
        scaleY: 1,
        torsoLeanDeg: 0,
        headTiltDeg: 0,
        headBobY: 0,
        backHandX: -22 * s,
        backHandY: -38 * s,
        frontHandX: 28 * s,
        frontHandY: -40 * s,
        lookX: 1.5,
        lookY: 0,
      };
  }
}

/**
 * Evaluates a real paused GSAP timeline deterministically at `beatProgress` (0..1)
 * using classic 2D animation principles: anticipation crouch, action overshoot, and settle.
 */
export function evaluateGsapActionBeat(
  basePose: CharacterPose,
  action: ActingVerb | undefined,
  beatProgress: number,
  timeSec: number,
  emotion: CharacterEmotion,
  scale: number,
  options?: {
    worldReachTarget?: Point2D | null;
    viewAngle?: ViewAngle;
    isMoving?: boolean;
  }
): EvaluatedRigMotion {
  const s = scale;
  const start = getBasePoseState(basePose, s);
  const state: MotionKeyframeTarget = { ...start };

  const tl = gsap.timeline({ paused: true });

  if (action) {
    switch (action) {
      case "crouch":
      case "pick_up":
        tl.to(state, {
          offsetY: 18 * s,
          scaleX: 1.09,
          scaleY: 0.87,
          torsoLeanDeg: 22,
          headTiltDeg: 8,
          frontHandX: 46 * s,
          frontHandY: -22 * s,
          backHandX: -12 * s,
          backHandY: -32 * s,
          lookY: 2.4,
          duration: 0.34,
          ease: "power2.inOut",
        })
          .to(state, {
            offsetY: 0,
            scaleX: 0.96,
            scaleY: 1.04,
            torsoLeanDeg: -2,
            headTiltDeg: -3,
            frontHandX: 34 * s,
            frontHandY: -78 * s,
            lookY: -0.4,
            duration: 0.38,
            ease: "back.out(1.6)",
          })
          .to(state, {
            scaleX: 1,
            scaleY: 1,
            torsoLeanDeg: 2,
            duration: 0.28,
            ease: "power2.out",
          });
        break;

      case "jump":
      case "celebrate":
        // Anticipation squat -> airborne stretch -> squash land -> spring settle
        tl.to(state, {
          offsetY: 14 * s,
          scaleX: 1.12,
          scaleY: 0.86,
          torsoLeanDeg: 10,
          frontHandX: 28 * s,
          frontHandY: -30 * s,
          backHandX: -24 * s,
          backHandY: -30 * s,
          duration: 0.2,
          ease: "power2.in",
        })
          .to(state, {
            offsetY: -36 * s,
            scaleX: 0.88,
            scaleY: 1.14,
            torsoLeanDeg: -6,
            headTiltDeg: -4,
            frontHandX: 44 * s,
            frontHandY: -136 * s,
            backHandX: -40 * s,
            backHandY: -132 * s,
            lookY: -1.8,
            duration: 0.26,
            ease: "power2.out",
          })
          .to(state, {
            offsetY: 10 * s,
            scaleX: 1.1,
            scaleY: 0.89,
            torsoLeanDeg: 5,
            duration: 0.22,
            ease: "power2.in",
          })
          .to(state, {
            offsetY: 0,
            scaleX: 1,
            scaleY: 1,
            torsoLeanDeg: -2,
            frontHandX: 40 * s,
            frontHandY: -118 * s,
            backHandX: -32 * s,
            backHandY: -110 * s,
            duration: 0.32,
            ease: "elastic.out(1, 0.5)",
          });
        break;

      case "surprise":
      case "fear":
        tl.to(state, {
          offsetX: -8 * s,
          offsetY: -10 * s,
          scaleX: 0.9,
          scaleY: 1.12,
          torsoLeanDeg: -14,
          headTiltDeg: -8,
          frontHandX: 34 * s,
          frontHandY: -112 * s,
          backHandX: -30 * s,
          backHandY: -108 * s,
          lookX: 2.2,
          lookY: -1.4,
          duration: 0.2,
          ease: "back.out(2.2)",
        }).to(state, {
          offsetX: -3 * s,
          offsetY: 0,
          scaleX: 1.03,
          scaleY: 0.97,
          torsoLeanDeg: -8,
          duration: 0.45,
          ease: "elastic.out(1, 0.6)",
        });
        break;

      case "point":
      case "present_chart":
      case "open_close":
        tl.to(state, {
          offsetY: 6 * s,
          scaleX: 1.04,
          scaleY: 0.96,
          torsoLeanDeg: -6,
          frontHandX: 16 * s,
          frontHandY: -64 * s,
          duration: 0.18,
          ease: "power2.in",
        })
          .to(state, {
            offsetY: 0,
            scaleX: 0.99,
            scaleY: 1.02,
            torsoLeanDeg: 10,
            headTiltDeg: 3,
            frontHandX: action === "present_chart" ? 56 * s : 62 * s,
            frontHandY: action === "present_chart" ? -108 * s : -94 * s,
            backHandX: -28 * s,
            backHandY: -50 * s,
            lookX: 3.4,
            lookY: -0.9,
            duration: 0.34,
            ease: "back.out(1.9)",
          })
          .to(state, {
            torsoLeanDeg: 6,
            duration: 0.48,
            ease: "power1.out",
          });
        break;

      case "hand_over":
        tl.to(state, {
          torsoLeanDeg: 12,
          frontHandX: 60 * s,
          frontHandY: -78 * s,
          backHandX: 24 * s,
          backHandY: -70 * s,
          lookX: 3.2,
          duration: 0.4,
          ease: "power3.out",
        }).to(state, {
          torsoLeanDeg: 4,
          duration: 0.6,
          ease: "power2.out",
        });
        break;

      case "think":
        tl.to(state, {
          torsoLeanDeg: -6,
          headTiltDeg: -10,
          frontHandX: 18 * s,
          frontHandY: -108 * s,
          backHandX: -14 * s,
          backHandY: -54 * s,
          lookX: 1.0,
          lookY: -2.8,
          duration: 0.35,
          ease: "power2.out",
        }).to(state, {
          headTiltDeg: -6,
          duration: 0.65,
          ease: "sine.inOut",
        });
        break;

      case "shrug":
        tl.to(state, {
          offsetY: 4 * s,
          scaleX: 1.04,
          scaleY: 0.96,
          headTiltDeg: 10,
          frontHandX: 46 * s,
          frontHandY: -82 * s,
          backHandX: -44 * s,
          backHandY: -82 * s,
          duration: 0.28,
          ease: "back.out(1.8)",
        }).to(state, {
          offsetY: 0,
          scaleX: 1,
          scaleY: 1,
          duration: 0.72,
          ease: "power2.out",
        });
        break;

      case "sit":
        tl.to(state, {
          offsetY: 22 * s,
          scaleX: 1.07,
          scaleY: 0.93,
          torsoLeanDeg: 6,
          frontHandX: 32 * s,
          frontHandY: -52 * s,
          backHandX: -16 * s,
          backHandY: -44 * s,
          duration: 0.5,
          ease: "power3.inOut",
        });
        break;

      case "sadness":
        tl.to(state, {
          offsetY: 8 * s,
          scaleX: 1.03,
          scaleY: 0.94,
          torsoLeanDeg: 14,
          headTiltDeg: 15,
          lookY: 2.8,
          frontHandX: 16 * s,
          frontHandY: -30 * s,
          duration: 0.55,
          ease: "power2.inOut",
        });
        break;

      case "walk":
      case "run":
        tl.to(state, {
          torsoLeanDeg: action === "run" ? 18 : 10,
          lookX: 3.0,
          duration: 0.25,
          ease: "power2.out",
        });
        break;

      default:
        tl.to(state, {
          offsetY: -5 * s,
          scaleX: 0.98,
          scaleY: 1.03,
          torsoLeanDeg: 4,
          frontHandX: 44 * s,
          frontHandY: -96 * s,
          duration: 0.25,
          ease: "back.out(1.7)",
        }).to(state, {
          offsetY: 0,
          scaleX: 1,
          scaleY: 1,
          torsoLeanDeg: 1,
          duration: 0.75,
          ease: "power2.out",
        });
        break;
    }

    tl.seek(Math.max(0, Math.min(1, beatProgress)), true);
    tl.kill();
  }

  // Always layer living secondary motion (breathing, subtle sway, natural blink)
  const breath = Math.sin(timeSec * 2.4);
  const headDrift = Math.sin(timeSec * 1.15) * 1.8;
  const isWalking = options?.isMoving || action === "walk" || action === "run" || basePose === "walk";
  const isRunning = action === "run";
  const cycleSpeed = isRunning ? 11.5 : 7.2;
  const phase = timeSec * cycleSpeed;

  const leftFootOffset: Point2D = isWalking
    ? {
        x: Math.sin(phase) * (isRunning ? 22 : 14) * s,
        y: -Math.max(0, Math.cos(phase)) * (isRunning ? 16 : 9) * s,
      }
    : { x: 0, y: 0 };
  const rightFootOffset: Point2D = isWalking
    ? {
        x: Math.sin(phase + Math.PI) * (isRunning ? 22 : 14) * s,
        y: -Math.max(0, Math.cos(phase + Math.PI)) * (isRunning ? 16 : 9) * s,
      }
    : { x: 0, y: 0 };

  const hipBounceY = isWalking
    ? -Math.abs(Math.sin(phase)) * (isRunning ? 12 : 6) * s
    : breath * 1.8 * s;

  const armSwing = isWalking ? Math.sin(phase) * (isRunning ? 22 : 14) * s : 0;
  const waveOsc = basePose === "wave" ? Math.sin(timeSec * 7.2) * 11 * s : 0;

  const blinkCycle = (timeSec * 0.68) % 3.8;
  const blinkAmount = blinkCycle > 3.63 ? Math.sin(((blinkCycle - 3.63) / 0.17) * Math.PI) : 0;

  const frontHandTarget: Point2D = options?.worldReachTarget
    ? options.worldReachTarget
    : {
        x: state.frontHandX + waveOsc - armSwing,
        y: state.frontHandY + breath * 1.4 * s,
      };

  const backHandTarget: Point2D = {
    x: state.backHandX + armSwing,
    y: state.backHandY + breath * 1.2 * s,
  };

  return {
    offsetX: state.offsetX,
    offsetY: state.offsetY,
    scaleX: state.scaleX + breath * 0.008,
    scaleY: state.scaleY - breath * 0.008,
    torsoLeanDeg: state.torsoLeanDeg + breath * 0.8,
    headTiltDeg: state.headTiltDeg + headDrift,
    headBobY: state.headBobY + breath * 1.2 * s,
    hipBounceY,
    leftFootOffset,
    rightFootOffset,
    backHandTarget,
    frontHandTarget,
    backBend: -1,
    frontBend: action === "point" || action === "present_chart" ? 1 : -1,
    lookX: state.lookX,
    lookY: state.lookY,
    blinkAmount: Math.max(0, Math.min(1, blinkAmount)),
    mouthMood: emotion,
    emotionIntensity: action ? 1 : 0.72,
    viewAngle: options?.viewAngle ?? "three_quarter",
    squashShadowScale: Math.max(0.65, Math.min(1.25, 1 + state.offsetY / (140 * s) * 0.35)),
  };
}

export function easeInOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const x = Math.max(0, Math.min(1, t));
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function worldToLocalHandTarget(
  worldTarget: Point2D,
  charX: number,
  charGroundY: number,
  facing: "left" | "right",
  shoulderLocalX: number,
  shoulderLocalY: number,
  maxReachPx: number
): Point2D {
  const flip = facing === "left" ? -1 : 1;
  const lx = (worldTarget.x - charX) * flip;
  const ly = worldTarget.y - charGroundY;
  const dx = lx - shoulderLocalX;
  const dy = ly - shoulderLocalY;
  const dist = Math.hypot(dx, dy);
  if (dist <= maxReachPx || dist < 1e-4) return { x: lx, y: ly };
  const ratio = maxReachPx / dist;
  return { x: shoulderLocalX + dx * ratio, y: shoulderLocalY + dy * ratio };
}
