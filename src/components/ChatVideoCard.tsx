import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Subtitles,
  Download,
  Pencil,
  Loader2,
  SlidersHorizontal,
  Share2,
  Image as ImageIcon,
  Copy,
  Check,
  RefreshCw,
} from "lucide-react";
import { Player, type PlayerRef } from "@remotion/player";
import type { AspectRatio, AudioMixSettings, MusicMood, Project } from "../types";
import { getAudioClip } from "../lib/audioDb";
import {
  MUSIC_MOOD_OPTIONS,
  resolveAudioMix,
  scheduleProceduralMusic,
  triggerCartoonSfx,
} from "../lib/audioEngine";
import { formatTime } from "../lib/lipsync";
import {
  RemotionStoryComposition,
  type RemotionStoryCompositionProps,
} from "../remotion/StoryComposition";
import { buildProjectTimeline, findTimelineSceneAtTime } from "../lib/timeline";
import { downloadEpisodeThumbnailPng } from "../lib/thumbnailExporter";
import { exportProjectWebM } from "../lib/webmExporter";
import { ShimmerText, ShimmerWaveBars, SkeletonLines } from "./ShimmerActivity";

// Global single-player coordinator so two video cards in chat never talk over each other
let stopCurrentlyPlayingCard: (() => void) | null = null;

const REMOTION_PLAYER_STYLE: React.CSSProperties = {
  width: "100%",
  height: "100%",
  display: "block",
};

interface ChatVideoCardProps {
  project: Project;
  isBusy: boolean;
  onEditClick: (sceneId?: string) => void;
  onNotify: (msg: string, tone?: "info" | "success" | "error") => void;
  onMarkExported?: () => void;
  onUpdateAudioMix?: (mix: AudioMixSettings) => void;
  onSwitchAspect?: (next: AspectRatio) => void;
  onGeneratePostKit?: () => Promise<void>;
  generatingPostKit?: boolean;
}

