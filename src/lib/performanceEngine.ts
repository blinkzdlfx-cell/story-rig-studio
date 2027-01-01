import type { BeatAction } from "../types";

export type PerformancePhase = "anticipation" | "action" | "contact" | "recovery" | "settle";

export interface PerformanceSample {
  phase: PerformancePhase;
  phaseProgress: number;
  anticipation: number;
  drive: number;
  contact: number;
  recovery: number;
  settle: number;
  overshoot: number;
}

type PhaseWindow = { anticipationEnd: number; contactStart: number; contactEnd: number; settleStart: number };

const WINDOWS: Record<BeatAction, PhaseWindow> = {
  walk: { anticipationEnd: 0.04, contactStart: 0.42, contactEnd: 0.58, settleStart: 0.96 },
  run: { anticipationEnd: 0.02, contactStart: 0.38, contactEnd: 0.62, settleStart: 0.98 },
  sit: { anticipationEnd: 0.18, contactStart: 0.62, contactEnd: 0.78, settleStart: 0.9 },
  stand_up: { anticipationEnd: 0.2, contactStart: 0.58, contactEnd: 0.72, settleStart: 0.88 },
  turn: { anticipationEnd: 0.2, contactStart: 0.48, contactEnd: 0.6, settleStart: 0.82 },
  look_at: { anticipationEnd: 0.16, contactStart: 0.46, contactEnd: 0.62, settleStart: 0.82 },
  pick_up: { anticipationEnd: 0.2, contactStart: 0.56, contactEnd: 0.72, settleStart: 0.9 },
  hold_object: { anticipationEnd: 0.08, contactStart: 0.28, contactEnd: 0.72, settleStart: 0.9 },
  open_close: { anticipationEnd: 0.18, contactStart: 0.48, contactEnd: 0.7, settleStart: 0.88 },
  hand_over: { anticipationEnd: 0.18, contactStart: 0.56, contactEnd: 0.76, settleStart: 0.92 },
  point: { anticipationEnd: 0.16, contactStart: 0.48, contactEnd: 0.7, settleStart: 0.88 },
  react: { anticipationEnd: 0.08, contactStart: 0.22, contactEnd: 0.42, settleStart: 0.78 },
  think: { anticipationEnd: 0.12, contactStart: 0.32, contactEnd: 0.68, settleStart: 0.86 },
  surprise: { anticipationEnd: 0.04, contactStart: 0.18, contactEnd: 0.38, settleStart: 0.76 },
  fear: { anticipationEnd: 0.08, contactStart: 0.2, contactEnd: 0.54, settleStart: 0.82 },
  sadness: { anticipationEnd: 0.16, contactStart: 0.36, contactEnd: 0.62, settleStart: 0.9 },
  excitement: { anticipationEnd: 0.08, contactStart: 0.24, contactEnd: 0.48, settleStart: 0.8 },
  interact: { anticipationEnd: 0.18, contactStart: 0.5, contactEnd: 0.72, settleStart: 0.9 },
};

const clamp01 = (n: number) => Math.max(0, Math.min(1, Number.isFinite(n) ? n : 0));
const smooth = (n: number) => { const t = clamp01(n); return t * t * (3 - 2 * t); };
const ramp = (p: number, a: number, b: number) => smooth((p - a) / Math.max(0.001, b - a));

/**
 * Converts a beat into animator-friendly acting phases. The phase windows are
 * action-specific so a pickup has a reach/contact/secure rhythm while a
 * reaction has a fast hit and longer recovery. All outputs are frame deterministic.
 */
export function evaluatePerformanceBeat(action: BeatAction | undefined, progress: number): PerformanceSample {
  const p = clamp01(progress);
  const w = action ? WINDOWS[action] : undefined;
  if (!w) return { phase: "settle", phaseProgress: p, anticipation: 0, drive: 0, contact: 0, recovery: 0, settle: 1, overshoot: 0 };

  const anticipation = 1 - ramp(p, 0, w.anticipationEnd);
  const drive = ramp(p, w.anticipationEnd * 0.55, w.contactStart);
  const contact = ramp(p, w.contactStart, w.contactEnd) * (1 - ramp(p, w.contactEnd, w.settleStart));
  const recovery = ramp(p, w.contactEnd, w.settleStart) * (1 - ramp(p, w.settleStart, 1));
  const settle = ramp(p, w.settleStart, 1);
  const overshoot = action === "surprise" || action === "excitement" || action === "react"
    ? Math.sin(Math.PI * clamp01((p - w.contactStart) / Math.max(0.001, w.settleStart - w.contactStart))) * (1 - settle)
    : 0;

  let phase: PerformancePhase = "action";
  let phaseStart = w.anticipationEnd;
  let phaseEnd = w.contactStart;
  if (p < w.anticipationEnd) { phase = "anticipation"; phaseStart = 0; phaseEnd = w.anticipationEnd; }
  else if (p < w.contactStart) { phase = "action"; phaseStart = w.anticipationEnd; phaseEnd = w.contactStart; }
  else if (p < w.contactEnd) { phase = "contact"; phaseStart = w.contactStart; phaseEnd = w.contactEnd; }
  else if (p < w.settleStart) { phase = "recovery"; phaseStart = w.contactEnd; phaseEnd = w.settleStart; }
  else { phase = "settle"; phaseStart = w.settleStart; phaseEnd = 1; }

  return {
    phase,
    phaseProgress: clamp01((p - phaseStart) / Math.max(0.001, phaseEnd - phaseStart)),
    anticipation,
    drive,
    contact,
    recovery,
    settle,
    overshoot,
  };
}
