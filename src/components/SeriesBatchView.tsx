import React, { useMemo, useRef, useState } from "react";
import {
  Plus,
  Trash2,
  Play,
  Square,
  RotateCcw,
  ArrowUp,
  ArrowDown,
  Sparkles,
  ExternalLink,
  Copy,
  Loader2,
  Film,
  CheckCircle2,
  AlertCircle,
  BookOpen,
  ShieldCheck,
  Clapperboard,
  ChevronDown,
  History,
} from "lucide-react";
import {
  DURATION_PRESETS,
  SCENE_COUNT_PRESETS,
  SPEAKING_STYLE_OPTIONS,
  formatDurationLabel,
  type AspectRatio,
  type BatchQueueItem,
  type Character,
  type MusicMood,
  type Project,
  type Scene,
  type Series,
  type StoryCriticReport,
  type StoryOutline,
  type StoryScriptDraft,
  type WorkflowActivityState,
} from "../types";
import { MUSIC_MOOD_OPTIONS } from "../lib/audioEngine";
import { fetchJsonWithRetry } from "../lib/retry";
import {
  ScenePreviewSkeletonGrid,
  ShimmerText,
  ShimmerWaveBars,
  SkeletonLines,
  WorkflowActivityCard,
} from "./ShimmerActivity";

export interface WorkshopShotListPayload {
  title: string;
  synopsis: string;
  characters: Character[];
  scenes: Array<Omit<Scene, "id" | "order" | "audio" | "contentHash" | "renderStatus">>;
  scriptApproved: boolean;
  aspectRatio: AspectRatio;
  durationSec: number;
}

interface SeriesBatchViewProps {
  seriesList: Series[];
  batchQueue: BatchQueueItem[];
  projects: Project[];
  activeProject: Project;
  isBatchRunning: boolean;
  isPitching: boolean;
  onCreateSeries: () => void;
  onUpdateSeries: (seriesId: string, updater: (s: Series) => Series) => void;
  onDeleteSeries: (seriesId: string) => void;
  onCopyCastFromProject: (seriesId: string) => void;
  onAddBatchItems: (seriesId: string, prompts: string[]) => void;
  onPitchIdeas: (seriesId: string, count: number) => Promise<void>;
  onRunQueue: () => void;
  onResumeQueue: () => void;
  onStopQueue: () => void;
  onRetryItem: (itemId: string) => void;
  onRemoveItem: (itemId: string) => void;
  onMoveItem: (itemId: string, dir: "up" | "down") => void;
  onClearDoneItems: () => void;
  onOpenProject: (projectId: string) => void;
  onCreateProjectFromWorkshop: (seriesId: string, payload: WorkshopShotListPayload) => Promise<void>;
}

const STATUS_LABEL: Record<BatchQueueItem["status"], string> = {
  queued: "Queued",
  writing: "Writing",
  voicing: "Voicing",
  postkit: "Post Kit",
  done: "Done",
  failed: "Failed",
  cancelled: "Stopped",
};

