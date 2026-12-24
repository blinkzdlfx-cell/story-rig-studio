import React, { useEffect, useState } from "react";
import { ArrowLeft, RectangleHorizontal, RectangleVertical } from "lucide-react";
import {
  DURATION_PRESETS,
  MAX_DURATION_SEC,
  MAX_SCENE_COUNT,
  MIN_DURATION_SEC,
  MIN_SCENE_COUNT,
  SCENE_COUNT_PRESETS,
  SPEAKING_STYLE_OPTIONS,
  VOICE_OPTIONS,
  describePacing,
  formatDurationLabel,
  parseDurationInput,
  parseSceneCountInput,
  type AspectRatio,
  type GuidedSession,
  type VoiceName,
} from "../types";

interface GuidedStepCardProps {
  session: GuidedSession;
  onSelectRatio: (ratio: AspectRatio, customSuggestion?: string) => void;
  onSelectDuration: (durationSec: number, customSuggestion?: string) => void;
  onSelectScenes: (scenes: number, customSuggestion?: string) => void;
  onSelectVoice: (voice: VoiceName, customSuggestion?: string) => void;
  onSelectStyle: (style: string) => void;
  onBack: () => void;
  onCancel: () => void;
}

const STEP_INDEX: Record<GuidedSession["step"], number> = {
  ratio: 1,
  duration: 2,
  scenes: 3,
  voice: 4,
  style: 5,
};

function inferRatioFromText(raw: string): AspectRatio {
  const lower = raw.toLowerCase();
  if (
    lower.includes("9:16") ||
    lower.includes("9/16") ||
    lower.includes("vert") ||
    lower.includes("portrait") ||
    lower.includes("tiktok") ||
    lower.includes("reel") ||
    lower.includes("short") ||
    lower.includes("phone") ||
    lower.includes("4:5")
  ) {
    return "9:16";
  }
  return "16:9";
}

function inferVoiceFromText(raw: string, fallback: VoiceName): VoiceName {
  const lower = raw.toLowerCase();
  const named = VOICE_OPTIONS.find((v) => lower.includes(v.id.toLowerCase()));
  if (named) return named.id;
  if (lower.includes("deep") || lower.includes("calm") || lower.includes("documentary") || lower.includes("old")) {
    return "Charon";
  }
  if (lower.includes("bold") || lower.includes("dramatic") || lower.includes("epic") || lower.includes("trailer")) {
    return "Fenrir";
  }
  if (lower.includes("playful") || lower.includes("kid") || lower.includes("funny") || lower.includes("upbeat") || lower.includes("energetic")) {
    return "Puck";
  }
  if (lower.includes("light") || lower.includes("gentle") || lower.includes("soft") || lower.includes("friendly")) {
    return "Zephyr";
  }
  return fallback;
}

