import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Captions,
  Check,
  Download,
  Loader2,
  Mic,
  Pause,
  Play,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  formatDuration,
  type AspectRatio,
  type BackgroundPreset,
  type Character,
  type MusicMood,
  type Project,
  type Scene,
  type ShotType,
  type StoryOverlayType,
  type StoryScript,
  type ThoughtIconType,
  type VoiceName,
} from "../types";
import { StoryStageSvg } from "../remotion/StoryStage";
import { buildProjectTimeline, computeSceneHash, estimateSpeechDuration } from "../lib/timeline";
import { renderSceneThumbnailDataUrl } from "../lib/svgRasterizer";
import { analyzeAudioBlob, base64ToBlob, getAudioClip, saveAudioClip } from "../lib/audioDb";
import { MUSIC_MOOD_OPTIONS, applyVoiceDucking, scheduleProceduralMusic, triggerSfxCue } from "../lib/audioEngine";
import { renderAndDownloadProjectVideo } from "../lib/videoDownloader";
import { countVoicedScenes, refreshProjectHashes } from "../lib/studioStore";

interface StudioViewProps {
  project: Project;
  characters: Character[];
  onChangeProject: (next: Project) => void;
  onSyncCharacters: (newChars: Character[]) => void;
  onToast: (message: string, tone?: "info" | "success" | "error") => void;
  primaryTriggerRef: React.MutableRefObject<(() => void) | null>;
}

const STORY_IDEAS = [
  {
    label: "King & Two Advisors",
    prompt:
      "Tell the short fable of a king who dreamed all his teeth fell out. One advisor spoke coldly and was thrown behind prison bars crying. The second smiled and framed the exact same truth kindly, earning a jar of gold coins as the palace cheered.",
  },
  {
    label: "Fake Friend Texts",
    prompt:
      "Explain how manipulative friends text you sweetly at night on your phone when you're vulnerable, yet subtly hold you back like a golden leash while real friends help you save and grow.",
  },
  {
    label: "The Sheep & The Wolf",
    prompt:
      "Tell a heartfelt fable about a gentle sheep with a golden bell who wept at night outside the barn, distrusted the loyal dog protecting her, and watched the wolf silhouette waiting on the moonlit hill.",
  },
];

const SET_OPTIONS: { id: BackgroundPreset; label: string }[] = [
  { id: "throne_room", label: "Palace throne room" },
  { id: "sofa_night", label: "Cozy night sofa" },
  { id: "sunny_counter", label: "Sunny counter" },
  { id: "barn_night", label: "Moonlit barn" },
  { id: "moonlit_hill", label: "Full moon hill" },
  { id: "cozy_room", label: "Warm room" },
  { id: "office_desk", label: "Office desk" },
  { id: "classroom_board", label: "Classroom" },
  { id: "city_street", label: "City street" },
  { id: "forest_clearing", label: "Forest" },
];

const OVERLAY_OPTIONS: { id: StoryOverlayType; label: string }[] = [
  { id: "none", label: "None" },
  { id: "thought_bubble", label: "Thought bubble" },
  { id: "chat_bubbles", label: "Phone chat bubbles" },
  { id: "coin_jar", label: "Coin jar (SAVE)" },
  { id: "tether_metaphor", label: "Golden leash metaphor" },
  { id: "prison_bars", label: "Prison bars (foreground)" },
  { id: "heart_badge", label: "Red heart badge" },
  { id: "label_pill", label: "Text badge pill" },
  { id: "moon_silhouette", label: "Wolf moon silhouette" },
];

const ICON_OPTIONS: ThoughtIconType[] = ["teeth", "coins", "heart", "bulb", "crown", "star", "key", "clock"];
const SHOT_OPTIONS: { id: ShotType; label: string }[] = [
  { id: "wide", label: "Wide" },
  { id: "medium", label: "Medium" },
  { id: "closeup", label: "Close-up" },
  { id: "extreme_closeup", label: "Extreme close-up" },
];

