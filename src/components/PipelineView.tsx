import React, { useMemo, useState } from "react";
import { Copy, Check, Download, ChevronDown, FileJson } from "lucide-react";
import type { PipelineSettings, Project, TtsEngine } from "../types";
import { downloadProjectJsonFile, generatePipelineFiles } from "../lib/pipelineGenerator";

interface PipelineViewProps {
  project: Project;
  settings: PipelineSettings;
  onUpdateSettings: (updater: (s: PipelineSettings) => PipelineSettings) => void;
  onDownloadBundle: () => Promise<void>;
  downloading: boolean;
}

export const PipelineView: React.FC<PipelineViewProps> = ({
  project,
  settings,
  onUpdateSettings,
  onDownloadBundle,
  downloading,
}) => {
  const files = useMemo(
    () => generatePipelineFiles(project, settings),
    [project, settings]
  );
  const [selectedPath, setSelectedPath] = useState<string>(files[1]?.path ?? files[0].path);
  const [copied, setCopied] = useState(false);
  const [showFiles, setShowFiles] = useState(false);

  const activeFile = files.find((f) => f.path === selectedPath) ?? files[0];

  const handleCopy = async () => {
    await navigator.clipboard.writeText(activeFile.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="max-w-[980px] mx-auto px-6 py-10 space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-[#1F2937]">
        <div>
          <h1 className="text-2xl font-semibold text-[#F8FAFC] tracking-tight">
            Save & Automate for Free
          </h1>
          <p className="mt-1.5 text-sm text-[#94A3B8] max-w-xl leading-relaxed">
            Run this whole studio on GitHub and Cloudflare Workers with no server and no credit card. Download your portable project JSON or full setup bundle below.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => downloadProjectJsonFile(project, settings)}
            className="flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium rounded-lg bg-[#161F31] hover:bg-[#1F2937] border border-[#334155] text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileJson className="w-4 h-4 text-[#F59E0B]" />
            Export Project JSON
          </button>
          <button
            type="button"
            onClick={onDownloadBundle}
            disabled={downloading}
            className="flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold rounded-lg bg-[#F59E0B] hover:bg-[#FBBF24] disabled:opacity-50 text-[#0B0F17] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            {downloading ? "Preparing ZIP…" : "Download Setup Bundle"}
          </button>
        </div>
      </div>

      {/* Simple 3-Step Guide */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-[#F59E0B]">Step 1</div>
          <h2 className="text-sm font-semibold text-[#F8FAFC]">Put it on GitHub</h2>
          <p className="text-xs leading-relaxed text-[#94A3B8]">
            Create a free GitHub repository and upload the downloaded bundle. GitHub renders your videos and builds the voiceover automatically.
          </p>
        </div>
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-[#F59E0B]">Step 2</div>
          <h2 className="text-sm font-semibold text-[#F8FAFC]">Host on Cloudflare Workers</h2>
          <p className="text-xs leading-relaxed text-[#94A3B8]">
            Deploy the included Worker config to host your web studio free with unlimited bandwidth and no payment card needed.
          </p>
        </div>
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-[#F59E0B]">Step 3</div>
          <h2 className="text-sm font-semibold text-[#F8FAFC]">Export & keep space clear</h2>
          <p className="text-xs leading-relaxed text-[#94A3B8]">
            GitHub gives you 500 MB of free video storage. Download finished videos, then delete old projects in the Projects tab to make room for new ones.
          </p>
        </div>
      </div>

      {/* Simple Preferences */}
      <div className="bg-[#111827] border border-[#1F2937] rounded-xl p-6 space-y-5">
        <h2 className="text-sm font-semibold text-[#F8FAFC]">Quick Setup Settings</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1.5">Your GitHub repository</label>
            <input
              type="text"
              value={settings.githubRepo}
              onChange={(e) =>
                onUpdateSettings((s) => ({ ...s, githubRepo: e.target.value }))
              }
              placeholder="username/storyrig-engine"
              className="w-full rounded-lg bg-[#0B0F17] border border-[#1F2937] px-3 py-2 text-xs font-mono text-[#F8FAFC] focus:border-[#F59E0B] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1.5">Cloudflare Worker name</label>
            <input
              type="text"
              value={settings.workerName}
              onChange={(e) =>
                onUpdateSettings((s) => ({ ...s, workerName: e.target.value }))
              }
              placeholder="storyrig-studio-worker"
              className="w-full rounded-lg bg-[#0B0F17] border border-[#1F2937] px-3 py-2 text-xs font-mono text-[#F8FAFC] focus:border-[#F59E0B] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1.5">Auto-delete exports after</label>
            <select
              value={settings.retentionDays}
              onChange={(e) =>
                onUpdateSettings((s) => ({
                  ...s,
                  retentionDays: Number(e.target.value) as 1 | 3 | 7 | 14 | 30,
                }))
              }
              className="w-full rounded-lg bg-[#0B0F17] border border-[#1F2937] px-3 py-2 text-xs text-[#F8FAFC]"
            >
              <option value={1}>1 day</option>
              <option value={3}>3 days (recommended)</option>
              <option value={7}>7 days</option>
              <option value={14}>14 days</option>
              <option value={30}>30 days</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1.5">Free voiceover engine on GitHub</label>
            <select
              value={settings.defaultTtsEngine}
              onChange={(e) =>
                onUpdateSettings((s) => ({
                  ...s,
                  defaultTtsEngine: e.target.value as TtsEngine,
                }))
              }
              className="w-full rounded-lg bg-[#0B0F17] border border-[#1F2937] px-3 py-2 text-xs text-[#F8FAFC]"
            >
              <option value="kokoro">Kokoro TTS (open-source neural, Apache-2.0, default)</option>
              <option value="edge">Edge TTS (free online fallback)</option>
              <option value="piper">Piper TTS (open-source offline)</option>
              <option value="gemini">Gemini TTS</option>
            </select>
          </div>
        </div>

        <label className="flex items-center gap-2.5 text-xs text-[#CBD5E1] pt-1 cursor-pointer">
          <input
            type="checkbox"
            checked={settings.publishToReleases}
            onChange={(e) =>
              onUpdateSettings((s) => ({ ...s, publishToReleases: e.target.checked }))
            }
            className="accent-[#F59E0B] w-4 h-4 rounded"
          />
          Also save finished videos to GitHub Releases so they don't count toward the 500 MB limit
        </label>
      </div>

      {/* Collapsible Code Preview */}
      <div className="bg-[#111827] border border-[#1F2937] rounded-xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowFiles((v) => !v)}
          className="w-full flex items-center justify-between px-6 py-4 text-left hover:bg-[#161F31]/50 transition-colors cursor-pointer"
        >
          <div>
            <div className="text-sm font-semibold text-[#F8FAFC]">Preview setup files</div>
            <div className="text-xs text-[#94A3B8]">
              Optional — inspect or copy any of the {files.length} files included in your ZIP bundle.
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-[#94A3B8] transition-transform ${showFiles ? "rotate-180" : ""}`}
          />
        </button>

        {showFiles && (
          <div className="grid grid-cols-1 lg:grid-cols-[230px_1fr] border-t border-[#1F2937]">
            <div className="border-b lg:border-b-0 lg:border-r border-[#1F2937] p-3 space-y-1">
              {files.map((file) => {
                const active = file.path === activeFile.path;
                return (
                  <button
                    key={file.path}
                    type="button"
                    onClick={() => setSelectedPath(file.path)}
                    className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors cursor-pointer ${
                      active
                        ? "bg-[#161F31] text-[#F59E0B]"
                        : "text-[#CBD5E1] hover:bg-[#161F31]/60 hover:text-[#F8FAFC]"
                    }`}
                  >
                    <div className="text-xs font-mono truncate">{file.label}</div>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col min-w-0">
              <div className="flex items-center justify-between gap-4 px-4 py-3 border-b border-[#1F2937]">
                <div className="min-w-0">
                  <div className="text-xs font-mono font-medium text-[#F8FAFC] truncate">
                    {activeFile.path}
                  </div>
                  <div className="text-xs text-[#94A3B8] truncate">{activeFile.description}</div>
                </div>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#161F31] hover:bg-[#1F2937] border border-[#334155] rounded-md text-[#F8FAFC] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-[#10B981]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
              <pre className="p-4 text-[12px] leading-relaxed font-mono text-[#CBD5E1] overflow-auto max-h-[420px] bg-[#0B0F17]">
                <code>{activeFile.content}</code>
              </pre>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
