import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Send,
  Loader2,
  X,
  SlidersHorizontal,
  Mic,
  Square,
  Pencil,
  Copy,
  Check,
  RotateCcw,
} from "lucide-react";
import {
  formatDurationLabel,
  type AspectRatio,
  type AudioMixSettings,
  type GuidedSession,
  type Project,
  type Scene,
  type StudioMode,
  type StudioSettings,
  type VoiceName,
  type WorkflowActivityState,
} from "../types";
import { STARTER_PROMPTS } from "../lib/starterData";
import { formatElapsedTime } from "../lib/speechTextCleanup";
import { useVoiceRecorder } from "../hooks/useVoiceRecorder";
import { ChatVideoCard } from "./ChatVideoCard";
import { GuidedStepCard } from "./GuidedStepCard";
import { SectionEditor } from "./SectionEditor";
import { WorkflowActivityCard } from "./ShimmerActivity";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  summaryLine?: string;
  projectId?: string;
  timestamp: string;
}

interface ChatStudioViewProps {
  messages: ChatMessage[];
  projects: Project[];
  activeProject: Project;
  selectedSceneId: string;
  onSelectSceneId: (id: string) => void;
  studioSettings: StudioSettings;
  onModeChange: (mode: StudioMode) => void;
  onOpenSettings: () => void;
  guidedSession: GuidedSession | null;
  onGuidedRatio: (ratio: AspectRatio, customSuggestion?: string) => void;
  onGuidedDuration: (sec: number, customSuggestion?: string) => void;
  onGuidedScenes: (count: number, customSuggestion?: string) => void;
  onGuidedVoice: (voice: VoiceName, customSuggestion?: string) => void;
  onGuidedStyle: (style: string) => void;
  onGuidedBack: () => void;
  onGuidedCancel: () => void;
  isGenerating: boolean;
  progressLabel: string;
  chatActivity: WorkflowActivityState | null;
  onSendMessage: (text: string) => Promise<void>;
  onStopGeneration: () => void;
  onEditUserMessage: (messageId: string, newText: string) => Promise<void>;
  onRetryMessage: (assistantMessageId: string) => Promise<void>;
  onUpdateScene: (sceneId: string, updater: (scene: Scene) => Scene) => void;
  onDeleteScene: (sceneId: string) => void;
  onReuseSceneNext?: (sceneId: string) => void;
  onRewriteScene: (sceneId: string, instruction: string) => Promise<void>;
  onGenerateVoice: (sceneId: string) => Promise<void>;
  rewritingSceneId: string | null;
  synthesizingSceneId: string | null;
  onSetActiveProject: (projectId: string) => void;
  onMarkExported: (projectId: string) => void;
  onUpdateProjectAudioMix: (projectId: string, mix: AudioMixSettings) => void;
  onSwitchProjectAspect: (projectId: string, next: AspectRatio) => void;
  onGeneratePostKit: (projectId: string) => Promise<void>;
  generatingPostKitProjectId: string | null;
  onNotify: (msg: string, tone?: "info" | "success" | "error") => void;
}

const COMPOSER_DRAFT_KEY = "storyrig_composer_draft_v1";

function loadComposerDraft(): string {
  try {
    return localStorage.getItem(COMPOSER_DRAFT_KEY) ?? "";
  } catch {
    return "";
  }
}

