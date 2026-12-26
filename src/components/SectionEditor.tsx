import React, { useState } from "react";
import { Loader2, Mic, Wand2, Trash2, Check, AlertCircle, ChevronDown, Repeat } from "lucide-react";
import type {
  BackgroundPreset,
  CharacterEmotion,
  CharacterPose,
  PanDirection,
  Project,
  Scene,
  ShotType,
  TimeOfDay,
  ViewAngle,
} from "../types";
import { APPROVED_BACKGROUND_PRESETS } from "../lib/characterLibrary";
import { ShimmerText, ShimmerWaveBars, SkeletonLines } from "./ShimmerActivity";

interface SectionEditorProps {
  project: Project;
  scene: Scene | null;
  onUpdateScene: (sceneId: string, updater: (scene: Scene) => Scene) => void;
  onDeleteScene: (sceneId: string) => void;
  onReuseSceneNext?: (sceneId: string) => void;
  onRewriteScene: (sceneId: string, instruction: string) => Promise<void>;
  onGenerateVoice: (sceneId: string) => Promise<void>;
  rewritingSceneId: string | null;
  synthesizingSceneId: string | null;
}

const POSES: { value: CharacterPose; label: string }[] = [
  { value: "idle", label: "Relaxed" },
  { value: "wave", label: "Waving" },
  { value: "point", label: "Pointing" },
  { value: "excited", label: "Excited" },
  { value: "thinking", label: "Thinking" },
  { value: "sad", label: "Downcast" },
  { value: "walk", label: "Walking" },
];
const EMOTIONS: { value: CharacterEmotion; label: string }[] = [
  { value: "happy", label: "Happy" },
  { value: "neutral", label: "Calm" },
  { value: "surprised", label: "Surprised" },
  { value: "sad", label: "Sad" },
  { value: "angry", label: "Upset" },
  { value: "focused", label: "Focused" },
];
const BACKGROUNDS: { value: BackgroundPreset; label: string }[] = APPROVED_BACKGROUND_PRESETS.map(
  (b) => ({ value: b.id, label: b.label })
);
const TIMES: { value: TimeOfDay; label: string }[] = [
  { value: "morning", label: "Morning" },
  { value: "day", label: "Daytime" },
  { value: "sunset", label: "Sunset" },
  { value: "night", label: "Night" },
];
const SHOTS: ShotType[] = [
  "wide",
  "medium",
  "closeup",
  "two-shot",
  "over_the_shoulder",
  "insert",
];
const PANS: PanDirection[] = ["none", "left", "right", "in", "out"];

