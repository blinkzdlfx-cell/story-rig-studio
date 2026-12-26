import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  joinBaseAndDictation,
  mergeTranscriptSegments,
  polishUtterancePunctuation,
  stripFillerWords,
} from "../lib/speechTextCleanup";

export { mergeTranscriptSegments };

export type VoiceState = "idle" | "listening" | "finalizing";

// Minimal ambient typing for Web Speech API (Chrome, Android Chrome, Edge, Safari)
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

const FINALIZE_TIMEOUT_MS = 1500;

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

function polishFinalSegment(raw: string): string {
  return polishUtterancePunctuation(stripFillerWords(raw));
}

interface UseLiveDictationOptions {
  /** Called continuously as you speak with committed + raw interim full draft text. */
  onLiveText: (nextText: string) => void;
  /** Returns the current composer text right before starting so we append cleanly. */
  getInitialText: () => string;
  onNotify: (msg: string, tone?: "info" | "success" | "error") => void;
}

/**
 * Single-session free Web Speech dictation controller:
 *  - One tap = one clean session (ZERO auto-restart loops, ZERO repeated Android chimes)
 *  - Exclusive mic access (no competing audio capture)
 *  - Final-only filler removal & capitalization polish (no jumping interim text)
 *  - Seamless append with overlap/duplicate protection when tapping Mic again
 *  - Graceful wait-to-finish async stopListening() so Stop & Send catch every last word
 */
