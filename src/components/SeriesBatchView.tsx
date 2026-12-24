import React, { useMemo, useState } from "react";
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
} from "lucide-react";
import {
  DURATION_PRESETS,
  SCENE_COUNT_PRESETS,
  SPEAKING_STYLE_OPTIONS,
  formatDurationLabel,
  type AspectRatio,
  type BatchQueueItem,
  type MusicMood,
  type Project,
  type Series,
} from "../types";
import { MUSIC_MOOD_OPTIONS } from "../lib/audioEngine";

interface SeriesBatchViewProps {
  seriesList: Series[];
  batchQueue: BatchQueueItem[];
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
  onStopQueue: () => void;
  onRetryItem: (itemId: string) => void;
  onRemoveItem: (itemId: string) => void;
  onMoveItem: (itemId: string, dir: "up" | "down") => void;
  onClearDoneItems: () => void;
  onOpenProject: (projectId: string) => void;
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
  onStopQueue,
  onRetryItem,
  onRemoveItem,
  onMoveItem,
  onClearDoneItems,
  onOpenProject,
}) => {
  const [selectedSeriesId, setSelectedSeriesId] = useState<string>(seriesList[0]?.id ?? "");
  const [ideasInput, setIdeasInput] = useState("");

  const activeSeries = useMemo(
    () => seriesList.find((s) => s.id === selectedSeriesId) ?? seriesList[0] ?? null,
    [seriesList, selectedSeriesId]
  );

  const queuedCount = batchQueue.filter((i) => i.status === "queued").length;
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

  return (
    <div className="max-w-[1160px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Top heading row */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1F2937] pb-4">
        <div>
          <h1 className="text-xl font-semibold text-[#F8FAFC] tracking-tight">
            Series &amp; Batch Queue
          </h1>
          <p className="text-xs text-[#94A3B8] mt-1">
            Save a recurring cast &amp; style bible, pitch episodes, and produce full videos back-to-back.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCreateSeries}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#111827] hover:bg-[#161F31] border border-[#334155] text-[#F8FAFC] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New Series
          </button>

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
                <span className="text-xs text-[#94A3B8]">Premise &amp; tone</span>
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
                          {ch.rig.species || "human"} · {ch.voiceName}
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

        {/* Right: Batch Episode Queue */}
        <div className="lg:col-span-7 space-y-4">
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
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  {isPitching ? "Pitching…" : "Pitch 5 Ideas"}
                </button>
              )}
            </div>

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
                  const isActive =
                    item.status === "writing" ||
                    item.status === "voicing" ||
                    item.status === "postkit";

                  return (
                    <div
                      key={item.id}
                      className="px-4 py-3 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 text-xs">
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
                            className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                              item.status === "done"
                                ? "text-[#34D399]"
                                : item.status === "failed"
                                ? "text-[#F87171]"
                                : isActive
                                ? "text-[#FBBF24]"
                                : "text-[#94A3B8]"
                            }`}
                          >
                            {isActive && <Loader2 className="w-3 h-3 animate-spin" />}
                            {item.status === "done" && <CheckCircle2 className="w-3 h-3" />}
                            {item.status === "failed" && <AlertCircle className="w-3 h-3" />}
                            {item.progressLabel || STATUS_LABEL[item.status]}
                          </span>
                        </div>
                        <p className="text-xs text-[#CBD5E1] leading-relaxed break-words">
                          {item.prompt}
                        </p>
                        {item.error && (
                          <p className="text-[11px] text-[#FCA5A5]">{item.error}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0 pt-0.5">
                        {item.projectId && (
                          <button
                            type="button"
                            onClick={() => onOpenProject(item.projectId!)}
                            className="flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#F59E0B] hover:bg-[#1F2937] rounded-md cursor-pointer"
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
                            title="Re-queue"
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