export const ChatStudioView: React.FC<ChatStudioViewProps> = ({
  messages,
  projects,
  activeProject,
  selectedSceneId,
  onSelectSceneId,
  studioSettings,
  onModeChange,
  onOpenSettings,
  guidedSession,
  onGuidedRatio,
  onGuidedDuration,
  onGuidedScenes,
  onGuidedVoice,
  onGuidedStyle,
  onGuidedBack,
  onGuidedCancel,
  isGenerating,
  progressLabel,
  chatActivity,
  onSendMessage,
  onStopGeneration,
  onEditUserMessage,
  onRetryMessage,
  onUpdateScene,
  onDeleteScene,
  onReuseSceneNext,
  onRewriteScene,
  onGenerateVoice,
  rewritingSceneId,
  synthesizingSceneId,
  onSetActiveProject,
  onMarkExported,
  onUpdateProjectAudioMix,
  onSwitchProjectAspect,
  onGeneratePostKit,
  generatingPostKitProjectId,
  onNotify,
}) => {
  const [input, setInput] = useState<string>(() => loadComposerDraft());
  const [isExpanded, setIsExpanded] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [activeMsgActionsId, setActiveMsgActionsId] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const expandedAtLenRef = useRef<number | null>(null);
  const isExpandedRef = useRef(isExpanded);
  isExpandedRef.current = isExpanded;
  const fallbackStartRef = useRef<number>(Date.now());
  const wasGeneratingRef = useRef<boolean>(false);
  if (isGenerating && !wasGeneratingRef.current) {
    fallbackStartRef.current = Date.now();
  }
  wasGeneratingRef.current = isGenerating;
  const inputRef = useRef(input);
  useEffect(() => {
    inputRef.current = input;
    try {
      if (input) {
        localStorage.setItem(COMPOSER_DRAFT_KEY, input);
      } else {
        localStorage.removeItem(COMPOSER_DRAFT_KEY);
      }
    } catch {
      // ignore
    }
  }, [input]);

  const handleLiveText = useCallback((nextText: string) => {
    setInput(nextText);
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) {
        el.scrollTop = el.scrollHeight;
      }
    });
  }, []);

  const getInitialText = useCallback(() => inputRef.current, []);

  const recorder = useVoiceRecorder({
    onLiveText: handleLiveText,
    getInitialText,
    onNotify,
  });

  // Auto-resize composer textarea smoothly and expand to full-width stacked layout for multi-line text.
  // Only depends on `input` (reads `isExpandedRef`) so layout width changes can never trigger update loops.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;

    if (!input.trim()) {
      el.style.height = "auto";
      expandedAtLenRef.current = null;
      if (isExpandedRef.current) {
        isExpandedRef.current = false;
        setIsExpanded(false);
      }
      return;
    }

    el.style.height = "auto";
    const nextH = el.scrollHeight;
    el.style.height = `${Math.min(nextH, 180)}px`;

    if (!isExpandedRef.current && (nextH > 40 || input.includes("\n") || input.length > 44)) {
      expandedAtLenRef.current = input.length;
      isExpandedRef.current = true;
      setIsExpanded(true);
    } else if (isExpandedRef.current && !input.includes("\n")) {
      const expandedAt = expandedAtLenRef.current;
      if (expandedAt !== null && input.length <= Math.min(14, expandedAt - 12)) {
        expandedAtLenRef.current = null;
        isExpandedRef.current = false;
        setIsExpanded(false);
      }
    }
  }, [input]);

  const { state: recorderState, stopListening: stopRecorderListening } = recorder;
  useEffect(() => {
    if (isGenerating) {
      setDrawerOpen((prev) => (prev ? false : prev));
      if (recorderState !== "idle" && recorderState !== "finalizing") {
        void stopRecorderListening();
      }
    }
  }, [isGenerating, recorderState, stopRecorderListening]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [
    messages.length,
    isGenerating,
    progressLabel,
    chatActivity?.headline,
    chatActivity?.steps.length,
    guidedSession?.step,
    guidedSession?.active,
  ]);

  const handleCopyMessage = async (msg: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.text);
      setCopiedMsgId(msg.id);
      setTimeout(() => {
        setCopiedMsgId((prev) => (prev === msg.id ? null : prev));
      }, 1800);
    } catch {
      onNotify("Could not copy text on this device.", "error");
    }
  };

  const startEditingMessage = (msg: ChatMessage) => {
    setEditingMsgId(msg.id);
    setEditingText(msg.text);
    setActiveMsgActionsId(msg.id);
  };

  const cancelEditingMessage = () => {
    setEditingMsgId(null);
    setEditingText("");
  };

  const submitEditedMessage = async (messageId: string) => {
    const trimmed = editingText.trim();
    if (!trimmed) return;
    setEditingMsgId(null);
    setEditingText("");
    setActiveMsgActionsId(null);
    await onEditUserMessage(messageId, trimmed);
  };

  const isErrorAssistantMessage = (text: string) =>
    text.startsWith("I couldn't finish") ||
    text.startsWith("Sorry, I couldn't") ||
    text.startsWith("Oops—");

  const handleStopVoiceOnly = async () => {
    if (recorder.state === "finalizing") return;
    await recorder.stopListening();
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.selectionStart = el.value.length;
        el.selectionEnd = el.value.length;
      }
    });
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isGenerating || recorder.state === "finalizing") return;
    const rawText =
      recorder.state !== "idle" ? await recorder.stopListening() : input;
    const trimmed = rawText.trim();
    if (!trimmed) return;
    setInput("");
    try {
      localStorage.removeItem(COMPOSER_DRAFT_KEY);
    } catch {
      // ignore
    }
    setIsExpanded(false);
    await onSendMessage(trimmed);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSubmit();
    }
  };

  const openEditor = (projectId: string, sceneId?: string) => {
    if (isGenerating) return;
    onSetActiveProject(projectId);
    const targetProj = projects.find((p) => p.id === projectId);
    if (sceneId) {
      onSelectSceneId(sceneId);
    } else if (targetProj?.scenes[0]) {
      onSelectSceneId(targetProj.scenes[0].id);
    }
    setDrawerOpen(true);
  };

  const selectedScene =
    activeProject.scenes.find((s) => s.id === selectedSceneId) ??
    activeProject.scenes[0] ??
    null;

  const isEmptyWelcome = messages.length === 0 && !guidedSession?.active;
  const workflowStages = [
    { label: "Story", done: activeProject.scenes.length > 0 },
    { label: "Cast", done: activeProject.characters.length > 0 },
    { label: "Acting", done: activeProject.scenes.some((scene) => (scene.beats?.length ?? 0) > 0) },
    {
      label: "Voice",
      done: activeProject.scenes.some((scene) => scene.audio.source === "gemini" && scene.audio.byteSize > 0),
    },
    { label: "Export", done: Boolean(activeProject.storage?.exported) },
  ];
  const completedWorkflowSteps = workflowStages.filter((step) => step.done).length;
  const currentWorkflowStep = workflowStages.findIndex((step) => !step.done);

  return (
    <div className="flex-1 flex min-h-0 relative overflow-hidden">
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        <div className="shrink-0 border-b border-[#1F2937]/70 bg-[#0D1421]/90 px-4 sm:px-6 py-2.5">
          <div className="max-w-[960px] mx-auto flex items-center gap-3 overflow-x-auto">
            <div className="shrink-0 pr-2">
              <div className="text-[9px] font-semibold tracking-[0.16em] text-[#64748B] uppercase">Production</div>
              <div className="text-[11px] text-[#94A3B8] tabular-nums">{completedWorkflowSteps}/{workflowStages.length} complete</div>
            </div>
            <div className="flex items-center gap-2 min-w-max">
              {workflowStages.map((step, index) => {
                const current = !step.done && index === currentWorkflowStep;
                return (
                  <div key={step.label} className="flex items-center gap-2">
                    <div
                      className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                        step.done
                          ? "border-emerald-500/25 bg-emerald-500/[0.07] text-emerald-300"
                          : current
                          ? "border-amber-400/35 bg-amber-400/[0.08] text-amber-200"
                          : "border-[#263449] bg-[#111B2B] text-[#718096]"
                      }`}
                    >
                      <span className={`flex h-4 w-4 items-center justify-center rounded-full text-[9px] ${
                        step.done ? "bg-emerald-400/15" : current ? "bg-amber-300/15" : "bg-[#263449]"
                      }`}>
                        {step.done ? <Check className="h-3 w-3" /> : index + 1}
                      </span>
                      {step.label}
                    </div>
                    {index < workflowStages.length - 1 && <span className="h-px w-3 bg-[#263449]" />}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        {/* Centered ChatGPT / Claude Style Scroll Canvas */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-8">
          <div className="max-w-[760px] mx-auto space-y-6">
            {isEmptyWelcome && (
              <div className="pt-10 sm:pt-16 pb-4 text-center space-y-5">
                <h1 className="text-3xl sm:text-4xl font-semibold text-[#F8FAFC] tracking-tight">
                  What story are we bringing to life?
                </h1>
                <p className="text-sm text-[#94A3B8] max-w-md mx-auto leading-relaxed">
                  {studioSettings.mode === "guided"
                    ? "Start with an idea. StoryRig will shape the script, cast the characters, plan the acting, add voices and prepare the final animation."
                    : "Describe the story you want to see. Build the script, direct the scenes and refine each character performance in one workspace."}
                </p>
                <div className="flex flex-wrap justify-center gap-2.5 pt-2">
                  {STARTER_PROMPTS.map((prompt, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => void onSendMessage(prompt)}
                      disabled={isGenerating}
                      className="text-left text-xs leading-relaxed text-[#CBD5E1] hover:text-[#F8FAFC] bg-[#111827] hover:bg-[#161F31] border border-[#1F2937] hover:border-[#334155] rounded-2xl px-4 py-3 max-w-[240px] transition-colors cursor-pointer disabled:opacity-40"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Message Thread */}
            {messages.map((msg) => {
              const attachedProj = msg.projectId
                ? projects.find((p) => p.id === msg.projectId)
                : undefined;

              if (msg.role === "user") {
                const isEditingThis = editingMsgId === msg.id;
                const actionsVisible = activeMsgActionsId === msg.id;

                if (isEditingThis) {
                  return (
                    <div key={msg.id} className="flex justify-end">
                      <div className="w-full max-w-[90%] sm:max-w-[82%] bg-[#1E293B] border border-[#334155] rounded-2xl p-3 space-y-2.5">
                        <textarea
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                              e.preventDefault();
                              void submitEditedMessage(msg.id);
                            } else if (e.key === "Escape") {
                              e.preventDefault();
                              cancelEditingMessage();
                            }
                          }}
                          autoFocus
                          rows={Math.min(6, Math.max(2, editingText.split("\n").length + 1))}
                          className="composer-textarea w-full bg-transparent text-[15px] leading-relaxed text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none resize-none max-h-[200px] overflow-y-auto"
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={cancelEditingMessage}
                            className="px-3 py-1.5 text-xs font-medium text-[#CBD5E1] hover:text-[#F8FAFC] bg-[#0F172A] hover:bg-[#111827] border border-[#334155] rounded-lg transition-colors cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => void submitEditedMessage(msg.id)}
                            disabled={!editingText.trim()}
                            className="px-3 py-1.5 text-xs font-semibold text-[#0B0F17] bg-[#F59E0B] hover:bg-[#FBBF24] disabled:opacity-40 rounded-lg transition-colors cursor-pointer"
                          >
                            Save & Send
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={msg.id} className="group flex flex-col items-end gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setActiveMsgActionsId((prev) => (prev === msg.id ? null : msg.id))
                      }
                      className="text-left max-w-[82%] bg-[#1E293B] hover:bg-[#243247] text-[#F8FAFC] text-[15px] leading-relaxed px-4 py-2.5 rounded-3xl rounded-br-md transition-colors cursor-pointer whitespace-pre-wrap break-words"
                    >
                      {msg.text}
                    </button>
                    <div
                      className={`flex items-center gap-1 pr-1 transition-opacity ${
                        actionsVisible
                          ? "opacity-100"
                          : "opacity-0 group-hover:opacity-100 focus-within:opacity-100"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => startEditingMessage(msg)}
                        title="Edit message"
                        aria-label="Edit message"
                        className="flex items-center justify-center w-7 h-7 rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E293B] transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopyMessage(msg)}
                        title="Copy message"
                        aria-label="Copy message"
                        className="flex items-center justify-center w-7 h-7 rounded-lg text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E293B] transition-colors cursor-pointer"
                      >
                        {copiedMsgId === msg.id ? (
                          <Check className="w-3.5 h-3.5 text-[#34D399]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              }

              const showRetry = isErrorAssistantMessage(msg.text);

              return (
                <div key={msg.id} className="group flex flex-col items-start gap-2">
                  {msg.summaryLine && (
                    <div className="text-[11px] font-mono text-[#94A3B8]">
                      {msg.summaryLine}
                    </div>
                  )}
                  <div className="max-w-[92%] text-[15px] leading-relaxed text-[#E2E8F0] whitespace-pre-wrap break-words">
                    {msg.text}
                  </div>
                  {attachedProj && (
                    <div className="pt-1 w-full">
                      <ChatVideoCard
                        project={attachedProj}
                        isBusy={isGenerating && attachedProj.id === activeProject.id}
                        onEditClick={(sceneId) => openEditor(attachedProj.id, sceneId)}
                        onNotify={onNotify}
                        onMarkExported={() => onMarkExported(attachedProj.id)}
                        onUpdateAudioMix={(nextMix) => onUpdateProjectAudioMix(attachedProj.id, nextMix)}
                        onSwitchAspect={(nextAspect) => onSwitchProjectAspect(attachedProj.id, nextAspect)}
                        onGeneratePostKit={() => onGeneratePostKit(attachedProj.id)}
                        generatingPostKit={generatingPostKitProjectId === attachedProj.id}
                      />
                    </div>
                  )}
                  <div className="flex items-center gap-1 -mt-0.5">
                    <button
                      type="button"
                      onClick={() => void handleCopyMessage(msg)}
                      title="Copy reply"
                      aria-label="Copy reply"
                      className="flex items-center justify-center w-7 h-7 rounded-lg text-[#64748B] hover:text-[#E2E8F0] hover:bg-[#1E293B] transition-colors cursor-pointer"
                    >
                      {copiedMsgId === msg.id ? (
                        <Check className="w-3.5 h-3.5 text-[#34D399]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                    {showRetry && (
                      <button
                        type="button"
                        onClick={() => void onRetryMessage(msg.id)}
                        disabled={isGenerating}
                        title="Retry"
                        aria-label="Retry message"
                        className="flex items-center gap-1 px-2 h-7 rounded-lg text-xs text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E293B] disabled:opacity-40 transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Retry
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Inline 5-Step Guided Q&A Card */}
            {guidedSession?.active && !isGenerating && (
              <div className="flex flex-col items-start">
                <GuidedStepCard
                  session={guidedSession}
                  onSelectRatio={onGuidedRatio}
                  onSelectDuration={onGuidedDuration}
                  onSelectScenes={onGuidedScenes}
                  onSelectVoice={onGuidedVoice}
                  onSelectStyle={onGuidedStyle}
                  onBack={onGuidedBack}
                  onCancel={onGuidedCancel}
                />
              </div>
            )}

            {/* Live Interactive Shimmer Activity Stage */}
            {isGenerating && (
              <WorkflowActivityCard
                activity={
                  chatActivity ?? {
                    id: "act_fallback",
                    kind: "thinking",
                    headline: progressLabel || "Working on your video…",
                    startedAtMs: fallbackStartRef.current,
                    steps: [
                      {
                        id: "work",
                        label: progressLabel || "Working on your video…",
                        status: "active",
                      },
                    ],
                  }
                }
                project={
                  chatActivity?.projectId
                    ? projects.find((p) => p.id === chatActivity.projectId)
                    : undefined
                }
                onStop={onStopGeneration}
              />
            )}

            <div ref={bottomRef} />
          </div>
        </div>

        {/* Slim Dynamic ChatGPT / Claude Style Bottom Composer */}
        <div className="px-4 sm:px-6 pb-4 pt-2 shrink-0 bg-[#0B0F17]">
          <form onSubmit={handleSubmit} className="max-w-[760px] mx-auto">
            <div
              className={`bg-[#111827] border transition-colors ${
                recorder.state !== "idle"
                  ? "border-[#F59E0B]/45"
                  : "border-[#1F2937] focus-within:border-[#334155]"
              } ${
                isExpanded || recorder.state !== "idle"
                  ? "rounded-3xl px-4 pt-3 pb-2.5 flex flex-col gap-2"
                  : "rounded-full pl-4 pr-1.5 py-1.5 flex items-center gap-2"
              }`}
            >
              <textarea
                ref={textareaRef}
                value={input}
                onChange={(e) => {
                  const val = e.target.value;
                  setInput(val);
                  if (recorder.state === "listening") {
                    recorder.syncExternalText(val);
                  }
                }}
                onKeyDown={handleKeyDown}
                rows={1}
                disabled={isGenerating || recorder.state === "finalizing"}
                placeholder={
                  isGenerating
                    ? "Making your video…"
                    : recorder.state === "finalizing"
                    ? "Finishing your last words…"
                    : recorder.state === "listening"
                    ? "Listening… speak naturally"
                    : guidedSession?.active
                    ? "Type or speak your answer…"
                    : "Message StoryRig…"
                }
                className={`composer-textarea w-full bg-transparent text-[15px] leading-6 text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus-visible:outline-none resize-none max-h-[180px] disabled:opacity-70 overflow-y-auto ${
                  isExpanded || recorder.state !== "idle"
                    ? "py-0.5"
                    : "flex-1 py-1 min-w-0"
                }`}
              />

              <div
                className={`flex items-center gap-2 shrink-0 ${
                  isExpanded || recorder.state !== "idle"
                    ? "justify-between w-full pt-0.5"
                    : ""
                }`}
              >
                {recorder.state !== "idle" ? (
                  <div className="flex items-center gap-2 min-w-0">
                    {recorder.state === "finalizing" ? (
                      <Loader2 className="w-3.5 h-3.5 text-[#F59E0B] animate-spin shrink-0" />
                    ) : (
                      <span className="w-2 h-2 rounded-full bg-[#F59E0B] animate-pulse shrink-0" />
                    )}
                    <span className="text-xs font-medium text-[#CBD5E1] whitespace-nowrap">
                      {recorder.state === "finalizing" ? "Finishing…" : "Listening"}
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-[#64748B] shrink-0">
                      {formatElapsedTime(recorder.elapsedSec)}
                    </span>
                  </div>
                ) : null}

                <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                  {recorder.state !== "idle" ? (
                    <button
                      type="button"
                      onClick={() => void handleStopVoiceOnly()}
                      disabled={recorder.state === "finalizing"}
                      title={
                        recorder.state === "finalizing"
                          ? "Finishing transcription…"
                          : "Stop and keep text"
                      }
                      aria-label="Stop voice input and keep all words"
                      className="flex items-center justify-center w-8 h-8 rounded-full bg-[#1F2937] hover:bg-[#334155] disabled:opacity-50 text-[#F8FAFC] transition-colors shrink-0 cursor-pointer"
                    >
                      <span className="w-2.5 h-2.5 rounded-[2px] bg-[#F59E0B]" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={recorder.startListening}
                      disabled={isGenerating}
                      title="Voice typing"
                      aria-label="Start live voice typing"
                      className="flex items-center justify-center w-8 h-8 rounded-full text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1F2937] disabled:opacity-35 transition-colors shrink-0 cursor-pointer"
                    >
                      <Mic className="w-4 h-4" />
                    </button>
                  )}

                  {isGenerating ? (
                    <button
                      type="button"
                      onClick={onStopGeneration}
                      title="Stop generation"
                      aria-label="Stop generation"
                      className="flex items-center justify-center w-8 h-8 rounded-full bg-[#F8FAFC] hover:bg-[#E2E8F0] text-[#0B0F17] transition-colors shrink-0 cursor-pointer"
                    >
                      <Square className="w-3 h-3 fill-current" />
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={
                        recorder.state === "finalizing"
                          ? true
                          : recorder.state !== "idle"
                          ? !input.trim() && !recorder.getLatestText().trim()
                          : !input.trim()
                      }
                      aria-label={
                        recorder.state === "finalizing"
                          ? "Finishing transcription before sending"
                          : recorder.state !== "idle"
                          ? "Finish voice typing and send"
                          : "Send message"
                      }
                      title={
                        recorder.state !== "idle" ? "Finish & send" : "Send"
                      }
                      className="flex items-center justify-center w-8 h-8 rounded-full bg-[#F59E0B] hover:bg-[#FBBF24] disabled:bg-[#1F2937] disabled:text-[#64748B] text-[#0B0F17] transition-colors shrink-0 cursor-pointer"
                    >
                      {recorder.state === "finalizing" ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#F59E0B]" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Quiet Mode Toggle & Manual Settings Line */}
            <div className="mt-2 px-1 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <div className="flex items-center p-0.5 bg-[#111827] border border-[#1F2937] rounded-full">
                  <button
                    type="button"
                    onClick={() => onModeChange("guided")}
                    className={`px-2.5 py-0.5 text-[11px] font-medium rounded-full transition-colors cursor-pointer ${
                      studioSettings.mode === "guided"
                        ? "bg-[#1F2937] text-[#F8FAFC]"
                        : "text-[#64748B] hover:text-[#CBD5E1]"
                    }`}
                  >
                    Guided
                  </button>
                  <button
                    type="button"
                    onClick={() => onModeChange("manual")}
                    className={`px-2.5 py-0.5 text-[11px] font-medium rounded-full transition-colors cursor-pointer ${
                      studioSettings.mode === "manual"
                        ? "bg-[#1F2937] text-[#F8FAFC]"
                        : "text-[#64748B] hover:text-[#CBD5E1]"
                    }`}
                  >
                    Manual
                  </button>
                </div>

                {studioSettings.mode === "manual" && (
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    title="Manual mode settings"
                    className="flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-[#CBD5E1] hover:text-[#F8FAFC] hover:bg-[#1F2937] rounded-full transition-colors cursor-pointer whitespace-nowrap"
                    aria-label="Open Manual mode settings"
                  >
                    <SlidersHorizontal className="w-3 h-3 text-[#F59E0B]" />
                    Settings
                  </button>
                )}
              </div>

              {studioSettings.mode === "manual" && (
                <span className="hidden sm:inline text-[11px] text-[#64748B] truncate">
                  {studioSettings.aspectRatio === "16:9" ? "Landscape" : "Vertical"} ·{" "}
                  {formatDurationLabel(studioSettings.durationSec)} · {studioSettings.sceneCount}{" "}
                  scenes · {studioSettings.voiceName}
                </span>
              )}
            </div>
          </form>
        </div>
      </div>

      {/* Post-Completion Edit Slide-Over Drawer */}
      {drawerOpen && !isGenerating && (
        <div className="fixed inset-y-14 right-0 z-40 w-full max-w-[360px] bg-[#111827] border-l border-[#334155] shadow-2xl flex flex-col">
          <div className="px-4 py-3 border-b border-[#1F2937] flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#F8FAFC] truncate">
                Edit “{activeProject.title}”
              </div>
              <div className="text-[11px] text-[#94A3B8]">
                Select any scene to tweak it
              </div>
            </div>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="p-1.5 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1F2937] rounded-lg cursor-pointer"
              aria-label="Close editor"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="px-4 py-2.5 border-b border-[#1F2937] flex items-center gap-1.5 overflow-x-auto shrink-0">
            {activeProject.scenes.map((sc, idx) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => onSelectSceneId(sc.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-lg border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  sc.id === selectedScene?.id
                    ? "bg-[#F59E0B] border-[#F59E0B] text-[#0B0F17]"
                    : "bg-[#0B0F17] border-[#1F2937] text-[#CBD5E1] hover:text-[#F8FAFC]"
                }`}
              >
                Scene {idx + 1}
              </button>
            ))}
          </div>

          <div className="flex-1 min-h-0 overflow-hidden">
            <SectionEditor
              project={activeProject}
              scene={selectedScene}
              onUpdateScene={onUpdateScene}
              onDeleteScene={onDeleteScene}
              onReuseSceneNext={onReuseSceneNext}
              onRewriteScene={onRewriteScene}
              onGenerateVoice={onGenerateVoice}
              rewritingSceneId={rewritingSceneId}
              synthesizingSceneId={synthesizingSceneId}
            />
          </div>
        </div>
      )}
    </div>
  );
};
