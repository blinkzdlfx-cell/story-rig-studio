import type { MusicMood, SfxCue } from "../types";

export const MUSIC_MOOD_OPTIONS: { id: MusicMood; label: string; desc: string }[] = [
  { id: "warm", label: "Warm", desc: "Gentle acoustic feel" },
  { id: "playful", label: "Playful", desc: "Bouncy upbeat pulse" },
  { id: "comedy", label: "Quirky", desc: "Light pizzicato bounce" },
  { id: "calm", label: "Calm", desc: "Soft floating chords" },
  { id: "suspense", label: "Tense", desc: "Subtle mystery pulse" },
  { id: "none", label: "Off", desc: "Voice & SFX only" },
];

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

const MOOD_PATTERNS: Record<
  Exclude<MusicMood, "none">,
  {
    bpm: number;
    notes: number[];
    bass: number[];
    wave: OscillatorType;
    bassWave: OscillatorType;
    cutoffHz: number;
    pluck: boolean;
  }
> = {
  warm: {
    bpm: 94,
    notes: [60, 64, 67, 72, 67, 64, 62, 67, 69, 64, 60, 64, 65, 69, 72, 69],
    bass: [48, 43, 45, 41],
    wave: "triangle",
    bassWave: "sine",
    cutoffHz: 1150,
    pluck: true,
  },
  playful: {
    bpm: 122,
    notes: [67, 71, 74, 0, 72, 69, 67, 0, 69, 72, 76, 74, 71, 67, 62, 0],
    bass: [43, 48, 45, 50],
    wave: "triangle",
    bassWave: "triangle",
    cutoffHz: 1650,
    pluck: true,
  },
  comedy: {
    bpm: 116,
    notes: [64, 0, 67, 0, 72, 71, 69, 0, 65, 0, 69, 0, 74, 72, 71, 67],
    bass: [48, 45, 41, 43],
    wave: "square",
    bassWave: "triangle",
    cutoffHz: 950,
    pluck: true,
  },
  calm: {
    bpm: 68,
    notes: [60, 0, 64, 0, 67, 0, 71, 0, 62, 0, 65, 0, 69, 0, 67, 0],
    bass: [48, 45, 41, 43],
    wave: "sine",
    bassWave: "sine",
    cutoffHz: 850,
    pluck: false,
  },
  suspense: {
    bpm: 102,
    notes: [57, 0, 60, 59, 57, 0, 56, 0, 57, 0, 60, 63, 62, 60, 59, 0],
    bass: [45, 44, 45, 40],
    wave: "triangle",
    bassWave: "sawtooth",
    cutoffHz: 680,
    pluck: true,
  },
};

export function scheduleProceduralMusic(
  ctx: BaseAudioContext,
  destination: AudioNode,
  mood: MusicMood,
  startTime: number,
  durationSec: number
): void {
  if (mood === "none" || durationSec <= 0.1) return;
  const pattern = MOOD_PATTERNS[mood];
  const stepSec = 60 / pattern.bpm / 2;
  const barSec = stepSec * 4;

  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(pattern.cutoffHz, startTime);
  filter.Q.setValueAtTime(0.8, startTime);
  filter.connect(destination);

  const totalSteps = Math.ceil(durationSec / stepSec);
  for (let i = 0; i < totalSteps; i++) {
    const t = startTime + i * stepSec;
    if (t >= startTime + durationSec) break;
    const note = pattern.notes[i % pattern.notes.length];
    if (note <= 0) continue;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = pattern.wave;
    osc.frequency.setValueAtTime(midiToHz(note), t);
    const len = pattern.pluck ? stepSec * 0.85 : stepSec * 1.9;
    const peak = pattern.wave === "square" ? 0.12 : 0.22;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(peak, t + (pattern.pluck ? 0.015 : 0.09));
    gain.gain.exponentialRampToValueAtTime(0.0001, t + len);
    osc.connect(gain);
    gain.connect(filter);
    osc.start(t);
    osc.stop(t + len + 0.02);
  }

  const totalBars = Math.ceil(durationSec / barSec);
  for (let b = 0; b < totalBars; b++) {
    const t = startTime + b * barSec;
    if (t >= startTime + durationSec) break;
    const bassNote = pattern.bass[b % pattern.bass.length];
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = pattern.bassWave;
    osc.frequency.setValueAtTime(midiToHz(bassNote), t);
    const len = Math.min(barSec * 0.94, startTime + durationSec - t);
    const peak = pattern.bassWave === "sawtooth" ? 0.08 : 0.16;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(peak, t + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.12, len));
    osc.connect(gain);
    gain.connect(filter);
    osc.start(t);
    osc.stop(t + len + 0.02);
  }
}

