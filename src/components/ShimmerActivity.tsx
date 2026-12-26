import React, { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Circle,
  Loader2,
  Square,
  XCircle,
} from "lucide-react";
import type {
  AspectRatio,
  Project,
  WorkflowActivitySceneItem,
  WorkflowActivityState,
} from "../types";
import { getCachedSceneThumbnail } from "../lib/sceneThumbnailCache";

interface ShimmerTextProps {
  children: React.ReactNode;
  subtle?: boolean;
  className?: string;
}

export const ShimmerText: React.FC<ShimmerTextProps> = ({
  children,
  subtle = false,
  className = "",
}) => (
  <span
    className={`${subtle ? "studio-shimmer-text-subtle" : "studio-shimmer-text"} font-medium ${className}`}
  >
    {children}
  </span>
);

export const LiveElapsedTimer: React.FC<{
  startedAtMs: number;
  className?: string;
}> = ({ startedAtMs, className = "" }) => {
  const [elapsedSec, setElapsedSec] = useState(() =>
    Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000))
  );

  useEffect(() => {
    setElapsedSec(Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000)));
    const id = window.setInterval(() => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000)));
    }, 500);
    return () => window.clearInterval(id);
  }, [startedAtMs]);

  const mins = Math.floor(elapsedSec / 60);
  const secs = elapsedSec % 60;
  return (
    <span className={`font-mono text-[11px] tabular-nums text-[#94A3B8] ${className}`}>
      {mins}:{secs.toString().padStart(2, "0")}
    </span>
  );
};

export const ShimmerWaveBars: React.FC<{
  bars?: number;
  active?: boolean;
  className?: string;
}> = ({ bars = 5, active = true, className = "" }) => {
  const heights = [0.45, 0.9, 0.62, 1, 0.55, 0.8, 0.48];
  return (
    <span
      className={`inline-flex items-end gap-[2.5px] h-3.5 ${className}`}
      aria-hidden="true"
    >
      {Array.from({ length: bars }, (_, idx) => (
        <span
          key={idx}
          className={`w-[2.5px] rounded-sm ${
            active
              ? "studio-wave-bar bg-gradient-to-t from-[#F59E0B] via-[#FBBF24] to-[#F8FAFC]"
              : "bg-[#475569]"
          }`}
          style={{
            height: `${Math.round(heights[idx % heights.length] * 100)}%`,
            animationDelay: `${idx * 0.12}s`,
          }}
        />
      ))}
    </span>
  );
};

export const SkeletonLines: React.FC<{
  lines?: number;
  compact?: boolean;
  className?: string;
}> = ({ lines = 3, compact = false, className = "" }) => {
  const widths = ["w-[92%]", "w-[78%]", "w-[85%]", "w-[64%]"];
  return (
    <div className={`space-y-2 ${className}`} aria-hidden="true">
      {Array.from({ length: lines }, (_, idx) => (
        <div
          key={idx}
          className={`studio-skeleton-block rounded-md ${
            compact ? "h-2.5" : "h-3.5"
          } ${widths[idx % widths.length]}`}
        />
      ))}
    </div>
  );
};

interface ScenePreviewSkeletonGridProps {
  project?: Project;
  aspectRatio?: AspectRatio;
  expectedCount?: number;
  sceneItems?: WorkflowActivitySceneItem[];
  onSelectScene?: (sceneId: string) => void;
  maxVisible?: number;
}

