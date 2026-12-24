import { useCallback, useEffect, useRef, useState } from "react";

export type VoiceState = "idle" | "listening";

// Minimal ambient typing for Web Speech API (Chrome, Edge, Safari, Android Chrome)
interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  0: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionErrorEventLike {
  error: string;
}
interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function isAndroidBrowser(): boolean {
  return typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);
}

function normalizeToken(word: string): string {
  return word
    .toLowerCase()
    .replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, "");
}

/**
 * Joins two speech segments while eliminating every known Web Speech API
 * duplication bug:
 *  1. Cumulative prefix re-emissions (common on Android Chrome)
 *  2. Verbatim repeated final chunks
 *  3. Overlapping tail-to-head phrases across pauses/restarts
 *
 * Internal repeated words inside a single chunk (e.g. "very very") are never touched.
 */
export function mergeTranscriptSegments(existing: string, incoming: string): string {
  const left = existing.trim().replace(/\s+/g, " ");
  const right = incoming.trim().replace(/\s+/g, " ");
  if (!right) return left;
  if (!left) return right;

  const leftWords = left.split(" ");
  const rightWords = right.split(" ");
  const leftNorm = leftWords.map(normalizeToken);
  const rightNorm = rightWords.map(normalizeToken);

  const lLen = leftNorm.length;
  const rLen = rightNorm.length;

  // Guard against punctuation-only segments
  if (rightNorm.every((t) => !t)) return left;
  if (leftNorm.every((t) => !t)) return right;

  // 1. Exact duplicate or tail already contains the incoming chunk verbatim
  if (rLen <= lLen) {
    let tailMatches = true;
    for (let i = 0; i < rLen; i++) {
      if (leftNorm[lLen - rLen + i] !== rightNorm[i]) {
        tailMatches = false;
        break;
      }
    }
    if (tailMatches) {
      return left;
    }
  }

  // 2. Cumulative replacement: incoming chunk re-emits all of `left` plus new words
  if (rLen > lLen) {
    let prefixMatches = true;
    for (let i = 0; i < lLen; i++) {
      if (rightNorm[i] !== leftNorm[i]) {
        prefixMatches = false;
        break;
      }
    }
    if (prefixMatches) {
      return right;
    }
  }

  // 3. Longest suffix-of-left === prefix-of-right overlap (handles restart stutters)
  const maxOverlap = Math.min(lLen, rLen);
  for (let overlap = maxOverlap; overlap >= 1; overlap--) {
    let matches = true;
    for (let i = 0; i < overlap; i++) {
      const a = leftNorm[lLen - overlap + i];
      const b = rightNorm[i];
      if (!a || !b || a !== b) {
        matches = false;
        break;
      }
    }
    if (matches) {
      const remainder = rightWords.slice(overlap);
      return remainder.length > 0 ? `${left} ${remainder.join(" ")}` : left;
    }
  }

  // 4. Recent-tail duplicate check for multi-word phrases (Android sometimes emits an earlier phrase)
  if (rLen >= 2 && lLen >= rLen) {
    const searchStart = Math.max(0, lLen - 16);
    for (let start = lLen - rLen; start >= searchStart; start--) {
      let exact = true;
      for (let i = 0; i < rLen; i++) {
        if (leftNorm[start + i] !== rightNorm[i]) {
          exact = false;
          break;
        }
      }
      if (exact) {
        return left;
      }
    }
  }

  return `${left} ${right}`;
}

function joinBaseAndDictation(base: string, dictation: string): string {
  const b = base.trimEnd();
  const d = dictation.trim();
  if (!b) return d;
  if (!d) return b;
  return `${b} ${d}`;
}

interface UseLiveDictationOptions {
  /** Called continuously as you speak with the committed + interim full draft text. */
  onLiveText: (nextText: string) => void;
  /** Returns the current composer text right before starting so we append cleanly. */
  getInitialText: () => string;
  onNotify: (msg: string, tone?: "info" | "success" | "error") => void;
}

