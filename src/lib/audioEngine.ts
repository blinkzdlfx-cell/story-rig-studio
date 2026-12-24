import type { AudioMixSettings, MusicMood, Project, Scene, SfxCue } from "../types";
import { inferCharacterSpecies } from "./animalRigs";
import { hasCageProp } from "./propRenderer";

export const MUSIC_MOOD_OPTIONS: { id: MusicMood; label: string; desc: string }[] = [
  { id: "warm", label: "Warm story", desc: "Gentle acoustic chords" },
  { id: "playful", label: "Playful cartoon", desc: "Bouncy upbeat melody" },
  { id: "comedy", label: "Light comedy", desc: "Pizzicato quirk" },
  { id: "calm", label: "Calm ambient", desc: "Soft floating pads" },
  { id: "suspense", label: "Suspense", desc: "Subtle tense pulse" },
  { id: "none", label: "No music", desc: "Voice & SFX only" },
];

/** Infers an appropriate background music mood from a project's title, synopsis, and tone. */
export function inferMusicMood(project: Pick<Project, "title" | "synopsis" | "prompt" | "audioMix">): MusicMood {
  if (project.audioMix?.musicMood) return project.audioMix.musicMood;
  const text = `${project.title} ${project.synopsis} ${project.prompt}`.toLowerCase();
  if (/\b(mystery|secret|dark|scary|danger|trap|prison|cage|escape|chase|storm|night)\b/.test(text)) {
    return "suspense";
  }
  if (/\b(funny|silly|laugh|joke|prank|goofy|comedy|cheese|clumsy|oops)\b/.test(text)) {
    return "comedy";
  }
  if (/\b(happy|adventure|play|fun|party|dance|friend|cartoon|magic|puppy|kitten)\b/.test(text)) {
    return "playful";
  }
  if (/\b(calm|peace|sleep|nature|documentary|history|learn|science|gentle)\b/.test(text)) {
    return "calm";
  }
  return "warm";
}

/** Picks a crisp cartoon SFX cue for a scene based on explicit cue, poses, emotions, and props. */
export function inferSceneSfx(scene: Scene, project?: Project, sceneIndex = 0): SfxCue {
  if (scene.sfxCue) return scene.sfxCue;

  const ctxText = `${scene.title} ${scene.narrationText} ${scene.background.props.join(" ")}`.toLowerCase();
  if (scene.background.preset === "rainy_alley" || /\b(rain|storm|drizzle)\b/.test(ctxText)) {
    return "rain";
  }
  if (
    hasCageProp(scene.background.props) ||
    /\b(cage|lock|latch|bars|door shut|trapped)\b/.test(ctxText)
  ) {
    return "latch";
  }
  if (
    scene.activeCharacters.some((c) => c.pose === "excited") ||
    /\b(jump|hop|bounce|boing|leap)\b/.test(ctxText)
  ) {
    return "boing";
  }
  if (
    scene.activeCharacters.some((c) => c.emotion === "surprised") ||
    /\b(magic|sparkle|shine|wow|discover|gold|treasure)\b/.test(ctxText)
  ) {
    return "sparkle";
  }
  if (scene.activeCharacters.some((c) => c.pose === "walk")) {
    return "footstep";
  }
  if (/\b(fall|crash|bang|boom|drop|slam|thud)\b/.test(ctxText)) {
    return "thud";
  }
  if (
    (scene.background.preset === "forest_clearing" || scene.background.preset === "meadow_hills") &&
    scene.background.timeOfDay !== "night"
  ) {
    return "birds";
  }
  if (
    project?.characters.some((c) => inferCharacterSpecies(c) === "bird") &&
    scene.activeCharacters.some((a) => {
      const ch = project.characters.find((c) => c.id === a.characterId);
      return ch && inferCharacterSpecies(ch) === "bird";
    })
  ) {
    return "birds";
  }
  if (sceneIndex === 0) return "ding";
  if (scene.activeCharacters.some((c) => c.emotion === "happy")) return "pop";
  return "whoosh";
}

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

interface MoodPattern {
  tempoBpm: number;
  notes: number[]; // MIDI note numbers per 8th-note step (0 = rest)
  bass: number[]; // MIDI bass per bar (4 steps = 1 bar)
  wave: OscillatorType;
  bassWave: OscillatorType;
  cutoffHz: number;
  pluck: boolean;
}