export function useVoiceRecorder({
  onLiveText,
  getInitialText,
  onNotify,
}: UseLiveDictationOptions) {
  const [state, setState] = useState<VoiceState>("idle");
  const [elapsedSec, setElapsedSec] = useState<number>(0);

  const onLiveTextRef = useRef(onLiveText);
  const onNotifyRef = useRef(onNotify);
  const getInitialTextRef = useRef(getInitialText);
  useEffect(() => {
    onLiveTextRef.current = onLiveText;
    onNotifyRef.current = onNotify;
    getInitialTextRef.current = getInitialText;
  }, [getInitialText, onLiveText, onNotify]);

  // Separate pre-existing draft text from the current live session tail
  const baseTextRef = useRef<string>("");
  const sessionFinalRef = useRef<string>("");
  const sessionInterimRef = useRef<string>("");
  const latestTextRef = useRef<string>("");

  // Lifecycle refs
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const timerIntervalRef = useRef<number | null>(null);
  const finalizeTimerRef = useRef<number | null>(null);
  const finalizeResolversRef = useRef<Array<(text: string) => void>>([]);
  const finalizePromiseRef = useRef<Promise<string> | null>(null);

  const isActiveRef = useRef<boolean>(false);
  const isFinalizingRef = useRef<boolean>(false);
  const cancelledRef = useRef<boolean>(false);
  const startedAtMsRef = useRef<number>(0);

  const clearFinalizeTimer = useCallback(() => {
    if (finalizeTimerRef.current !== null) {
      window.clearTimeout(finalizeTimerRef.current);
      finalizeTimerRef.current = null;
    }
  }, []);

  const stopElapsedTimer = useCallback(() => {
    if (timerIntervalRef.current !== null) {
      window.clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    setElapsedSec(0);
  }, []);

  const startElapsedTimer = useCallback(() => {
    if (timerIntervalRef.current !== null) {
      window.clearInterval(timerIntervalRef.current);
    }
    startedAtMsRef.current = Date.now();
    setElapsedSec(0);
    timerIntervalRef.current = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startedAtMsRef.current) / 1000));
    }, 500);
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

  // Keep live interim text raw while speaking so words flow smoothly without jumping
  const emitLiveDraft = useCallback(() => {
    const activeSession = mergeTranscriptSegments(
      sessionFinalRef.current,
      sessionInterimRef.current
    );
    const full = joinBaseAndDictation(baseTextRef.current, activeSession);
    latestTextRef.current = full;
    onLiveTextRef.current(full);
    return full;
  }, []);

  // Polish fillers, punctuation spacing, and sentence capitalization once when committing
  const commitActiveSession = useCallback(() => {
    const rawSession = mergeTranscriptSegments(
      sessionFinalRef.current,
      sessionInterimRef.current
    );
    sessionFinalRef.current = "";
    sessionInterimRef.current = "";

    let full = baseTextRef.current;
    if (rawSession) {
      const polished = polishFinalSegment(rawSession);
      if (polished) {
        full = baseTextRef.current
          ? mergeTranscriptSegments(baseTextRef.current, polished)
          : polished;
      }
    }
    baseTextRef.current = full;
    latestTextRef.current = full;
    onLiveTextRef.current(full);
    return full;
  }, []);

  const settleSession = useCallback(() => {
    clearFinalizeTimer();
    isFinalizingRef.current = false;
    isActiveRef.current = false;

    const finalText = commitActiveSession();
    stopElapsedTimer();
    setState("idle");

    const resolvers = finalizeResolversRef.current;
    finalizeResolversRef.current = [];
    finalizePromiseRef.current = null;
    for (const resolve of resolvers) {
      resolve(finalText);
    }
  }, [clearFinalizeTimer, commitActiveSession, stopElapsedTimer]);

  /**
   * Gracefully stops listening and WAITS for the final spoken phrase to finish
   * transcribing (up to 1.5s safety cap) before resolving with the full draft.
   */
  const stopListening = useCallback((): Promise<string> => {
    if (finalizePromiseRef.current) {
      return finalizePromiseRef.current;
    }

    const activeRec = recognitionRef.current;
    if (!activeRec) {
      isActiveRef.current = false;
      isFinalizingRef.current = false;
      const finalText = commitActiveSession();
      stopElapsedTimer();
      setState("idle");
      return Promise.resolve(finalText);
    }

    isActiveRef.current = false;
    isFinalizingRef.current = true;
    setState("finalizing");

    const promise = new Promise<string>((resolve) => {
      finalizeResolversRef.current.push(resolve);
    });
    finalizePromiseRef.current = promise;

    // Graceful stop() flushes Chrome's final buffered words before onend fires
    try {
      activeRec.stop();
    } catch {
      recognitionRef.current = null;
      settleSession();
      return promise;
    }

    // Safety cap so mobile browsers can never leave the UI stuck in Finishing…
    clearFinalizeTimer();
    finalizeTimerRef.current = window.setTimeout(() => {
      if (recognitionRef.current) {
        const old = recognitionRef.current;
        recognitionRef.current = null;
        detachRecognition(old, true);
      }
      settleSession();
    }, FINALIZE_TIMEOUT_MS);

    return promise;
  }, [
    clearFinalizeTimer,
    commitActiveSession,
    detachRecognition,
    settleSession,
    stopElapsedTimer,
  ]);

  /** Immediately cancels the current tap and restores the draft from before this tap started. */
  const cancelListening = useCallback(() => {
    isActiveRef.current = false;
    isFinalizingRef.current = false;
    cancelledRef.current = true;
    clearFinalizeTimer();

    const rec = recognitionRef.current;
    recognitionRef.current = null;
    detachRecognition(rec, true);

    stopElapsedTimer();

    const restoreText = baseTextRef.current;
    sessionFinalRef.current = "";
    sessionInterimRef.current = "";
    latestTextRef.current = restoreText;
    onLiveTextRef.current(restoreText);
    setState("idle");

    const resolvers = finalizeResolversRef.current;
    finalizeResolversRef.current = [];
    finalizePromiseRef.current = null;
    for (const resolve of resolvers) {
      resolve(restoreText);
    }
  }, [clearFinalizeTimer, detachRecognition, stopElapsedTimer]);

  const startListening = useCallback(() => {
    if (isActiveRef.current || isFinalizingRef.current) {
      void stopListening();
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
    sessionFinalRef.current = "";
    sessionInterimRef.current = "";
    latestTextRef.current = initial;

    isActiveRef.current = true;
    isFinalizingRef.current = false;
    cancelledRef.current = false;

    const rec = new Ctor();
    // On Android Chrome, continuous=false avoids cumulative word duplication.
    // On desktop, continuous=true lets one tap span brief thinking pauses.
    // In BOTH cases, when onend fires we settle cleanly to idle — ZERO auto-restarts!
    rec.continuous = !isAndroidBrowser();
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.lang = navigator.language || "en-US";

    rec.onresult = (event) => {
      if (recognitionRef.current !== rec || cancelledRef.current) return;

      let nextFinal = "";
      let nextInterim = "";

      for (let i = 0; i < event.results.length; i++) {
        const res = event.results[i];
        const raw = res?.[0]?.transcript;
        if (!raw || !raw.trim()) continue;
        if (res.isFinal) {
          nextFinal = mergeTranscriptSegments(nextFinal, raw);
        } else {
          nextInterim = mergeTranscriptSegments(nextInterim, raw);
        }
      }

      if (nextFinal !== sessionFinalRef.current || nextInterim !== sessionInterimRef.current) {
        sessionFinalRef.current = nextFinal;
        sessionInterimRef.current = nextInterim;
        emitLiveDraft();
      }
    };

    rec.onerror = (ev) => {
      if (recognitionRef.current !== rec || cancelledRef.current) return;

      if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
        onNotifyRef.current(
          "Microphone permission was denied. Allow mic access and try again.",
          "error"
        );
      } else if (ev.error === "audio-capture") {
        onNotifyRef.current("No microphone was detected on this device.", "error");
      } else if (ev.error === "network") {
        onNotifyRef.current(
          "Network connection dropped. Your captured words are saved.",
          "error"
        );
      }
      // Ignore "no-speech" and "aborted" silently; onend will settle cleanly to idle.
    };

    rec.onend = () => {
      if (recognitionRef.current !== rec) return;
      recognitionRef.current = null;

      if (cancelledRef.current) {
        stopElapsedTimer();
        setState("idle");
        return;
      }

      // Always settle cleanly to idle — ZERO automatic restarts, ZERO repeated chimes.
      settleSession();
    };

    try {
      recognitionRef.current = rec;
      startElapsedTimer();
      rec.start();
      setState("listening");
    } catch {
      recognitionRef.current = null;
      isActiveRef.current = false;
      stopElapsedTimer();
      setState("idle");
      onNotifyRef.current("Could not start voice typing. Please try again.", "error");
    }
  }, [emitLiveDraft, settleSession, startElapsedTimer, stopElapsedTimer, stopListening]);

  /** Syncs manual textarea edits made while listening so new speech appends cleanly without clobbering. */
  const syncExternalText = useCallback((nextText: string) => {
    latestTextRef.current = nextText;
    if (!isActiveRef.current || isFinalizingRef.current) return;
    baseTextRef.current = nextText.trimEnd();
    sessionFinalRef.current = "";
    sessionInterimRef.current = "";
  }, []);

  const getLatestText = useCallback(() => latestTextRef.current, []);

  useEffect(() => {
    return () => {
      isActiveRef.current = false;
      isFinalizingRef.current = false;
      cancelledRef.current = true;
      clearFinalizeTimer();
      stopElapsedTimer();
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      detachRecognition(rec, true);
    };
  }, [clearFinalizeTimer, detachRecognition, stopElapsedTimer]);

  return useMemo(
    () => ({
      state,
      elapsedSec,
      startListening,
      stopListening,
      cancelListening,
      syncExternalText,
      getLatestText,
    }),
    [state, elapsedSec, startListening, stopListening, cancelListening, syncExternalText, getLatestText]
  );
}
