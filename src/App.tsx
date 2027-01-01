import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Clapperboard,
  Download,
  FolderKanban,
  Menu,
  Plus,
  Settings2,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import {
  DEFAULT_PIPELINE_DEFAULTS,
  type AppSection,
  type Character,
  type PipelineDefaults,
  type Project,
  type StudioStep,
} from "./types";
import {
  CHARACTERS_KEY,
  PIPELINE_KEY,
  PROJECTS_KEY,
  STARTER_CHARACTERS,
  UI_NAV_KEY,
  createBlankProject,
  createStarterProject,
  dedupeCharactersByName,
} from "./lib/studioStore";
import { StudioView } from "./components/StudioView";
import { ProjectsView } from "./components/ProjectsView";
import { CharactersView } from "./components/CharactersView";
import { PipelineSettingsView } from "./components/PipelineSettingsView";

interface ToastItem {
  id: number;
  message: string;
  tone: "info" | "success" | "error";
}

const NAV_ITEMS: { id: AppSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "studio", label: "Studio", icon: Clapperboard },
  { id: "projects", label: "Projects", icon: FolderKanban },
  { id: "characters", label: "Characters", icon: Users },
  { id: "pipeline", label: "Pipeline & Settings", icon: Settings2 },
];

const STUDIO_STEPS: { id: StudioStep; num: string; label: string }[] = [
  { id: "brief", num: "1", label: "Write Story" },
  { id: "preview", num: "2", label: "Watch & Download" },
];

function safeLoadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function App() {
  const [defaults, setDefaults] = useState<PipelineDefaults>(() => ({
    ...DEFAULT_PIPELINE_DEFAULTS,
    ...safeLoadJson<Partial<PipelineDefaults>>(PIPELINE_KEY, {}),
  }));

  const [characters, setCharacters] = useState<Character[]>(() => {
    const loaded = safeLoadJson<Character[]>(CHARACTERS_KEY, []);
    const deduped = dedupeCharactersByName(Array.isArray(loaded) ? loaded : []);
    return deduped.length > 0 ? deduped : STARTER_CHARACTERS;
  });

  const [projects, setProjects] = useState<Project[]>(() => {
    const loaded = safeLoadJson<Project[]>(PROJECTS_KEY, []);
    if (Array.isArray(loaded) && loaded.length > 0) return loaded;
    return [createStarterProject(DEFAULT_PIPELINE_DEFAULTS, STARTER_CHARACTERS)];
  });

  const [navState, setNavState] = useState<{ section: AppSection; activeProjectId: string }>(() => {
    const saved = safeLoadJson<{ section?: AppSection; activeProjectId?: string }>(UI_NAV_KEY, {});
    const section: AppSection =
      saved.section && ["studio", "projects", "characters", "pipeline"].includes(saved.section)
        ? saved.section
        : "studio";
    return {
      section,
      activeProjectId: saved.activeProjectId || "proj_demo",
    };
  });

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<ToastItem | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const primaryTriggerRef = useRef<(() => void) | null>(null);

  const activeProject = useMemo(() => {
    return projects.find((p) => p.id === navState.activeProjectId) ?? projects[0];
  }, [navState.activeProjectId, projects]);

  // Primitive-keyed safe persistence
  useEffect(() => {
    try {
      localStorage.setItem(PIPELINE_KEY, JSON.stringify(defaults));
    } catch {
      // ignore quota error
    }
  }, [defaults]);

  useEffect(() => {
    try {
      localStorage.setItem(CHARACTERS_KEY, JSON.stringify(characters));
    } catch {
      // ignore quota error
    }
  }, [characters]);

  useEffect(() => {
    try {
      localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
    } catch {
      // ignore quota error
    }
  }, [projects]);

  useEffect(() => {
    try {
      localStorage.setItem(UI_NAV_KEY, JSON.stringify(navState));
    } catch {
      // ignore quota error
    }
  }, [navState.section, navState.activeProjectId]);

  const showToast = useCallback((message: string, tone: "info" | "success" | "error" = "info") => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    const id = Date.now();
    setToast({ id, message, tone });
    toastTimerRef.current = window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3600);
  }, []);

  const handleChangeProject = useCallback((next: Project) => {
    setProjects((prev) => prev.map((p) => (p.id === next.id ? next : p)));
  }, []);

  const handleSyncCharacters = useCallback((incoming: Character[]) => {
    setCharacters((prev) => {
      const merged = dedupeCharactersByName([...prev, ...incoming]);
      return merged;
    });
  }, []);

  const handleChangeCharacters = useCallback((next: Character[]) => {
    const deduped = dedupeCharactersByName(next);
    setCharacters(deduped);
    // Keep characters inside projects updated if their visual rig changed
    const byId = new Map(deduped.map((c) => [c.id, c]));
    setProjects((prev) =>
      prev.map((p) => ({
        ...p,
        characters: p.characters.map((c) => byId.get(c.id) ?? c),
      }))
    );
  }, []);

  const handleCreateProject = useCallback(() => {
    const next = createBlankProject(defaults, characters);
    setProjects((prev) => [next, ...prev]);
    setNavState({ section: "studio", activeProjectId: next.id });
    setMobileMenuOpen(false);
    showToast("Started a new story project.", "info");
  }, [characters, defaults, showToast]);

  const handleOpenProject = useCallback((id: string) => {
    setNavState({ section: "studio", activeProjectId: id });
    setMobileMenuOpen(false);
  }, []);

  const handleDuplicateProject = useCallback(
    (id: string) => {
      const src = projects.find((p) => p.id === id);
      if (!src) return;
      const now = new Date().toISOString();
      const copy: Project = {
        ...JSON.parse(JSON.stringify(src)),
        id: `proj_${Date.now().toString(36)}`,
        title: `${src.title} (Copy)`,
        createdAt: now,
        updatedAt: now,
      };
      setProjects((prev) => [copy, ...prev]);
      showToast(`Duplicated "${src.title}".`, "success");
    },
    [projects, showToast]
  );

  const handleDeleteProject = useCallback(
    (id: string) => {
      if (projects.length <= 1) return;
      const next = projects.filter((p) => p.id !== id);
      setProjects(next);
      if (navState.activeProjectId === id && next[0]) {
        setNavState((s) => ({ ...s, activeProjectId: next[0].id }));
      }
      showToast("Project deleted.", "info");
    },
    [projects, navState.activeProjectId, showToast]
  );

  const handleImportProject = useCallback((imported: Project) => {
    setProjects((prev) => [imported, ...prev]);
    setNavState({ section: "studio", activeProjectId: imported.id });
  }, []);

  const goToStep = (step: StudioStep) => {
    if (!activeProject) return;
    if (step === "preview" && activeProject.scenes.length === 0) {
      showToast("Write your story and click Create Animated Video first.", "info");
      return;
    }
    handleChangeProject({ ...activeProject, step, updatedAt: new Date().toISOString() });
  };

  const contextualAction = useMemo(() => {
    if (navState.section !== "studio" || !activeProject) {
      return { label: "New Story", icon: Plus, onClick: handleCreateProject };
    }
    if (activeProject.step === "preview" && activeProject.scenes.length > 0) {
      return {
        label: "Download Video",
        icon: Download,
        onClick: () => primaryTriggerRef.current?.(),
      };
    }
    return {
      label: "Create Video",
      icon: Sparkles,
      onClick: () => primaryTriggerRef.current?.(),
    };
  }, [activeProject, handleCreateProject, navState.section]);

  const PrimaryIcon = contextualAction.icon;

  return (
    <div className="flex min-h-screen bg-[#0B0F17] text-slate-100">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Slim Left Navigation Rail */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[224px] shrink-0 flex-col border-r border-slate-800 bg-[#0D131E] transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Brand */}
        <div className="flex h-14 items-center justify-between border-b border-slate-800/80 px-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500 font-display text-xs font-bold text-slate-950">
              SR
            </span>
            <span className="font-display text-sm font-bold tracking-tight text-slate-100">
              StoryRig
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation"
            className="rounded-md p-1 text-slate-400 hover:text-slate-100 lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Nav Items */}
        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = navState.section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setNavState((s) => ({ ...s, section: item.id }));
                  setMobileMenuOpen(false);
                }}
                className={`flex w-full items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                  active
                    ? "bg-amber-500/12 text-amber-300"
                    : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-100"
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? "text-amber-400" : "text-slate-400"}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Bottom New Story Shortcut */}
        <div className="border-t border-slate-800/80 p-3">
          <button
            type="button"
            onClick={handleCreateProject}
            className="flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-amber-500/60 hover:text-amber-300"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Story</span>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Single-Row Top Bar */}
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-800 bg-[#0B0F17]/95 px-4 backdrop-blur-sm sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <div className="flex min-w-0 items-center gap-2 text-xs">
              <span className="hidden text-slate-500 sm:inline">
                {NAV_ITEMS.find((n) => n.id === navState.section)?.label}
              </span>
              {navState.section === "studio" && activeProject && (
                <>
                  <span className="hidden text-slate-700 sm:inline">/</span>
                  <span className="truncate font-display text-sm font-semibold text-slate-100">
                    {activeProject.title}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Center 1-2-3-4 Stepper (only in Studio) */}
          {navState.section === "studio" && activeProject && (
            <nav
              aria-label="Production steps"
              className="hidden items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/90 p-1 md:flex"
            >
              {STUDIO_STEPS.map((st, idx) => {
                const active =
                  st.id === "preview"
                    ? activeProject.step === "preview" || activeProject.step === "direct"
                    : activeProject.step === "brief" || activeProject.step === "enhance";
                const disabled = st.id === "preview" && activeProject.scenes.length === 0;
                return (
                  <React.Fragment key={st.id}>
                    <button
                      type="button"
                      onClick={() => goToStep(st.id)}
                      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                        active
                          ? "bg-amber-500 text-slate-950"
                          : disabled
                          ? "cursor-not-allowed text-slate-600"
                          : "text-slate-300 hover:bg-slate-800 hover:text-slate-100"
                      }`}
                    >
                      <span className="font-mono text-[10px] opacity-80 tabular-nums">{st.num}</span>
                      <span>{st.label}</span>
                    </button>
                    {idx < STUDIO_STEPS.length - 1 && (
                      <span className="px-0.5 text-slate-700">·</span>
                    )}
                  </React.Fragment>
                );
              })}
            </nav>
          )}

          {/* Contextual Primary Action */}
          <button
            type="button"
            onClick={contextualAction.onClick}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400"
          >
            <PrimaryIcon className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{contextualAction.label}</span>
          </button>
        </header>

        {/* Mobile Stepper Strip (Studio only) */}
        {navState.section === "studio" && activeProject && (
          <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-800 bg-slate-950/60 px-4 py-2 md:hidden">
            {STUDIO_STEPS.map((st) => {
              const active = activeProject.step === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => goToStep(st.id)}
                  className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium ${
                    active ? "bg-amber-500 text-slate-950" : "text-slate-400"
                  }`}
                >
                  <span className="font-mono text-[10px] tabular-nums">{st.num}</span>
                  <span>{st.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Active Section */}
        <main className="min-h-0 flex-1 overflow-y-auto">
          {navState.section === "studio" && activeProject && (
            <StudioView
              project={activeProject}
              characters={characters}
              onChangeProject={handleChangeProject}
              onSyncCharacters={handleSyncCharacters}
              onToast={showToast}
              primaryTriggerRef={primaryTriggerRef}
            />
          )}

          {navState.section === "projects" && (
            <ProjectsView
              projects={projects}
              activeProjectId={activeProject?.id ?? ""}
              onOpenProject={handleOpenProject}
              onCreateProject={handleCreateProject}
              onDuplicateProject={handleDuplicateProject}
              onDeleteProject={handleDeleteProject}
              onImportProject={handleImportProject}
              onToast={showToast}
            />
          )}

          {navState.section === "characters" && (
            <CharactersView
              characters={characters}
              onChangeCharacters={handleChangeCharacters}
              onToast={showToast}
            />
          )}

          {navState.section === "pipeline" && activeProject && (
            <PipelineSettingsView
              defaults={defaults}
              activeProject={activeProject}
              onChangeDefaults={setDefaults}
              onToast={showToast}
            />
          )}
        </main>
      </div>

      {/* Inline Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 flex max-w-sm items-center gap-2.5 rounded-lg border px-4 py-2.5 text-xs font-medium shadow-xl ${
            toast.tone === "success"
              ? "border-emerald-500/40 bg-[#0F1E1A] text-emerald-200"
              : toast.tone === "error"
              ? "border-red-500/40 bg-[#1E1012] text-red-200"
              : "border-slate-700 bg-slate-900 text-slate-200"
          }`}
        >
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="text-slate-400 hover:text-slate-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

export default App;