export const SeriesBatchView: React.FC<SeriesBatchViewProps> = ({
  seriesList,
  batchQueue,
  projects,
  activeProject,
  isBatchRunning,
  isPitching,
  onCreateSeries,
  onUpdateSeries,
  onDeleteSeries,
  onCopyCastFromProject,
  onAddBatchItems,
  onPitchIdeas,
  onRunQueue,
  onResumeQueue,
  onStopQueue,
  onRetryItem,
  onRemoveItem,
  onMoveItem,
  onClearDoneItems,
  onOpenProject,
  onCreateProjectFromWorkshop,
}) => {
  const [selectedSeriesId, setSelectedSeriesId] = useState<string>(seriesList[0]?.id ?? "");
  const [ideasInput, setIdeasInput] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const [expandedBatchItemId, setExpandedBatchItemId] = useState<string | null>(null);

  // Story Workshop multi-stage pipeline state
  const [workshopOpen, setWorkshopOpen] = useState(false);
  const [workshopTopic, setWorkshopTopic] = useState("");
  const [workshopBusyStage, setWorkshopBusyStage] = useState<
    null | "outline" | "script" | "critic" | "shotlist" | "produce"
  >(null);
  const [workshopStartedAtMs, setWorkshopStartedAtMs] = useState<number>(Date.now());
  const workshopAbortRef = useRef<AbortController | null>(null);
  const [workshopError, setWorkshopError] = useState<string | null>(null);
  const [outline, setOutline] = useState<StoryOutline | null>(null);
  const [scriptDraft, setScriptDraft] = useState<StoryScriptDraft | null>(null);
  const [criticReport, setCriticReport] = useState<StoryCriticReport | null>(null);
  const [scriptApproved, setScriptApproved] = useState(false);

  const activeSeries = useMemo(
    () => seriesList.find((s) => s.id === selectedSeriesId) ?? seriesList[0] ?? null,
    [seriesList, selectedSeriesId]
  );

  const queuedCount = batchQueue.filter((i) => i.status === "queued").length;
  const resumableCount = batchQueue.filter(
    (i) => (i.status === "cancelled" || i.status === "failed") && Boolean(i.checkpoint)
  ).length;
  const doneCount = batchQueue.filter((i) => i.status === "done").length;

  const handleAddLines = () => {
    if (!activeSeries) return;
    const lines = ideasInput
      .split(/\n+/)
      .map((l) => l.trim().replace(/^[-*\d.)]+\s*/, ""))
      .filter((l) => l.length >= 6);
    if (lines.length === 0) return;
    onAddBatchItems(activeSeries.id, lines);
    setIdeasInput("");
  };

  const castSummaryForSeries = (s: Series) =>
    s.characters
      .map((c) => `${c.name} (${c.rig.species || "human"}, ${c.role})`)
      .join(", ");

  const bibleForSeries = (s: Series) => ({
    name: s.name,
    premise: s.premise,
    audience: s.audience || "",
    tone: s.tone || "",
    visualStyle: s.visualStyle || "",
    storytellingRules: s.storytellingRules || "",
    defaultSpeakingStyle: s.defaultSpeakingStyle,
  });

  const isAbortErr = (err: unknown) =>
    (err instanceof DOMException && err.name === "AbortError") ||
    (typeof err === "object" &&
      err !== null &&
      "name" in err &&
      (err as { name?: string }).name === "AbortError");

  const handleStopWorkshop = () => {
    workshopAbortRef.current?.abort();
    workshopAbortRef.current = null;
    setWorkshopBusyStage(null);
  };

  const handleRunOutline = async () => {
    if (!activeSeries || !workshopTopic.trim()) return;
    workshopAbortRef.current?.abort();
    const controller = new AbortController();
    workshopAbortRef.current = controller;

    setWorkshopBusyStage("outline");
    setWorkshopStartedAtMs(Date.now());
    setWorkshopError(null);
    setScriptDraft(null);
    setCriticReport(null);
    setScriptApproved(false);
    try {
      const data = await fetchJsonWithRetry<StoryOutline>("/api/story-outline", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          topic: workshopTopic.trim(),
          seriesBible: bibleForSeries(activeSeries),
          targetDurationSec: activeSeries.defaultDurationSec,
          castSummary: castSummaryForSeries(activeSeries),
        }),
      });
      if (!controller.signal.aborted) setOutline(data);
    } catch (err) {
      if (!isAbortErr(err)) {
        setWorkshopError(err instanceof Error ? err.message : "Could not generate outline.");
      }
    } finally {
      if (workshopAbortRef.current === controller) {
        workshopAbortRef.current = null;
        setWorkshopBusyStage(null);
      }
    }
  };

  const handleRunScript = async () => {
    if (!activeSeries || !outline) return;
    workshopAbortRef.current?.abort();
    const controller = new AbortController();
    workshopAbortRef.current = controller;

    setWorkshopBusyStage("script");
    setWorkshopStartedAtMs(Date.now());
    setWorkshopError(null);
    setCriticReport(null);
    setScriptApproved(false);
    try {
      const data = await fetchJsonWithRetry<StoryScriptDraft>("/api/story-script", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          outline,
          seriesBible: bibleForSeries(activeSeries),
          targetDurationSec: activeSeries.defaultDurationSec,
          castSummary: castSummaryForSeries(activeSeries),
        }),
      });
      if (!controller.signal.aborted) setScriptDraft(data);
    } catch (err) {
      if (!isAbortErr(err)) {
        setWorkshopError(err instanceof Error ? err.message : "Could not draft script.");
      }
    } finally {
      if (workshopAbortRef.current === controller) {
        workshopAbortRef.current = null;
        setWorkshopBusyStage(null);
      }
    }
  };

  const handleRunCritic = async () => {
    if (!activeSeries || !scriptDraft) return;
    workshopAbortRef.current?.abort();
    const controller = new AbortController();
    workshopAbortRef.current = controller;

    setWorkshopBusyStage("critic");
    setWorkshopStartedAtMs(Date.now());
    setWorkshopError(null);
    try {
      const data = await fetchJsonWithRetry<StoryCriticReport>("/api/story-critic", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          scriptDraft,
          seriesBible: bibleForSeries(activeSeries),
        }),
      });
      if (!controller.signal.aborted) {
        setCriticReport(data);
        if (data.approvedForShotList && data.claimsSafe) {
          setScriptApproved(true);
        }
      }
    } catch (err) {
      if (!isAbortErr(err)) {
        setWorkshopError(err instanceof Error ? err.message : "Could not run critic review.");
      }
    } finally {
      if (workshopAbortRef.current === controller) {
        workshopAbortRef.current = null;
        setWorkshopBusyStage(null);
      }
    }
  };

  const handleBuildShotListAndOpen = async () => {
    if (!activeSeries || !scriptDraft) return;
    workshopAbortRef.current?.abort();
    const controller = new AbortController();
    workshopAbortRef.current = controller;

    setWorkshopBusyStage("shotlist");
    setWorkshopStartedAtMs(Date.now());
    setWorkshopError(null);
    try {
      const targetRatio: AspectRatio =
        activeSeries.defaultFormat === "9:16" ? "9:16" : "16:9";
      const data = await fetchJsonWithRetry<{
        title: string;
        synopsis: string;
        characters: Character[];
        scenes: Array<Omit<Scene, "id" | "order" | "audio" | "contentHash" | "renderStatus">>;
      }>("/api/story-shotlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          scriptDraft,
          seriesBible: bibleForSeries(activeSeries),
          aspectRatio: targetRatio,
          sceneCount: activeSeries.defaultSceneCount,
          existingCharacters: activeSeries.characters,
        }),
      });
      if (controller.signal.aborted) return;
      setWorkshopBusyStage("produce");
      await onCreateProjectFromWorkshop(activeSeries.id, {
        title: data.title,
        synopsis: data.synopsis,
        characters: data.characters,
        scenes: data.scenes,
        scriptApproved,
        aspectRatio: targetRatio,
        durationSec: Math.round(scriptDraft.estimatedDurationSec || activeSeries.defaultDurationSec),
      });
    } catch (err) {
      if (!isAbortErr(err)) {
        setWorkshopError(err instanceof Error ? err.message : "Could not build shot list.");
      }
    } finally {
      if (workshopAbortRef.current === controller) {
        workshopAbortRef.current = null;
        setWorkshopBusyStage(null);
      }
    }
  };

  const workshopActivity: WorkflowActivityState | null = useMemo(() => {
    if (!workshopBusyStage || !activeSeries) return null;
    const stageIdx = ["outline", "script", "critic", "shotlist", "produce"].indexOf(
      workshopBusyStage
    );
    const headlineMap: Record<NonNullable<typeof workshopBusyStage>, string> = {
      outline: "Shaping story hook & narrative beats…",
      script: "Writing spoken script & verifying claims…",
      critic: "Scoring pacing, <5s hook & safety…",
      shotlist: "Breaking script into animated camera shots…",
      produce: "Launching Studio episode voicing…",
    };
    return {
      id: `ws_${workshopBusyStage}`,
      kind: "workshop",
      headline: headlineMap[workshopBusyStage],
      sublabel: activeSeries.name,
      startedAtMs: workshopStartedAtMs,
      aspectRatio: activeSeries.defaultFormat === "9:16" ? "9:16" : "16:9",
      expectedSceneCount:
        workshopBusyStage === "shotlist" || workshopBusyStage === "produce"
          ? activeSeries.defaultSceneCount
          : 0,
      steps: [
        {
          id: "outline",
          label: "1. Hook & Story Outline",
          status: stageIdx === 0 ? "active" : stageIdx > 0 || outline ? "done" : "pending",
        },
        {
          id: "script",
          label: "2. Full Script & Claim Check",
          status: stageIdx === 1 ? "active" : stageIdx > 1 || scriptDraft ? "done" : "pending",
        },
        {
          id: "critic",
          label: "3. Pacing & Hook Critic",
          status: stageIdx === 2 ? "active" : stageIdx > 2 || criticReport ? "done" : "pending",
        },
        {
          id: "shotlist",
          label: "4. Shot List & Character Voices",
          status: stageIdx >= 3 ? "active" : "pending",
        },
      ],
    };
  }, [workshopBusyStage, activeSeries, workshopStartedAtMs, outline, scriptDraft, criticReport]);

  const historyList = activeSeries?.episodeHistory ?? [];

  return (
    <div className="max-w-[1160px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Top heading row */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1F2937] pb-4">
        <div>
          <h1 className="text-xl font-semibold text-[#F8FAFC] tracking-tight">
            Series, Show Bible &amp; Batch Queue
          </h1>
          <p className="text-xs text-[#94A3B8] mt-1">
            Define audience &amp; rules, run Outline → Script &amp; Claims → Critic → Shot List, and batch-produce resumable episodes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onCreateSeries}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#111827] hover:bg-[#161F31] border border-[#334155] text-[#F8FAFC] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New Series
          </button>

          {!isBatchRunning && resumableCount > 0 && (
            <button
              type="button"
              onClick={onResumeQueue}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#161F31] hover:bg-[#1F2937] border border-[#F59E0B]/60 text-[#FBBF24] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Resume Interrupted ({resumableCount})
            </button>
          )}

          {isBatchRunning ? (
            <button
              type="button"
              onClick={onStopQueue}
              className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#EF4444] hover:bg-[#DC2626] text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Square className="w-3 h-3 fill-current" />
              Stop Queue
            </button>
          ) : (
            <button
              type="button"
              onClick={onRunQueue}
              disabled={queuedCount === 0}
              className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#F59E0B] hover:bg-[#FBBF24] disabled:bg-[#1F2937] disabled:text-[#64748B] text-[#0B0F17] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Run Queue ({queuedCount})
            </button>
          )}
        </div>
      </div>

      {/* Main 2-column grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Series Show Bible */}
        <div className="lg:col-span-5 bg-[#111827] border border-[#1F2937] rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#F8FAFC] uppercase tracking-wider">
              Show Bible
            </span>
            {seriesList.length > 1 && activeSeries && (
              <button
                type="button"
                onClick={() => onDeleteSeries(activeSeries.id)}
                className="text-xs text-[#94A3B8] hover:text-[#EF4444] flex items-center gap-1 cursor-pointer"
                title="Delete series"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            )}
          </div>

          {seriesList.length > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {seriesList.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelectedSeriesId(s.id)}
                  className={`px-2.5 py-1 text-xs rounded-lg border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    activeSeries?.id === s.id
                      ? "bg-[#F59E0B] border-[#F59E0B] text-[#0B0F17] font-medium"
                      : "bg-[#0B0F17] border-[#1F2937] text-[#CBD5E1] hover:text-[#F8FAFC]"
                  }`}
                >
                  {s.name}
                </button>
              ))}
            </div>
          )}

          {activeSeries ? (
            <div className="space-y-3.5">
              <label className="block space-y-1">
                <span className="text-xs text-[#94A3B8]">Series name</span>
                <input
                  type="text"
                  value={activeSeries.name}
                  onChange={(e) =>
                    onUpdateSeries(activeSeries.id, (s) => ({ ...s, name: e.target.value }))
                  }
                  className="w-full bg-[#0B0F17] border border-[#1F2937] focus:border-[#F59E0B] rounded-lg px-3 py-2 text-sm text-[#F8FAFC] focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs text-[#94A3B8]">Premise &amp; theme</span>
                <textarea
                  rows={2}
                  value={activeSeries.premise}
                  onChange={(e) =>
                    onUpdateSeries(activeSeries.id, (s) => ({ ...s, premise: e.target.value }))
                  }
                  placeholder="A clever rat and a sleepy baker outsmart each other every morning…"
                  className="w-full bg-[#0B0F17] border border-[#1F2937] focus:border-[#F59E0B] rounded-lg px-3 py-2 text-xs leading-relaxed text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none resize-none"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs text-[#94A3B8]">Target audience</span>
                  <input
                    type="text"
                    value={activeSeries.audience || ""}
                    onChange={(e) =>
                      onUpdateSeries(activeSeries.id, (s) => ({ ...s, audience: e.target.value }))
                    }
                    placeholder="Young professionals, beginners…"
                    className="w-full bg-[#0B0F17] border border-[#1F2937] focus:border-[#F59E0B] rounded-lg px-2.5 py-1.5 text-xs text-[#F8FAFC] focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs text-[#94A3B8]">Show tone</span>
                  <input
                    type="text"
                    value={activeSeries.tone || ""}
                    onChange={(e) =>
                      onUpdateSeries(activeSeries.id, (s) => ({ ...s, tone: e.target.value }))
                    }
                    placeholder="Curious, punchy, visual humor…"
                    className="w-full bg-[#0B0F17] border border-[#1F2937] focus:border-[#F59E0B] rounded-lg px-2.5 py-1.5 text-xs text-[#F8FAFC] focus:outline-none"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs text-[#94A3B8]">Visual style</span>
                  <input
                    type="text"
                    value={activeSeries.visualStyle || ""}
                    onChange={(e) =>
                      onUpdateSeries(activeSeries.id, (s) => ({ ...s, visualStyle: e.target.value }))
                    }
                    placeholder="Warm cel-shaded cartoon"
                    className="w-full bg-[#0B0F17] border border-[#1F2937] focus:border-[#F59E0B] rounded-lg px-2.5 py-1.5 text-xs text-[#F8FAFC] focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs text-[#94A3B8]">Storytelling rules</span>
                  <input
                    type="text"
                    value={activeSeries.storytellingRules || ""}
                    onChange={(e) =>
                      onUpdateSeries(activeSeries.id, (s) => ({
                        ...s,
                        storytellingRules: e.target.value,
                      }))
                    }
                    placeholder="Hook < 5s, concrete props…"
                    className="w-full bg-[#0B0F17] border border-[#1F2937] focus:border-[#F59E0B] rounded-lg px-2.5 py-1.5 text-xs text-[#F8FAFC] focus:outline-none"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs text-[#94A3B8]">Default format</span>
                  <select
                    value={activeSeries.defaultFormat}
                    onChange={(e) =>
                      onUpdateSeries(activeSeries.id, (s) => ({
                        ...s,
                        defaultFormat: e.target.value as AspectRatio | "both",
                      }))
                    }
                    className="w-full bg-[#0B0F17] border border-[#1F2937] focus:border-[#F59E0B] rounded-lg px-2.5 py-2 text-xs text-[#F8FAFC] focus:outline-none"
                  >
                    <option value="9:16">9:16 Shorts / Reels</option>
                    <option value="16:9">16:9 YouTube</option>
                    <option value="both">Both (pair 16:9 + 9:16)</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs text-[#94A3B8]">Music mood</span>
                  <select
                    value={activeSeries.musicMood}
                    onChange={(e) =>
                      onUpdateSeries(activeSeries.id, (s) => ({
                        ...s,
                        musicMood: e.target.value as MusicMood,
                      }))
                    }
                    className="w-full bg-[#0B0F17] border border-[#1F2937] focus:border-[#F59E0B] rounded-lg px-2.5 py-2 text-xs text-[#F8FAFC] focus:outline-none"
                  >
                    {MUSIC_MOOD_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs text-[#94A3B8]">Episode length</span>
                  <select
                    value={activeSeries.defaultDurationSec}
                    onChange={(e) =>
                      onUpdateSeries(activeSeries.id, (s) => ({
                        ...s,
                        defaultDurationSec: Number(e.target.value),
                      }))
                    }
                    className="w-full bg-[#0B0F17] border border-[#1F2937] focus:border-[#F59E0B] rounded-lg px-2.5 py-2 text-xs text-[#F8FAFC] focus:outline-none"
                  >
                    {DURATION_PRESETS.map((p) => (
                      <option key={p.sec} value={p.sec}>
                        {p.label} · {p.sub}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs text-[#94A3B8]">Scenes per episode</span>
                  <select
                    value={activeSeries.defaultSceneCount}
                    onChange={(e) =>
                      onUpdateSeries(activeSeries.id, (s) => ({
                        ...s,
                        defaultSceneCount: Number(e.target.value),
                      }))
                    }
                    className="w-full bg-[#0B0F17] border border-[#1F2937] focus:border-[#F59E0B] rounded-lg px-2.5 py-2 text-xs text-[#F8FAFC] focus:outline-none"
                  >
                    {SCENE_COUNT_PRESETS.map((c) => (
                      <option key={c} value={c}>
                        {c} scenes
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs text-[#94A3B8]">Narration style</span>
                <select
                  value={activeSeries.defaultSpeakingStyle}
                  onChange={(e) =>
                    onUpdateSeries(activeSeries.id, (s) => ({
                      ...s,
                      defaultSpeakingStyle: e.target.value,
                    }))
                  }
                  className="w-full bg-[#0B0F17] border border-[#1F2937] focus:border-[#F59E0B] rounded-lg px-2.5 py-2 text-xs text-[#F8FAFC] focus:outline-none"
                >
                  {SPEAKING_STYLE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="inline-flex items-center gap-2 text-xs text-[#CBD5E1] cursor-pointer">
                <input
                  type="checkbox"
                  checked={activeSeries.sfxEnabled}
                  onChange={(e) =>
                    onUpdateSeries(activeSeries.id, (s) => ({
                      ...s,
                      sfxEnabled: e.target.checked,
                    }))
                  }
                  className="accent-[#F59E0B]"
                />
                Include automatic cartoon SFX &amp; voice ducking
              </label>

              {/* Episode History Memory */}
              <div className="pt-3 border-t border-[#1F2937] space-y-2">
                <button
                  type="button"
                  onClick={() => setShowHistory((v) => !v)}
                  className="w-full flex items-center justify-between text-xs font-medium text-[#CBD5E1] hover:text-[#F8FAFC] cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5 text-[#94A3B8]" />
                    Episode Memory ({historyList.length})
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-[#94A3B8] transition-transform ${showHistory ? "rotate-180" : ""}`}
                  />
                </button>
                {showHistory && (
                  <div className="space-y-1.5">
                    {historyList.length === 0 ? (
                      <p className="text-[11px] text-[#64748B]">
                        Completed episodes record here so pitches never repeat past topics.
                      </p>
                    ) : (
                      <>
                        {historyList.slice(-8).map((ep, idx) => (
                          <div
                            key={`${ep.title}_${idx}`}
                            className="flex items-start justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#0B0F17] border border-[#1F2937] text-[11px]"
                          >
                            <div className="min-w-0">
                              <div className="text-[#F8FAFC] font-medium truncate">{ep.title}</div>
                              <div className="text-[#94A3B8] truncate">{ep.topic}</div>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateSeries(activeSeries.id, (s) => ({
                                  ...s,
                                  episodeHistory: (s.episodeHistory ?? []).filter((h) => h !== ep),
                                }))
                              }
                              className="text-[#64748B] hover:text-[#EF4444] shrink-0 cursor-pointer"
                              aria-label="Remove history entry"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSeries(activeSeries.id, (s) => ({ ...s, episodeHistory: [] }))
                          }
                          className="text-[11px] text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                        >
                          Clear episode history
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Locked cast summary */}
              <div className="pt-3 border-t border-[#1F2937] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#CBD5E1]">
                    Locked Cast ({activeSeries.characters.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => onCopyCastFromProject(activeSeries.id)}
                    className="flex items-center gap-1 text-[11px] text-[#F59E0B] hover:text-[#FBBF24] cursor-pointer whitespace-nowrap"
                    title={`Copy cast from "${activeProject.title}"`}
                  >
                    <Copy className="w-3 h-3" />
                    Use current episode cast
                  </button>
                </div>

                {activeSeries.characters.length > 0 ? (
                  <div className="space-y-1.5">
                    {activeSeries.characters.map((ch) => (
                      <div
                        key={ch.id}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#0B0F17] border border-[#1F2937] text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: ch.rig.outfitColor || ch.rig.skinColor }}
                          />
                          <span className="text-[#F8FAFC] font-medium truncate">{ch.name}</span>
                        </div>
                        <span className="text-[11px] text-[#94A3B8] shrink-0">
                          {ch.rig.species || "human"} · {ch.kokoroVoiceId || ch.voiceName}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-[#64748B]">
                    No locked cast yet. Episodes will design characters automatically, or click “Use current episode cast” to lock them in.
                  </p>
                )}
              </div>
            </div>
          ) : null}
        </div>

        {/* Right: Story Workshop + Batch Episode Queue */}
        <div className="lg:col-span-7 space-y-4">
          {/* Collapsible Multi-Stage Story Workshop */}
          {activeSeries && (
            <div className="bg-[#111827] border border-[#1F2937] rounded-2xl overflow-hidden">
              <button
                type="button"
                onClick={() => setWorkshopOpen((o) => !o)}
                className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#161F31]/50 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[#F59E0B]" />
                  <div>
                    <div className="text-xs font-semibold text-[#F8FAFC] uppercase tracking-wider">
                      Story Workshop (Outline → Script &amp; Claims → Critic → Shot List)
                    </div>
                    <div className="text-[11px] text-[#94A3B8]">
                      Review claims &amp; critic pacing score before generating scenes and voiceovers.
                    </div>
                  </div>
                </div>
                <ChevronDown
                  className={`w-4 h-4 text-[#94A3B8] shrink-0 transition-transform ${workshopOpen ? "rotate-180" : ""}`}
                />
              </button>

              {workshopOpen && (
                <div className="px-4 sm:px-5 pb-5 pt-2 border-t border-[#1F2937] space-y-4">
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={workshopTopic}
                      onChange={(e) => setWorkshopTopic(e.target.value)}
                      placeholder="Episode topic (e.g. Why splitting paycheck envelopes beats willpower alone)"
                      className="flex-1 min-w-[220px] bg-[#0B0F17] border border-[#1F2937] focus:border-[#F59E0B] rounded-lg px-3 py-2 text-xs text-[#F8FAFC] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void handleRunOutline()}
                      disabled={!workshopTopic.trim() || workshopBusyStage !== null}
                      className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#F59E0B] hover:bg-[#FBBF24] disabled:bg-[#1F2937] disabled:text-[#64748B] text-[#0B0F17] cursor-pointer whitespace-nowrap"
                    >
                      {workshopBusyStage === "outline" && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      1. Outline
                    </button>
                  </div>

                  {workshopActivity && (
                    <WorkflowActivityCard
                      activity={workshopActivity}
                      onStop={handleStopWorkshop}
                      compact
                    />
                  )}

                  {workshopError && (
                    <div className="text-xs text-[#FCA5A5] bg-[#EF4444]/10 border border-[#EF4444]/30 rounded-lg px-3 py-2">
                      {workshopError}
                    </div>
                  )}

                  {outline && (
                    <div className="p-3.5 rounded-xl bg-[#0B0F17] border border-[#1F2937] space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs font-semibold text-[#F8FAFC]">{outline.title}</div>
                        <span className="text-[11px] font-mono text-[#94A3B8]">
                          ~{outline.estimatedWordCount} words
                        </span>
                      </div>
                      <div className="text-[11px] text-[#FBBF24]">Hook: {outline.hook}</div>
                      <ul className="list-disc list-inside text-[11px] text-[#CBD5E1] space-y-0.5">
                        {outline.beats.map((b, i) => (
                          <li key={i}>{b}</li>
                        ))}
                      </ul>
                      <div className="pt-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => void handleRunScript()}
                          disabled={workshopBusyStage !== null}
                          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#161F31] hover:bg-[#1F2937] border border-[#334155] text-[#F8FAFC] cursor-pointer"
                        >
                          {workshopBusyStage === "script" && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          2. Draft Script &amp; Check Claims
                        </button>
                      </div>
                    </div>
                  )}

                  {scriptDraft && (
                    <div className="p-3.5 rounded-xl bg-[#0B0F17] border border-[#1F2937] space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#F8FAFC]">Script Draft</span>
                        <span className="text-[11px] font-mono text-[#94A3B8]">
                          {scriptDraft.wordCount} words · ~{Math.round(scriptDraft.estimatedDurationSec)}s
                        </span>
                      </div>
                      <textarea
                        rows={5}
                        value={scriptDraft.fullScript}
                        onChange={(e) => {
                          const fullScript = e.target.value;
                          const words = fullScript.trim().split(/\s+/).filter(Boolean).length;
                          setScriptDraft({
                            ...scriptDraft,
                            fullScript,
                            wordCount: words,
                            estimatedDurationSec: Math.round(words / 2.35),
                          });
                        }}
                        className="w-full bg-[#111827] border border-[#1F2937] focus:border-[#F59E0B] rounded-lg px-3 py-2 text-xs leading-relaxed text-[#E2E8F0] focus:outline-none"
                      />

                      {scriptDraft.claims.length > 0 && (
                        <div className="space-y-1">
                          <div className="text-[11px] font-medium text-[#94A3B8] flex items-center gap-1">
                            <ShieldCheck className="w-3.5 h-3.5 text-[#38BDF8]" />
                            Claim &amp; Disclaimer Check ({scriptDraft.claims.length})
                          </div>
                          {scriptDraft.claims.map((c, idx) => (
                            <div
                              key={idx}
                              className="text-[11px] px-2.5 py-1.5 rounded bg-[#111827] border border-[#1F2937] text-[#CBD5E1]"
                            >
                              <span
                                className={`font-semibold mr-1.5 ${
                                  c.riskLevel === "high"
                                    ? "text-[#F87171]"
                                    : c.riskLevel === "medium"
                                    ? "text-[#FBBF24]"
                                    : "text-[#34D399]"
                                }`}
                              >
                                [{c.riskLevel.toUpperCase()}]
                              </span>
                              {c.statement} — <span className="text-[#94A3B8]">{c.note}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {scriptDraft.disclaimerNeeded && scriptDraft.suggestedDisclaimer && (
                        <div className="text-[11px] text-[#FDE68A] bg-[#F59E0B]/10 border border-[#F59E0B]/30 rounded-lg px-2.5 py-1.5">
                          Suggested disclaimer: {scriptDraft.suggestedDisclaimer}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-2 text-xs text-[#CBD5E1] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={scriptApproved}
                            onChange={(e) => setScriptApproved(e.target.checked)}
                            className="accent-[#10B981]"
                          />
                          Mark script &amp; claims approved
                        </label>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleRunCritic()}
                            disabled={workshopBusyStage !== null}
                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#161F31] hover:bg-[#1F2937] border border-[#334155] text-[#F8FAFC] cursor-pointer"
                          >
                            {workshopBusyStage === "critic" && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                            3. Critic Check
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleBuildShotListAndOpen()}
                            disabled={workshopBusyStage !== null}
                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#F59E0B] hover:bg-[#FBBF24] text-[#0B0F17] cursor-pointer"
                          >
                            {(workshopBusyStage === "shotlist" || workshopBusyStage === "produce") && (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            )}
                            <Clapperboard className="w-3.5 h-3.5" />
                            4. Build Shot List &amp; Voice
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {criticReport && (
                    <div className="p-3.5 rounded-xl bg-[#0B0F17] border border-[#334155] space-y-2 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[#F8FAFC]">
                          Critic Review: {criticReport.overallScore}/10
                        </span>
                        <span className="text-[11px] font-mono text-[#94A3B8]">
                          Hook &lt;5s: {criticReport.hookUnder5s ? "Yes" : "No"} · Clarity{" "}
                          {criticReport.clarityScore}/10 · Pacing {criticReport.pacingScore}/10
                        </span>
                      </div>
                      {criticReport.issues.length > 0 && (
                        <ul className="list-disc list-inside text-[11px] text-[#FCA5A5] space-y-0.5">
                          {criticReport.issues.map((iss, i) => (
                            <li key={i}>{iss}</li>
                          ))}
                        </ul>
                      )}
                      {criticReport.recommendedFixes.length > 0 && (
                        <ul className="list-disc list-inside text-[11px] text-[#CBD5E1] space-y-0.5">
                          {criticReport.recommendedFixes.map((fix, i) => (
                            <li key={i}>{fix}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Add ideas composer */}
          <div className="bg-[#111827] border border-[#1F2937] rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#F8FAFC] uppercase tracking-wider">
                Add Episode Ideas
              </span>
              {activeSeries && (
                <button
                  type="button"
                  onClick={() => void onPitchIdeas(activeSeries.id, 5)}
                  disabled={isPitching}
                  className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg bg-[#161F31] hover:bg-[#1F2937] border border-[#334155] text-[#FBBF24] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isPitching ? (
                    <ShimmerWaveBars bars={3} />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  {isPitching ? (
                    <ShimmerText className="text-xs">Pitching 5 ideas…</ShimmerText>
                  ) : (
                    "Pitch 5 Ideas"
                  )}
                </button>
              )}
            </div>

            {isPitching && (
              <div className="p-3 rounded-xl border border-[#1F2937] bg-[#0B0F17] space-y-2">
                <ShimmerText subtle className="text-[11px]">
                  Brainstorming fresh episode pitches from Show Bible &amp; Episode Memory…
                </ShimmerText>
                <SkeletonLines lines={3} compact />
              </div>
            )}

            <textarea
              rows={3}
              value={ideasInput}
              onChange={(e) => setIdeasInput(e.target.value)}
              placeholder={"Paste 1 episode idea per line, e.g.:\nA rat tries to steal the golden cheese without waking the cat.\nThe puppy discovers a glowing map hidden inside a rainy alley."}
              className="w-full bg-[#0B0F17] border border-[#1F2937] focus:border-[#F59E0B] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none resize-none"
            />

            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] text-[#64748B]">
                {activeSeries
                  ? `${activeSeries.defaultFormat === "both" ? "Pairs 16:9 + 9:16" : activeSeries.defaultFormat} · ${formatDurationLabel(activeSeries.defaultDurationSec)} · ${activeSeries.defaultSceneCount} scenes`
                  : ""}
              </span>
              <button
                type="button"
                onClick={handleAddLines}
                disabled={!activeSeries || !ideasInput.trim()}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#F59E0B] hover:bg-[#FBBF24] disabled:bg-[#1F2937] disabled:text-[#64748B] text-[#0B0F17] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add to Queue
              </button>
            </div>
          </div>

          {/* Queue list */}
          <div className="bg-[#111827] border border-[#1F2937] rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#1F2937] flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#F8FAFC] uppercase tracking-wider">
                Production Queue ({batchQueue.length})
              </span>
              {doneCount > 0 && !isBatchRunning && (
                <button
                  type="button"
                  onClick={onClearDoneItems}
                  className="text-xs text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                >
                  Clear completed
                </button>
              )}
            </div>

            {batchQueue.length === 0 ? (
              <div className="px-4 py-10 text-center space-y-2">
                <Film className="w-6 h-6 text-[#475569] mx-auto" />
                <div className="text-xs text-[#94A3B8]">
                  Your batch queue is empty. Paste episode ideas above or click{" "}
                  <span className="text-[#F8FAFC]">Pitch 5 Ideas</span>.
                </div>
              </div>
            ) : (
              <div className="divide-y divide-[#1F2937]">
                {batchQueue.map((item, idx) => {
                  const series = seriesList.find((s) => s.id === item.seriesId);
                  const linkedProject = item.projectId
                    ? projects.find((p) => p.id === item.projectId)
                    : undefined;
                  const isActive =
                    item.status === "writing" ||
                    item.status === "voicing" ||
                    item.status === "postkit";
                  const isExpanded = expandedBatchItemId === item.id || isActive;
                  const canExpand = Boolean(linkedProject || isActive || item.checkpoint);

                  return (
                    <div
                      key={item.id}
                      className={`px-4 py-3 space-y-2.5 transition-colors ${
                        isActive ? "bg-[#161F31]/45" : ""
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-mono text-[11px] tabular-nums text-[#64748B]">
                              #{idx + 1}
                            </span>
                            <span className="text-[#F8FAFC] font-medium truncate">
                              {series?.name || "Series"}
                            </span>
                            <span className="text-[#64748B]">·</span>
                            <span className="font-mono text-[11px] text-[#94A3B8]">
                              {item.aspectRatio}
                            </span>
                            <span className="text-[#64748B]">·</span>
                            <span
                              className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
                                item.status === "done"
                                  ? "text-[#34D399]"
                                  : item.status === "failed"
                                  ? "text-[#F87171]"
                                  : "text-[#94A3B8]"
                              }`}
                            >
                              {isActive && <ShimmerWaveBars bars={3} />}
                              {item.status === "done" && <CheckCircle2 className="w-3 h-3" />}
                              {item.status === "failed" && <AlertCircle className="w-3 h-3" />}
                              {isActive ? (
                                <ShimmerText className="text-[11px]">
                                  {item.progressLabel || STATUS_LABEL[item.status]}
                                </ShimmerText>
                              ) : (
                                item.progressLabel || STATUS_LABEL[item.status]
                              )}
                            </span>
                            {item.checkpoint && item.status !== "done" && (
                              <>
                                <span className="text-[#64748B]">·</span>
                                <span className="text-[11px] font-mono tabular-nums text-[#FBBF24]">
                                  Resumable {item.checkpoint.completedSceneIndices?.length ?? 0}/
                                  {item.checkpoint.totalScenes ?? "?"} scenes
                                </span>
                              </>
                            )}
                          </div>
                          <p className="text-xs text-[#CBD5E1] leading-relaxed break-words">
                            {item.prompt}
                          </p>
                          {item.error && (
                            <p className="text-[11px] text-[#FCA5A5]">{item.error}</p>
                          )}
                        </div>

                        <div className="flex items-center gap-1 shrink-0 pt-0.5">
                          {canExpand && !isActive && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedBatchItemId((prev) => (prev === item.id ? null : item.id))
                              }
                              className="p-1.5 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1F2937] rounded-md cursor-pointer"
                              title={isExpanded ? "Hide scene previews" : "Show scene previews"}
                              aria-label="Toggle live scene previews"
                            >
                              <ChevronDown
                                className={`w-3.5 h-3.5 transition-transform ${
                                  isExpanded ? "rotate-180" : ""
                                }`}
                              />
                            </button>
                          )}

                          {item.projectId && (
                            <button
                              type="button"
                              onClick={() => onOpenProject(item.projectId!)}
                              className="flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#F59E0B] hover:bg-[#1F2937] rounded-md cursor-pointer whitespace-nowrap"
                              title="Open episode in Studio"
                            >
                              <ExternalLink className="w-3 h-3" />
                              Open
                            </button>
                          )}

                          {(item.status === "failed" || item.status === "cancelled") && !isBatchRunning && (
                            <button
                              type="button"
                              onClick={() => onRetryItem(item.id)}
                              className="p-1.5 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1F2937] rounded-md cursor-pointer"
                              title={item.checkpoint ? "Resume / re-queue from checkpoint" : "Re-queue"}
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {item.status === "queued" && !isBatchRunning && (
                            <>
                              <button
                                type="button"
                                onClick={() => onMoveItem(item.id, "up")}
                                disabled={idx === 0}
                                className="p-1 text-[#64748B] hover:text-[#F8FAFC] disabled:opacity-30 cursor-pointer"
                                aria-label="Move up"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onMoveItem(item.id, "down")}
                                disabled={idx === batchQueue.length - 1}
                                className="p-1 text-[#64748B] hover:text-[#F8FAFC] disabled:opacity-30 cursor-pointer"
                                aria-label="Move down"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}

                          {!isActive && (
                            <button
                              type="button"
                              onClick={() => onRemoveItem(item.id)}
                              className="p-1.5 text-[#64748B] hover:text-[#EF4444] hover:bg-[#1F2937] rounded-md cursor-pointer"
                              aria-label="Remove item"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {isExpanded && canExpand && (
                        <div className="pt-2 border-t border-[#1F2937]/70">
                          {linkedProject ? (
                            <ScenePreviewSkeletonGrid
                              project={linkedProject}
                              expectedCount={linkedProject.scenes.length}
                              maxVisible={4}
                              onSelectScene={() => onOpenProject(linkedProject.id)}
                            />
                          ) : (
                            <div className="space-y-1.5">
                              <ShimmerText subtle className="text-[11px]">
                                Writing scenes &amp; locking episode cast…
                              </ShimmerText>
                              <SkeletonLines lines={2} compact />
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