export const GuidedStepCard: React.FC<GuidedStepCardProps> = ({
  session,
  onSelectRatio,
  onSelectDuration,
  onSelectScenes,
  onSelectVoice,
  onSelectStyle,
  onBack,
  onCancel,
}) => {
  const [customValue, setCustomValue] = useState("");
  const [helperMsg, setHelperMsg] = useState("");
  const num = STEP_INDEX[session.step];

  // Clear custom input when moving between steps
  useEffect(() => {
    setCustomValue("");
    setHelperMsg("");
  }, [session.step]);

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customValue.trim();
    if (!trimmed) return;
    setHelperMsg("");

    if (session.step === "ratio") {
      const ratio = inferRatioFromText(trimmed);
      onSelectRatio(ratio, `Framing / ratio note: ${trimmed}`);
      return;
    }

    if (session.step === "duration") {
      const parsed = parseDurationInput(trimmed);
      if (!parsed) {
        setHelperMsg(
          `Try a length like "90s", "2m", "2m 30s", or a number from ${MIN_DURATION_SEC} to ${MAX_DURATION_SEC} seconds.`
        );
        return;
      }
      const note = parsed.clamped
        ? `Requested "${trimmed}" (set to ${formatDurationLabel(parsed.seconds)}, the supported limit).`
        : undefined;
      onSelectDuration(parsed.seconds, note);
      return;
    }

    if (session.step === "scenes") {
      const parsed = parseSceneCountInput(trimmed);
      if (!parsed) {
        setHelperMsg(`Enter a scene count from ${MIN_SCENE_COUNT} to ${MAX_SCENE_COUNT} (for example: "10 scenes").`);
        return;
      }
      const note = parsed.clamped
        ? `Requested "${trimmed}" (set to ${parsed.count} scenes).`
        : undefined;
      onSelectScenes(parsed.count, note);
      return;
    }

    if (session.step === "voice") {
      const voice = inferVoiceFromText(trimmed, session.draft.voiceName);
      onSelectVoice(voice, `Voice preference: ${trimmed}`);
      return;
    }

    if (session.step === "style") {
      onSelectStyle(trimmed);
    }
  };

  const placeholderByStep: Record<GuidedSession["step"], string> = {
    ratio: "Add a custom ratio or framing suggestion (e.g. vertical for Reels)…",
    duration: "Or enter a custom length (e.g. 90s, 2m 30s, 4 min — max 5 min)…",
    scenes: `Or enter any scene count (${MIN_SCENE_COUNT}–${MAX_SCENE_COUNT}, e.g. 10 scenes)…`,
    voice: "Or describe the voice you want (e.g. warm British narrator)…",
    style: "Or describe a custom speaking style & mood…",
  };

  const submitLabel = session.step === "style" ? "Create Video" : "Next";

  return (
    <div className="bg-[#111827] border border-[#1F2937] rounded-2xl p-5 max-w-[620px] w-full space-y-4">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[11px] font-mono tabular-nums text-[#F59E0B]">
          Step {num} of 5
        </span>
        <span className="text-[11px] text-[#64748B]">
          Pick an option or add your own suggestion
        </span>
      </div>

      {session.step === "ratio" && (
        <div className="space-y-3">
          <div className="text-sm font-medium text-[#F8FAFC]">
            Which aspect ratio do you want for this video?
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onSelectRatio("16:9")}
              className="flex items-center gap-3 p-3.5 rounded-xl bg-[#0B0F17] border border-[#1F2937] hover:border-[#F59E0B] text-left transition-colors cursor-pointer"
            >
              <RectangleHorizontal className="w-5 h-5 text-[#F59E0B] shrink-0" />
              <div>
                <div className="text-xs font-semibold text-[#F8FAFC]">Landscape (16:9)</div>
                <div className="text-[11px] text-[#94A3B8]">YouTube & widescreen</div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => onSelectRatio("9:16")}
              className="flex items-center gap-3 p-3.5 rounded-xl bg-[#0B0F17] border border-[#1F2937] hover:border-[#F59E0B] text-left transition-colors cursor-pointer"
            >
              <RectangleVertical className="w-5 h-5 text-[#F59E0B] shrink-0" />
              <div>
                <div className="text-xs font-semibold text-[#F8FAFC]">Vertical (9:16)</div>
                <div className="text-[11px] text-[#94A3B8]">Shorts, Reels & TikTok</div>
              </div>
            </button>
          </div>
        </div>
      )}

      {session.step === "duration" && (
        <div className="space-y-3">
          <div className="space-y-1">
            <div className="text-sm font-medium text-[#F8FAFC]">
              How long should the full video be?
            </div>
            <div className="text-[11px] text-[#94A3B8]">
              This is the total runtime across all scenes combined (up to 5 minutes).
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {DURATION_PRESETS.map((opt) => (
              <button
                key={opt.sec}
                type="button"
                onClick={() => onSelectDuration(opt.sec)}
                className="p-2.5 rounded-xl bg-[#0B0F17] border border-[#1F2937] hover:border-[#F59E0B] text-left transition-colors cursor-pointer"
              >
                <div className="text-xs font-semibold font-mono tabular-nums text-[#F8FAFC]">
                  {opt.label}
                </div>
                <div className="text-[10px] text-[#94A3B8] truncate">{opt.sub}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {session.step === "scenes" && (
        <div className="space-y-3">
          <div className="space-y-1">
            <div className="text-sm font-medium text-[#F8FAFC]">
              How many scenes should I break the story into?
            </div>
            <div className="text-[11px] font-mono tabular-nums text-[#94A3B8]">
              Total video length: {formatDurationLabel(session.draft.durationSec)} · split evenly across your scenes
            </div>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
            {SCENE_COUNT_PRESETS.map((count) => {
              const perScene = Math.max(1, Math.round(session.draft.durationSec / count));
              return (
                <button
                  key={count}
                  type="button"
                  onClick={() => onSelectScenes(count)}
                  className="py-2.5 px-2 rounded-xl bg-[#0B0F17] border border-[#1F2937] hover:border-[#F59E0B] text-center transition-colors cursor-pointer"
                >
                  <div className="text-sm font-semibold font-mono tabular-nums text-[#F8FAFC]">
                    {count}
                  </div>
                  <div className="text-[10px] text-[#94A3B8] font-mono tabular-nums">
                    ~{perScene}s each
                  </div>
                </button>
              );
            })}
          </div>
          <div className="text-[11px] text-[#64748B]">
            Example pace: {describePacing(session.draft.durationSec, session.draft.sceneCount)}
          </div>
        </div>
      )}

      {session.step === "voice" && (
        <div className="space-y-3">
          <div className="text-sm font-medium text-[#F8FAFC]">
            Which voice speaker should lead the story?
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {VOICE_OPTIONS.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => onSelectVoice(v.id)}
                className="px-3.5 py-2.5 rounded-xl bg-[#0B0F17] border border-[#1F2937] hover:border-[#F59E0B] text-left transition-colors cursor-pointer"
              >
                <div className="text-xs font-semibold text-[#F8FAFC]">{v.label}</div>
                <div className="text-[11px] text-[#94A3B8]">{v.description}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {session.step === "style" && (
        <div className="space-y-3">
          <div className="text-sm font-medium text-[#F8FAFC]">
            How should the voiceover sound?
          </div>
          <div className="flex flex-wrap gap-2">
            {SPEAKING_STYLE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onSelectStyle(opt.value)}
                className="px-3.5 py-2 text-xs font-medium rounded-xl bg-[#0B0F17] border border-[#1F2937] hover:border-[#F59E0B] text-[#F8FAFC] transition-colors cursor-pointer"
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Custom input / suggestion box on EVERY single step card */}
      <form onSubmit={handleCustomSubmit} className="space-y-1.5 pt-1">
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={customValue}
            onChange={(e) => {
              setCustomValue(e.target.value);
              if (helperMsg) setHelperMsg("");
            }}
            placeholder={placeholderByStep[session.step]}
            className="flex-1 rounded-xl bg-[#0B0F17] border border-[#1F2937] px-3 py-2 text-xs text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#F59E0B] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!customValue.trim()}
            className="px-3.5 py-2 text-xs font-semibold rounded-xl bg-[#F59E0B] hover:bg-[#FBBF24] disabled:opacity-35 text-[#0B0F17] cursor-pointer whitespace-nowrap shrink-0"
          >
            {submitLabel}
          </button>
        </div>
        {helperMsg && <p className="text-[11px] text-[#FBBF24] px-1">{helperMsg}</p>}
      </form>

      {/* Footer navigation */}
      <div className="pt-2 border-t border-[#1F2937] flex items-center justify-between text-xs">
        {num > 1 ? (
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-1 text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={onCancel}
          className="text-[#64748B] hover:text-[#CBD5E1] cursor-pointer"
        >
          Cancel
        </button>
      </div>
    </div>
  );
};