function noiseBuffer(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const n = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

export function triggerSfxCue(
  ctx: BaseAudioContext,
  destination: AudioNode,
  cue: SfxCue,
  atTime: number
): void {
  if (!cue || cue === "none") return;
  if (cue === "whoosh") {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx, 0.34);
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(340, atTime);
    filter.frequency.exponentialRampToValueAtTime(1850, atTime + 0.14);
    filter.frequency.exponentialRampToValueAtTime(260, atTime + 0.32);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, atTime);
    gain.gain.linearRampToValueAtTime(0.24, atTime + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, atTime + 0.33);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(destination);
    src.start(atTime);
    src.stop(atTime + 0.35);
    return;
  }
  if (cue === "sparkle") {
    [1046.5, 1318.5, 1567.9, 2093.0].forEach((freq, i) => {
      const t = atTime + i * 0.055;
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.16, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      osc.connect(gain);
      gain.connect(destination);
      osc.start(t);
      osc.stop(t + 0.32);
    });
    return;
  }
  if (cue === "ding") {
    [880, 1760].forEach((freq) => {
      const osc = ctx.createOscillator();
      osc.type = freq === 880 ? "sine" : "triangle";
      osc.frequency.setValueAtTime(freq, atTime);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, atTime);
      gain.gain.linearRampToValueAtTime(freq === 880 ? 0.16 : 0.09, atTime + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, atTime + 0.52);
      osc.connect(gain);
      gain.connect(destination);
      osc.start(atTime);
      osc.stop(atTime + 0.55);
    });
    return;
  }
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = cue === "thud" ? "sine" : cue === "latch" ? "square" : "sine";
  const fStart = cue === "boing" ? 180 : cue === "thud" ? 140 : cue === "footstep" ? 110 : 380;
  const fEnd = cue === "boing" ? 420 : cue === "thud" ? 38 : cue === "footstep" ? 46 : 780;
  const dur = cue === "boing" ? 0.34 : cue === "thud" ? 0.26 : 0.14;
  osc.frequency.setValueAtTime(fStart, atTime);
  osc.frequency.exponentialRampToValueAtTime(fEnd, atTime + dur * 0.8);
  gain.gain.setValueAtTime(0.0001, atTime);
  gain.gain.linearRampToValueAtTime(cue === "thud" ? 0.36 : 0.24, atTime + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, atTime + dur);
  osc.connect(gain);
  gain.connect(destination);
  osc.start(atTime);
  osc.stop(atTime + dur + 0.02);
}

export function applyVoiceDucking(
  param: AudioParam,
  baseVolume: number,
  duckingEnabled: boolean,
  startAudioTime: number,
  speechWindows: { startOffset: number; endOffset: number }[]
): void {
  const base = Math.max(0.0001, baseVolume);
  const ducked = duckingEnabled ? Math.max(0.0001, base * 0.28) : base;
  param.setValueAtTime(base, startAudioTime);
  if (!duckingEnabled || speechWindows.length === 0) return;
  for (const w of speechWindows) {
    param.setTargetAtTime(ducked, startAudioTime + Math.max(0, w.startOffset), 0.08);
    param.setTargetAtTime(base, startAudioTime + Math.max(w.startOffset + 0.1, w.endOffset), 0.18);
  }
}