export function useVoiceRecorder({
  onLiveText,
  getInitialText,
  onNotify,
}: UseLiveDictationOptions) {
  const [state, setState] = useState<VoiceState>("idle");
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const restartTimerRef = useRef<number | null>(null);

  // Keep latest callbacks in refs so active recognition sessions never hit stale closures
  const onLiveTextRef = useRef(onLiveText);
  const onNotifyRef = useRef(onNotify);
  const getInitialTextRef = useRef(getInitialText);
  useEffect(() => {
    onLiveTextRef.current = onLiveText;
    onNotifyRef.current = onNotify;
    getInitialTextRef.current = getInitialText;
  }, [getInitialText, onLiveText, onNotify]);

  // Lifecycle guards — stays listening until the user explicitly clicks Stop, Send, or Cancel
  const shouldKeepListeningRef = useRef<boolean>(false);
  const cancelledRef = useRef<boolean>(false);
  const fatalErrorRef = useRef<boolean>(false);
  const sessionStartedAtRef = useRef<number>(0);
  const sessionGotSpeechRef = useRef<boolean>(false);
  const consecutiveEmptyRestartsRef = useRef<number>(0);

  // Separate pre-existing typed text from live dictation so typed words are never altered
  const baseTextRef = useRef<string>("");
  const dictatedCommittedRef = useRef<string>("");
  const sessionMergedRef = useRef<string>("");
  const latestTextRef = useRef<string>("");

  const clearRestartTimer = useCallback(() => {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  }, []);

  const detachRecognition = useCallback((rec: SpeechRecognitionLike | null, abort: boolean) => {
    if (!rec) return;
    rec.onresult = null;
    rec.onerror = null;
    rec.onend = null;
    try {
      if (abort) rec.abort();
      else rec.stop();
    } catch {
      // ignore already-stopped errors
    }
  }, []);

  const buildCombinedDictation = useCallback(
    () => mergeTranscriptSegments(dictatedCommittedRef.current, sessionMergedRef.current),
    []
  );

  const emitCombinedText = useCallback(() => {
    const dictation = buildCombinedDictation();
    const full = joinBaseAndDictation(baseTextRef.current, dictation);
    latestTextRef.current = full;
    onLiveTextRef.current(full);
    return full;
  }, [buildCombinedDictation]);

  const commitActiveSession = useCallback(() => {
    if (sessionMergedRef.current) {
      dictatedCommittedRef.current = mergeTranscriptSegments(
        dictatedCommittedRef.current,
        sessionMergedRef.current
      );
      sessionMergedRef.current = "";
    }
    const full = joinBaseAndDictation(baseTextRef.current, dictatedCommittedRef.current);
    latestTextRef.current = full;
    return full;
  }, []);

  const spawnRecognition = useCallback(
    (Ctor: SpeechRecognitionCtor) => {
      if (!shouldKeepListeningRef.current || cancelledRef.current || fatalErrorRef.current) {
        return;
      }

      // Cleanly detach any previous instance before starting a new one
      if (recognitionRef.current) {
        const old = recognitionRef.current;
        recognitionRef.current = null;
        detachRecognition(old, true);
      }

      const rec = new Ctor();
      const android = isAndroidBrowser();

      // Critical fix: on Android Chrome, continuous=true triggers severe cumulative word duplication.
      // Single-utterance mode + silent auto-restart gives crisp, duplicate-free continuous dictation.
      rec.continuous = !android;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      rec.lang = navigator.language || "en-US";

      sessionMergedRef.current = "";
      sessionStartedAtRef.current = Date.now();
      sessionGotSpeechRef.current = false;

      rec.onresult = (event) => {
        if (recognitionRef.current !== rec || cancelledRef.current || !shouldKeepListeningRef.current) {
          return;
        }

        // Fold final segments and interim tail through the overlap-deduplicating merger
        let sessionFinal = "";
        let sessionInterim = "";

        for (let i = 0; i < event.results.length; i++) {
          const res = event.results[i];
          const raw = res?.[0]?.transcript;
          if (!raw || !raw.trim()) continue;
          if (res.isFinal) {
            sessionFinal = mergeTranscriptSegments(sessionFinal, raw);
          } else {
            sessionInterim = mergeTranscriptSegments(sessionInterim, raw);
          }
        }

        const nextSession = mergeTranscriptSegments(sessionFinal, sessionInterim);
        if (nextSession !== sessionMergedRef.current) {
          sessionMergedRef.current = nextSession;
          if (nextSession) {
            sessionGotSpeechRef.current = true;
            consecutiveEmptyRestartsRef.current = 0;
          }
          emitCombinedText();
        }
      };

      rec.onerror = (ev) => {
        if (recognitionRef.current !== rec || cancelledRef.current) return;
        if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
          fatalErrorRef.current = true;
          shouldKeepListeningRef.current = false;
          onNotifyRef.current(
            "Microphone permission was denied. Allow mic access and try again.",
            "error"
          );
        } else if (ev.error === "audio-capture") {
          fatalErrorRef.current = true;
          shouldKeepListeningRef.current = false;
          onNotifyRef.current("No microphone was detected on this device.", "error");
        } else if (ev.error === "network") {
          fatalErrorRef.current = true;
          shouldKeepListeningRef.current = false;
          onNotifyRef.current("Voice typing lost its network connection.", "error");
        }
        // Ignore "no-speech" and "aborted" so recognition stays active until user clicks Stop or Send
      };

      rec.onend = () => {
        if (recognitionRef.current !== rec) return;
        recognitionRef.current = null;

        if (cancelledRef.current) {
          setState("idle");
          return;
        }

        // Preserve any spoken text from this session before restarting
        const snapshot = commitActiveSession();
        onLiveTextRef.current(snapshot);

        if (shouldKeepListeningRef.current && !fatalErrorRef.current) {
          const elapsedMs = Date.now() - sessionStartedAtRef.current;
          if (!sessionGotSpeechRef.current && elapsedMs < 800) {
            consecutiveEmptyRestartsRef.current += 1;
          } else {
            consecutiveEmptyRestartsRef.current = 0;
          }

          // Progressive backoff if browser immediately closes empty sessions, crisp restart otherwise
          const delayMs = sessionGotSpeechRef.current
            ? android
              ? 80
              : 120
            : Math.min(1200, 220 + consecutiveEmptyRestartsRef.current * 150);

          clearRestartTimer();
          restartTimerRef.current = window.setTimeout(() => {
            restartTimerRef.current = null;
            if (!shouldKeepListeningRef.current || cancelledRef.current || fatalErrorRef.current) {
              setState("idle");
              return;
            }
            const NextCtor = getSpeechRecognitionCtor();
            if (NextCtor) {
              spawnRecognition(NextCtor);
            } else {
              shouldKeepListeningRef.current = false;
              setState("idle");
            }
          }, delayMs);
          return;
        }

        setState("idle");
      };

      try {
        recognitionRef.current = rec;
        rec.start();
        setState("listening");
      } catch {
        recognitionRef.current = null;
        if (shouldKeepListeningRef.current && !fatalErrorRef.current) {
          clearRestartTimer();
          restartTimerRef.current = window.setTimeout(() => {
            restartTimerRef.current = null;
            if (!shouldKeepListeningRef.current || cancelledRef.current || fatalErrorRef.current) {
              setState("idle");
              return;
            }
            const RetryCtor = getSpeechRecognitionCtor();
            if (RetryCtor) {
              spawnRecognition(RetryCtor);
            } else {
              shouldKeepListeningRef.current = false;
              setState("idle");
            }
          }, 300);
        } else {
          setState("idle");
          onNotifyRef.current("Could not start live voice typing. Please try again.", "error");
        }
      }
    },
    [clearRestartTimer, commitActiveSession, detachRecognition, emitCombinedText]
  );

  /** Stops listening and keeps all transcribed text in the composer WITHOUT sending. */
  const stopListening = useCallback((): string => {
    shouldKeepListeningRef.current = false;
    cancelledRef.current = false;
    clearRestartTimer();

    const finalDraft = commitActiveSession();
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    detachRecognition(rec, false);

    onLiveTextRef.current(finalDraft);
    setState("idle");
    return finalDraft;
  }, [clearRestartTimer, commitActiveSession, detachRecognition]);

  /** Cancels listening and restores whatever text was in the composer before recording started. */
  const cancelListening = useCallback(() => {
    shouldKeepListeningRef.current = false;
    cancelledRef.current = true;
    clearRestartTimer();

    const restoreText = baseTextRef.current;
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    detachRecognition(rec, true);

    dictatedCommittedRef.current = "";
    sessionMergedRef.current = "";
    latestTextRef.current = restoreText;
    onLiveTextRef.current(restoreText);
    setState("idle");
  }, [clearRestartTimer, detachRecognition]);

  const startListening = useCallback(() => {
    if (shouldKeepListeningRef.current) {
      stopListening();
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      onNotifyRef.current(
        "Live voice typing isn't supported in this browser. Try Chrome, Edge, or Safari.",
        "error"
      );
      return;
    }

    const initial = getInitialTextRef.current().trimEnd();
    baseTextRef.current = initial;
    dictatedCommittedRef.current = "";
    sessionMergedRef.current = "";
    latestTextRef.current = initial;

    shouldKeepListeningRef.current = true;
    cancelledRef.current = false;
    fatalErrorRef.current = false;
    consecutiveEmptyRestartsRef.current = 0;

    spawnRecognition(Ctor);
  }, [spawnRecognition, stopListening]);

  /** Syncs manual textarea edits made while listening so new speech appends cleanly without clobbering. */
  const syncExternalText = useCallback(
    (nextText: string) => {
      if (!shouldKeepListeningRef.current) {
        latestTextRef.current = nextText;
        return;
      }
      baseTextRef.current = nextText.trimEnd();
      dictatedCommittedRef.current = "";
      sessionMergedRef.current = "";
      latestTextRef.current = nextText;

      const Ctor = getSpeechRecognitionCtor();
      if (Ctor) {
        clearRestartTimer();
        restartTimerRef.current = window.setTimeout(() => {
          restartTimerRef.current = null;
          if (shouldKeepListeningRef.current && !cancelledRef.current && !fatalErrorRef.current) {
            spawnRecognition(Ctor);
          }
        }, 80);
      }
    },
    [clearRestartTimer, spawnRecognition]
  );

  const getLatestText = useCallback(() => latestTextRef.current, []);

  useEffect(() => {
    return () => {
      shouldKeepListeningRef.current = false;
      cancelledRef.current = true;
      clearRestartTimer();
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      detachRecognition(rec, true);
    };
  }, [clearRestartTimer, detachRecognition]);

  return {
    state,
    startListening,
    stopListening,
    cancelListening,
    syncExternalText,
    getLatestText,
  };
}