export const ChatVideoCard: React.FC<ChatVideoCardProps> = ({
  project,
  isBusy,
  onEditClick,
  onNotify,
  onMarkExported,
  onUpdateAudioMix,
  onSwitchAspect,
  onGeneratePostKit,
  generatingPostKit = false,
}) => {
  const playerRef = useRef<PlayerRef | null>(null);
  const lastSeekFrameRef = useRef<number>(-1);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urlCacheRef = useRef<Map<string, string>>(new Map());
  const projectRef = useRef(project);
  useEffect(() => {
    projectRef.current = project;
  }, [project]);

  const liveAudioCtxRef = useRef<AudioContext | null>(null);
  const musicGainRef = useRef<GainNode | null>(null);
  const sfxGainRef = useRef<GainNode | null>(null);
  const lastSfxSceneRef = useRef<number>(-1);
  const isSpeakingRef = useRef<boolean>(false);

  const [playhead, setPlayhead] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [captions, setCaptions] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [exportPct, setExportPct] = useState(0);
  const [mixOpen, setMixOpen] = useState(false);
  const [postKitOpen, setPostKitOpen] = useState(false);
  const [downloadingThumb, setDownloadingThumb] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const mix = useMemo(() => resolveAudioMix(project), [project]);
  const mixRef = useRef(mix);
  useEffect(() => {
    mixRef.current = mix;
    if (audioRef.current) {
      audioRef.current.volume = Math.max(0, Math.min(1, mix.voiceVolume));
    }
    const ctx = liveAudioCtxRef.current;
    if (ctx && musicGainRef.current) {
      const targetMusic =
        mix.musicMood === "none"
          ? 0.0001
          : isSpeakingRef.current && mix.duckingEnabled
          ? mix.musicVolume * 0.28
          : mix.musicVolume;
      musicGainRef.current.gain.setTargetAtTime(Math.max(0.0001, targetMusic), ctx.currentTime, 0.08);
    }
    if (ctx && sfxGainRef.current) {
      sfxGainRef.current.gain.setTargetAtTime(Math.max(0.0001, mix.sfxVolume), ctx.currentTime, 0.06);
    }
  }, [mix]);

  // Single authoritative timeline shared identically with WebM and CI MP4 export
  const timeline = useMemo(() => buildProjectTimeline(project), [project]);
  const totalDuration = Math.max(0.5, timeline.totalDurationSec);

  const stageW = project.aspectRatio === "9:16" ? 540 : 1280;
  const stageH = project.aspectRatio === "9:16" ? 960 : 720;

  const stopLiveBed = useCallback(() => {
    const ctx = liveAudioCtxRef.current;
    liveAudioCtxRef.current = null;
    musicGainRef.current = null;
    sfxGainRef.current = null;
    lastSfxSceneRef.current = -1;
    isSpeakingRef.current = false;
    if (ctx) {
      ctx.close().catch(() => undefined);
    }
  }, []);

  const stopAudioImmediately = useCallback(() => {
    const el = audioRef.current;
    if (!el) return;
    el.onended = null;
    el.oncanplay = null;
    el.onerror = null;
    el.pause();
  }, []);

  const stopThisCard = useCallback(() => {
    stopAudioImmediately();
    stopLiveBed();
    setPlaying(false);
  }, [stopAudioImmediately, stopLiveBed]);

  useEffect(() => {
    const cache = urlCacheRef.current;
    return () => {
      stopAudioImmediately();
      stopLiveBed();
      cache.forEach((u) => URL.revokeObjectURL(u));
      cache.clear();
      if (stopCurrentlyPlayingCard === stopThisCard) {
        stopCurrentlyPlayingCard = null;
      }
    };
  }, [stopAudioImmediately, stopLiveBed, stopThisCard]);

  const remotionInputProps = useMemo<RemotionStoryCompositionProps>(
    () => ({
      project,
      timeline,
      showCaptions: captions,
    }),
    [project, timeline, captions]
  );

  // Sync Remotion Player frame deterministically to our audio-master playhead
  useEffect(() => {
    const player = playerRef.current;
    if (!player) return;
    const safeFps = Number.isFinite(timeline.fps) && timeline.fps > 0 ? timeline.fps : 24;
    const totalFrames = Number.isFinite(timeline.totalFrames) ? Math.max(12, timeline.totalFrames) : 12;
    const safePlayhead = Number.isFinite(playhead) ? Math.max(0, playhead) : 0;
    const targetFrame = Math.max(0, Math.min(totalFrames - 1, Math.round(safePlayhead * safeFps)));
    if (
      Number.isFinite(targetFrame) &&
      lastSeekFrameRef.current !== targetFrame &&
      player.getCurrentFrame() !== targetFrame
    ) {
      lastSeekFrameRef.current = targetFrame;
      player.seekTo(targetFrame);
    }
  }, [playhead, timeline.fps, timeline.totalFrames]);

  // Keep mute synced cleanly
  useEffect(() => {
    if (audioRef.current) audioRef.current.muted = muted;
  }, [muted]);

  const setDuckingState = useCallback((speaking: boolean) => {
    isSpeakingRef.current = speaking;
    const ctx = liveAudioCtxRef.current;
    const gainNode = musicGainRef.current;
    if (!ctx || !gainNode) return;
    const curMix = mixRef.current;
    const base = curMix.musicMood === "none" ? 0.0001 : Math.max(0.0001, curMix.musicVolume);
    const target = speaking && curMix.duckingEnabled ? Math.max(0.0001, base * 0.28) : base;
    gainNode.gain.setTargetAtTime(target, ctx.currentTime, speaking ? 0.08 : 0.18);
  }, []);

  const playSceneSfxIfNeeded = useCallback(
    (sceneIdx: number) => {
      if (lastSfxSceneRef.current === sceneIdx) return;
      lastSfxSceneRef.current = sceneIdx;
      const ctx = liveAudioCtxRef.current;
      const sfxGain = sfxGainRef.current;
      const entry = timeline.scenes[sceneIdx];
      if (!ctx || !sfxGain || !entry || entry.sfxCue === "none" || mixRef.current.sfxVolume <= 0.01) {
        return;
      }
      try {
        triggerCartoonSfx(ctx, sfxGain, entry.sfxCue, ctx.currentTime + 0.02);
      } catch {
        // ignore SFX playback errors
      }
    },
    [timeline]
  );

  // Audio-master playback engine with sequential voices + procedural music bed + SFX + ducking
  useEffect(() => {
    if (!playing) {
      stopAudioImmediately();
      stopLiveBed();
      if (stopCurrentlyPlayingCard === stopThisCard) {
        stopCurrentlyPlayingCard = null;
      }
      return;
    }

    if (stopCurrentlyPlayingCard && stopCurrentlyPlayingCard !== stopThisCard) {
      stopCurrentlyPlayingCard();
    }
    stopCurrentlyPlayingCard = stopThisCard;

    let cancelled = false;
    let raf = 0;

    // Locate starting scene & local offset from current playhead
    const startT = playhead >= totalDuration - 0.05 ? 0 : Math.max(0, playhead);
    const startHit = findTimelineSceneAtTime(projectRef.current, timeline, startT);
    const currentIdx = startHit ? startHit.entry.sceneIndex : 0;
    const pendingLocalStart = startHit ? startHit.localTimeSec : 0;

    if (startT === 0 && playhead !== 0) setPlayhead(0);

    // Boot live procedural music + SFX mixer when unmuted
    stopLiveBed();
    if (!muted) {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        void ctx.resume().catch(() => undefined);

        const musicGain = ctx.createGain();
        const startMix = mixRef.current;
        musicGain.gain.setValueAtTime(
          startMix.musicMood === "none" ? 0.0001 : Math.max(0.0001, startMix.musicVolume),
          ctx.currentTime
        );
        musicGain.connect(ctx.destination);

        const sfxGain = ctx.createGain();
        sfxGain.gain.setValueAtTime(Math.max(0.0001, startMix.sfxVolume), ctx.currentTime);
        sfxGain.connect(ctx.destination);

        liveAudioCtxRef.current = ctx;
        musicGainRef.current = musicGain;
        sfxGainRef.current = sfxGain;

        const remainingSec = Math.max(0.5, totalDuration - startT + 0.3);
        if (startMix.musicMood !== "none" && startMix.musicVolume > 0.01) {
          scheduleProceduralMusic(ctx, musicGain, startMix.musicMood, ctx.currentTime + 0.02, remainingSec);
        }
      } catch {
        // Fallback smoothly to voice-only playback
      }
    }

    const resolveAudioUrl = async (blobKey: string): Promise<string | null> => {
      const cached = urlCacheRef.current.get(blobKey);
      if (cached) return cached;
      const blob = await getAudioClip(blobKey).catch(() => null);
      if (!blob) return null;
      const url = URL.createObjectURL(blob);
      urlCacheRef.current.set(blobKey, url);
      return url;
    };

    const runScene = async (sceneIdx: number, startLocalSec: number) => {
      if (cancelled) return;
      const scenes = projectRef.current.scenes;
      if (sceneIdx >= scenes.length) {
        setDuckingState(false);
        setPlayhead(totalDuration);
        setPlaying(false);
        return;
      }

      const scene = scenes[sceneIdx];
      const entry = timeline.scenes[sceneIdx];
      const sceneOffset = entry ? entry.startSec : 0;
      const scheduledDur = entry ? entry.durationSec : Math.max(0.8, scene.durationSec);
      const blobKey = scene.audio.blobKey;

      stopAudioImmediately();
      playSceneSfxIfNeeded(sceneIdx);

      const runSilentFallback = (fromLocal: number, durLimit: number) => {
        setDuckingState(false);
        const startWall = performance.now();
        const tickSilent = (now: number) => {
          if (cancelled) return;
          const local = fromLocal + (now - startWall) / 1000;
          if (local >= durLimit) {
            setPlayhead(sceneOffset + durLimit);
            void runScene(sceneIdx + 1, 0);
            return;
          }
          setPlayhead(sceneOffset + local);
          raf = requestAnimationFrame(tickSilent);
        };
        raf = requestAnimationFrame(tickSilent);
      };

      if (!blobKey || muted) {
        runSilentFallback(startLocalSec, scheduledDur);
        return;
      }

      const url = await resolveAudioUrl(blobKey);
      if (cancelled) return;
      if (!url) {
        runSilentFallback(startLocalSec, scheduledDur);
        return;
      }

      const el = audioRef.current;
      if (!el) return;

      const knownAudioDur =
        entry && entry.voiceDurationSec > 0
          ? entry.voiceDurationSec
          : scene.audio.durationSec > 0
          ? scene.audio.durationSec
          : scheduledDur;
      if (startLocalSec >= knownAudioDur) {
        runSilentFallback(startLocalSec, scheduledDur);
        return;
      }

      let audioFinished = false;
      let gapStartedAt = 0;

      el.src = url;
      el.muted = muted;
      el.volume = Math.max(0, Math.min(1, mixRef.current.voiceVolume));
      el.currentTime = Math.max(0, startLocalSec);

      el.onended = () => {
        if (cancelled) return;
        audioFinished = true;
        gapStartedAt = performance.now();
        setDuckingState(false);
      };
      el.onerror = () => {
        if (cancelled) return;
        runSilentFallback(startLocalSec, scheduledDur);
      };

      try {
        await el.play();
        setDuckingState(true);
      } catch {
        if (cancelled) return;
        runSilentFallback(startLocalSec, scheduledDur);
        return;
      }

      const tickVoiced = (now: number) => {
        if (cancelled) return;
        if (audioFinished) {
          const gapElapsed = (now - gapStartedAt) / 1000;
          const tailDur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : knownAudioDur;
          const remainingTail = Math.max(0, scheduledDur - tailDur);
          const local = Math.min(scheduledDur, tailDur + gapElapsed);
          setPlayhead(sceneOffset + local);
          if (gapElapsed >= remainingTail) {
            void runScene(sceneIdx + 1, 0);
            return;
          }
        } else {
          const cur = Math.max(0, el.currentTime);
          setPlayhead(sceneOffset + Math.min(scheduledDur, cur));
        }
        raf = requestAnimationFrame(tickVoiced);
      };

      raf = requestAnimationFrame(tickVoiced);
    };

    void runScene(currentIdx, pendingLocalStart);

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      stopAudioImmediately();
      stopLiveBed();
    };
    // Intentionally omit `playhead` so frame updates don't restart the active voiceover
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    playing,
    muted,
    mix.musicMood,
    totalDuration,
    timeline,
    stopAudioImmediately,
    stopLiveBed,
    stopThisCard,
    setDuckingState,
    playSceneSfxIfNeeded,
  ]);

  const handleTogglePlay = () => {
    if (isBusy) return;
    if (!playing && playhead >= totalDuration - 0.05) {
      setPlayhead(0);
    }
    setPlaying((p) => !p);
  };

  const handleDownload = async () => {
    if (exporting || isBusy) return;
    stopThisCard();
    setExporting(true);
    setExportPct(0);
    try {
      const { blob, filename } = await exportProjectWebM(
        project,
        { showCaptions: captions },
        (pct) => setExportPct(pct)
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
      onMarkExported?.();
      onNotify("Video saved with music, SFX & voice ducking.", "success");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Could not save video.", "error");
    } finally {
      setExporting(false);
      setExportPct(0);
    }
  };

  const handleDownloadThumbnail = async () => {
    if (downloadingThumb) return;
    setDownloadingThumb(true);
    try {
      await downloadEpisodeThumbnailPng(project);
      onNotify("Thumbnail PNG downloaded.", "success");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Thumbnail export failed.", "error");
    } finally {
      setDownloadingThumb(false);
    }
  };

  const handleCopyText = async (field: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField((prev) => (prev === field ? null : prev)), 1600);
    } catch {
      onNotify("Could not copy to clipboard.", "error");
    }
  };

  const updateMixField = <K extends keyof AudioMixSettings>(key: K, value: AudioMixSettings[K]) => {
    if (!onUpdateAudioMix) return;
    onUpdateAudioMix({ ...mix, [key]: value });
  };

  const jumpToScene = (sceneId: string) => {
    const idx = project.scenes.findIndex((s) => s.id === sceneId);
    if (idx === -1) return;
    stopThisCard();
    setPlayhead((timeline.scenes[idx]?.startSec ?? 0) + 0.01);
  };

  const voicedCount = project.scenes.filter((s) => Boolean(s.audio.blobKey)).length;
  const moodLabel =
    MUSIC_MOOD_OPTIONS.find((m) => m.id === mix.musicMood)?.label ?? "Warm story";

  return (
    <div className="bg-[#111827] border border-[#1F2937] rounded-2xl overflow-hidden max-w-[660px] w-full">
      <audio ref={audioRef} preload="auto" className="hidden" />

      {/* Title row */}
      <div className="px-4 py-3 flex items-center justify-between gap-3 border-b border-[#1F2937]">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <div className="text-sm font-semibold text-[#F8FAFC] truncate">{project.title}</div>
            {project.scriptApproved === false && (
              <span className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-[#F59E0B]/15 text-[#FBBF24] border border-[#F59E0B]/40 shrink-0">
                Needs Review
              </span>
            )}
          </div>
          <div className="text-xs text-[#94A3B8]">
            {project.scenes.length} scenes · {Math.round(totalDuration)}s ·{" "}
            {project.aspectRatio === "16:9" ? "16:9 YouTube" : "9:16 Shorts"}
            {voicedCount > 0 ? ` · ${voicedCount}/${project.scenes.length} voiced` : ""}
            {mix.musicMood !== "none" ? ` · ${moodLabel}` : ""}
          </div>
        </div>
        {!isBusy && (
          <div className="flex items-center gap-1.5 shrink-0">
            {onSwitchAspect && (
              <button
                type="button"
                onClick={() => onSwitchAspect(project.aspectRatio === "16:9" ? "9:16" : "16:9")}
                title="Switch format between 16:9 YouTube and 9:16 Shorts"
                className="px-2.5 py-1.5 text-xs font-mono font-medium rounded-lg bg-[#0B0F17] hover:bg-[#1F2937] border border-[#1F2937] hover:border-[#334155] text-[#CBD5E1] hover:text-[#F8FAFC] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                {project.aspectRatio === "16:9" ? "To 9:16" : "To 16:9"}
              </button>
            )}
            <button
              type="button"
              onClick={() => onEditClick()}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#161F31] hover:bg-[#1F2937] border border-[#334155] text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit
            </button>
          </div>
        )}
      </div>

      {/* Video canvas */}
      <div className="bg-[#0B0F17] flex items-center justify-center p-3">
        <div
          className={`relative overflow-hidden rounded-xl bg-[#0B0F17] border border-[#1F2937] ${
            project.aspectRatio === "9:16"
              ? "h-[380px] aspect-[9/16]"
              : "w-full aspect-[16/9]"
          }`}
        >
          <div
            onClick={handleTogglePlay}
            className="w-full h-full cursor-pointer"
          >
            <Player
              ref={playerRef}
              component={RemotionStoryComposition}
              inputProps={remotionInputProps}
              durationInFrames={Math.max(12, timeline.totalFrames)}
              compositionWidth={stageW}
              compositionHeight={stageH}
              fps={timeline.fps}
              controls={false}
              clickToPlay={false}
              showVolumeControls={false}
              allowFullscreen={false}
              acknowledgeRemotionLicense
              style={REMOTION_PLAYER_STYLE}
            />
          </div>
          {exporting && (
            <div className="absolute inset-0 bg-[#0B0F17]/85 backdrop-blur-[2px] flex flex-col items-center justify-center gap-3 text-center px-4">
              <div className="px-4 py-3 rounded-xl border border-[#1F2937] bg-[#111827] flex flex-col items-center gap-2 max-w-xs w-full">
                <ShimmerWaveBars bars={6} />
                <ShimmerText className="text-xs">
                  Mixing &amp; saving video ({exportPct}%)
                </ShimmerText>
                <div className="w-full h-1.5 rounded-full bg-[#1F2937] overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#F59E0B] to-[#FBBF24] transition-all duration-150"
                    style={{ width: `${Math.max(4, Math.min(100, exportPct))}%` }}
                  />
                </div>
              </div>
            </div>
          )}
          {!exporting && isBusy && (
            <div className="absolute inset-0 bg-[#0B0F17]/75 backdrop-blur-[1px] flex items-center justify-center px-4">
              <div className="px-3.5 py-2.5 rounded-xl border border-[#1F2937] bg-[#111827] flex items-center gap-2.5">
                <ShimmerWaveBars bars={4} />
                <ShimmerText className="text-xs">Updating episode scenes…</ShimmerText>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Controls */}
      <div className="px-4 py-2.5 border-t border-[#1F2937] flex items-center gap-2">
        <button
          type="button"
          onClick={handleTogglePlay}
          disabled={isBusy}
          className="flex items-center justify-center w-8 h-8 rounded-full bg-[#F59E0B] hover:bg-[#FBBF24] disabled:opacity-40 text-[#0B0F17] transition-colors shrink-0 cursor-pointer"
          aria-label={playing ? "Pause" : "Play"}
        >
          {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
        </button>

        <span className="font-mono text-[11px] tabular-nums text-[#94A3B8] w-10 shrink-0">
          {formatTime(playhead)}
        </span>

        <input
          type="range"
          min={0}
          max={totalDuration}
          step={0.05}
          value={Math.min(playhead, totalDuration)}
          onChange={(e) => {
            stopThisCard();
            setPlayhead(Number(e.target.value));
          }}
          className="flex-1 min-w-[60px] accent-[#F59E0B] cursor-pointer"
          aria-label="Seek video"
        />

        <span className="font-mono text-[11px] tabular-nums text-[#94A3B8] w-10 text-right shrink-0">
          {formatTime(totalDuration)}
        </span>

        <button
          type="button"
          onClick={() => setCaptions((c) => !c)}
          title="Subtitles"
          className={`p-1.5 rounded-md cursor-pointer shrink-0 ${
            captions ? "text-[#F59E0B]" : "text-[#64748B] hover:text-[#F8FAFC]"
          }`}
        >
          <Subtitles className="w-4 h-4" />
        </button>

        {onUpdateAudioMix && (
          <button
            type="button"
            onClick={() => {
              setMixOpen((o) => !o);
              setPostKitOpen(false);
            }}
            title="Audio mix (music, SFX & ducking)"
            className={`p-1.5 rounded-md cursor-pointer shrink-0 ${
              mixOpen ? "text-[#F59E0B] bg-[#1F2937]" : "text-[#94A3B8] hover:text-[#F8FAFC]"
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
        )}

        <button
          type="button"
          onClick={() => setMuted((m) => !m)}
          title="Sound"
          className={`p-1.5 rounded-md cursor-pointer shrink-0 ${
            muted ? "text-[#EF4444]" : "text-[#94A3B8] hover:text-[#F8FAFC]"
          }`}
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={handleDownload}
          disabled={exporting || isBusy}
          className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#F8FAFC] hover:bg-[#1F2937] rounded-lg disabled:opacity-40 whitespace-nowrap cursor-pointer shrink-0"
          title="Download video"
        >
          <Download className="w-3.5 h-3.5" />
          Save
        </button>
      </div>

      {/* Inline Audio Mixer Panel */}
      {mixOpen && onUpdateAudioMix && (
        <div className="px-4 py-3 border-t border-[#1F2937] bg-[#0B0F17]/70 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-medium text-[#CBD5E1]">Background music mood</label>
            <select
              value={mix.musicMood}
              onChange={(e) => updateMixField("musicMood", e.target.value as MusicMood)}
              className="bg-[#111827] border border-[#334155] rounded-lg px-2.5 py-1 text-xs text-[#F8FAFC] focus:outline-none focus:border-[#F59E0B]"
            >
              {MUSIC_MOOD_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label} — {opt.desc}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1">
              <div className="flex justify-between text-[#94A3B8]">
                <span>Voice</span>
                <span className="font-mono tabular-nums">{Math.round(mix.voiceVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={mix.voiceVolume}
                onChange={(e) => updateMixField("voiceVolume", Number(e.target.value))}
                className="w-full accent-[#F59E0B]"
              />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between text-[#94A3B8]">
                <span>Music</span>
                <span className="font-mono tabular-nums">{Math.round(mix.musicVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={0.8}
                step={0.02}
                value={mix.musicVolume}
                onChange={(e) => updateMixField("musicVolume", Number(e.target.value))}
                className="w-full accent-[#F59E0B]"
              />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between text-[#94A3B8]">
                <span>Cartoon SFX</span>
                <span className="font-mono tabular-nums">{Math.round(mix.sfxVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={mix.sfxVolume}
                onChange={(e) => updateMixField("sfxVolume", Number(e.target.value))}
                className="w-full accent-[#F59E0B]"
              />
            </label>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-[#CBD5E1] cursor-pointer">
            <input
              type="checkbox"
              checked={mix.duckingEnabled}
              onChange={(e) => updateMixField("duckingEnabled", e.target.checked)}
              className="accent-[#F59E0B]"
            />
            Auto-duck music under speech
          </label>
        </div>
      )}

      {/* Secondary publish bar: Post Kit + Thumbnail + Scene jumps */}
      {!isBusy && project.scenes.length > 0 && (
        <div className="px-4 py-2 border-t border-[#1F2937]/70 bg-[#0B0F17]/50 flex items-center gap-2 overflow-x-auto">
          <button
            type="button"
            onClick={() => {
              setPostKitOpen((o) => !o);
              setMixOpen(false);
            }}
            className={`flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-md border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              postKitOpen
                ? "bg-[#F59E0B]/15 border-[#F59E0B]/60 text-[#FBBF24]"
                : "bg-[#111827] border-[#1F2937] text-[#CBD5E1] hover:text-[#F8FAFC] hover:border-[#334155]"
            }`}
          >
            <Share2 className="w-3 h-3" />
            Post Kit
          </button>

          <button
            type="button"
            onClick={() => void handleDownloadThumbnail()}
            disabled={downloadingThumb}
            className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-md border bg-[#111827] border-[#1F2937] text-[#CBD5E1] hover:text-[#F8FAFC] hover:border-[#334155] whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-70"
          >
            <ImageIcon className="w-3 h-3" />
            {downloadingThumb ? <ShimmerText className="text-[11px]">Saving…</ShimmerText> : "Thumbnail"}
          </button>

          <div className="w-px h-4 bg-[#1F2937] shrink-0 mx-0.5" />

          {project.scenes.map((sc, idx) => (
            <button
              key={sc.id}
              type="button"
              onClick={() => {
                jumpToScene(sc.id);
                onEditClick(sc.id);
              }}
              className="text-[11px] text-[#CBD5E1] hover:text-[#F59E0B] px-2.5 py-1 rounded-md bg-[#111827] border border-[#1F2937] hover:border-[#F59E0B]/50 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              {idx + 1}. {sc.title}
            </button>
          ))}
        </div>
      )}

      {/* Expandable Publish-Ready Post Kit */}
      {postKitOpen && !isBusy && (
        <div className="px-4 py-3.5 border-t border-[#1F2937] bg-[#0B0F17]/80 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-[#F8FAFC]">Publish-Ready Post Kit</div>
              <div className="text-[11px] text-[#94A3B8]">
                Copy-ready title, hook, description &amp; hashtags for{" "}
                {project.aspectRatio === "9:16" ? "Shorts, Reels & TikTok" : "YouTube"}
              </div>
            </div>
            {onGeneratePostKit && (
              <button
                type="button"
                onClick={() => void onGeneratePostKit()}
                disabled={generatingPostKit}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#F59E0B] hover:bg-[#FBBF24] disabled:opacity-50 text-[#0B0F17] whitespace-nowrap shrink-0 cursor-pointer"
              >
                {generatingPostKit ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                {project.postKit ? "Refresh" : "Generate"}
              </button>
            )}
          </div>

          {generatingPostKit ? (
            <div className="space-y-3 rounded-xl border border-[#1F2937] bg-[#111827] p-3">
              <div className="flex items-center justify-between gap-2">
                <ShimmerText className="text-xs">
                  Writing Post Kit, hooks &amp; Shorts cuts…
                </ShimmerText>
                <ShimmerWaveBars bars={4} />
              </div>
              <SkeletonLines lines={4} />
            </div>
          ) : project.postKit ? (
            <div className="space-y-2.5">
              {(
                [
                  { id: "title", label: "Title", value: project.postKit.title },
                  { id: "hook", label: "Hook", value: project.postKit.hook },
                  { id: "description", label: "Description", value: project.postKit.description },
                  {
                    id: "hashtags",
                    label: "Hashtags",
                    value: project.postKit.hashtags.join(" "),
                  },
                ] as const
              )
                .filter((row) => row.value.trim().length > 0)
                .map((row) => (
                  <div
                    key={row.id}
                    className="flex items-start justify-between gap-3 p-2.5 rounded-lg bg-[#111827] border border-[#1F2937]"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium text-[#94A3B8] mb-0.5">{row.label}</div>
                      <div className="text-xs text-[#F8FAFC] whitespace-pre-wrap break-words">
                        {row.value}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyText(row.id, row.value)}
                      className="p-1.5 rounded-md text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1F2937] shrink-0 cursor-pointer"
                      aria-label={`Copy ${row.label}`}
                    >
                      {copiedField === row.id ? (
                        <Check className="w-3.5 h-3.5 text-[#34D399]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                ))}

              {project.postKit.shortsCuts && project.postKit.shortsCuts.length > 0 && (
                <div className="pt-2 border-t border-[#1F2937] space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#FBBF24]">
                    Suggested Shorts Cuts ({project.postKit.shortsCuts.length})
                  </div>
                  {project.postKit.shortsCuts.map((cut, cIdx) => {
                    const targetScene = project.scenes[cut.startSceneIndex];
                    return (
                      <div
                        key={`cut_${cIdx}`}
                        className="flex items-start justify-between gap-3 p-2.5 rounded-lg bg-[#111827] border border-[#1F2937]"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-xs font-medium text-[#F8FAFC]">{cut.title}</div>
                          <div className="text-[11px] text-[#94A3B8]">{cut.hook}</div>
                          <div className="text-[10px] font-mono text-[#64748B]">
                            Scenes {cut.startSceneIndex + 1}–{cut.endSceneIndex + 1} · ~{cut.estimatedDurationSec}s
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {targetScene && (
                            <button
                              type="button"
                              onClick={() => jumpToScene(targetScene.id)}
                              className="px-2 py-1 text-[11px] font-medium rounded-md bg-[#161F31] hover:bg-[#1F2937] text-[#F59E0B] cursor-pointer"
                            >
                              Jump
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleCopyText(`cut_${cIdx}`, `${cut.title}\n${cut.hook}`)}
                            className="p-1.5 rounded-md text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1F2937] cursor-pointer"
                            aria-label="Copy Shorts hook"
                          >
                            {copiedField === `cut_${cIdx}` ? (
                              <Check className="w-3.5 h-3.5 text-[#34D399]" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="text-xs text-[#94A3B8]">
              Click <span className="text-[#F8FAFC] font-medium">Generate</span> to create a title, hook, description, hashtags, Shorts cuts, and hero thumbnail headline for this episode.
            </div>
          )}
        </div>
      )}
    </div>
  );
};
