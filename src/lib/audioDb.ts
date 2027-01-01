import type { WordTimestamp } from "../types";
import { buildEstimatedWordTimestamps } from "./timeline";

const DB_NAME = "storyrig_v2_audio";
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

export async function deleteAudioClips(keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    for (const k of keys) store.delete(k);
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
 * Measures real audio duration and aligns narration words to detected speech boundaries.
 * (In GitHub Actions exports, OpenAI Whisper replaces this with exact phoneme-aligned words.)
 */
export async function analyzeAudioBlob(
  blob: Blob,
  narrationText: string
): Promise<{ durationSec: number; wordTimestamps: WordTimestamp[] }> {
  const arrayBuffer = await blob.arrayBuffer();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const channel = decoded.getChannelData(0);
    const sr = decoded.sampleRate;
    const durationSec = Math.max(0.5, decoded.duration);

    // Find first & last speech energy window so word timing matches real pauses
    const win = Math.max(1, Math.floor(sr * 0.04));
    let peak = 0.01;
    const rmsList: number[] = [];
    for (let i = 0; i < channel.length; i += win) {
      let sq = 0;
      const end = Math.min(channel.length, i + win);
      for (let j = i; j < end; j++) sq += channel[j] * channel[j];
      const rms = Math.sqrt(sq / Math.max(1, end - i));
      rmsList.push(rms);
      if (rms > peak) peak = rms;
    }
    const threshold = peak * 0.09;
    let firstIdx = rmsList.findIndex((v) => v >= threshold);
    let lastIdx = rmsList.length - 1;
    while (lastIdx > 0 && rmsList[lastIdx] < threshold) lastIdx--;
    if (firstIdx < 0) firstIdx = 0;

    const speechStart = Math.max(0.03, firstIdx * 0.04);
    const speechEnd = Math.min(durationSec - 0.04, Math.max(speechStart + 0.4, (lastIdx + 1) * 0.04));

    const words = narrationText.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      return { durationSec: Number(durationSec.toFixed(2)), wordTimestamps: [] };
    }
    const weights = words.map((w) => {
      const letters = w.replace(/[^a-zA-Z0-9]/g, "").length;
      const pause = /[.!?]$/.test(w) ? 2.6 : /[,;:—-]$/.test(w) ? 1.35 : 0;
      return Math.max(1.6, letters + 1.1 + pause);
    });
    const totalW = weights.reduce((a, b) => a + b, 0) || 1;
    const span = Math.max(0.35, speechEnd - speechStart);
    let cursor = speechStart;
    const wordTimestamps = words.map((word, i) => {
      const seg = (weights[i] / totalW) * span;
      const entry = {
        word,
        startSec: Number(cursor.toFixed(3)),
        endSec: Number((cursor + seg).toFixed(3)),
      };
      cursor += seg;
      return entry;
    });

    return {
      durationSec: Number(durationSec.toFixed(2)),
      wordTimestamps: wordTimestamps.length > 0 ? wordTimestamps : buildEstimatedWordTimestamps(narrationText, durationSec),
    };
  } finally {
    await ctx.close().catch(() => undefined);
  }
}