const MOOD_PATTERNS: Record<Exclude<MusicMood, "none">, MoodPattern> = {
  warm: {
    tempoBpm: 94,
    notes: [60, 64, 67, 72, 67, 64, 62, 67, 69, 64, 60, 64, 65, 69, 72, 69],
    bass: [48, 43, 45, 41],
    wave: "triangle",
    bassWave: "sine",
    cutoffHz: 1150,
    pluck: true,
  },
  playful: {
    tempoBpm: 122,
    notes: [67, 71, 74, 0, 72, 69, 67, 0, 69, 72, 76, 74, 71, 67, 62, 0],
    bass: [43, 48, 45, 50],
    wave: "triangle",
    bassWave: "triangle",
    cutoffHz: 1650,
    pluck: true,
  },
  comedy: {
    tempoBpm: 116,
    notes: [64, 0, 67, 0, 72, 71, 69, 0, 65, 0, 69, 0, 74, 72, 71, 67],
    bass: [48, 45, 41, 43],
    wave: "square",
    bassWave: "triangle",
    cutoffHz: 950,
    pluck: true,
  },
  calm: {
    tempoBpm: 68,
    notes: [60, 0, 64, 0, 67, 0, 71, 0, 62, 0, 65, 0, 69, 0, 67, 0],
    bass: [48, 45, 41, 43],
    wave: "sine",
    bassWave: "sine",
    cutoffHz: 850,
    pluck: false,
  },
  suspense: {
    tempoBpm: 102,
    notes: [57, 0, 60, 59, 57, 0, 56, 0, 57, 0, 60, 63, 62, 60, 59, 0],
    bass: [45, 44, 45, 40],
    wave: "triangle",
    bassWave: "sawtooth",
    cutoffHz: 680,
    pluck: true,
  },
};

/**
 * Schedules a seamless procedural music bed onto any AudioContext or OfflineAudioContext
 * between `startTime` and `startTime + durationSec`, routed cleanly through `destination`.
 */
export function scheduleProceduralMusic(
  ctx: BaseAudioContext,
  destination: AudioNode,
  mood: MusicMood,
  startTime: number,
  durationSec: number
): { nodes: AudioNode[] } {
  if (mood === "none" || durationSec <= 0.1) return { nodes: [] };

  const pattern = MOOD_PATTERNS[mood];
  const nodes: AudioNode[] = [];
  const stepSec = 60 / pattern.tempoBpm / 2; // 8th notes
  const barSec = stepSec * 4;

  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(pattern.cutoffHz, startTime);
  filter.Q.setValueAtTime(0.8, startTime);
  filter.connect(destination);
  nodes.push(filter);

  const totalSteps = Math.ceil(durationSec / stepSec);
  for (let i = 0; i < totalSteps; i++) {
    const t = startTime + i * stepSec;
    if (t >= startTime + durationSec) break;
    const note = pattern.notes[i % pattern.notes.length];
    if (note > 0) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = pattern.wave;
      osc.frequency.setValueAtTime(midiToHz(note), t);

      const noteLen = pattern.pluck ? stepSec * 0.85 : stepSec * 1.9;
      const peak = pattern.wave === "square" ? 0.14 : 0.24;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(peak, t + (pattern.pluck ? 0.015 : 0.09));
      gain.gain.exponentialRampToValueAtTime(0.0001, t + noteLen);

      osc.connect(gain);
      gain.connect(filter);
      osc.start(t);
      osc.stop(t + noteLen + 0.02);
      nodes.push(osc, gain);
    }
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
    const peak = pattern.bassWave === "sawtooth" ? 0.09 : 0.18;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(peak, t + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.12, len));

    osc.connect(gain);
    gain.connect(filter);
    osc.start(t);
    osc.stop(t + len + 0.02);
    nodes.push(osc, gain);
  }

  return { nodes };
}

