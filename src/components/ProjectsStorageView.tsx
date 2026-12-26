import React, { useState } from "react";
import {
  Trash2,
  FolderOpen,
  Download,
  CheckCircle2,
  AlertTriangle,
  Eraser,
} from "lucide-react";
import {
  GITHUB_FREE_ARTIFACT_LIMIT_BYTES,
  type PipelineSettings,
  type Project,
} from "../types";
import { formatBytes, getProjectTotalDuration } from "../lib/lipsync";

interface ProjectsStorageViewProps {
  projects: Project[];
  activeProjectId: string;
  settings: PipelineSettings;
  onUpdateSettings: (updater: (s: PipelineSettings) => PipelineSettings) => void;
  onOpenProject: (projectId: string) => void;
  onToggleExported: (projectId: string) => void;
  onDownloadProjectJson: (projectId: string) => void;
  onFreeProjectAudio: (projectId: string) => Promise<void>;
  onDeleteProject: (projectId: string) => Promise<void>;
  onCleanupAllExported: () => Promise<void>;
  onNewEmptyProject: () => void;
}

export const ProjectsStorageView: React.FC<ProjectsStorageViewProps> = ({
  projects,
  activeProjectId,
  settings,
  onUpdateSettings,
  onOpenProject,
  onToggleExported,
  onDownloadProjectJson,
  onFreeProjectAudio,
  onDeleteProject,
  onCleanupAllExported,
  onNewEmptyProject,
}) => {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const projectAudioBytes = (p: Project) =>
    p.scenes.reduce((sum, s) => sum + (s.audio.byteSize || 0), 0);

  const totalLocalAudioBytes = projects.reduce((sum, p) => sum + projectAudioBytes(p), 0);
  const totalEstimatedArtifactBytes = projects.reduce(
    (sum, p) => sum + (p.storage.estimatedMp4Bytes || 0),
    0
  );
  const totalCombinedBytes = totalEstimatedArtifactBytes + totalLocalAudioBytes;
  const pctUsed = Math.min(
    100,
    (totalCombinedBytes / GITHUB_FREE_ARTIFACT_LIMIT_BYTES) * 100
  );
  const remainingBytes = Math.max(0, GITHUB_FREE_ARTIFACT_LIMIT_BYTES - totalCombinedBytes);
  const exportedCount = projects.filter((p) => p.storage.exported).length;

  const barColor =
    pctUsed >= 90 ? "bg-[#EF4444]" : pctUsed >= 75 ? "bg-[#F59E0B]" : "bg-[#10B981]";

  const confirmProject = projects.find((p) => p.id === confirmDeleteId) ?? null;

  return (
    <div className="max-w-[980px] mx-auto px-6 py-10 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-[#1F2937]">
        <div>
          <h1 className="text-2xl font-semibold text-[#F8FAFC] tracking-tight">
            Your Projects
          </h1>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Once you download a video, delete its project here to free up your 500 MB GitHub storage for new stories.
          </p>
        </div>
        <button
          type="button"
          onClick={onNewEmptyProject}
          className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#F59E0B] hover:bg-[#FBBF24] text-[#0B0F17] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          New Project
        </button>
      </div>

      {/* Simple Storage Bar */}
      <div className="bg-[#111827] border border-[#1F2937] rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div className="text-sm font-medium text-[#F8FAFC]">
            Storage used:{" "}
            <span className="font-mono tabular-nums">{formatBytes(totalCombinedBytes)}</span>{" "}
            <span className="text-[#94A3B8]">of 500 MB</span>
          </div>
          <div className="text-xs text-[#94A3B8] font-mono tabular-nums">
            {formatBytes(remainingBytes)} free
          </div>
        </div>

        <div className="w-full h-2 bg-[#0B0F17] rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-300 ${barColor}`}
            style={{ width: `${Math.max(pctUsed, 2)}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="flex items-center gap-2 text-xs text-[#94A3B8]">
            Auto-remove old GitHub exports after
            <select
              value={settings.retentionDays}
              onChange={(e) =>
                onUpdateSettings((s) => ({
                  ...s,
                  retentionDays: Number(e.target.value) as 1 | 3 | 7 | 14 | 30,
                }))
              }
              className="rounded-md bg-[#0B0F17] border border-[#1F2937] px-2 py-1 text-xs text-[#F8FAFC]"
            >
              <option value={1}>1 day</option>
              <option value={3}>3 days (recommended)</option>
              <option value={7}>7 days</option>
              <option value={14}>14 days</option>
              <option value={30}>30 days</option>
            </select>
          </label>

          <button
            type="button"
            onClick={onCleanupAllExported}
            disabled={exportedCount === 0}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#161F31] hover:bg-[#EF4444]/15 hover:text-[#FCA5A5] disabled:opacity-40 border border-[#334155] rounded-lg text-[#F8FAFC] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Eraser className="w-3.5 h-3.5" />
            Remove Exported ({exportedCount})
          </button>
        </div>
      </div>

      {pctUsed >= 75 && (
        <div
          className={`flex items-start gap-2.5 p-4 rounded-xl border text-xs ${
            pctUsed >= 90
              ? "bg-[#EF4444]/10 border-[#EF4444]/40 text-[#FECACA]"
              : "bg-[#F59E0B]/10 border-[#F59E0B]/40 text-[#FDE68A]"
          }`}
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            You're getting close to the 500 MB free GitHub storage limit. Download any finished videos you want to keep, then remove them below.
          </span>
        </div>
      )}

      {/* Clean Project List */}
      <div className="bg-[#111827] border border-[#1F2937] rounded-xl divide-y divide-[#1F2937]">
        {projects.map((p) => {
          const audioBytes = projectAudioBytes(p);
          const dur = getProjectTotalDuration(p);
          const isActive = p.id === activeProjectId;
          return (
            <div
              key={p.id}
              className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 hover:bg-[#161F31]/40 transition-colors"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-[#F8FAFC] truncate">
                    {p.title}
                  </span>
                  {isActive && (
                    <span className="text-[11px] font-medium text-[#F59E0B]">Open</span>
                  )}
                </div>
                <div className="mt-0.5 text-xs text-[#94A3B8]">
                  {p.scenes.length} scenes · {dur.toFixed(0)}s · {p.aspectRatio === "16:9" ? "Landscape" : "Vertical"} · ~{formatBytes(p.storage.estimatedMp4Bytes + audioBytes)}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onToggleExported(p.id)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg cursor-pointer transition-colors ${
                    p.storage.exported
                      ? "text-[#10B981] bg-[#10B981]/10"
                      : "text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1F2937]"
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {p.storage.exported ? "Exported" : "Mark exported"}
                </button>
                <button
                  type="button"
                  onClick={() => onOpenProject(p.id)}
                  title="Open"
                  className="p-2 text-[#CBD5E1] hover:text-[#F8FAFC] hover:bg-[#1F2937] rounded-lg cursor-pointer"
                >
                  <FolderOpen className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onDownloadProjectJson(p.id)}
                  title="Save project file"
                  className="p-2 text-[#CBD5E1] hover:text-[#F8FAFC] hover:bg-[#1F2937] rounded-lg cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                </button>
                {audioBytes > 0 && (
                  <button
                    type="button"
                    onClick={() => onFreeProjectAudio(p.id)}
                    className="px-2.5 py-1.5 text-xs text-[#94A3B8] hover:text-[#F59E0B] hover:bg-[#1F2937] rounded-lg cursor-pointer"
                  >
                    Clear audio
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(p.id)}
                  title="Delete project"
                  className="p-2 text-[#94A3B8] hover:text-[#EF4444] hover:bg-[#EF4444]/10 rounded-lg cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Delete Confirmation Modal */}
      {confirmProject && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#111827] border border-[#334155] rounded-xl p-6 space-y-4">
            <h3 className="text-base font-semibold text-[#F8FAFC]">
              Delete “{confirmProject.title}”?
            </h3>
            <p className="text-xs leading-relaxed text-[#94A3B8]">
              This clears the project and frees about{" "}
              <span className="font-mono text-[#10B981]">
                {formatBytes(
                  confirmProject.storage.estimatedMp4Bytes + projectAudioBytes(confirmProject)
                )}
              </span>{" "}
              of storage space.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="px-3.5 py-1.5 text-xs font-medium text-[#CBD5E1] hover:text-[#F8FAFC] bg-[#161F31] border border-[#334155] rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const id = confirmProject.id;
                  setConfirmDeleteId(null);
                  await onDeleteProject(id);
                }}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#DC2626] hover:bg-[#EF4444] rounded-lg cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
