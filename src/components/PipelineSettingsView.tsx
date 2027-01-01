import React, { useMemo, useState } from "react";
import { Download, Loader2 } from "lucide-react";
import {
  DURATION_PRESETS,
  EDGE_VOICE_OPTIONS,
  TONE_OPTIONS,
  VOICE_OPTIONS,
  type AspectRatio,
  type EdgeVoiceId,
  type PipelineDefaults,
  type Project,
  type TtsEngine,
  type VoiceName,
  type WhisperModelSize,
} from "../types";
import { downloadPipelineZip, generatePipelineFiles } from "../lib/pipelineGenerator";

interface PipelineSettingsViewProps {
  defaults: PipelineDefaults;
  activeProject: Project;
  onChangeDefaults: (next: PipelineDefaults) => void;
  onToast: (message: string, tone?: "info" | "success" | "error") => void;
}

export const PipelineSettingsView: React.FC<PipelineSettingsViewProps> = ({
  defaults,
  activeProject,
  onChangeDefaults,
  onToast,
}) => {
  const [selectedFileIdx, setSelectedFileIdx] = useState(0);
  const [zipping, setZipping] = useState(false);

  const files = useMemo(
    () => generatePipelineFiles(activeProject, defaults),
    [activeProject, defaults]
  );

  const activeFile = files[Math.min(selectedFileIdx, Math.max(0, files.length - 1))];

  const update = (patch: Partial<PipelineDefaults>) => {
    onChangeDefaults({ ...defaults, ...patch });
  };

  const handleDownloadZip = async () => {
    setZipping(true);
    try {
      const bytes = await downloadPipelineZip(activeProject, defaults);
      onToast(`Downloaded CI pipeline bundle (${Math.round(bytes / 1024)} KB).`, "success");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not generate ZIP.", "error");
    } finally {
      setZipping(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 lg:py-8">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-100">
          Pipeline & Settings
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Set defaults for new stories and optionally download the Edge TTS, Whisper, and FFmpeg pipeline for automated 1080p MP4 renders.
        </p>
      </div>

      {/* Section 1: Studio Defaults */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
        <h2 className="mb-4 text-sm font-semibold text-slate-100">New Story Defaults</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1.5 block text-xs text-slate-400">Aspect ratio</label>
            <select
              value={defaults.aspectRatio}
              onChange={(e) => update({ aspectRatio: e.target.value as AspectRatio })}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100"
            >
              <option value="16:9">16:9 Widescreen</option>
              <option value="9:16">9:16 Vertical Short</option>
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs text-slate-400">Target length</label>
            <select
              value={defaults.targetDurationSec}
              onChange={(e) => update({ targetDurationSec: Number(e.target.value) })}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100"
            >
              {DURATION_PRESETS.map((d) => (
                <option key={d.sec} value={d.sec}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs text-slate-400">Narration tone</label>
            <select
              value={defaults.tone}
              onChange={(e) => update({ tone: e.target.value })}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100"
            >
              {TONE_OPTIONS.map((t) => (
                <option key={t.id} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs text-slate-400">Studio preview voice</label>
            <select
              value={defaults.narratorVoice}
              onChange={(e) => update({ narratorVoice: e.target.value as VoiceName })}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100"
            >
              {VOICE_OPTIONS.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Section 2: Optional Cloud MP4 Pipeline */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Optional Cloud MP4 Pipeline</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              In-studio downloads work with one click. Use this bundle when you want headless GitHub Actions renders with Edge TTS + Whisper word alignment + FFmpeg.
            </p>
          </div>
          <button
            type="button"
            disabled={zipping}
            onClick={() => void handleDownloadZip()}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
          >
            {zipping ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
            <span>Download CI Package</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 border-b border-slate-800 pb-5 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-xs text-slate-400">Voice engine</label>
            <select
              value={defaults.ttsEngine}
              onChange={(e) => update({ ttsEngine: e.target.value as TtsEngine })}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100"
            >
              <option value="edge">Edge TTS (default, free)</option>
              <option value="gemini">Gemini TTS (API fallback)</option>
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs text-slate-400">Default Edge TTS voice</label>
            <select
              value={defaults.defaultEdgeVoice}
              onChange={(e) => update({ defaultEdgeVoice: e.target.value as EdgeVoiceId })}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100"
            >
              {EDGE_VOICE_OPTIONS.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label} ({v.gender})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs text-slate-400">Whisper timing model</label>
            <select
              value={defaults.whisperModel}
              onChange={(e) => update({ whisperModel: e.target.value as WhisperModelSize })}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100"
            >
              <option value="tiny">tiny (fastest)</option>
              <option value="base">base (recommended)</option>
              <option value="small">small (highest accuracy)</option>
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs text-slate-400">FFmpeg CRF quality</label>
            <select
              value={defaults.ffmpegCrf}
              onChange={(e) => update({ ffmpegCrf: Number(e.target.value) as 18 | 21 | 23 })}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100"
            >
              <option value={18}>18 (highest quality)</option>
              <option value={21}>21 (balanced H.264)</option>
              <option value={23}>23 (smaller file)</option>
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs text-slate-400">GitHub repository</label>
            <input
              type="text"
              value={defaults.githubRepo}
              onChange={(e) => update({ githubRepo: e.target.value })}
              placeholder="username/storyrig-studio"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 focus:border-amber-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs text-slate-400">Artifact retention</label>
            <div className="flex gap-2">
              <select
                value={defaults.retentionDays}
                onChange={(e) => update({ retentionDays: Number(e.target.value) as 3 | 7 | 14 })}
                className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100"
              >
                <option value={3}>3 days</option>
                <option value={7}>7 days</option>
                <option value={14}>14 days</option>
              </select>
              <button
                type="button"
                onClick={() => update({ publishRelease: !defaults.publishRelease })}
                className={`whitespace-nowrap rounded-lg border px-2.5 py-2 text-[11px] font-medium ${
                  defaults.publishRelease
                    ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-300"
                    : "border-slate-700 bg-slate-950 text-slate-400"
                }`}
              >
                Release {defaults.publishRelease ? "on" : "off"}
              </button>
            </div>
          </div>
        </div>

        {/* Inspectable Generated File Tabs */}
        <div className="mt-4">
          <div className="flex gap-1.5 overflow-x-auto pb-2">
            {files.map((f, idx) => (
              <button
                key={f.path}
                type="button"
                onClick={() => setSelectedFileIdx(idx)}
                className={`whitespace-nowrap rounded-lg border px-2.5 py-1.5 font-mono text-[11px] transition-colors ${
                  idx === selectedFileIdx
                    ? "border-amber-500/60 bg-amber-500/10 text-amber-300"
                    : "border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {activeFile && (
            <div className="overflow-hidden rounded-lg border border-slate-800 bg-slate-950">
              <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2">
                <span className="font-mono text-[11px] text-slate-300">{activeFile.path}</span>
                <span className="text-[11px] text-slate-500">{activeFile.description}</span>
              </div>
              <pre className="max-h-72 overflow-auto p-3 font-mono text-[11px] leading-relaxed text-slate-300">
                {activeFile.content}
              </pre>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
