import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  MessageSquarePlus,
  Layers,
  Users,
  FolderOpen,
  SlidersHorizontal,
  Download,
  Wrench,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  X,
} from "lucide-react";
import {
  DEFAULT_AUDIO_MIX,
  DEFAULT_STUDIO_SETTINGS,
  VOICE_OPTIONS,
  formatDurationLabel,
  parseDurationInput,
  parseSceneCountInput,
  type ActiveView,
  type AspectRatio,
  type AudioMixSettings,
  type BatchQueueItem,
  type Character,
  type GuidedDraft,
  type GuidedSession,
  type GuidedStep,
  type PipelineSettings,
  type Project,
  type Scene,
  type Series,
  type StudioMode,
  type StudioSettings,
  type VoiceName,
} from "./types";
import {
  base64ToBlob,
  deleteAudioClips,
  extractVisemesFromBlob,
  saveAudioClip,
} from "./lib/audioDb";
import {
  computeSceneHash,
  estimateProjectMp4Bytes,
  estimateSpeechDuration,
  formatBytes,
  generateTextVisemes,
} from "./lib/lipsync";
import { downloadPipelineZip } from "./lib/pipelineGenerator";
import { createStarterProject, DEFAULT_PIPELINE_SETTINGS } from "./lib/starterData";
import { ChatStudioView, type ChatMessage } from "./components/ChatStudioView";
import { CastView } from "./components/CastView";
import { PipelineView } from "./components/PipelineView";
import { ProjectsStorageView } from "./components/ProjectsStorageView";
import { SeriesBatchView } from "./components/SeriesBatchView";
import { SettingsDrawer } from "./components/SettingsDrawer";

const PROJECTS_STORAGE_KEY = "storyrig_projects_v1";
const PIPELINE_SETTINGS_KEY = "storyrig_pipeline_settings_v1";
const STUDIO_SETTINGS_KEY = "storyrig_studio_settings_v1";
const CHAT_STORAGE_KEY = "storyrig_chat_v2";
const SERIES_STORAGE_KEY = "storyrig_series_v1";
const BATCH_STORAGE_KEY = "storyrig_batch_v1";

const GUIDED_ORDER: GuidedStep[] = ["ratio", "duration", "scenes", "voice", "style"];

interface ToastMessage {
  id: number;
  text: string;
  tone: "info" | "success" | "error";
}