export const ScenePreviewSkeletonGrid: React.FC<ScenePreviewSkeletonGridProps> = ({
  project,
  aspectRatio = "16:9",
  expectedCount = 0,
  sceneItems,
  onSelectScene,
  maxVisible = 8,
}) => {
  const effectiveRatio = project?.aspectRatio ?? aspectRatio;
  const totalSlots = Math.min(
    maxVisible,
    Math.max(sceneItems?.length ?? 0, project?.scenes.length ?? 0, expectedCount)
  );

  const thumbnails = useMemo(() => {
    if (!project) return new Map<number, string>();
    const map = new Map<number, string>();
    for (let i = 0; i < Math.min(project.scenes.length, maxVisible); i++) {
      const thumb = getCachedSceneThumbnail(project, i);
      if (thumb) map.set(i, thumb);
    }
    return map;
  }, [project, maxVisible]);

  if (totalSlots <= 0) return null;

  const isPortrait = effectiveRatio === "9:16";
  const readyCount =
    sceneItems?.filter((s) => s.status === "done").length ?? project?.scenes.length ?? 0;

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
        <span className="font-medium tracking-wide uppercase text-[10px] text-[#64748B]">
          Storyboard Frames
        </span>
        <span className="font-mono tabular-nums text-[#94A3B8]">
          {readyCount}/{Math.max(expectedCount, sceneItems?.length ?? 0, project?.scenes.length ?? 0)}
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {Array.from({ length: totalSlots }, (_, idx) => {
          const item = sceneItems?.[idx];
          const realScene = project?.scenes[idx];
          const thumbUrl = thumbnails.get(idx);
          const status =
            item?.status ?? (realScene?.audio.blobKey ? "done" : realScene ? "active" : "pending");
          const isInteractive = Boolean(realScene && onSelectScene);

          return (
            <button
              key={realScene?.id || `skel_scene_${idx}`}
              type="button"
              disabled={!isInteractive}
              onClick={() => {
                if (realScene && onSelectScene) onSelectScene(realScene.id);
              }}
              className={`group text-left rounded-lg overflow-hidden border transition-colors ${
                status === "active"
                  ? "border-[#F59E0B]/55 bg-[#0B0F17]"
                  : status === "done"
                  ? "border-[#1F2937] hover:border-[#334155] bg-[#0B0F17]"
                  : "border-[#1F2937]/70 bg-[#0B0F17]/60"
              } ${isInteractive ? "cursor-pointer" : "cursor-default"}`}
            >
              <div
                className={`relative overflow-hidden bg-[#0F172A] ${
                  isPortrait ? "aspect-[9/12]" : "aspect-[16/9]"
                }`}
              >
                {thumbUrl ? (
                  <img
                    src={thumbUrl}
                    alt={realScene?.title || `Scene ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="studio-skeleton-block w-full h-full flex items-center justify-center">
                    <span className="font-mono text-[10px] tabular-nums text-[#64748B]">
                      {idx + 1}
                    </span>
                  </div>
                )}

                {status === "active" && (
                  <div className="absolute inset-x-0 bottom-0 bg-[#0B0F17]/88 px-2 py-1 flex items-center justify-between gap-1 border-t border-[#1F2937]">
                    <ShimmerText subtle className="text-[10px] truncate">
                      Voicing
                    </ShimmerText>
                    <ShimmerWaveBars bars={3} />
                  </div>
                )}
              </div>

              <div className="px-2 py-1.5 border-t border-[#1F2937]/80">
                {realScene ? (
                  <>
                    <div className="text-[11px] font-medium text-[#E2E8F0] truncate">
                      {idx + 1}. {realScene.title}
                    </div>
                    <div className="text-[10px] text-[#64748B] truncate tabular-nums">
                      {status === "done" ? "Ready" : "Synthesizing"} · {realScene.durationSec.toFixed(1)}s
                    </div>
                  </>
                ) : (
                  <div className="space-y-1.5 py-0.5">
                    <div className="studio-skeleton-block h-2.5 w-4/5 rounded" />
                    <div className="studio-skeleton-block h-2 w-1/2 rounded" />
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

interface WorkflowActivityCardProps {
  activity: WorkflowActivityState;
  project?: Project;
  defaultExpanded?: boolean;
  onStop?: () => void;
  onSelectScene?: (sceneId: string) => void;
  compact?: boolean;
}

export const WorkflowActivityCard: React.FC<WorkflowActivityCardProps> = ({
  activity,
  project,
  defaultExpanded = false,
  onStop,
  onSelectScene,
  compact = false,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [peekSceneId, setPeekSceneId] = useState<string | null>(null);

  const doneSteps = activity.steps.filter((s) => s.status === "done").length;
  const activeStepNumber = Math.min(activity.steps.length, doneSteps + 1);
  const hasScenes =
    (activity.expectedSceneCount ?? 0) > 0 || (activity.sceneItems?.length ?? 0) > 0;

  const peekScene = project?.scenes.find((s) => s.id === peekSceneId) ?? null;

  // Collapsed mode: pure clickable shimmering text ONLY — no card box, border, background, icons, or counters
  if (!expanded) {
    return (
      <div className="py-1">
        <button
          type="button"
          onClick={() => setExpanded(true)}
          aria-expanded={false}
          className="inline-flex items-center text-left bg-transparent border-0 p-0 m-0 cursor-pointer focus:outline-none hover:opacity-90 transition-opacity"
        >
          <ShimmerText className="text-[13px] tracking-[-0.01em] leading-snug">
            {activity.headline}
          </ShimmerText>
        </button>
      </div>
    );
  }

  // Expanded mode: clean, single-elevation studio progress panel
  return (
    <div
      className={`rounded-xl border border-[#1F2937] bg-[#111827] overflow-hidden w-full transition-all ${
        compact ? "text-xs" : ""
      }`}
    >
      {/* Studio Header Bar */}
      <div className="px-4 py-3 border-b border-[#1F2937] flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setExpanded(false)}
          aria-expanded={true}
          className="min-w-0 flex-1 text-left cursor-pointer bg-transparent border-0 p-0 hover:opacity-90 transition-opacity"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <ShimmerText className="text-[13px] font-medium truncate">
              {activity.headline}
            </ShimmerText>
          </div>
          {activity.sublabel && (
            <div className="text-[11px] text-[#64748B] truncate mt-0.5">{activity.sublabel}</div>
          )}
        </button>

        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums text-[#94A3B8]">
            <span>
              {activeStepNumber} of {activity.steps.length}
            </span>
            <span className="text-[#334155]">|</span>
            <LiveElapsedTimer startedAtMs={activity.startedAtMs} />
          </div>

          {onStop && (
            <button
              type="button"
              onClick={onStop}
              className="flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded-md bg-[#0B0F17] hover:bg-[#1F2937] border border-[#334155] text-[#CBD5E1] hover:text-[#F8FAFC] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Square className="w-2.5 h-2.5 fill-current text-[#94A3B8]" />
              Stop
            </button>
          )}
        </div>
      </div>

      {/* Checklist & Storyboard Preview */}
      <div className="px-4 py-3.5 space-y-4">
        <div className="space-y-2.5">
          {activity.steps.map((step) => (
            <div key={step.id} className="flex items-start gap-2.5 text-xs">
              {step.status === "done" ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981] shrink-0 mt-0.5" />
              ) : step.status === "active" ? (
                <Loader2 className="w-3.5 h-3.5 text-[#F59E0B] animate-spin shrink-0 mt-0.5" />
              ) : step.status === "cancelled" || step.status === "error" ? (
                <XCircle className="w-3.5 h-3.5 text-[#EF4444] shrink-0 mt-0.5" />
              ) : (
                <Circle className="w-3.5 h-3.5 text-[#334155] shrink-0 mt-0.5" />
              )}

              <div className="min-w-0 flex-1 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                {step.status === "active" ? (
                  <ShimmerText className="text-xs">{step.label}</ShimmerText>
                ) : (
                  <span
                    className={
                      step.status === "done"
                        ? "text-[#E2E8F0]"
                        : step.status === "error" || step.status === "cancelled"
                        ? "text-[#FCA5A5]"
                        : "text-[#64748B]"
                    }
                  >
                    {step.label}
                  </span>
                )}
                {step.detail && (
                  <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                    {step.detail}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>

        {hasScenes ? (
          <div className="pt-3 border-t border-[#1F2937] space-y-3">
            <ScenePreviewSkeletonGrid
              project={project}
              aspectRatio={activity.aspectRatio}
              expectedCount={activity.expectedSceneCount}
              sceneItems={activity.sceneItems}
              onSelectScene={(sceneId) => {
                setPeekSceneId((prev) => (prev === sceneId ? null : sceneId));
                onSelectScene?.(sceneId);
              }}
            />

            {peekScene && project && (
              <div className="pt-2.5 border-t border-[#1F2937] space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-[#F8FAFC] truncate">
                    Scene {peekScene.order + 1}: {peekScene.title}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPeekSceneId(null)}
                    className="text-[11px] text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Close
                  </button>
                </div>
                <p className="text-xs text-[#CBD5E1] leading-relaxed">{peekScene.narrationText}</p>
                <div className="text-[11px] font-mono text-[#64748B] tabular-nums">
                  {project.characters.find((c) => c.id === peekScene.speakerCharacterId)?.name ||
                    "Cast"}{" "}
                  · {peekScene.durationSec.toFixed(1)}s · {peekScene.camera.shotType} shot
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="pt-3 border-t border-[#1F2937] space-y-2">
            <div className="text-[10px] font-medium uppercase tracking-wider text-[#64748B]">
              Drafting Output
            </div>
            <SkeletonLines lines={3} />
          </div>
        )}
      </div>
    </div>
  );
};
