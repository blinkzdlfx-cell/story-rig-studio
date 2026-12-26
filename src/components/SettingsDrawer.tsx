import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import {
  DURATION_PRESETS,
  MAX_DURATION_SEC,
  MAX_SCENE_COUNT,
  MIN_DURATION_SEC,
  MIN_SCENE_COUNT,
  SPEAKING_STYLE_OPTIONS,
  VOICE_OPTIONS,
  describePacing,
  formatDurationLabel,
  parseDurationInput,
  type AspectRatio,
  type GeminiTtsModel,
  type PipelineSettings,
  type StudioSettings,
  type VoiceName,
} from "../types";

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  studioSettings: StudioSettings;
  onUpdateStudioSettings: (updater: (s: StudioSettings) => StudioSettings) => void;
  pipelineSettings: PipelineSettings;
  onUpdatePipelineSettings: (updater: (s: PipelineSettings) => PipelineSettings) => void;
}

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  open,
  onClose,
  studioSettings,
  onUpdateStudioSettings,
  pipelineSettings,
  onUpdatePipelineSettings,
}) => {
  const [customDurationText, setCustomDurationText] = useState(
    formatDurationLabel(studioSettings.durationSec)
  );
  const [durationNote, setDurationNote] = useState("");

  useEffect(() => {
    setCustomDurationText(formatDurationLabel(studioSettings.durationSec));
  }, [studioSettings.durationSec, open]);

  if (!open) return null;

  const applyCustomDuration = () => {
    const parsed = parseDurationInput(customDurationText);
    if (!parsed) {
      setDurationNote(
        `Enter a duration like "90s", "2m 30s", or ${MIN_DURATION_SEC}–${MAX_DURATION_SEC} seconds.`
      );
      return;
    }
    onUpdateStudioSettings((s) => ({ ...s, durationSec: parsed.seconds }));
    setCustomDurationText(formatDurationLabel(parsed.seconds));
    setDurationNote(
      parsed.clamped
        ? `Adjusted to ${formatDurationLabel(parsed.seconds)} (supported range: 15s–10m).`
        : ""
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="absolute inset-0 bg-black/55 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className="relative z-10 w-full max-w-[400px] h-full bg-[#111827] border-l border-[#334155] shadow-2xl flex flex-col">
        <div className="px-5 py-4 border-b border-[#1F2937] flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2 className="text-sm font-semibold text-[#F8FAFC]">Manual Mode Settings</h2>
            <p className="text-xs text-[#94A3B8]">
              Applied automatically every time you send a story in Manual mode.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1F2937] rounded-lg cursor-pointer"
            aria-label="Close settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          {/* Aspect Ratio */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[#F8FAFC]">Default aspect ratio</label>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ["16:9", "Landscape (16:9)"],
                  ["9:16", "Vertical (9:16)"],
                ] as [AspectRatio, string][]
              ).map(([ratio, label]) => (
                <button
                  key={ratio}
                  type="button"
                  onClick={() =>
                    onUpdateStudioSettings((s) => ({ ...s, aspectRatio: ratio }))
                  }
                  className={`py-2 px-3 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                    studioSettings.aspectRatio === ratio
                      ? "bg-[#F59E0B]/15 border-[#F59E0B] text-[#FDE68A]"
                      : "bg-[#0B0F17] border-[#1F2937] text-[#CBD5E1] hover:border-[#334155]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Total Duration (presets up to 5 min + custom) */}
          <div className="space-y-2.5 pt-4 border-t border-[#1F2937]">
            <div className="flex items-baseline justify-between gap-2">
              <label className="text-xs font-semibold text-[#F8FAFC]">Total video duration</label>
              <span className="text-[11px] font-mono tabular-nums text-[#F59E0B]">
                {formatDurationLabel(studioSettings.durationSec)}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {DURATION_PRESETS.map((opt) => {
                const active = studioSettings.durationSec === opt.sec;
                return (
                  <button
                    key={opt.sec}
                    type="button"
                    onClick={() => {
                      onUpdateStudioSettings((s) => ({ ...s, durationSec: opt.sec }));
                      setDurationNote("");
                    }}
                    className={`py-2 px-1 text-[11px] font-mono tabular-nums rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? "bg-[#F59E0B]/15 border-[#F59E0B] text-[#FDE68A]"
                        : "bg-[#0B0F17] border-[#1F2937] text-[#CBD5E1] hover:border-[#334155]"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={customDurationText}
                onChange={(e) => {
                  setCustomDurationText(e.target.value);
                  if (durationNote) setDurationNote("");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    applyCustomDuration();
                  }
                }}
                placeholder="Custom (e.g. 90s, 2m 30s)"
                className="flex-1 rounded-lg bg-[#0B0F17] border border-[#1F2937] px-2.5 py-1.5 text-xs font-mono text-[#F8FAFC] focus:border-[#F59E0B] focus:outline-none"
              />
              <button
                type="button"
                onClick={applyCustomDuration}
                className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#1F2937] hover:bg-[#334155] text-[#F8FAFC] cursor-pointer whitespace-nowrap shrink-0"
              >
                Set
              </button>
            </div>
            {durationNote && <p className="text-[11px] text-[#FBBF24]">{durationNote}</p>}
          </div>

          {/* Scene Count + Live Pacing Readout */}
          <div className="space-y-2 pt-4 border-t border-[#1F2937]">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-[#F8FAFC]">Number of scenes</label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={MIN_SCENE_COUNT}
                  max={MAX_SCENE_COUNT}
                  value={studioSettings.sceneCount}
                  onChange={(e) => {
                    const raw = Number(e.target.value);
                    if (!Number.isFinite(raw)) return;
                    const safe = Math.max(MIN_SCENE_COUNT, Math.min(MAX_SCENE_COUNT, Math.round(raw)));
                    onUpdateStudioSettings((s) => ({ ...s, sceneCount: safe }));
                  }}
                  className="w-16 rounded-lg bg-[#0B0F17] border border-[#1F2937] px-2 py-1 text-xs font-mono tabular-nums text-[#F8FAFC] text-right focus:border-[#F59E0B] focus:outline-none"
                />
                <span className="text-[11px] text-[#94A3B8]">scenes</span>
              </div>
            </div>
            <input
              type="range"
              min={MIN_SCENE_COUNT}
              max={MAX_SCENE_COUNT}
              value={studioSettings.sceneCount}
              onChange={(e) =>
                onUpdateStudioSettings((s) => ({ ...s, sceneCount: Number(e.target.value) }))
              }
              className="w-full accent-[#F59E0B]"
            />
            <p className="text-[11px] font-mono tabular-nums text-[#94A3B8]">
              {describePacing(studioSettings.durationSec, studioSettings.sceneCount)}
            </p>
          </div>

          {/* Voice Speaker & Speaking Style */}
          <div className="space-y-4 pt-4 border-t border-[#1F2937]">
            <div>
              <label className="block text-xs font-semibold text-[#F8FAFC] mb-1.5">
                Voice speaker
              </label>
              <select
                value={studioSettings.voiceName}
                onChange={(e) =>
                  onUpdateStudioSettings((s) => ({
                    ...s,
                    voiceName: e.target.value as VoiceName,
                  }))
                }
                className="w-full rounded-lg bg-[#0B0F17] border border-[#1F2937] px-2.5 py-2 text-xs text-[#F8FAFC]"
              >
                {VOICE_OPTIONS.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label} — {v.description}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#F8FAFC] mb-1.5">
                Speaking style
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {SPEAKING_STYLE_OPTIONS.map((opt) => {
                  const active = studioSettings.speakingStyle === opt.value;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        onUpdateStudioSettings((s) => ({ ...s, speakingStyle: opt.value }))
                      }
                      className={`px-2.5 py-1 text-[11px] rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? "bg-[#F59E0B]/15 border-[#F59E0B] text-[#FDE68A]"
                          : "bg-[#0B0F17] border-[#1F2937] text-[#94A3B8] hover:text-[#F8FAFC]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              <input
                type="text"
                value={studioSettings.speakingStyle}
                onChange={(e) =>
                  onUpdateStudioSettings((s) => ({ ...s, speakingStyle: e.target.value }))
                }
                placeholder="Or type any custom speaking style…"
                className="w-full rounded-lg bg-[#0B0F17] border border-[#1F2937] px-3 py-2 text-xs text-[#F8FAFC] focus:border-[#F59E0B] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#F8FAFC] mb-1.5">
                Voice quality model
              </label>
              <select
                value={studioSettings.ttsModel}
                onChange={(e) =>
                  onUpdateStudioSettings((s) => ({
                    ...s,
                    ttsModel: e.target.value as GeminiTtsModel,
                  }))
                }
                className="w-full rounded-lg bg-[#0B0F17] border border-[#1F2937] px-2.5 py-2 text-xs text-[#F8FAFC]"
              >
                <option value="gemini-3.8-flash-lite-tts">Fast & light (default)</option>
                <option value="gemini-3.8-flash-tts">Expressive multi-speaker</option>
              </select>
            </div>

            <label className="flex items-center gap-2.5 text-xs text-[#CBD5E1] cursor-pointer">
              <input
                type="checkbox"
                checked={studioSettings.keepSameCharacters}
                onChange={(e) =>
                  onUpdateStudioSettings((s) => ({
                    ...s,
                    keepSameCharacters: e.target.checked,
                  }))
                }
                className="accent-[#F59E0B] w-4 h-4 rounded"
              />
              Keep the same characters across new stories
            </label>
          </div>

          {/* Storage Retention */}
          <div className="pt-4 border-t border-[#1F2937] space-y-2">
            <label className="block text-xs font-semibold text-[#F8FAFC]">
              Auto-clean GitHub exports after
            </label>
            <select
              value={pipelineSettings.retentionDays}
              onChange={(e) =>
                onUpdatePipelineSettings((s) => ({
                  ...s,
                  retentionDays: Number(e.target.value) as 1 | 3 | 7 | 14 | 30,
                }))
              }
              className="w-full rounded-lg bg-[#0B0F17] border border-[#1F2937] px-2.5 py-2 text-xs text-[#F8FAFC]"
            >
              <option value={1}>1 day</option>
              <option value={3}>3 days (recommended)</option>
              <option value={7}>7 days</option>
              <option value={14}>14 days</option>
              <option value={30}>30 days</option>
            </select>
            <p className="text-[11px] text-[#64748B]">
              Helps keep your free 500 MB GitHub Artifact pool open.
            </p>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[#1F2937] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2 text-xs font-semibold rounded-lg bg-[#F59E0B] hover:bg-[#FBBF24] text-[#0B0F17] transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </aside>
    </div>
  );
};