function createNoiseBuffer(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

/** Plays a crisp, expressive procedural cartoon SFX cue at `atTime`. */
export function triggerCartoonSfx(
  ctx: BaseAudioContext,
  destination: AudioNode,
  cue: SfxCue,
  atTime: number
): void {
  if (!cue || cue === "none") return;

  switch (cue) {
    case "whoosh": {
      const src = ctx.createBufferSource();
      src.buffer = createNoiseBuffer(ctx, 0.34);
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.Q.setValueAtTime(2.2, atTime);
      filter.frequency.setValueAtTime(320, atTime);
      filter.frequency.exponentialRampToValueAtTime(1900, atTime + 0.14);
      filter.frequency.exponentialRampToValueAtTime(260, atTime + 0.32);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, atTime);
      gain.gain.linearRampToValueAtTime(0.28, atTime + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, atTime + 0.33);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(destination);
      src.start(atTime);
      src.stop(atTime + 0.35);
      break;
    }
    case "boing": {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(180, atTime);
      osc.frequency.exponentialRampToValueAtTime(520, atTime + 0.1);
      osc.frequency.exponentialRampToValueAtTime(250, atTime + 0.22);
      osc.frequency.exponentialRampToValueAtTime(390, atTime + 0.32);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, atTime);
      gain.gain.linearRampToValueAtTime(0.32, atTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, atTime + 0.42);
      osc.connect(gain);
      gain.connect(destination);
      osc.start(atTime);
      osc.stop(atTime + 0.44);
      break;
    }
    case "sparkle": {
      [1046.5, 1318.5, 1567.9, 2093.0].forEach((freq, i) => {
        const t = atTime + i * 0.055;
        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, t);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.18, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
        osc.connect(gain);
        gain.connect(destination);
        osc.start(t);
        osc.stop(t + 0.34);
      });
      break;
    }
    case "pop": {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(360, atTime);
      osc.frequency.exponentialRampToValueAtTime(760, atTime + 0.08);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, atTime);
      gain.gain.linearRampToValueAtTime(0.28, atTime + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, atTime + 0.14);
      osc.connect(gain);
      gain.connect(destination);
      osc.start(atTime);
      osc.stop(atTime + 0.16);
      break;
    }
    case "footstep": {
      for (let i = 0; i < 3; i++) {
        const t = atTime + i * 0.22;
        const osc = ctx.createOscillator();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(115 - i * 8, t);
        osc.frequency.exponentialRampToValueAtTime(48, t + 0.07);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.22, t + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
        osc.connect(gain);
        gain.connect(destination);
        osc.start(t);
        osc.stop(t + 0.11);
      }
      break;
    }
    case "latch": {
      // Metallic iron cage latch clink
      [980, 1480].forEach((freq, i) => {
        const t = atTime + i * 0.07;
        const osc = ctx.createOscillator();
        osc.type = "square";
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.72, t + 0.09);
        const filter = ctx.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.setValueAtTime(freq, t);
        filter.Q.setValueAtTime(5, t);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.22, t + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(destination);
        osc.start(t);
        osc.stop(t + 0.16);
      });
      break;
    }
    case "thud": {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(140, atTime);
      osc.frequency.exponentialRampToValueAtTime(38, atTime + 0.22);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, atTime);
      gain.gain.linearRampToValueAtTime(0.42, atTime + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, atTime + 0.28);
      osc.connect(gain);
      gain.connect(destination);
      osc.start(atTime);
      osc.stop(atTime + 0.3);
      break;
    }
    case "ding": {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(880, atTime);
      const over = ctx.createOscillator();
      over.type = "triangle";
      over.frequency.setValueAtTime(1760, atTime);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, atTime);
      gain.gain.linearRampToValueAtTime(0.22, atTime + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, atTime + 0.55);
      osc.connect(gain);
      over.connect(gain);
      gain.connect(destination);
      osc.start(atTime);
      over.start(atTime);
      osc.stop(atTime + 0.58);
      over.stop(atTime + 0.58);
      break;
    }
    case "rain": {
      const src = ctx.createBufferSource();
      src.buffer = createNoiseBuffer(ctx, 1.8);
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(1800, atTime);
      filter.Q.setValueAtTime(0.5, atTime);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, atTime);
      gain.gain.linearRampToValueAtTime(0.08, atTime + 0.25);
      gain.gain.linearRampToValueAtTime(0.08, atTime + 1.35);
      gain.gain.exponentialRampToValueAtTime(0.0001, atTime + 1.78);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(destination);
      src.start(atTime);
      src.stop(atTime + 1.8);
      break;
    }
    case "birds": {
      [0, 0.22].forEach((offset) => {
        const t = atTime + offset;
        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.setValueAtTime(2100, t);
        osc.frequency.exponentialRampToValueAtTime(3100, t + 0.06);
        osc.frequency.exponentialRampToValueAtTime(1950, t + 0.14);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.09, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
        osc.connect(gain);
        gain.connect(destination);
        osc.start(t);
        osc.stop(t + 0.18);
      });
      break;
    }
  }
}

/**
 * Computes smooth ducking gain curve for background music based on speech windows.
 * Dips smoothly to ~28% while a narrator/character speaks and rises between scenes.
 */
export function applyVoiceDuckingEnvelope(
  musicGainParam: AudioParam,
  baseVolume: number,
  duckingEnabled: boolean,
  startAudioTime: number,
  speechWindows: { startOffset: number; endOffset: number }[]
): void {
  const safeBase = Math.max(0.0001, baseVolume);
  const ducked = duckingEnabled ? Math.max(0.0001, safeBase * 0.28) : safeBase;

  musicGainParam.setValueAtTime(safeBase, startAudioTime);
  if (!duckingEnabled || speechWindows.length === 0) return;

  for (const win of speechWindows) {
    const t0 = startAudioTime + Math.max(0, win.startOffset);
    const t1 = startAudioTime + Math.max(win.startOffset + 0.1, win.endOffset);
    musicGainParam.setTargetAtTime(ducked, t0, 0.08);
    musicGainParam.setTargetAtTime(safeBase, t1, 0.18);
  }
}

/** Helper to read safe audio mix settings for any project (legacy-safe defaults). */
export function resolveAudioMix(project: Project): AudioMixSettings {
  return {
    musicMood: inferMusicMood(project),
    voiceVolume: project.audioMix?.voiceVolume ?? 1,
    musicVolume: project.audioMix?.musicVolume ?? 0.28,
    sfxVolume: project.audioMix?.sfxVolume ?? 0.48,
    duckingEnabled: project.audioMix?.duckingEnabled ?? true,
  };
}