export const SectionEditor: React.FC<SectionEditorProps> = ({
  project,
  scene,
  onUpdateScene,
  onDeleteScene,
  onReuseSceneNext,
  onRewriteScene,
  onGenerateVoice,
  rewritingSceneId,
  synthesizingSceneId,
}) => {
  const [instruction, setInstruction] = useState("");
  const [showMore, setShowMore] = useState(false);

  if (!scene) {
    return (
      <aside className="flex flex-col h-full bg-[#111827] border-l border-[#1F2937] p-6 text-sm text-[#94A3B8]">
        Click any scene to edit what happens, tweak the line, or record its voice.
      </aside>
    );
  }

  const isRewriting = rewritingSceneId === scene.id;
  const isSynthesizing = synthesizingSceneId === scene.id;

  const handleRewriteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!instruction.trim() || isRewriting) return;
    await onRewriteScene(scene.id, instruction.trim());
    setInstruction("");
  };

  return (
    <aside className="flex flex-col h-full bg-[#111827] border-l border-[#1F2937] overflow-y-auto">
      {/* Header */}
      <div className="px-5 py-4 border-b border-[#1F2937] flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-[#F8FAFC]">
            Scene {scene.order + 1}
          </h2>
          <p className="text-xs text-[#94A3B8] truncate max-w-[210px]">{scene.title}</p>
        </div>
        <div className="flex items-center gap-1">
          {onReuseSceneNext && (
            <button
              type="button"
              onClick={() => onReuseSceneNext(scene.id)}
              title="Reuse this exact set, props, and cast in a new follow-up scene"
              className="flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#CBD5E1] hover:text-[#F8FAFC] bg-[#0B0F17] hover:bg-[#1F2937] border border-[#1F2937] rounded-md transition-colors cursor-pointer"
            >
              <Repeat className="w-3 h-3" />
              Reuse Scene Next
            </button>
          )}
          {project.scenes.length > 1 && (
            <button
              type="button"
              onClick={() => onDeleteScene(scene.id)}
              title="Delete scene"
              className="p-1.5 text-[#94A3B8] hover:text-[#EF4444] rounded transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Simple Natural-Language Change Box */}
      <form onSubmit={handleRewriteSubmit} className="px-5 py-4 border-b border-[#1F2937] space-y-2.5">
        <label className="block text-xs font-medium text-[#F8FAFC]">
          Change this scene
        </label>
        <textarea
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
          rows={2}
          placeholder="Example: Make this funnier and move it to a rainy street"
          className="w-full rounded-lg bg-[#0B0F17] border border-[#1F2937] px-3 py-2 text-xs leading-relaxed text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#F59E0B] focus:outline-none resize-none"
        />
        <button
          type="submit"
          disabled={!instruction.trim() || isRewriting}
          className={`w-full flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
            isRewriting
              ? "bg-[#161F31] border border-[#F59E0B]/45 text-[#F8FAFC]"
              : "bg-[#F59E0B] hover:bg-[#FBBF24] disabled:opacity-40 text-[#0B0F17]"
          }`}
        >
          {isRewriting ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#F59E0B]" />
              <ShimmerText className="text-xs">Updating scene…</ShimmerText>
            </>
          ) : (
            <>
              <Wand2 className="w-3.5 h-3.5" />
              Update Scene
            </>
          )}
        </button>
        {isRewriting && (
          <div className="pt-1 space-y-1.5">
            <ShimmerText subtle className="text-[11px]">
              Rewriting dialogue, camera &amp; action beats…
            </ShimmerText>
            <SkeletonLines lines={2} compact />
          </div>
        )}
      </form>

      {/* Spoken Line & Voice */}
      <div className="px-5 py-4 border-b border-[#1F2937] space-y-3">
        <div>
          <label className="block text-xs text-[#94A3B8] mb-1.5">What they say</label>
          <textarea
            value={scene.narrationText}
            onChange={(e) =>
              onUpdateScene(scene.id, (s) => ({ ...s, narrationText: e.target.value }))
            }
            rows={3}
            className="w-full rounded-lg bg-[#0B0F17] border border-[#1F2937] px-3 py-2 text-xs leading-relaxed text-[#F8FAFC] focus:border-[#F59E0B] focus:outline-none resize-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">Who speaks</label>
            <select
              value={scene.speakerCharacterId}
              onChange={(e) =>
                onUpdateScene(scene.id, (s) => ({ ...s, speakerCharacterId: e.target.value }))
              }
              className="w-full rounded-lg bg-[#0B0F17] border border-[#1F2937] px-2.5 py-1.5 text-xs text-[#F8FAFC]"
            >
              {project.characters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-[#94A3B8] mb-1">Setting</label>
            <select
              value={scene.background.preset}
              onChange={(e) =>
                onUpdateScene(scene.id, (s) => ({
                  ...s,
                  background: { ...s.background, preset: e.target.value as BackgroundPreset },
                }))
              }
              className="w-full rounded-lg bg-[#0B0F17] border border-[#1F2937] px-2.5 py-1.5 text-xs text-[#F8FAFC]"
            >
              {BACKGROUNDS.map((b) => (
                <option key={b.value} value={b.value}>
                  {b.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onGenerateVoice(scene.id)}
          disabled={isSynthesizing}
          className={`w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
            isSynthesizing
              ? "bg-[#161F31] border-[#334155]"
              : "bg-[#161F31] hover:bg-[#1F2937] border-[#334155] text-[#F8FAFC] disabled:opacity-40"
          }`}
        >
          {isSynthesizing ? (
            <>
              <ShimmerWaveBars bars={4} />
              <ShimmerText className="text-xs">Creating voiceover…</ShimmerText>
            </>
          ) : scene.audio.blobKey ? (
            <>
              <Check className="w-3.5 h-3.5 text-[#10B981]" />
              Redo Voice
            </>
          ) : (
            <>
              <Mic className="w-3.5 h-3.5 text-[#F59E0B]" />
              Add Voiceover
            </>
          )}
        </button>

        {scene.lastError && (
          <div className="flex items-start gap-2 text-xs text-[#FCA5A5] bg-[#EF4444]/10 border border-[#EF4444]/30 rounded-lg p-2.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#EF4444]" />
            <span>{scene.lastError}</span>
          </div>
        )}
      </div>

      {/* Simple Mood & Action for characters in this scene */}
      <div className="px-5 py-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-[#F8FAFC]">Acting</h3>
          {scene.activeCharacters.length < Math.min(6, project.characters.length) && (
            <button
              type="button"
              onClick={() => {
                const usedIds = new Set(scene.activeCharacters.map((a) => a.characterId));
                const nextChar = project.characters.find((c) => !usedIds.has(c.id));
                if (!nextChar) return;
                onUpdateScene(scene.id, (s) => ({
                  ...s,
                  activeCharacters: [
                    ...s.activeCharacters,
                    {
                      characterId: nextChar.id,
                      slot: s.activeCharacters.some((a) => a.slot === "right") ? "center" : "right",
                      facing: "left",
                      pose: "idle",
                      emotion: "happy",
                    },
                  ],
                }));
              }}
              className="text-xs font-medium text-[#F59E0B] hover:text-[#FBBF24] cursor-pointer"
            >
              + Add character
            </button>
          )}
        </div>

        <div className="space-y-2.5">
          {scene.activeCharacters.map((placement, idx) => {
            const ch = project.characters.find((c) => c.id === placement.characterId);
            if (!ch) return null;
            return (
              <div key={`${placement.characterId}-${idx}`} className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#CBD5E1]">{ch.name}</span>
                  {scene.activeCharacters.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateScene(scene.id, (s) => ({
                          ...s,
                          activeCharacters: s.activeCharacters.filter((_, i) => i !== idx),
                        }))
                      }
                      className="text-[11px] text-[#64748B] hover:text-[#EF4444] cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <select
                    value={placement.pose}
                    onChange={(e) =>
                      onUpdateScene(scene.id, (s) => ({
                        ...s,
                        activeCharacters: s.activeCharacters.map((a, i) =>
                          i === idx ? { ...a, pose: e.target.value as CharacterPose } : a
                        ),
                      }))
                    }
                    className="rounded-lg bg-[#0B0F17] border border-[#1F2937] px-2 py-1.5 text-xs text-[#F8FAFC]"
                  >
                    {POSES.map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={placement.emotion}
                    onChange={(e) =>
                      onUpdateScene(scene.id, (s) => ({
                        ...s,
                        activeCharacters: s.activeCharacters.map((a, i) =>
                          i === idx ? { ...a, emotion: e.target.value as CharacterEmotion } : a
                        ),
                      }))
                    }
                    className="rounded-lg bg-[#0B0F17] border border-[#1F2937] px-2 py-1.5 text-xs text-[#F8FAFC]"
                  >
                    {EMOTIONS.map((em) => (
                      <option key={em.value} value={em.value}>
                        {em.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={placement.viewAngle ?? ch.rig.defaultView ?? "three_quarter"}
                    onChange={(e) =>
                      onUpdateScene(scene.id, (s) => ({
                        ...s,
                        activeCharacters: s.activeCharacters.map((a, i) =>
                          i === idx ? { ...a, viewAngle: e.target.value as ViewAngle } : a
                        ),
                      }))
                    }
                    className="rounded-lg bg-[#0B0F17] border border-[#1F2937] px-2 py-1.5 text-xs text-[#F8FAFC]"
                  >
                    <option value="three_quarter">3/4</option>
                    <option value="front">Front</option>
                  </select>
                </div>
              </div>
            );
          })}
        </div>

        {/* Collapsible Extra Tweaks */}
        <div className="pt-3 border-t border-[#1F2937]">
          <button
            type="button"
            onClick={() => setShowMore((v) => !v)}
            className="w-full flex items-center justify-between text-xs text-[#94A3B8] hover:text-[#F8FAFC] py-1 cursor-pointer"
          >
            <span>More scene options</span>
            <ChevronDown
              className={`w-4 h-4 transition-transform ${showMore ? "rotate-180" : ""}`}
            />
          </button>

          {showMore && (
            <div className="mt-3 space-y-3">
              <div>
                <label className="block text-[11px] text-[#94A3B8] mb-1">Scene Title</label>
                <input
                  type="text"
                  value={scene.title}
                  onChange={(e) =>
                    onUpdateScene(scene.id, (s) => ({ ...s, title: e.target.value }))
                  }
                  className="w-full rounded-lg bg-[#0B0F17] border border-[#1F2937] px-2.5 py-1.5 text-xs text-[#F8FAFC]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-[#94A3B8] mb-1">Length (sec)</label>
                  <input
                    type="number"
                    min={2}
                    max={25}
                    step={0.2}
                    value={scene.durationSec}
                    onChange={(e) => {
                      const next = Math.max(2, Math.min(25, Number(e.target.value) || 4));
                      onUpdateScene(scene.id, (s) => ({ ...s, durationSec: next }));
                    }}
                    className="w-full rounded-lg bg-[#0B0F17] border border-[#1F2937] px-2.5 py-1.5 text-xs font-mono tabular-nums text-[#F8FAFC]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#94A3B8] mb-1">Time of day</label>
                  <select
                    value={scene.background.timeOfDay}
                    onChange={(e) =>
                      onUpdateScene(scene.id, (s) => ({
                        ...s,
                        background: { ...s.background, timeOfDay: e.target.value as TimeOfDay },
                      }))
                    }
                    className="w-full rounded-lg bg-[#0B0F17] border border-[#1F2937] px-2 py-1.5 text-xs text-[#F8FAFC]"
                  >
                    {TIMES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[#94A3B8] mb-1">Framing</label>
                  <select
                    value={scene.camera.shotType}
                    onChange={(e) =>
                      onUpdateScene(scene.id, (s) => ({
                        ...s,
                        camera: { ...s.camera, shotType: e.target.value as ShotType },
                      }))
                    }
                    className="w-full rounded-lg bg-[#0B0F17] border border-[#1F2937] px-2 py-1.5 text-xs text-[#F8FAFC]"
                  >
                    {SHOTS.map((sh) => (
                      <option key={sh} value={sh}>
                        {sh}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[#94A3B8] mb-1">Camera move</label>
                  <select
                    value={scene.camera.panDirection}
                    onChange={(e) =>
                      onUpdateScene(scene.id, (s) => ({
                        ...s,
                        camera: { ...s.camera, panDirection: e.target.value as PanDirection },
                      }))
                    }
                    className="w-full rounded-lg bg-[#0B0F17] border border-[#1F2937] px-2 py-1.5 text-xs text-[#F8FAFC]"
                  >
                    {PANS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <label className="flex items-center justify-between gap-2 bg-[#0B0F17] border border-[#1F2937] rounded-lg px-2.5 py-1.5 text-xs text-[#94A3B8]">
                  Sky
                  <input
                    type="color"
                    value={scene.background.skyColor}
                    onChange={(e) =>
                      onUpdateScene(scene.id, (s) => ({
                        ...s,
                        background: { ...s.background, skyColor: e.target.value },
                      }))
                    }
                    className="w-6 h-5 rounded cursor-pointer bg-transparent border-0"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 bg-[#0B0F17] border border-[#1F2937] rounded-lg px-2.5 py-1.5 text-xs text-[#94A3B8]">
                  Ground
                  <input
                    type="color"
                    value={scene.background.groundColor}
                    onChange={(e) =>
                      onUpdateScene(scene.id, (s) => ({
                        ...s,
                        background: { ...s.background, groundColor: e.target.value },
                      }))
                    }
                    className="w-6 h-5 rounded cursor-pointer bg-transparent border-0"
                  />
                </label>
              </div>

              <div>
                <label className="block text-[11px] text-[#94A3B8] mb-1">Voice tone hint</label>
                <input
                  type="text"
                  value={scene.voiceStyle || ""}
                  onChange={(e) =>
                    onUpdateScene(scene.id, (s) => ({ ...s, voiceStyle: e.target.value }))
                  }
                  placeholder="Warm playful storyteller"
                  className="w-full rounded-lg bg-[#0B0F17] border border-[#1F2937] px-2.5 py-1.5 text-xs text-[#F8FAFC]"
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};