export const StudioView: React.FC<StudioViewProps> = ({
  project,
  characters,
  onChangeProject,
  onSyncCharacters,
  onToast,
  primaryTriggerRef,
}) => {
  const [busy, setBusy] = useState<string | null>(null);
  const [showCaptions, setShowCaptions] = useState(true);
  const [muted, setMuted] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentFrame, setCurrentFrame] = useState(0);
  const [editDrawerOpen, setEditDrawerOpen] = useState(false);
  const [editingSceneIdx, setEditingSceneIdx] = useState(0);
  const [voiceProgress, setVoiceProgress] = useState<{ done: number; total: number } | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<number | null>(null);

  const downloadAbortRef = useRef<AbortController | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const stopAudioFnsRef = useRef<(() => void) | null>(null);
  const playOriginRef = useRef<{ startedAtMs: number; startFrame: number } | null>(null);

  const isWatchMode = (project.step === "preview" || project.step === "direct") && project.scenes.length > 0;
  const timeline = useMemo(() => buildProjectTimeline(project), [project]);
  const voicedCount = useMemo(() => countVoicedScenes(project), [project]);
  const safeEditIdx = Math.min(Math.max(0, editingSceneIdx), Math.max(0, project.scenes.length - 1));
  const selectedScene = project.scenes[safeEditIdx] ?? null;

  const stageW = project.aspectRatio === "9:16" ? 540 : 960;
  const stageH = project.aspectRatio === "9:16" ? 960 : 540;

  const thumbnails = useMemo(() => {
    if (!isWatchMode) return [];
    return project.scenes.map((_, idx) => renderSceneThumbnailDataUrl(project, idx));
  }, [isWatchMode, project]);

  const stopPreviewAudio = () => {
    if (stopAudioFnsRef.current) {
      stopAudioFnsRef.current();
      stopAudioFnsRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      downloadAbortRef.current?.abort();
      stopPreviewAudio();
    };
  }, []);

  useEffect(() => {
    playOriginRef.current = null;
    stopPreviewAudio();
    setIsPlaying(false);
    setCurrentFrame(0);
    setEditingSceneIdx(0);
  }, [project.id]);

  // Deterministic frame-locked preview clock (never mounts @remotion/player)
  useEffect(() => {
    if (!isPlaying || !isWatchMode) return;
    const fps = Math.max(1, timeline.fps);
    const maxFrame = Math.max(0, timeline.totalFrames - 1);
    const origin = playOriginRef.current ?? { startedAtMs: performance.now(), startFrame: currentFrame };
    playOriginRef.current = origin;

    let raf = 0;
    const tick = (now: number) => {
      const elapsedSec = Math.max(0, (now - origin.startedAtMs) / 1000);
      const nextFrame = Math.min(maxFrame, origin.startFrame + Math.floor(elapsedSec * fps));
      setCurrentFrame((prev) => (prev === nextFrame ? prev : nextFrame));
      if (nextFrame >= maxFrame) {
        playOriginRef.current = null;
        stopPreviewAudio();
        setIsPlaying(false);
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, isWatchMode, timeline.fps, timeline.totalFrames]);

  const startPreviewAudioFrom = useCallback(
    async (startSec: number) => {
      stopPreviewAudio();
      if (muted || project.scenes.length === 0) return;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const mix = project.audioMix;

      const voiceGain = ctx.createGain();
      voiceGain.gain.setValueAtTime(mix.voiceVolume, ctx.currentTime);
      voiceGain.connect(ctx.destination);

      const musicGain = ctx.createGain();
      musicGain.gain.setValueAtTime(mix.musicMood === "none" ? 0 : mix.musicVolume, ctx.currentTime);
      musicGain.connect(ctx.destination);

      const sfxGain = ctx.createGain();
      sfxGain.gain.setValueAtTime(mix.sfxVolume, ctx.currentTime);
      sfxGain.connect(ctx.destination);

      const sources: AudioNode[] = [];
      const baseTime = ctx.currentTime + 0.04;
      const remaining = Math.max(0.1, timeline.totalDurationSec - startSec);

      if (mix.musicMood !== "none" && mix.musicVolume > 0.01) {
        try {
          scheduleProceduralMusic(ctx, musicGain, mix.musicMood, baseTime, remaining + 0.2);
          const shifted = timeline.speechWindows
            .filter((w) => w.endOffset > startSec)
            .map((w) => ({
              startOffset: Math.max(0, w.startOffset - startSec),
              endOffset: Math.max(0.05, w.endOffset - startSec),
            }));
          applyVoiceDucking(musicGain.gain, mix.musicVolume, mix.duckingEnabled, baseTime, shifted);
        } catch {
          // ignore
        }
      }

      for (let i = 0; i < timeline.scenes.length; i++) {
        const entry = timeline.scenes[i];
        const scene = project.scenes[i];
        if (!scene) continue;
        if (mix.sfxVolume > 0.01 && entry.sfxCue !== "none" && entry.sfxAtSec >= startSec - 0.05) {
          try {
            triggerSfxCue(ctx, sfxGain, entry.sfxCue, baseTime + Math.max(0, entry.sfxAtSec - startSec));
          } catch {
            // ignore
          }
        }
        if (scene.audio.blobKey && entry.endSec > startSec) {
          const blob = await getAudioClip(scene.audio.blobKey).catch(() => null);
          if (!blob || audioCtxRef.current !== ctx) continue;
          try {
            const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
            if (audioCtxRef.current !== ctx) continue;
            const src = ctx.createBufferSource();
            src.buffer = decoded;
            src.connect(voiceGain);
            const clipStart = entry.voiceStartSec;
            if (startSec <= clipStart) {
              src.start(baseTime + (clipStart - startSec));
            } else {
              const offset = startSec - clipStart;
              if (offset < decoded.duration - 0.05) src.start(baseTime, offset);
            }
            sources.push(src);
          } catch {
            // ignore
          }
        }
      }

      stopAudioFnsRef.current = () => {
        for (const n of sources) {
          try {
            (n as AudioBufferSourceNode).stop();
          } catch {
            // ignore
          }
        }
      };
    },
    [muted, project, timeline]
  );

  const togglePlay = () => {
    if (project.scenes.length === 0) return;
    if (isPlaying) {
      playOriginRef.current = null;
      stopPreviewAudio();
      setIsPlaying(false);
    } else {
      const maxFrame = Math.max(0, timeline.totalFrames - 1);
      const startFrame = currentFrame >= maxFrame - 1 ? 0 : currentFrame;
      playOriginRef.current = { startedAtMs: performance.now(), startFrame };
      if (startFrame !== currentFrame) setCurrentFrame(startFrame);
      setIsPlaying(true);
      void startPreviewAudioFrom(startFrame / Math.max(1, timeline.fps));
    }
  };

  const handleScrub = (nextFrame: number) => {
    const clamped = Math.max(0, Math.min(Math.max(0, timeline.totalFrames - 1), nextFrame));
    setCurrentFrame(clamped);
    if (isPlaying) {
      playOriginRef.current = { startedAtMs: performance.now(), startFrame: clamped };
      void startPreviewAudioFrom(clamped / Math.max(1, timeline.fps));
    }
  };

  const updateProject = (patch: Partial<Project>) => {
    onChangeProject({ ...project, ...patch, updatedAt: new Date().toISOString() });
  };

  // ONE-CLICK: Enhance story + Direct every illustrated visual shot!
  const handleCreateVideo = useCallback(async () => {
    const prompt = project.prompt.trim();
    if (!prompt) {
      onToast("Write or pick a story idea first.", "error");
      return;
    }
    setBusy("Writing your story...");
    try {
      const enhRes = await fetch("/api/enhance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt,
          tone: project.tone,
          targetDurationSec: project.targetDurationSec,
        }),
      });
      const enhData = await enhRes.json();
      const script = (enhData.script || (enhData.beats ? enhData : null)) as StoryScript | null;
      if (!enhRes.ok || !script) {
        throw new Error(enhData.error || "Could not enhance your story.");
      }

      setBusy("Drawing characters, sets & visual beats...");
      const dirRes = await fetch("/api/direct", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          script,
          availableCharacters: characters,
          tone: project.tone,
        }),
      });
      const dirData = await dirRes.json();
      if (!dirRes.ok || !Array.isArray(dirData.scenes)) {
        throw new Error(dirData.error || "Could not direct animated scenes.");
      }

      const nextChars: Character[] =
        Array.isArray(dirData.characters) && dirData.characters.length > 0
          ? dirData.characters
          : characters.slice(0, 3);
      onSyncCharacters(nextChars);

      const nextProject = refreshProjectHashes({
        ...project,
        title: dirData.title || script.title || project.title,
        script,
        characters: nextChars,
        scenes: dirData.scenes as Scene[],
        step: "preview",
        updatedAt: new Date().toISOString(),
      });
      onChangeProject(nextProject);
      setCurrentFrame(0);
      setEditingSceneIdx(0);
      onToast(`Created ${nextProject.scenes.length} illustrated shots!`, "success");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Video creation failed.", "error");
    } finally {
      setBusy(null);
    }
  }, [characters, onChangeProject, onSyncCharacters, onToast, project]);

  const handleGenerateVoices = useCallback(async () => {
    if (project.scenes.length === 0) return;
    const total = project.scenes.length;
    setVoiceProgress({ done: 0, total });
    setBusy("Generating voices...");

    const nextScenes = [...project.scenes];
    const charsById = new Map(project.characters.map((c) => [c.id, c]));
    let completed = 0;
    let failed = 0;
    const queue = project.scenes.map((s, idx) => ({ scene: s, idx }));

    const worker = async () => {
      while (queue.length > 0) {
        const item = queue.shift();
        if (!item) break;
        const { scene, idx } = item;
        const speaker = charsById.get(scene.speakerCharacterId);
        const voiceName: VoiceName = speaker?.voiceName || project.narratorVoice || "Kore";
        try {
          const resp = await fetch("/api/tts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              text: scene.narrationText,
              voice: voiceName,
              style: scene.voiceStyle || project.tone,
            }),
          });
          const data = await resp.json();
          const b64 = data.audioBase64 || data.base64;
          if (!resp.ok || !b64) throw new Error(data.error || "Voice failed");
          const mimeType = data.mimeType || "audio/wav";
          const blob = base64ToBlob(b64, mimeType);
          const blobKey = `${project.id}_${scene.id}_${Date.now()}`;
          await saveAudioClip(blobKey, blob);
          const analyzed = await analyzeAudioBlob(blob, scene.narrationText);
          nextScenes[idx] = {
            ...scene,
            durationSec: Math.max(2.2, analyzed.durationSec + 0.3),
            audio: {
              mimeType,
              durationSec: analyzed.durationSec,
              blobKey,
              byteSize: blob.size,
              source: "gemini",
              wordTimestamps: analyzed.wordTimestamps,
            },
            lastError: undefined,
          };
        } catch (err) {
          failed++;
          nextScenes[idx] = {
            ...scene,
            lastError: err instanceof Error ? err.message : "Voice error",
          };
        }
        completed++;
        setVoiceProgress({ done: completed, total });
      }
    };

    await Promise.all([worker(), worker()]);
    onChangeProject(refreshProjectHashes({ ...project, scenes: nextScenes, updatedAt: new Date().toISOString() }));
    setBusy(null);
    setVoiceProgress(null);
    if (failed === 0) onToast("All voiceovers ready and synced!", "success");
    else onToast(`Voiced ${total - failed}/${total} shots (${failed} failed).`, "error");
  }, [onChangeProject, onToast, project]);

  const handleDownloadVideo = useCallback(async () => {
    if (downloadProgress !== null) {
      downloadAbortRef.current?.abort();
      downloadAbortRef.current = null;
      setDownloadProgress(null);
      onToast("Download cancelled.", "info");
      return;
    }
    if (project.scenes.length === 0) return;
    stopPreviewAudio();
    setIsPlaying(false);
    const ctrl = new AbortController();
    downloadAbortRef.current = ctrl;
    setDownloadProgress(1);
    try {
      const result = await renderAndDownloadProjectVideo(project, {
        showCaptions,
        signal: ctrl.signal,
        onProgress: (pct) => setDownloadProgress(pct),
      });
      updateProject({ downloadedAt: new Date().toISOString() });
      onToast(`Downloaded ${result.filename}`, "success");
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") {
        onToast(err instanceof Error ? err.message : "Download failed.", "error");
      }
    } finally {
      downloadAbortRef.current = null;
      setDownloadProgress(null);
    }
  }, [downloadProgress, onToast, project, showCaptions]);

  const handleRedirectShot = async () => {
    if (!selectedScene) return;
    setBusy("Updating shot...");
    try {
      const resp = await fetch("/api/direct-scene", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scene: selectedScene,
          characters: project.characters,
          sceneIndex: safeEditIdx,
          tone: project.tone,
          instruction: "Make the character emotion and visual overlay vividly match the spoken words.",
        }),
      });
      const data = await resp.json();
      const revised = (data.scene || (data.narrationText ? data : null)) as Scene | null;
      if (!resp.ok || !revised) throw new Error(data.error || "Could not update shot.");
      const updated: Scene = {
        ...revised,
        order: safeEditIdx,
        contentHash: computeSceneHash(revised, project.characters, project.aspectRatio),
      };
      updateProject({ scenes: project.scenes.map((s, i) => (i === safeEditIdx ? updated : s)) });
      onToast(`Updated "${updated.title}"`, "success");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Shot update failed.", "error");
    } finally {
      setBusy(null);
    }
  };

  const patchSelectedScene = (patch: Partial<Scene>) => {
    if (!selectedScene) return;
    const nextScene: Scene = { ...selectedScene, ...patch };
    nextScene.contentHash = computeSceneHash(nextScene, project.characters, project.aspectRatio);
    updateProject({ scenes: project.scenes.map((s, i) => (i === safeEditIdx ? nextScene : s)) });
  };

  useEffect(() => {
    primaryTriggerRef.current = isWatchMode
      ? () => void handleDownloadVideo()
      : () => void handleCreateVideo();
  }, [isWatchMode, handleCreateVideo, handleDownloadVideo, primaryTriggerRef]);

  // ==================== VIEW 1: WRITE STORY ====================
  if (!isWatchMode) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6 lg:py-16">
        <div className="mb-8 text-center">
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-100 sm:text-4xl">
            Paste a story. Watch it come alive.
          </h1>
          <p className="mt-3 text-sm text-slate-400">
            We turn every line into bold illustrated shots with expressive characters, thought bubbles, props, and synced captions.
          </p>
        </div>

        <div className="space-y-5 rounded-2xl border border-slate-800 bg-slate-900/70 p-5 sm:p-6">
          <textarea
            value={project.prompt}
            onChange={(e) => updateProject({ prompt: e.target.value })}
            rows={5}
            placeholder="Write or paste your short story, fable, or explainer idea..."
            className="w-full resize-none rounded-xl border border-slate-700 bg-slate-950 p-4 text-sm leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
          />

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-500">Quick ideas:</span>
            {STORY_IDEAS.map((idea) => (
              <button
                key={idea.label}
                type="button"
                onClick={() => updateProject({ prompt: idea.prompt })}
                className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-1.5 text-xs text-slate-300 transition-colors hover:border-amber-500/60 hover:text-amber-300"
              >
                {idea.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-800 pt-5">
            <div className="flex items-center gap-2">
              {(["9:16", "16:9"] as AspectRatio[]).map((ratio) => (
                <button
                  key={ratio}
                  type="button"
                  onClick={() => updateProject({ aspectRatio: ratio })}
                  className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                    project.aspectRatio === ratio
                      ? "border-amber-500 bg-amber-500/15 text-amber-300"
                      : "border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {ratio === "9:16" ? "9:16 Short" : "16:9 Wide"}
                </button>
              ))}
              <select
                value={project.targetDurationSec}
                onChange={(e) => updateProject({ targetDurationSec: Number(e.target.value) })}
                aria-label="Video length"
                className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-200 focus:border-amber-500 focus:outline-none"
              >
                <option value={30}>30 sec</option>
                <option value={45}>45 sec</option>
                <option value={60}>60 sec</option>
              </select>
            </div>

            <button
              type="button"
              disabled={busy !== null || !project.prompt.trim()}
              onClick={() => void handleCreateVideo()}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-6 py-3 text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              <span>{busy || "Create Animated Video"}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ==================== VIEW 2: WATCH & DOWNLOAD ====================
  const currentSec = currentFrame / Math.max(1, timeline.fps);
  const allVoiced = project.scenes.length > 0 && voicedCount === project.scenes.length;

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-5 sm:px-6">
      {/* Main Clean Stage */}
      <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-950">
        <div
          className={`mx-auto w-full ${
            project.aspectRatio === "9:16" ? "max-h-[60vh] max-w-[330px]" : "aspect-video"
          }`}
        >
          <StoryStageSvg
            project={project}
            timeline={timeline}
            globalTimeSec={currentSec}
            width={stageW}
            height={stageH}
            showCaptions={showCaptions}
          />
        </div>
      </div>

      {/* Simple Play + Download Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-800 bg-slate-900/80 p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? "Pause" : "Play"}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-slate-100 hover:bg-slate-700"
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>

          <span className="w-20 shrink-0 font-mono text-xs text-slate-300 tabular-nums">
            {formatDuration(currentSec)} / {formatDuration(timeline.totalDurationSec)}
          </span>

          <input
            type="range"
            min={0}
            max={Math.max(1, timeline.totalFrames - 1)}
            value={Math.min(currentFrame, Math.max(1, timeline.totalFrames - 1))}
            onChange={(e) => handleScrub(Number(e.target.value))}
            aria-label="Timeline scrubber"
            className="min-w-[120px] flex-1 accent-amber-500"
          />

          <button
            type="button"
            onClick={() => setShowCaptions((v) => !v)}
            className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium ${
              showCaptions
                ? "border-amber-500/60 bg-amber-500/10 text-amber-300"
                : "border-slate-700 text-slate-400"
            }`}
          >
            <Captions className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Captions</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !muted;
              setMuted(next);
              if (next) stopPreviewAudio();
            }}
            aria-label={muted ? "Unmute" : "Mute"}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-700 text-slate-300 hover:text-slate-100"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-800 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void handleGenerateVoices()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-100 hover:bg-slate-700 disabled:opacity-50"
            >
              {voiceProgress ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
              ) : (
                <Mic className="h-3.5 w-3.5 text-amber-400" />
              )}
              <span>
                {voiceProgress
                  ? `Voicing ${voiceProgress.done}/${voiceProgress.total}...`
                  : allVoiced
                  ? "Voices Ready"
                  : "Generate Voices"}
              </span>
              {allVoiced && <Check className="h-3.5 w-3.5 text-emerald-400" />}
            </button>

            <button
              type="button"
              onClick={() => setEditDrawerOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                editDrawerOpen
                  ? "border-amber-500/60 bg-amber-500/10 text-amber-300"
                  : "border-slate-700 text-slate-300 hover:bg-slate-800"
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Edit Shot</span>
            </button>

            <select
              value={project.audioMix.musicMood}
              onChange={(e) =>
                updateProject({ audioMix: { ...project.audioMix, musicMood: e.target.value as MusicMood } })
              }
              aria-label="Music mood"
              className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-200 focus:border-amber-500 focus:outline-none"
            >
              {MUSIC_MOOD_OPTIONS.map((m) => (
                <option key={m.id} value={m.id}>
                  Music: {m.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => void handleDownloadVideo()}
            className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition-colors ${
              downloadProgress !== null
                ? "border border-slate-600 bg-slate-800 text-slate-100"
                : "bg-amber-500 text-slate-950 hover:bg-amber-400"
            }`}
          >
            {downloadProgress !== null ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="font-mono tabular-nums">Saving {downloadProgress}%</span>
                <X className="h-3.5 w-3.5" />
              </>
            ) : (
              <>
                <Download className="h-4 w-4" />
                <span>Download Video</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Clickable Visual Shot Strip */}
      <div className="flex gap-2.5 overflow-x-auto pb-1">
        {project.scenes.map((scene, idx) => {
          const entry = timeline.scenes[idx];
          const active =
            currentSec >= (entry?.startSec ?? 0) &&
            currentSec < (entry?.endSec ?? 999);
          return (
            <button
              key={scene.id}
              type="button"
              onClick={() => {
                setEditingSceneIdx(idx);
                if (entry) handleScrub(entry.startFrame + Math.min(8, Math.floor(entry.durationSec * timeline.fps * 0.2)));
              }}
              className={`group flex w-36 shrink-0 flex-col overflow-hidden rounded-xl border text-left transition-colors ${
                active
                  ? "border-amber-500 bg-amber-500/10"
                  : "border-slate-800 bg-slate-900 hover:border-slate-600"
              }`}
            >
              <div className="relative h-20 w-full overflow-hidden bg-slate-950">
                {thumbnails[idx] && (
                  <img src={thumbnails[idx]} alt={scene.title} className="h-full w-full object-cover" />
                )}
                <span className="absolute bottom-1 right-1 rounded bg-slate-950/85 px-1.5 py-0.5 font-mono text-[10px] text-slate-200 tabular-nums">
                  {scene.durationSec.toFixed(1)}s
                </span>
              </div>
              <div className="px-2 py-1.5">
                <span className="block truncate text-[11px] font-medium text-slate-100">
                  {idx + 1}. {scene.title}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Optional Collapsed Shot Editor Drawer */}
      {editDrawerOpen && selectedScene && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-100">
              Editing Shot {safeEditIdx + 1}: {selectedScene.title}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void handleRedirectShot()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-slate-200 hover:border-amber-500/60"
              >
                <RefreshCw className={`h-3 w-3 ${busy ? "animate-spin" : ""}`} />
                <span>AI Refresh Shot</span>
              </button>
              <button
                type="button"
                onClick={() => setEditDrawerOpen(false)}
                aria-label="Close editor"
                className="rounded-lg p-1 text-slate-400 hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2 lg:col-span-4">
              <label className="mb-1 block text-[11px] text-slate-400">Spoken line</label>
              <input
                type="text"
                value={selectedScene.narrationText}
                onChange={(e) =>
                  patchSelectedScene({
                    narrationText: e.target.value,
                    durationSec: Math.max(2.6, estimateSpeechDuration(e.target.value)),
                  })
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-slate-400">Scene background</label>
              <select
                value={selectedScene.background.preset}
                onChange={(e) =>
                  patchSelectedScene({
                    background: { ...selectedScene.background, preset: e.target.value as BackgroundPreset },
                  })
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
              >
                {SET_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-slate-400">Story visual overlay</label>
              <select
                value={selectedScene.visualOverlay?.type || "none"}
                onChange={(e) =>
                  patchSelectedScene({
                    visualOverlay: {
                      ...selectedScene.visualOverlay,
                      type: e.target.value as StoryOverlayType,
                    },
                  })
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
              >
                {OVERLAY_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-slate-400">Camera framing</label>
              <select
                value={selectedScene.camera.shotType}
                onChange={(e) =>
                  patchSelectedScene({
                    camera: { ...selectedScene.camera, shotType: e.target.value as ShotType },
                  })
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
              >
                {SHOT_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            {selectedScene.visualOverlay?.type === "thought_bubble" ? (
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">Thought icon</label>
                <select
                  value={selectedScene.visualOverlay?.icon || "teeth"}
                  onChange={(e) =>
                    patchSelectedScene({
                      visualOverlay: {
                        ...selectedScene.visualOverlay,
                        type: "thought_bubble",
                        icon: e.target.value as ThoughtIconType,
                      },
                    })
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
                >
                  {ICON_OPTIONS.map((ic) => (
                    <option key={ic} value={ic}>
                      {ic}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="mb-1 block text-[11px] text-slate-400">Overlay badge text</label>
                <input
                  type="text"
                  value={selectedScene.visualOverlay?.label || ""}
                  placeholder="e.g. SAVE, HOW IT FEELS"
                  onChange={(e) =>
                    patchSelectedScene({
                      visualOverlay: {
                        ...selectedScene.visualOverlay,
                        type: selectedScene.visualOverlay?.type || "label_pill",
                        label: e.target.value,
                      },
                    })
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100"
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
