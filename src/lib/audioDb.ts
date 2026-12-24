import type { VisemeCue, VisemeShape } from "../types";

const DB_NAME = "storyrig_audio_db";
const STORE_NAME = "clips";
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveAudioClip(key: string, blob: Blob): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(blob, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getAudioClip(key: string): Promise<Blob | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const req = tx.objectStore(STORE_NAME).get(key);
    req.onsuccess = () => resolve((req.result as Blob) ?? null);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteAudioClip(key: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteAudioClips(keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    for (const k of keys) {
      store.delete(k);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function base64ToBlob(base64: string, mimeType = "audio/wav"): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

/**
 * Decodes real audio data and analyzes frame-level RMS amplitude + zero-crossing rate
 * to produce Rhubarb-compatible viseme cues aligned to the actual voiceover timing.
 */
export async function extractVisemesFromBlob(
  blob: Blob
): Promise<{ durationSec: number; visemes: VisemeCue[] }> {
  const arrayBuffer = await blob.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const channel = audioBuffer.getChannelData(0);
    const sampleRate = audioBuffer.sampleRate;
    const durationSec = Math.max(0.5, audioBuffer.duration);

    const frameSec = 0.065; // ~15 viseme samples/sec
    const samplesPerFrame = Math.floor(sampleRate * frameSec);
    const totalFrames = Math.ceil(channel.length / samplesPerFrame);

    let peakRms = 0.01;
    const rmsValues: number[] = [];
    const zcrValues: number[] = [];

    for (let f = 0; f < totalFrames; f++) {
      const start = f * samplesPerFrame;
      const end = Math.min(channel.length, start + samplesPerFrame);
      let sumSq = 0;
      let crossings = 0;
      for (let i = start; i < end; i++) {
        const s = channel[i];
        sumSq += s * s;
        if (i > start && (s >= 0) !== (channel[i - 1] >= 0)) crossings++;
      }
      const len = Math.max(1, end - start);
      const rms = Math.sqrt(sumSq / len);
      rmsValues.push(rms);
      zcrValues.push(crossings / len);
      if (rms > peakRms) peakRms = rms;
    }

    const visemes: VisemeCue[] = [];
    let currentShape: VisemeShape = "X";
    let cueStart = 0;

    for (let f = 0; f < totalFrames; f++) {
      const norm = rmsValues[f] / peakRms;
      const zcr = zcrValues[f];
      let next: VisemeShape;

      if (norm < 0.08) {
        next = "X"; // Silence
      } else if (norm < 0.19) {
        next = "A"; // Closed lips / soft consonant
      } else if (norm < 0.34) {
        next = zcr > 0.16 ? "B" : "G"; // Sibilant/teeth vs soft F/V
      } else if (norm < 0.54) {
        next = zcr > 0.12 ? "C" : "E"; // Open E vs rounded O
      } else if (norm < 0.72) {
        next = zcr > 0.09 ? "H" : "F"; // L/liquid vs puckered OO
      } else {
        next = "D"; // Wide open AH
      }

      const t = f * frameSec;
      if (next !== currentShape) {
        if (t > cueStart) {
          visemes.push({
            startSec: Number(cueStart.toFixed(3)),
            endSec: Number(t.toFixed(3)),
            mouthShape: currentShape,
          });
        }
        currentShape = next;
        cueStart = t;
      }
    }

    if (durationSec > cueStart) {
      visemes.push({
        startSec: Number(cueStart.toFixed(3)),
        endSec: Number(durationSec.toFixed(3)),
        mouthShape: currentShape,
      });
    }

    return { durationSec: Number(durationSec.toFixed(2)), visemes };
  } finally {
    await ctx.close().catch(() => undefined);
  }
}
