import React, { useMemo, useRef, useState } from "react";
import {
  Copy,
  Download,
  FolderOpen,
  Plus,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import {
  formatDuration,
  type Project,
  type StudioStep,
} from "../types";
import { countVoicedScenes, getProjectDurationSec } from "../lib/studioStore";

interface ProjectsViewProps {
  projects: Project[];
  activeProjectId: string;
  onOpenProject: (id: string) => void;
  onCreateProject: () => void;
  onDuplicateProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onImportProject: (project: Project) => void;
  onToast: (message: string, tone?: "info" | "success" | "error") => void;
}

const STEP_LABELS: Record<StudioStep, string> = {
  brief: "Brief",
  enhance: "Enhance",
  direct: "Direct",
  preview: "Ready",
};

export const ProjectsView: React.FC<ProjectsViewProps> = ({
  projects,
  activeProjectId,
  onOpenProject,
  onCreateProject,
  onDuplicateProject,
  onDeleteProject,
  onImportProject,
  onToast,
}) => {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "draft" | "ready">("all");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects
      .filter((p) => {
        if (filter === "ready" && p.step !== "preview") return false;
        if (filter === "draft" && p.step === "preview") return false;
        if (!q) return true;
        return (
          p.title.toLowerCase().includes(q) ||
          p.prompt.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [filter, projects, query]);

  const handleExportJson = (proj: Project) => {
    const blob = new Blob([JSON.stringify(proj, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const slug = proj.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "storyrig-project";
    a.href = url;
    a.download = `${slug}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2500);
    onToast(`Exported ${slug}.json`, "success");
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<Project>;
      if (!parsed.title || !Array.isArray(parsed.scenes)) {
        throw new Error("That file is not a valid StoryRig project JSON.");
      }
      const now = new Date().toISOString();
      const imported: Project = {
        ...(parsed as Project),
        id: `proj_${Date.now().toString(36)}`,
        createdAt: now,
        updatedAt: now,
      };
      onImportProject(imported);
      onToast(`Imported "${imported.title}".`, "success");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not import project JSON.", "error");
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-100">Projects</h1>
          <p className="mt-1 font-mono text-xs text-slate-400 tabular-nums">
            {projects.length} {projects.length === 1 ? "project" : "projects"} saved locally in this browser
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-200 hover:border-slate-500"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Import JSON</span>
          </button>
          <button
            type="button"
            onClick={onCreateProject}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Story</span>
          </button>
        </div>
      </div>

      {/* Search & Filter */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[220px] flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search projects..."
            className="w-full rounded-lg border border-slate-800 bg-slate-900 py-2 pl-9 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
          />
        </div>

        <div className="inline-flex rounded-lg border border-slate-800 bg-slate-900 p-0.5">
          {(["all", "draft", "ready"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`rounded-md px-3 py-1 text-xs font-medium capitalize transition-colors ${
                filter === f ? "bg-slate-800 text-slate-100" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {/* Flat Tabular List */}
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/60">
        {filtered.length === 0 ? (
          <div className="px-6 py-16 text-center text-sm text-slate-400">
            No matching projects found.
          </div>
        ) : (
          <div className="divide-y divide-slate-800">
            {filtered.map((p) => {
              const dur = getProjectDurationSec(p);
              const voiced = countVoicedScenes(p);
              const isActive = p.id === activeProjectId;
              const isConfirming = confirmDeleteId === p.id;
              return (
                <div
                  key={p.id}
                  className={`flex flex-wrap items-center justify-between gap-4 px-4 py-3.5 transition-colors hover:bg-slate-800/40 ${
                    isActive ? "bg-amber-500/[0.04]" : ""
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onOpenProject(p.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="truncate text-sm font-semibold text-slate-100">{p.title}</span>
                      {isActive && (
                        <span className="font-mono text-[10px] font-medium uppercase tracking-wider text-amber-400">
                          Current
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-400 tabular-nums">
                      {STEP_LABELS[p.step]} · {p.aspectRatio} · {p.scenes.length} scenes · {formatDuration(dur)}
                      {p.scenes.length > 0 ? ` · ${voiced}/${p.scenes.length} voiced` : ""}
                    </p>
                  </button>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenProject(p.id)}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-amber-500 hover:text-amber-300"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                      <span>Open</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateProject(p.id)}
                      aria-label="Duplicate project"
                      className="rounded-lg border border-slate-800 p-1.5 text-slate-400 hover:border-slate-600 hover:text-slate-100"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportJson(p)}
                      aria-label="Export project JSON"
                      className="rounded-lg border border-slate-800 p-1.5 text-slate-400 hover:border-slate-600 hover:text-slate-100"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                    {isConfirming ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteProject(p.id);
                            setConfirmDeleteId(null);
                          }}
                          className="rounded-lg bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-500"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-lg border border-slate-700 px-2 py-1 text-xs text-slate-300 hover:bg-slate-800"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={projects.length <= 1}
                        onClick={() => setConfirmDeleteId(p.id)}
                        aria-label="Delete project"
                        className="rounded-lg border border-slate-800 p-1.5 text-slate-400 hover:border-red-500/40 hover:text-red-400 disabled:opacity-30"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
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
  );
};