function loadInitialProjects(): Project[] {
  try {
    const raw = localStorage.getItem(PROJECTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Project[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // Fallback
  }
  return [createStarterProject()];
}

function loadInitialPipelineSettings(): PipelineSettings {
  try {
    const raw = localStorage.getItem(PIPELINE_SETTINGS_KEY);
    if (raw) {
      return { ...DEFAULT_PIPELINE_SETTINGS, ...(JSON.parse(raw) as Partial<PipelineSettings>) };
    }
  } catch {
    // Fallback
  }
  return DEFAULT_PIPELINE_SETTINGS;
}

function loadInitialStudioSettings(): StudioSettings {
  try {
    const raw = localStorage.getItem(STUDIO_SETTINGS_KEY);
    if (raw) {
      return { ...DEFAULT_STUDIO_SETTINGS, ...(JSON.parse(raw) as Partial<StudioSettings>) };
    }
  } catch {
    // Fallback
  }
  return DEFAULT_STUDIO_SETTINGS;
}

function loadInitialMessages(): ChatMessage[] {
  try {
    const raw = localStorage.getItem(CHAT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ChatMessage[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Fallback
  }
  return [];
}

function createDefaultSeries(seedCharacters: Character[] = []): Series {
  const now = new Date().toISOString();
  return {
    id: `series_${Date.now().toString(36)}`,
    name: "My Cartoon Series",
    premise: "Fun, bite-sized 2D animated stories with expressive characters and lively sound.",
    defaultFormat: "both",
    defaultDurationSec: 60,
    defaultSceneCount: 6,
    defaultSpeakingStyle: "Warm, engaging animated storyteller",
    musicMood: "playful",
    sfxEnabled: true,
    characters: seedCharacters.map((c) => ({ ...c, rig: { ...c.rig } })),
    createdAt: now,
    updatedAt: now,
  };
}

function loadInitialSeries(seedCharacters: Character[]): Series[] {
  try {
    const raw = localStorage.getItem(SERIES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Series[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // Fallback
  }
  return [createDefaultSeries(seedCharacters)];
}

function loadInitialBatchQueue(): BatchQueueItem[] {
  try {
    const raw = localStorage.getItem(BATCH_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as BatchQueueItem[];
      if (Array.isArray(parsed)) {
        // Recover any interrupted in-progress items from prior reload back to cancelled
        return parsed.map((item) =>
          item.status === "writing" || item.status === "voicing" || item.status === "postkit"
            ? { ...item, status: "cancelled", progressLabel: "Stopped" }
            : item
        );
      }
    }
  } catch {
    // Fallback
  }
  return [];
}

function formatSpecSummary(draft: GuidedDraft): string {
  const ratioLabel = draft.aspectRatio === "16:9" ? "Landscape" : "Vertical";
  const shortStyle =
    draft.speakingStyle.length > 28
      ? draft.speakingStyle.slice(0, 26) + "…"
      : draft.speakingStyle;
  return `${ratioLabel} · ${formatDurationLabel(draft.durationSec)} · ${draft.sceneCount} scenes · ${draft.voiceName} · ${shortStyle}`;
}

export default function App() {
  const [projects, setProjects] = useState<Project[]>(() => loadInitialProjects());
  const [activeProjectId, setActiveProjectId] = useState<string>(() => loadInitialProjects()[0].id);
  const [pipelineSettings, setPipelineSettings] = useState<PipelineSettings>(() =>
    loadInitialPipelineSettings()
  );
  const [studioSettings, setStudioSettings] = useState<StudioSettings>(() =>
    loadInitialStudioSettings()
  );
  const [messages, setMessages] = useState<ChatMessage[]>(() => loadInitialMessages());
  const [seriesList, setSeriesList] = useState<Series[]>(() =>
    loadInitialSeries(loadInitialProjects()[0]?.characters ?? [])
  );
  const [batchQueue, setBatchQueue] = useState<BatchQueueItem[]>(() => loadInitialBatchQueue());
  const [view, setView] = useState<ActiveView>("studio");

  // Header dropdown & Settings slide-over drawer
  const [menuOpen, setMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const generationAbortRef = useRef<AbortController | null>(null);
  const batchAbortRef = useRef<AbortController | null>(null);
  const batchQueueRef = useRef(batchQueue);
  useEffect(() => {
    batchQueueRef.current = batchQueue;
  }, [batchQueue]);
  const seriesListRef = useRef(seriesList);
  useEffect(() => {
    seriesListRef.current = seriesList;
  }, [seriesList]);

  // Deterministic 5-step Guided Q&A session
  const [guidedSession, setGuidedSession] = useState<GuidedSession | null>(null);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? projects[0] ?? createStarterProject(),
    [projects, activeProjectId]
  );

  const [selectedSceneId, setSelectedSceneId] = useState<string>(
    () => activeProject.scenes[0]?.id ?? ""
  );

  const [isGenerating, setIsGenerating] = useState(false);
  const [isBatchRunning, setIsBatchRunning] = useState(false);
  const [isPitching, setIsPitching] = useState(false);
  const [generatingPostKitProjectId, setGeneratingPostKitProjectId] = useState<string | null>(null);
  const [progressLabel, setProgressLabel] = useState("");
  const [rewritingSceneId, setRewritingSceneId] = useState<string | null>(null);
  const [synthesizingSceneId, setSynthesizingSceneId] = useState<string | null>(null);
  const [downloadingBundle, setDownloadingBundle] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((text: string, tone: "info" | "success" | "error" = "info") => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const appendMessage = useCallback(
    (msg: Omit<ChatMessage, "id" | "timestamp">) => {
      const full: ChatMessage = {
        ...msg,
        id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, full]);
      return full;
    },
    []
  );

  // Close header dropdown on outside click or Escape
  useEffect(() => {
    const onDocClick = (ev: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(ev.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        setMenuOpen(false);
        setSettingsOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(projects));
    } catch {
      notify("Browser storage is full. Clear old audio clips in Projects.", "error");
    }
  }, [projects, notify]);

  useEffect(() => {
    try {
      localStorage.setItem(PIPELINE_SETTINGS_KEY, JSON.stringify(pipelineSettings));
    } catch {
      // ignore
    }
  }, [pipelineSettings]);

  useEffect(() => {
    try {
      localStorage.setItem(STUDIO_SETTINGS_KEY, JSON.stringify(studioSettings));
    } catch {
      // ignore
    }
  }, [studioSettings]);

  useEffect(() => {
    try {
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages.slice(-40)));
    } catch {
      // ignore
    }
  }, [messages]);

  useEffect(() => {
    try {
      localStorage.setItem(SERIES_STORAGE_KEY, JSON.stringify(seriesList));
    } catch {
      // ignore
    }
  }, [seriesList]);

  useEffect(() => {
    try {
      localStorage.setItem(BATCH_STORAGE_KEY, JSON.stringify(batchQueue.slice(-60)));
    } catch {
      // ignore
    }
  }, [batchQueue]);

  useEffect(() => {
    if (!activeProject.scenes.some((s) => s.id === selectedSceneId)) {
      setSelectedSceneId(activeProject.scenes[0]?.id ?? "");
    }
  }, [activeProject, selectedSceneId]);

  const updateProjectById = useCallback((projId: string, updater: (p: Project) => Project) => {
    setProjects((prev) =>
      prev.map((p) => {
        if (p.id !== projId) return p;
        const next = updater(p);
        return {
          ...next,
          storage: {
            ...next.storage,
            estimatedMp4Bytes: estimateProjectMp4Bytes(next),
          },
          updatedAt: new Date().toISOString(),
        };
      })
    );
  }, []);

  const updateActiveProject = useCallback(
    (updater: (p: Project) => Project) => updateProjectById(activeProject.id, updater),
    [activeProject.id, updateProjectById]
  );

  const isAbortError = (err: unknown): boolean =>
    (err instanceof DOMException && err.name === "AbortError") ||
    (typeof err === "object" &&
      err !== null &&
      "name" in err &&
      (err as { name?: string }).name === "AbortError");

  const handleStopGeneration = useCallback(() => {
    const controller = generationAbortRef.current;
    if (controller) {
      generationAbortRef.current = null;
      controller.abort();
    }
    setIsGenerating(false);
    setProgressLabel("");
    appendMessage({ role: "assistant", text: "Stopped." });
  }, [appendMessage]);

  // Voice synthesis helper
  const synthesizeVoiceForProjectScene = useCallback(
    async (
      proj: Project,
      scene: Scene,
      overrideVoice?: VoiceName,
      overrideStyle?: string,
      signal?: AbortSignal
    ): Promise<Scene> => {
      const speaker = proj.characters.find((c) => c.id === scene.speakerCharacterId);
      const resp = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal,
        body: JSON.stringify({
          text: scene.narrationText,
          voice: overrideVoice || speaker?.voiceName || studioSettings.voiceName,
          style: overrideStyle || scene.voiceStyle || studioSettings.speakingStyle,
          model: proj.geminiTtsModel,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || "Voice generation failed.");
      }

      const blob = base64ToBlob(data.base64, data.mimeType || "audio/wav");
      const blobKey = `${proj.id}_${scene.id}_${Date.now()}`;
      await saveAudioClip(blobKey, blob);

      let measuredDur = scene.durationSec;
      let visemes = generateTextVisemes(scene.narrationText, scene.durationSec);
      try {
        const extracted = await extractVisemesFromBlob(blob);
        measuredDur = extracted.durationSec;
        visemes = extracted.visemes;
      } catch {
        // fallback text visemes
      }

      if (scene.audio.blobKey) {
        await deleteAudioClips([scene.audio.blobKey]).catch(() => undefined);
      }

      const paddedDur = Math.max(2.0, Number((measuredDur + 0.18).toFixed(2)));
      const updated: Scene = {
        ...scene,
        durationSec: paddedDur,
        audio: {
          mimeType: data.mimeType || "audio/wav",
          durationSec: measuredDur,
          blobKey,
          byteSize: blob.size,
          source: "gemini",
          visemeTimeline: visemes,
        },
        lastError: undefined,
      };
      updated.contentHash = computeSceneHash(updated, proj.characters, proj.aspectRatio);
      updated.renderStatus = "cached";
      return updated;
    },
    [studioSettings.speakingStyle, studioSettings.voiceName]
  );

  // Full automatic creation pipeline honoring exact chosen parameters
  const runAutoCreateStory = async (prompt: string, spec: GuidedDraft) => {
    generationAbortRef.current?.abort();
    const controller = new AbortController();
    generationAbortRef.current = controller;

    setGuidedSession(null);
    setIsGenerating(true);
    setProgressLabel(`Writing ${spec.sceneCount} scenes and designing characters…`);
    try {
      const resp = await fetch("/api/story", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          prompt,
          aspectRatio: spec.aspectRatio,
          targetDurationSec: spec.durationSec,
          sceneCount: spec.sceneCount,
          preferredVoice: spec.voiceName,
          speakingStyle: spec.speakingStyle,
          customSuggestions: spec.customSuggestions,
          stylePreset: "storybook",
          existingCharacters: studioSettings.keepSameCharacters ? activeProject.characters : [],
        }),
      });
      const data = await resp.json();
      if (controller.signal.aborted) return;
      if (!resp.ok) {
        throw new Error(data.error || "Could not create your story.");
      }

      const characters: Character[] = studioSettings.keepSameCharacters
        ? activeProject.characters
        : (data.characters || []).map((c: Character, idx: number) =>
            idx === 0 ? { ...c, voiceName: spec.voiceName } : c
          );

      const now = new Date().toISOString();
      const projId = `proj_${Date.now().toString(36)}`;
      const validIds = new Set(characters.map((c) => c.id));
      const fallbackId = characters[0]?.id ?? "char_1";

      const scenes: Scene[] = (data.scenes || []).map(
        (raw: Omit<Scene, "id" | "order" | "audio" | "contentHash" | "renderStatus">, idx: number) => {
          const speakerId = validIds.has(raw.speakerCharacterId)
            ? raw.speakerCharacterId
            : fallbackId;
          const dur = Number(raw.durationSec) || estimateSpeechDuration(raw.narrationText);
          const activeChars = (raw.activeCharacters || [])
            .filter((a) => validIds.has(a.characterId))
            .slice(0, 4);
          const safeActive =
            activeChars.length > 0
              ? activeChars
              : [
                  {
                    characterId: speakerId,
                    slot: "center" as const,
                    facing: "right" as const,
                    pose: "wave" as const,
                    emotion: "happy" as const,
                  },
                ];

          const base: Scene = {
            id: `${projId}_s${idx + 1}`,
            order: idx,
            title: raw.title || `Scene ${idx + 1}`,
            durationSec: dur,
            narrationText: raw.narrationText || "",
            speakerCharacterId: speakerId,
            voiceStyle: raw.voiceStyle || spec.speakingStyle,
            sfxCue: raw.sfxCue,
            transition: raw.transition,
            activeCharacters: safeActive,
            background: raw.background,
            camera: raw.camera,
            audio: {
              mimeType: "audio/wav",
              durationSec: dur,
              byteSize: 0,
              source: "preview",
              visemeTimeline: generateTextVisemes(raw.narrationText || "", dur),
            },
            contentHash: "",
            renderStatus: "draft",
          };
          base.contentHash = computeSceneHash(base, characters, spec.aspectRatio);
          return base;
        }
      );

      let newProj: Project = {
        id: projId,
        title: data.title || "New Story",
        synopsis: data.synopsis || prompt,
        prompt,
        aspectRatio: spec.aspectRatio,
        fps: 24,
        stylePreset: "storybook",
        targetDurationSec: spec.durationSec,
        ttsEngine: pipelineSettings.defaultTtsEngine,
        geminiTtsModel: studioSettings.ttsModel,
        characters,
        scenes,
        storage: {
          exported: false,
          estimatedMp4Bytes: 0,
          retentionDays: pipelineSettings.retentionDays,
          publishRelease: pipelineSettings.publishToReleases,
        },
        createdAt: now,
        updatedAt: now,
      };
      newProj.storage.estimatedMp4Bytes = estimateProjectMp4Bytes(newProj);

      setProjects((prev) => [newProj, ...prev]);
      setActiveProjectId(newProj.id);
      setSelectedSceneId(scenes[0]?.id ?? "");

      // Auto-voice every scene using the selected speaker/style
      let voicedCount = 0;
      const updatedScenes = [...scenes];
      for (let i = 0; i < updatedScenes.length; i++) {
        if (controller.signal.aborted) return;
        setProgressLabel(`Voicing scene ${i + 1} of ${updatedScenes.length}…`);
        try {
          const voiced = await synthesizeVoiceForProjectScene(
            newProj,
            updatedScenes[i],
            undefined,
            spec.speakingStyle,
            controller.signal
          );
          if (controller.signal.aborted) return;
          updatedScenes[i] = voiced;
          voicedCount++;
          newProj = { ...newProj, scenes: [...updatedScenes] };
          updateProjectById(newProj.id, () => newProj);
        } catch (voiceErr) {
          if (isAbortError(voiceErr) || controller.signal.aborted) return;
          // Keep going gracefully with lip-sync preview
        }
      }

      if (controller.signal.aborted) return;

      const voiceNote =
        voicedCount === scenes.length
          ? "with voiceovers and lip-sync"
          : voicedCount > 0
          ? `with ${voicedCount}/${scenes.length} voices ready`
          : "ready to watch (you can add voices in Edit)";

      appendMessage({
        role: "assistant",
        summaryLine: formatSpecSummary(spec),
        text: `“${newProj.title}” is ready ${voiceNote}. Play it below—ask me to change any scene, or click Edit to adjust it yourself.`,
        projectId: newProj.id,
      });
    } catch (err) {
      if (isAbortError(err) || controller.signal.aborted) return;
      const msg = err instanceof Error ? err.message : "Something went wrong making that story.";
      appendMessage({ role: "assistant", text: `I couldn't finish that video: ${msg}` });
      notify(msg, "error");
    } finally {
      if (generationAbortRef.current === controller) {
        generationAbortRef.current = null;
        setIsGenerating(false);
        setProgressLabel("");
      }
    }
  };

  // Automatic single-scene edit flow
  const runAutoEditScene = async (sceneNumber: number, instruction: string) => {
    const idx = Math.max(0, Math.min(activeProject.scenes.length - 1, (sceneNumber || 1) - 1));
    const target = activeProject.scenes[idx];
    if (!target) return;

    generationAbortRef.current?.abort();
    const controller = new AbortController();
    generationAbortRef.current = controller;

    setIsGenerating(true);
    setProgressLabel(`Updating scene ${idx + 1}…`);
    try {
      const resp = await fetch("/api/edit-scene", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          projectTitle: activeProject.title,
          characters: activeProject.characters,
          previousScene: idx > 0 ? activeProject.scenes[idx - 1] : null,
          targetScene: target,
          nextScene: idx < activeProject.scenes.length - 1 ? activeProject.scenes[idx + 1] : null,
          instruction,
        }),
      });
      const revised = await resp.json();
      if (controller.signal.aborted) return;
      if (!resp.ok) throw new Error(revised.error || "Could not update that scene.");

      const validIds = new Set(activeProject.characters.map((c) => c.id));
      const dur = Number(revised.durationSec) || estimateSpeechDuration(revised.narrationText);
      let nextScene: Scene = {
        ...target,
        title: revised.title || target.title,
        durationSec: dur,
        narrationText: revised.narrationText || target.narrationText,
        speakerCharacterId: validIds.has(revised.speakerCharacterId)
          ? revised.speakerCharacterId
          : target.speakerCharacterId,
        voiceStyle: revised.voiceStyle || target.voiceStyle,
        sfxCue: revised.sfxCue || target.sfxCue,
        transition: revised.transition || target.transition,
        activeCharacters:
          Array.isArray(revised.activeCharacters) && revised.activeCharacters.length > 0
            ? revised.activeCharacters.filter((a: { characterId: string }) =>
                validIds.has(a.characterId)
              )
            : target.activeCharacters,
        background: revised.background || target.background,
        camera: revised.camera || target.camera,
        audio: {
          mimeType: "audio/wav",
          durationSec: dur,
          blobKey: undefined,
          byteSize: 0,
          source: "preview",
          visemeTimeline: generateTextVisemes(revised.narrationText || target.narrationText, dur),
        },
        lastError: undefined,
      };
      nextScene.contentHash = computeSceneHash(
        nextScene,
        activeProject.characters,
        activeProject.aspectRatio
      );

      if (target.audio.blobKey) {
        await deleteAudioClips([target.audio.blobKey]).catch(() => undefined);
      }

      setProgressLabel(`Updating voice for scene ${idx + 1}…`);
      try {
        nextScene = await synthesizeVoiceForProjectScene(
          activeProject,
          nextScene,
          undefined,
          undefined,
          controller.signal
        );
      } catch (voiceErr) {
        if (isAbortError(voiceErr) || controller.signal.aborted) return;
        // Keep preview lip-sync
      }

      if (controller.signal.aborted) return;

      updateProjectById(activeProject.id, (p) => ({
        ...p,
        scenes: p.scenes.map((s) => (s.id === target.id ? nextScene : s)),
      }));
      setSelectedSceneId(nextScene.id);

      appendMessage({
        role: "assistant",
        text: `Updated Scene ${idx + 1} (“${nextScene.title}”). Everything else stayed untouched.`,
        projectId: activeProject.id,
      });
    } catch (err) {
      if (isAbortError(err) || controller.signal.aborted) return;
      const msg = err instanceof Error ? err.message : "Could not update that scene.";
      appendMessage({ role: "assistant", text: `Sorry, I couldn't change that scene: ${msg}` });
      notify(msg, "error");
    } finally {
      if (generationAbortRef.current === controller) {
        generationAbortRef.current = null;
        setIsGenerating(false);
        setProgressLabel("");
      }
    }
  };

  // Start the 5-step Guided Q&A session (independent of Manual Settings)
  const startGuidedFlow = (prompt: string) => {
    setGuidedSession({
      active: true,
      step: "ratio",
      prompt,
      draft: {
        aspectRatio: "16:9",
        durationSec: 60,
        sceneCount: 6,
        voiceName: "Kore",
        speakingStyle: "Warm, engaging animated storyteller",
        customSuggestions: [],
      },
    });
  };

  const handleGuidedRatio = (ratio: AspectRatio, customSuggestion?: string) => {
    if (!guidedSession) return;
    appendMessage({
      role: "user",
      text: customSuggestion
        ? customSuggestion.replace(/^Framing \/ ratio note:\s*/i, "")
        : ratio === "16:9"
        ? "Landscape (16:9)"
        : "Vertical (9:16)",
    });
    setGuidedSession({
      ...guidedSession,
      step: "duration",
      draft: {
        ...guidedSession.draft,
        aspectRatio: ratio,
        customSuggestions: customSuggestion
          ? [...guidedSession.draft.customSuggestions, customSuggestion]
          : guidedSession.draft.customSuggestions,
      },
    });
  };

  const handleGuidedDuration = (durationSec: number, customSuggestion?: string) => {
    if (!guidedSession) return;
    appendMessage({
      role: "user",
      text: `${formatDurationLabel(durationSec)} total`,
    });
    setGuidedSession({
      ...guidedSession,
      step: "scenes",
      draft: {
        ...guidedSession.draft,
        durationSec,
        customSuggestions: customSuggestion
          ? [...guidedSession.draft.customSuggestions, customSuggestion]
          : guidedSession.draft.customSuggestions,
      },
    });
  };

  const handleGuidedScenes = (count: number, customSuggestion?: string) => {
    if (!guidedSession) return;
    appendMessage({ role: "user", text: `${count} scenes` });
    setGuidedSession({
      ...guidedSession,
      step: "voice",
      draft: {
        ...guidedSession.draft,
        sceneCount: count,
        customSuggestions: customSuggestion
          ? [...guidedSession.draft.customSuggestions, customSuggestion]
          : guidedSession.draft.customSuggestions,
      },
    });
  };

  const handleGuidedVoice = (voice: VoiceName, customSuggestion?: string) => {
    if (!guidedSession) return;
    appendMessage({
      role: "user",
      text: customSuggestion
        ? customSuggestion.replace(/^Voice preference:\s*/i, "")
        : `${voice} voice`,
    });
    setGuidedSession({
      ...guidedSession,
      step: "style",
      draft: {
        ...guidedSession.draft,
        voiceName: voice,
        customSuggestions: customSuggestion
          ? [...guidedSession.draft.customSuggestions, customSuggestion]
          : guidedSession.draft.customSuggestions,
      },
    });
  };

  const handleGuidedStyle = (style: string) => {
    if (!guidedSession) return;
    appendMessage({ role: "user", text: style });
    const finalDraft: GuidedDraft = { ...guidedSession.draft, speakingStyle: style };
    void runAutoCreateStory(guidedSession.prompt, finalDraft);
  };

  const handleGuidedBack = () => {
    if (!guidedSession) return;
    const idx = GUIDED_ORDER.indexOf(guidedSession.step);
    if (idx > 0) {
      setGuidedSession({ ...guidedSession, step: GUIDED_ORDER[idx - 1] });
    }
  };

  const handleGuidedCancel = () => {
    setGuidedSession(null);
    appendMessage({
      role: "assistant",
      text: "No problem—send a new story idea whenever you're ready.",
    });
  };

  // Main chat composer handler (also supports typing answers mid-wizard!)
  const handleSendMessage = async (
    text: string,
    opts?: { baseMessages?: ChatMessage[]; skipGuidedCheck?: boolean }
  ) => {
    // Handle natural typed input when a Guided step is active
    if (!opts?.skipGuidedCheck && guidedSession?.active) {
      const lower = text.toLowerCase();
      if (guidedSession.step === "ratio") {
        const isVert =
          lower.includes("vert") ||
          lower.includes("9") ||
          lower.includes("short") ||
          lower.includes("reel") ||
          lower.includes("portrait") ||
          lower.includes("tiktok");
        handleGuidedRatio(isVert ? "9:16" : "16:9", `Framing / ratio note: ${text}`);
        return;
      }
      if (guidedSession.step === "duration") {
        const parsed = parseDurationInput(text);
        if (parsed) {
          handleGuidedDuration(parsed.seconds);
        } else {
          notify('Try a length like "90s", "2m", "3 min", or "2m 30s" (up to 5m).', "info");
        }
        return;
      }
      if (guidedSession.step === "scenes") {
        const parsed = parseSceneCountInput(text);
        if (parsed) {
          handleGuidedScenes(parsed.count);
        } else {
          notify("Enter a scene count between 3 and 24.", "info");
        }
        return;
      }
      if (guidedSession.step === "voice") {
        const found = VOICE_OPTIONS.find((v) => lower.includes(v.id.toLowerCase()));
        handleGuidedVoice(found ? found.id : guidedSession.draft.voiceName, `Voice preference: ${text}`);
        return;
      }
      if (guidedSession.step === "style") {
        handleGuidedStyle(text);
        return;
      }
    }

    const baseMessages = opts?.baseMessages ?? messages;
    const isFreshThread = baseMessages.length === 0;
    appendMessage({ role: "user", text });

    // If there are no generated videos yet, skip extra routing round-trip
    if (isFreshThread) {
      if (studioSettings.mode === "guided") {
        startGuidedFlow(text);
      } else {
        await runAutoCreateStory(text, {
          aspectRatio: studioSettings.aspectRatio,
          durationSec: studioSettings.durationSec,
          sceneCount: studioSettings.sceneCount,
          voiceName: studioSettings.voiceName,
          speakingStyle: studioSettings.speakingStyle,
          customSuggestions: [],
        });
      }
      return;
    }

    generationAbortRef.current?.abort();
    const controller = new AbortController();
    generationAbortRef.current = controller;

    setIsGenerating(true);
    setProgressLabel("Thinking…");

    try {
      const resp = await fetch("/api/chat-intent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          message: text,
          currentProject: {
            title: activeProject.title,
            aspectRatio: activeProject.aspectRatio,
            scenes: activeProject.scenes.map((s) => ({
              title: s.title,
              narrationText: s.narrationText,
            })),
          },
        }),
      });
      const plan = await resp.json();
      if (controller.signal.aborted) return;
      if (!resp.ok) throw new Error(plan.error || "Could not understand that request.");

      if (plan.intent === "create_story") {
        generationAbortRef.current = null;
        setIsGenerating(false);
        setProgressLabel("");
        if (studioSettings.mode === "guided") {
          startGuidedFlow(text);
        } else {
          await runAutoCreateStory(text, {
            aspectRatio: studioSettings.aspectRatio,
            durationSec: studioSettings.durationSec,
            sceneCount: studioSettings.sceneCount,
            voiceName: studioSettings.voiceName,
            speakingStyle: studioSettings.speakingStyle,
            customSuggestions: [],
          });
        }
      } else if (plan.intent === "edit_scene") {
        generationAbortRef.current = null;
        await runAutoEditScene(
          plan.targetSceneNumber || activeProject.scenes.length,
          plan.editInstruction || text
        );
      } else if (plan.intent === "change_aspect") {
        const nextAspect: AspectRatio = plan.aspectRatio === "9:16" ? "9:16" : "16:9";
        updateActiveProject((p) => ({
          ...p,
          aspectRatio: nextAspect,
          scenes: p.scenes.map((s) => ({
            ...s,
            contentHash: computeSceneHash(s, p.characters, nextAspect),
          })),
        }));
        appendMessage({
          role: "assistant",
          text:
            nextAspect === "9:16"
              ? "Done—switched your video to vertical."
              : "Done—switched your video to landscape.",
          projectId: activeProject.id,
        });
      } else {
        appendMessage({
          role: "assistant",
          text: plan.reply || "Tell me a story idea and I'll animate it for you!",
        });
      }
    } catch (err) {
      if (isAbortError(err) || controller.signal.aborted) return;
      const msg = err instanceof Error ? err.message : "Something went wrong.";
      appendMessage({ role: "assistant", text: `Oops—${msg}` });
      notify(msg, "error");
    } finally {
      if (generationAbortRef.current === controller) {
        generationAbortRef.current = null;
        setIsGenerating(false);
        setProgressLabel("");
      }
    }
  };

  const handleEditUserMessage = async (messageId: string, newText: string) => {
    const trimmed = newText.trim();
    if (!trimmed) return;
    const idx = messages.findIndex((m) => m.id === messageId && m.role === "user");
    if (idx === -1) return;

    const controller = generationAbortRef.current;
    if (controller) {
      generationAbortRef.current = null;
      controller.abort();
      setIsGenerating(false);
      setProgressLabel("");
    }

    const baseMessages = messages.slice(0, idx);
    setMessages(baseMessages);
    setGuidedSession(null);
    await handleSendMessage(trimmed, { baseMessages, skipGuidedCheck: true });
  };

  const handleRetryMessage = async (assistantMessageId: string) => {
    const errIdx = messages.findIndex((m) => m.id === assistantMessageId);
    if (errIdx === -1) return;
    let userIdx = -1;
    for (let i = errIdx - 1; i >= 0; i--) {
      if (messages[i].role === "user") {
        userIdx = i;
        break;
      }
    }
    if (userIdx === -1) return;

    const controller = generationAbortRef.current;
    if (controller) {
      generationAbortRef.current = null;
      controller.abort();
      setIsGenerating(false);
      setProgressLabel("");
    }

    const promptText = messages[userIdx].text;
    const baseMessages = messages.slice(0, userIdx);
    setMessages(baseMessages);
    setGuidedSession(null);
    await handleSendMessage(promptText, { baseMessages, skipGuidedCheck: true });
  };

  const handleNewChat = () => {
    const controller = generationAbortRef.current;
    if (controller) {
      generationAbortRef.current = null;
      controller.abort();
      setIsGenerating(false);
      setProgressLabel("");
    }
    setMessages([]);
    setGuidedSession(null);
    setView("studio");
    setMenuOpen(false);
  };

  // Manual drawer edit actions
  const handleUpdateScene = useCallback(
    (sceneId: string, updater: (scene: Scene) => Scene) => {
      updateActiveProject((proj) => ({
        ...proj,
        scenes: proj.scenes.map((s) => {
          if (s.id !== sceneId) return s;
          const edited = updater(s);
          const visemes =
            edited.narrationText !== s.narrationText ||
            (edited.durationSec !== s.durationSec && edited.audio.source === "preview")
              ? generateTextVisemes(edited.narrationText, edited.durationSec)
              : edited.audio.visemeTimeline;

          const updated: Scene = {
            ...edited,
            lastError: undefined,
            audio: { ...edited.audio, durationSec: edited.durationSec, visemeTimeline: visemes },
          };
          updated.contentHash = computeSceneHash(updated, proj.characters, proj.aspectRatio);
          return updated;
        }),
      }));
    },
    [updateActiveProject]
  );

  const handleRewriteScene = async (sceneId: string, instruction: string) => {
    const idx = activeProject.scenes.findIndex((s) => s.id === sceneId);
    if (idx === -1) return;
    setRewritingSceneId(sceneId);
    try {
      await runAutoEditScene(idx + 1, instruction);
    } finally {
      setRewritingSceneId(null);
    }
  };

  const handleGenerateVoice = async (sceneId: string) => {
    const scene = activeProject.scenes.find((s) => s.id === sceneId);
    if (!scene) return;
    setSynthesizingSceneId(sceneId);
    try {
      const updated = await synthesizeVoiceForProjectScene(activeProject, scene);
      updateActiveProject((p) => ({
        ...p,
        scenes: p.scenes.map((s) => (s.id === sceneId ? updated : s)),
      }));
      notify(`Voice ready for “${scene.title}”.`, "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Voice generation failed.";
      updateActiveProject((p) => ({
        ...p,
        scenes: p.scenes.map((s) => (s.id === sceneId ? { ...s, lastError: msg } : s)),
      }));
      notify(msg, "error");
    } finally {
      setSynthesizingSceneId(null);
    }
  };

  const handleDeleteScene = async (sceneId: string) => {
    if (activeProject.scenes.length <= 1) return;
    const victim = activeProject.scenes.find((s) => s.id === sceneId);
    if (victim?.audio.blobKey) await deleteAudioClips([victim.audio.blobKey]).catch(() => undefined);
    updateActiveProject((proj) => ({
      ...proj,
      scenes: proj.scenes.filter((s) => s.id !== sceneId).map((s, idx) => ({ ...s, order: idx })),
    }));
  };

  // Cast actions
  const handleUpdateCharacter = (charId: string, updater: (ch: Character) => Character) => {
    updateActiveProject((proj) => {
      const characters = proj.characters.map((c) => (c.id === charId ? updater(c) : c));
      return {
        ...proj,
        characters,
        scenes: proj.scenes.map((s) =>
          s.activeCharacters.some((a) => a.characterId === charId)
            ? { ...s, contentHash: computeSceneHash(s, characters, proj.aspectRatio) }
            : s
        ),
      };
    });
  };

  const handleAddCharacter = () => {
    updateActiveProject((proj) => ({
      ...proj,
      characters: [
        ...proj.characters,
        {
          id: `char_${Date.now().toString(36)}`,
          name: "Nova",
          role: "Curious inventor",
          voiceName: studioSettings.voiceName,
          edgeVoiceId: "en-US-JennyNeural",
          pitchOffset: 0,
          rig: {
            bodyShape: "regular",
            heightScale: 1.0,
            skinColor: "#F5D0A9",
            hairStyle: "bob",
            hairColor: "#0F172A",
            outfitStyle: "hoodie",
            outfitColor: "#0D9488",
            accentColor: "#FBBF24",
            eyeStyle: "glasses",
            accessory: "headphones",
          },
        },
      ],
    }));
  };

  const handleCloneCharacter = (charId: string) => {
    const src = activeProject.characters.find((c) => c.id === charId);
    if (!src) return;
    updateActiveProject((proj) => ({
      ...proj,
      characters: [
        ...proj.characters,
        { ...src, id: `char_${Date.now().toString(36)}`, name: `${src.name} Copy`, rig: { ...src.rig } },
      ],
    }));
  };

  const handleDeleteCharacter = (charId: string) => {
    if (activeProject.characters.length <= 1) return;
    updateActiveProject((proj) => {
      const remaining = proj.characters.filter((c) => c.id !== charId);
      const fallback = remaining[0].id;
      return {
        ...proj,
        characters: remaining,
        scenes: proj.scenes.map((s) => ({
          ...s,
          speakerCharacterId: s.speakerCharacterId === charId ? fallback : s.speakerCharacterId,
          activeCharacters: s.activeCharacters.filter((a) => a.characterId !== charId),
        })),
      };
    });
  };

  const handleDownloadBundle = async () => {
    setMenuOpen(false);
    setDownloadingBundle(true);
    try {
      const size = await downloadPipelineZip(activeProject, pipelineSettings);
      updateActiveProject((proj) => ({
        ...proj,
        storage: { ...proj.storage, exported: true, exportedAt: new Date().toISOString() },
      }));
      notify(`Saved setup bundle (${formatBytes(size)}).`, "success");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to save setup files.", "error");
    } finally {
      setDownloadingBundle(false);
    }
  };

  // Projects & 500 MB storage cleanup
  const handleToggleExported = (projectId: string) => {
    setProjects((prev) =>
      prev.map((p) =>
        p.id === projectId
          ? {
              ...p,
              storage: {
                ...p.storage,
                exported: !p.storage.exported,
                exportedAt: !p.storage.exported ? new Date().toISOString() : undefined,
              },
            }
          : p
      )
    );
  };

  const handleDownloadProjectJson = (projectId: string) => {
    const p = projects.find((x) => x.id === projectId);
    if (!p) return;
    const blob = new Blob([JSON.stringify(p, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${p.id}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  const handleFreeProjectAudio = async (projectId: string) => {
    const target = projects.find((p) => p.id === projectId);
    if (!target) return;
    const keys = target.scenes.map((s) => s.audio.blobKey).filter(Boolean) as string[];
    const freed = target.scenes.reduce((sum, s) => sum + (s.audio.byteSize || 0), 0);
    await deleteAudioClips(keys).catch(() => undefined);
    setProjects((prev) =>
      prev.map((p) =>
        p.id !== projectId
          ? p
          : {
              ...p,
              scenes: p.scenes.map((s) => ({
                ...s,
                audio: {
                  ...s.audio,
                  blobKey: undefined,
                  byteSize: 0,
                  source: "preview",
                  visemeTimeline: generateTextVisemes(s.narrationText, s.durationSec),
                },
              })),
            }
      )
    );
    notify(`Cleared ${formatBytes(freed)} of audio.`, "success");
  };

  const handleDeleteProject = async (projectId: string) => {
    const target = projects.find((p) => p.id === projectId);
    if (!target) return;
    const keys = target.scenes.map((s) => s.audio.blobKey).filter(Boolean) as string[];
    await deleteAudioClips(keys).catch(() => undefined);
    setMessages((prev) => prev.filter((m) => m.projectId !== projectId));

    const remaining = projects.filter((p) => p.id !== projectId);
    if (remaining.length === 0) {
      const fresh = createStarterProject();
      setProjects([fresh]);
      setActiveProjectId(fresh.id);
    } else {
      setProjects(remaining);
      if (activeProjectId === projectId) setActiveProjectId(remaining[0].id);
    }
    notify(`Deleted “${target.title}”.`, "success");
  };

  const handleCleanupAllExported = async () => {
    const exported = projects.filter((p) => p.storage.exported);
    if (exported.length === 0) return;
    const exportedIds = new Set(exported.map((p) => p.id));
    const keys = exported.flatMap(
      (p) => p.scenes.map((s) => s.audio.blobKey).filter(Boolean) as string[]
    );
    await deleteAudioClips(keys).catch(() => undefined);
    setMessages((prev) => prev.filter((m) => !m.projectId || !exportedIds.has(m.projectId)));

    const remaining = projects.filter((p) => !p.storage.exported);
    if (remaining.length === 0) {
      const fresh = createStarterProject();
      setProjects([fresh]);
      setActiveProjectId(fresh.id);
    } else {
      setProjects(remaining);
      if (!remaining.some((r) => r.id === activeProjectId)) setActiveProjectId(remaining[0].id);
    }
    notify(`Removed ${exported.length} exported project(s).`, "success");
  };

  const handleUpdateProjectAudioMix = useCallback(
    (projectId: string, mix: AudioMixSettings) => {
      updateProjectById(projectId, (p) => ({ ...p, audioMix: mix }));
    },
    [updateProjectById]
  );

  const handleSwitchProjectAspect = useCallback(
    (projectId: string, nextAspect: AspectRatio) => {
      updateProjectById(projectId, (p) => ({
        ...p,
        aspectRatio: nextAspect,
        scenes: p.scenes.map((s) => ({
          ...s,
          contentHash: computeSceneHash(s, p.characters, nextAspect),
        })),
      }));
      notify(
        nextAspect === "9:16"
          ? "Switched to 9:16 Shorts / Reels framing."
          : "Switched to 16:9 YouTube framing.",
        "success"
      );
    },
    [updateProjectById, notify]
  );

  const handleGeneratePostKit = useCallback(
    async (projectId: string) => {
      const target = projects.find((p) => p.id === projectId);
      if (!target) return;
      setGeneratingPostKitProjectId(projectId);
      try {
        const resp = await fetch("/api/post-kit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: target.title,
            synopsis: target.synopsis,
            aspectRatio: target.aspectRatio,
            scenes: target.scenes.map((s) => ({
              title: s.title,
              narrationText: s.narrationText,
            })),
          }),
        });
        const data = await resp.json();
        if (!resp.ok) throw new Error(data.error || "Could not generate Post Kit.");
        updateProjectById(projectId, (p) => ({ ...p, postKit: data }));
        notify("Post Kit ready—copy or download thumbnail!", "success");
      } catch (err) {
        notify(err instanceof Error ? err.message : "Could not generate Post Kit.", "error");
      } finally {
        setGeneratingPostKitProjectId((prev) => (prev === projectId ? null : prev));
      }
    },
    [projects, updateProjectById, notify]
  );

  // Series & Batch Queue actions
  const handleCreateSeries = () => {
    const fresh = createDefaultSeries(activeProject.characters);
    fresh.name = `Series ${seriesList.length + 1}`;
    setSeriesList((prev) => [fresh, ...prev]);
    notify(`Created “${fresh.name}”.`, "success");
  };

  const handleUpdateSeries = (seriesId: string, updater: (s: Series) => Series) => {
    setSeriesList((prev) =>
      prev.map((s) => (s.id === seriesId ? { ...updater(s), updatedAt: new Date().toISOString() } : s))
    );
  };

  const handleDeleteSeries = (seriesId: string) => {
    if (seriesList.length <= 1) return;
    setSeriesList((prev) => prev.filter((s) => s.id !== seriesId));
    setBatchQueue((prev) => prev.filter((i) => i.seriesId !== seriesId));
    notify("Series deleted.", "success");
  };

  const handleCopyCastFromProject = (seriesId: string) => {
    handleUpdateSeries(seriesId, (s) => ({
      ...s,
      characters: activeProject.characters.map((c) => ({ ...c, rig: { ...c.rig } })),
    }));
    notify(`Locked cast from “${activeProject.title}”.`, "success");
  };

  const handleAddBatchItems = (seriesId: string, prompts: string[]) => {
    const series = seriesList.find((s) => s.id === seriesId);
    const ratio: AspectRatio =
      series?.defaultFormat === "16:9" ? "16:9" : "9:16";
    const now = new Date().toISOString();
    const added: BatchQueueItem[] = prompts.map((prompt, i) => ({
      id: `bq_${Date.now().toString(36)}_${i}_${Math.random().toString(36).slice(2, 5)}`,
      seriesId,
      prompt: prompt.trim(),
      aspectRatio: ratio,
      status: "queued",
      createdAt: now,
    }));
    setBatchQueue((prev) => [...prev, ...added]);
    notify(`Added ${added.length} episode(s) to queue.`, "success");
  };

  const handlePitchIdeas = async (seriesId: string, count: number) => {
    const series = seriesList.find((s) => s.id === seriesId);
    if (!series) return;
    setIsPitching(true);
    try {
      const castSummary = series.characters
        .map((c) => `${c.name} (${c.rig.species || "human"}, ${c.role})`)
        .join(", ");
      const resp = await fetch("/api/pitch-episodes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          seriesName: series.name,
          premise: series.premise,
          castSummary,
          count,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Could not pitch ideas.");
      const prompts = (Array.isArray(data.ideas) ? data.ideas : [])
        .map((idea: { title?: string; prompt?: string }) =>
          idea.title ? `${idea.title}: ${idea.prompt}` : String(idea.prompt || "")
        )
        .filter((p: string) => p.length >= 6);
      if (prompts.length > 0) {
        handleAddBatchItems(seriesId, prompts);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not pitch episode ideas.", "error");
    } finally {
      setIsPitching(false);
    }
  };

  const handleStopBatchQueue = () => {
    const controller = batchAbortRef.current;
    if (controller) {
      batchAbortRef.current = null;
      controller.abort();
    }
    setIsBatchRunning(false);
    setBatchQueue((prev) =>
      prev.map((item) =>
        item.status === "writing" || item.status === "voicing" || item.status === "postkit"
          ? { ...item, status: "cancelled", progressLabel: "Stopped" }
          : item
      )
    );
  };

  const handleRunBatchQueue = async () => {
    if (isBatchRunning) return;
    const controller = new AbortController();
    batchAbortRef.current = controller;
    setIsBatchRunning(true);

    const setItem = (id: string, patch: Partial<BatchQueueItem>) => {
      setBatchQueue((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
    };

    try {
      const queuedIds = batchQueueRef.current
        .filter((i) => i.status === "queued")
        .map((i) => i.id);

      for (const itemId of queuedIds) {
        if (controller.signal.aborted) break;
        const item = batchQueueRef.current.find((i) => i.id === itemId);
        if (!item) continue;
        const series = seriesListRef.current.find((s) => s.id === item.seriesId);
        if (!series) {
          setItem(itemId, { status: "failed", error: "Series no longer exists." });
          continue;
        }

        try {
          setItem(itemId, { status: "writing", progressLabel: "Writing script & cast…", error: undefined });
          const resp = await fetch("/api/story", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: controller.signal,
            body: JSON.stringify({
              prompt: item.prompt,
              aspectRatio: item.aspectRatio,
              targetDurationSec: series.defaultDurationSec,
              sceneCount: series.defaultSceneCount,
              preferredVoice: series.characters[0]?.voiceName || studioSettings.voiceName,
              speakingStyle: series.defaultSpeakingStyle,
              stylePreset: "storybook",
              existingCharacters: series.characters,
            }),
          });
          const data = await resp.json();
          if (controller.signal.aborted) break;
          if (!resp.ok) throw new Error(data.error || "Story generation failed.");

          const characters: Character[] =
            series.characters.length > 0 ? series.characters : data.characters || [];
          const validIds = new Set(characters.map((c) => c.id));
          const fallbackId = characters[0]?.id ?? "char_1";
          const projId = `proj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
          const now = new Date().toISOString();

          const scenes: Scene[] = (data.scenes || []).map(
            (raw: Omit<Scene, "id" | "order" | "audio" | "contentHash" | "renderStatus">, idx: number) => {
              const speakerId = validIds.has(raw.speakerCharacterId) ? raw.speakerCharacterId : fallbackId;
              const dur = Number(raw.durationSec) || estimateSpeechDuration(raw.narrationText);
              const activeChars = (raw.activeCharacters || [])
                .filter((a) => validIds.has(a.characterId))
                .slice(0, 4);
              const sc: Scene = {
                id: `${projId}_s${idx + 1}`,
                order: idx,
                title: raw.title || `Scene ${idx + 1}`,
                durationSec: dur,
                narrationText: raw.narrationText || "",
                speakerCharacterId: speakerId,
                voiceStyle: raw.voiceStyle || series.defaultSpeakingStyle,
                sfxCue: raw.sfxCue,
                transition: raw.transition,
                activeCharacters:
                  activeChars.length > 0
                    ? activeChars
                    : [
                        {
                          characterId: speakerId,
                          slot: "center",
                          facing: "right",
                          pose: "wave",
                          emotion: "happy",
                        },
                      ],
                background: raw.background,
                camera: raw.camera,
                audio: {
                  mimeType: "audio/wav",
                  durationSec: dur,
                  byteSize: 0,
                  source: "preview",
                  visemeTimeline: generateTextVisemes(raw.narrationText || "", dur),
                },
                contentHash: "",
                renderStatus: "draft",
              };
              sc.contentHash = computeSceneHash(sc, characters, item.aspectRatio);
              return sc;
            }
          );

          const audioMix: AudioMixSettings = {
            ...DEFAULT_AUDIO_MIX,
            musicMood: series.musicMood,
            sfxVolume: series.sfxEnabled ? DEFAULT_AUDIO_MIX.sfxVolume : 0,
          };

          let newProj: Project = {
            id: projId,
            seriesId: series.id,
            title: data.title || "Untitled Episode",
            synopsis: data.synopsis || item.prompt,
            prompt: item.prompt,
            aspectRatio: item.aspectRatio,
            fps: 24,
            stylePreset: "storybook",
            targetDurationSec: series.defaultDurationSec,
            ttsEngine: pipelineSettings.defaultTtsEngine,
            geminiTtsModel: studioSettings.ttsModel,
            audioMix,
            characters,
            scenes,
            storage: {
              exported: false,
              estimatedMp4Bytes: 0,
              retentionDays: pipelineSettings.retentionDays,
              publishRelease: pipelineSettings.publishToReleases,
            },
            createdAt: now,
            updatedAt: now,
          };
          newProj.storage.estimatedMp4Bytes = estimateProjectMp4Bytes(newProj);
          setProjects((prev) => [newProj, ...prev]);

          // Voice every scene sequentially with distinct character voices
          const updatedScenes = [...scenes];
          for (let i = 0; i < updatedScenes.length; i++) {
            if (controller.signal.aborted) break;
            setItem(itemId, {
              status: "voicing",
              progressLabel: `Voicing ${i + 1}/${updatedScenes.length}…`,
            });
            try {
              updatedScenes[i] = await synthesizeVoiceForProjectScene(
                newProj,
                updatedScenes[i],
                undefined,
                series.defaultSpeakingStyle,
                controller.signal
              );
              newProj = { ...newProj, scenes: [...updatedScenes] };
              updateProjectById(newProj.id, () => newProj);
            } catch (err) {
              if (isAbortError(err) || controller.signal.aborted) break;
            }
          }
          if (controller.signal.aborted) break;

          // Auto-generate Post Kit copy
          setItem(itemId, { status: "postkit", progressLabel: "Writing Post Kit…" });
          try {
            const pkResp = await fetch("/api/post-kit", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              signal: controller.signal,
              body: JSON.stringify({
                title: newProj.title,
                synopsis: newProj.synopsis,
                aspectRatio: newProj.aspectRatio,
                scenes: newProj.scenes.map((s) => ({
                  title: s.title,
                  narrationText: s.narrationText,
                })),
              }),
            });
            if (pkResp.ok) {
              const postKit = await pkResp.json();
              newProj = { ...newProj, postKit };
              updateProjectById(newProj.id, () => newProj);
            }
          } catch {
            // Non-blocking
          }

          // If series asks for "both", also save a paired opposite-ratio version sharing scenes & audio
          if (series.defaultFormat === "both") {
            const pairedAspect: AspectRatio = newProj.aspectRatio === "9:16" ? "16:9" : "9:16";
            const pairedId = `${newProj.id}_${pairedAspect.replace(":", "x")}`;
            const pairedProj: Project = {
              ...newProj,
              id: pairedId,
              title: `${newProj.title} (${pairedAspect})`,
              aspectRatio: pairedAspect,
              scenes: newProj.scenes.map((s) => ({
                ...s,
                contentHash: computeSceneHash(s, newProj.characters, pairedAspect),
              })),
            };
            pairedProj.storage = {
              ...newProj.storage,
              estimatedMp4Bytes: estimateProjectMp4Bytes(pairedProj),
            };
            setProjects((prev) => [pairedProj, ...prev]);
          }

          // Save cast onto series if series had none yet
          if (series.characters.length === 0 && characters.length > 0) {
            handleUpdateSeries(series.id, (s) => ({
              ...s,
              characters: characters.map((c) => ({ ...c, rig: { ...c.rig } })),
            }));
          }

          setItem(itemId, {
            status: "done",
            progressLabel: series.defaultFormat === "both" ? "Done (16:9 + 9:16)" : "Done",
            projectId: newProj.id,
          });
        } catch (err) {
          if (isAbortError(err) || controller.signal.aborted) {
            setItem(itemId, { status: "cancelled", progressLabel: "Stopped" });
            break;
          }
          setItem(itemId, {
            status: "failed",
            progressLabel: "Failed",
            error: err instanceof Error ? err.message : "Episode generation failed.",
          });
        }
      }
    } finally {
      if (batchAbortRef.current === controller) {
        batchAbortRef.current = null;
        setIsBatchRunning(false);
      }
    }
  };

  const handleRetryBatchItem = (itemId: string) => {
    setBatchQueue((prev) =>
      prev.map((it) =>
        it.id === itemId ? { ...it, status: "queued", error: undefined, progressLabel: undefined } : it
      )
    );
  };

  const handleRemoveBatchItem = (itemId: string) => {
    setBatchQueue((prev) => prev.filter((it) => it.id !== itemId));
  };

  const handleMoveBatchItem = (itemId: string, dir: "up" | "down") => {
    setBatchQueue((prev) => {
      const idx = prev.findIndex((i) => i.id === itemId);
      if (idx === -1) return prev;
      const target = dir === "up" ? idx - 1 : idx + 1;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const handleClearDoneBatchItems = () => {
    setBatchQueue((prev) => prev.filter((i) => i.status !== "done"));
  };

  const navigate = (next: ActiveView) => {
    setView(next);
    setMenuOpen(false);
  };

  return (
    <div className="h-screen flex flex-col bg-[#0B0F17] text-[#F8FAFC] overflow-hidden">
      {/* Ultra-clean ChatGPT/Claude-style Header with single Menu dropdown */}
      <header className="h-14 px-5 flex items-center justify-between gap-8 shrink-0 border-b border-[#1F2937]/70 bg-[#0B0F17]">
        <div className="flex items-center gap-3 min-w-0">
          {view !== "studio" && (
            <button
              type="button"
              onClick={() => setView("studio")}
              className="flex items-center gap-1 text-xs text-[#94A3B8] hover:text-[#F8FAFC] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Chat
            </button>
          )}
          <button
            type="button"
            onClick={() => setView("studio")}
            className="text-base font-bold tracking-tight font-display text-[#F8FAFC] whitespace-nowrap shrink-0 cursor-pointer"
          >
            StoryRig
          </button>
        </div>

        {/* Single Compact Menu Dropdown */}
        <div className="relative shrink-0" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#E2E8F0] hover:text-[#F8FAFC] bg-[#111827] hover:bg-[#161F31] border border-[#1F2937] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Menu
            <ChevronDown
              className={`w-3.5 h-3.5 text-[#94A3B8] transition-transform ${
                menuOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {menuOpen && (
            <div className="absolute right-0 mt-2 w-56 bg-[#111827] border border-[#334155] rounded-xl shadow-2xl py-1.5 z-50">
              <button
                type="button"
                onClick={handleNewChat}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-[#E2E8F0] hover:bg-[#1F2937] text-left cursor-pointer"
              >
                <MessageSquarePlus className="w-4 h-4 text-[#94A3B8]" />
                New Chat
              </button>
              <div className="my-1 border-t border-[#1F2937]" />
              <button
                type="button"
                onClick={() => navigate("series")}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-[#E2E8F0] hover:bg-[#1F2937] text-left cursor-pointer"
              >
                <Layers className="w-4 h-4 text-[#94A3B8]" />
                Series &amp; Batch
              </button>
              <button
                type="button"
                onClick={() => navigate("cast")}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-[#E2E8F0] hover:bg-[#1F2937] text-left cursor-pointer"
              >
                <Users className="w-4 h-4 text-[#94A3B8]" />
                Characters
              </button>
              <button
                type="button"
                onClick={() => navigate("projects")}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-[#E2E8F0] hover:bg-[#1F2937] text-left cursor-pointer"
              >
                <FolderOpen className="w-4 h-4 text-[#94A3B8]" />
                Projects & Storage
              </button>
              <button
                type="button"
                onClick={() => navigate("pipeline")}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-[#E2E8F0] hover:bg-[#1F2937] text-left cursor-pointer"
              >
                <Wrench className="w-4 h-4 text-[#94A3B8]" />
                Setup & Hosting
              </button>
              <div className="my-1 border-t border-[#1F2937]" />
              {studioSettings.mode === "manual" && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setSettingsOpen(true);
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-[#E2E8F0] hover:bg-[#1F2937] text-left cursor-pointer"
                >
                  <SlidersHorizontal className="w-4 h-4 text-[#94A3B8]" />
                  Video Settings
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleDownloadBundle()}
                disabled={downloadingBundle}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-[#F59E0B] hover:bg-[#1F2937] text-left cursor-pointer disabled:opacity-40"
              >
                <Download className="w-4 h-4" />
                {downloadingBundle ? "Preparing ZIP…" : "Download Setup Files"}
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Main Content */}
      {view === "studio" && (
        <ChatStudioView
          messages={messages}
          projects={projects}
          activeProject={activeProject}
          selectedSceneId={selectedSceneId}
          onSelectSceneId={setSelectedSceneId}
          studioSettings={studioSettings}
          onModeChange={(mode: StudioMode) => {
            setStudioSettings((s) => ({ ...s, mode }));
            if (mode === "guided") {
              setSettingsOpen(false);
            }
          }}
          onOpenSettings={() => setSettingsOpen(true)}
          guidedSession={guidedSession}
          onGuidedRatio={handleGuidedRatio}
          onGuidedDuration={handleGuidedDuration}
          onGuidedScenes={handleGuidedScenes}
          onGuidedVoice={handleGuidedVoice}
          onGuidedStyle={handleGuidedStyle}
          onGuidedBack={handleGuidedBack}
          onGuidedCancel={handleGuidedCancel}
          isGenerating={isGenerating}
          progressLabel={progressLabel}
          onSendMessage={handleSendMessage}
          onStopGeneration={handleStopGeneration}
          onEditUserMessage={handleEditUserMessage}
          onRetryMessage={handleRetryMessage}
          onUpdateScene={handleUpdateScene}
          onDeleteScene={handleDeleteScene}
          onRewriteScene={handleRewriteScene}
          onGenerateVoice={handleGenerateVoice}
          rewritingSceneId={rewritingSceneId}
          synthesizingSceneId={synthesizingSceneId}
          onSetActiveProject={setActiveProjectId}
          onMarkExported={(projId) =>
            updateProjectById(projId, (p) => ({
              ...p,
              storage: {
                ...p.storage,
                exported: true,
                exportedAt: new Date().toISOString(),
              },
            }))
          }
          onUpdateProjectAudioMix={handleUpdateProjectAudioMix}
          onSwitchProjectAspect={handleSwitchProjectAspect}
          onGeneratePostKit={handleGeneratePostKit}
          generatingPostKitProjectId={generatingPostKitProjectId}
          onNotify={notify}
        />
      )}

      {view === "series" && (
        <div className="flex-1 overflow-y-auto">
          <SeriesBatchView
            seriesList={seriesList}
            batchQueue={batchQueue}
            activeProject={activeProject}
            isBatchRunning={isBatchRunning}
            isPitching={isPitching}
            onCreateSeries={handleCreateSeries}
            onUpdateSeries={handleUpdateSeries}
            onDeleteSeries={handleDeleteSeries}
            onCopyCastFromProject={handleCopyCastFromProject}
            onAddBatchItems={handleAddBatchItems}
            onPitchIdeas={handlePitchIdeas}
            onRunQueue={() => void handleRunBatchQueue()}
            onStopQueue={handleStopBatchQueue}
            onRetryItem={handleRetryBatchItem}
            onRemoveItem={handleRemoveBatchItem}
            onMoveItem={handleMoveBatchItem}
            onClearDoneItems={handleClearDoneBatchItems}
            onOpenProject={(id) => {
              setActiveProjectId(id);
              setView("studio");
            }}
          />
        </div>
      )}

      {view === "cast" && (
        <div className="flex-1 overflow-y-auto">
          <CastView
            project={activeProject}
            onUpdateCharacter={handleUpdateCharacter}
            onAddCharacter={handleAddCharacter}
            onCloneCharacter={handleCloneCharacter}
            onDeleteCharacter={handleDeleteCharacter}
          />
        </div>
      )}

      {view === "projects" && (
        <div className="flex-1 overflow-y-auto">
          <ProjectsStorageView
            projects={projects}
            activeProjectId={activeProject.id}
            settings={pipelineSettings}
            onUpdateSettings={setPipelineSettings}
            onOpenProject={(id) => {
              setActiveProjectId(id);
              setView("studio");
            }}
            onToggleExported={handleToggleExported}
            onDownloadProjectJson={handleDownloadProjectJson}
            onFreeProjectAudio={handleFreeProjectAudio}
            onDeleteProject={handleDeleteProject}
            onCleanupAllExported={handleCleanupAllExported}
            onNewEmptyProject={handleNewChat}
          />
        </div>
      )}

      {view === "pipeline" && (
        <div className="flex-1 overflow-y-auto">
          <PipelineView
            project={activeProject}
            settings={pipelineSettings}
            onUpdateSettings={setPipelineSettings}
            onDownloadBundle={handleDownloadBundle}
            downloading={downloadingBundle}
          />
        </div>
      )}

      {/* Slide-over Manual Mode Settings Drawer (Manual mode only) */}
      <SettingsDrawer
        open={settingsOpen && studioSettings.mode === "manual"}
        onClose={() => setSettingsOpen(false)}
        studioSettings={studioSettings}
        onUpdateStudioSettings={setStudioSettings}
        pipelineSettings={pipelineSettings}
        onUpdatePipelineSettings={setPipelineSettings}
      />

      {/* Toasts */}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl border text-xs shadow-lg ${
                t.tone === "success"
                  ? "bg-[#111827] border-[#10B981]/50 text-[#D1FAE5]"
                  : t.tone === "error"
                  ? "bg-[#111827] border-[#EF4444]/50 text-[#FECACA]"
                  : "bg-[#111827] border-[#334155] text-[#F8FAFC]"
              }`}
            >
              {t.tone === "success" ? (
                <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
              ) : t.tone === "error" ? (
                <AlertCircle className="w-4 h-4 text-[#EF4444] shrink-0 mt-0.5" />
              ) : null}
              <span className="flex-1 leading-relaxed">{t.text}</span>
              <button
                type="button"
                onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                className="text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                aria-label="Dismiss"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
