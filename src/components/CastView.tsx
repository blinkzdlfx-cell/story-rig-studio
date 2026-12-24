import React, { useEffect, useRef, useState } from "react";
import { Plus, Copy, Trash2, ChevronDown } from "lucide-react";
import type {
  Accessory,
  BodyShape,
  Character,
  CharacterEmotion,
  CharacterPose,
  EyeStyle,
  HairStyle,
  OutfitStyle,
  Project,
  VisemeShape,
} from "../types";
import { drawCharacterPortrait } from "../lib/rigRenderer";

interface CastViewProps {
  project: Project;
  onUpdateCharacter: (charId: string, updater: (ch: Character) => Character) => void;
  onAddCharacter: () => void;
  onCloneCharacter: (charId: string) => void;
  onDeleteCharacter: (charId: string) => void;
}

const VISEMES: VisemeShape[] = ["X", "A", "B", "C", "D", "E", "F", "G", "H"];
const HAIR_STYLES: HairStyle[] = ["short", "spiky", "bob", "ponytail", "curly", "cap", "robot_dome", "fox_ears"];
const OUTFITS: OutfitStyle[] = ["hoodie", "jacket", "apron", "tunic", "suit", "jumpsuit"];
const BODIES: BodyShape[] = ["slim", "regular", "broad", "compact"];
const EYES: EyeStyle[] = ["round", "sharp", "sleepy", "glasses", "visor"];
const ACCESSORIES: Accessory[] = ["none", "scarf", "glasses", "headphones", "bow", "badge", "antenna"];
const GEMINI_VOICES: Character["voiceName"][] = ["Kore", "Puck", "Charon", "Fenrir", "Zephyr"];
const EDGE_VOICES = [
  "en-US-AriaNeural",
  "en-US-GuyNeural",
  "en-US-JennyNeural",
  "en-US-DavisNeural",
  "en-GB-SoniaNeural",
  "en-GB-RyanNeural",
];

const CharacterCardCanvas: React.FC<{
  character: Character;
  pose: CharacterPose;
  emotion: CharacterEmotion;
  viseme: VisemeShape;
  large?: boolean;
}> = ({ character, pose, emotion, viseme, large }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let raf = 0;
    const t0 = performance.now();
    const render = (now: number) => {
      drawCharacterPortrait(canvas, character, pose, emotion, viseme, (now - t0) / 1000);
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [character, pose, emotion, viseme]);

  return (
    <canvas
      ref={ref}
      width={large ? 360 : 120}
      height={large ? 320 : 110}
      className={large ? "w-full h-[300px] rounded-xl border border-[#1F2937] bg-[#0F172A]" : "w-14 h-14 rounded-lg border border-[#1F2937] shrink-0"}
    />
  );
};

export const CastView: React.FC<CastViewProps> = ({
  project,
  onUpdateCharacter,
  onAddCharacter,
  onCloneCharacter,
  onDeleteCharacter,
}) => {
  const [selectedId, setSelectedId] = useState<string>(project.characters[0]?.id ?? "");
  const [testPose, setTestPose] = useState<CharacterPose>("wave");
  const [testEmotion, setTestEmotion] = useState<CharacterEmotion>("happy");
  const [testViseme, setTestViseme] = useState<VisemeShape>("D");
  const [showMouthTest, setShowMouthTest] = useState(false);

  const active =
    project.characters.find((c) => c.id === selectedId) ?? project.characters[0] ?? null;

  return (
    <div className="max-w-[1160px] mx-auto px-6 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-[#1F2937]">
        <div>
          <h1 className="text-2xl font-semibold text-[#F8FAFC] tracking-tight">
            Characters
          </h1>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Customize your characters once and they stay consistent in every scene.
          </p>
        </div>
        <button
          type="button"
          onClick={onAddCharacter}
          className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#F59E0B] hover:bg-[#FBBF24] text-[#0B0F17] transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          New Character
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-6 pt-6">
        {/* Roster */}
        <div className="space-y-2">
          {project.characters.map((ch) => {
            const selected = active?.id === ch.id;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => setSelectedId(ch.id)}
                className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                  selected
                    ? "bg-[#161F31] border-[#F59E0B]/70"
                    : "bg-[#111827] border-[#1F2937] hover:border-[#334155]"
                }`}
              >
                <CharacterCardCanvas character={ch} pose="idle" emotion="happy" viseme="X" />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-[#F8FAFC] truncate">{ch.name}</div>
                  <div className="text-xs text-[#94A3B8] truncate">{ch.role}</div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Character Editor */}
        {active ? (
          <div className="grid grid-cols-1 md:grid-cols-[300px_1fr] gap-6 bg-[#111827] border border-[#1F2937] rounded-xl p-6">
            <div className="space-y-3">
              <CharacterCardCanvas
                character={active}
                pose={testPose}
                emotion={testEmotion}
                viseme={showMouthTest ? testViseme : "X"}
                large
              />

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onCloneCharacter(active.id)}
                  className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#161F31] hover:bg-[#1F2937] border border-[#334155] rounded-lg text-[#F8FAFC] cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Duplicate
                </button>
                {project.characters.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onDeleteCharacter(active.id)}
                    className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#0B0F17] hover:bg-[#EF4444]/15 border border-[#1F2937] rounded-lg text-[#EF4444] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                )}
              </div>

              {/* Optional pose/mouth tester tucked neatly away */}
              <div className="pt-2 border-t border-[#1F2937]">
                <button
                  type="button"
                  onClick={() => setShowMouthTest((v) => !v)}
                  className="w-full flex items-center justify-between text-xs text-[#94A3B8] hover:text-[#F8FAFC] py-1 cursor-pointer"
                >
                  <span>Test pose & mouth shapes</span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform ${showMouthTest ? "rotate-180" : ""}`}
                  />
                </button>
                {showMouthTest && (
                  <div className="mt-2.5 space-y-2.5">
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={testPose}
                        onChange={(e) => setTestPose(e.target.value as CharacterPose)}
                        className="rounded-lg bg-[#0B0F17] border border-[#1F2937] px-2 py-1.5 text-xs text-[#F8FAFC]"
                      >
                        <option value="idle">Relaxed</option>
                        <option value="wave">Waving</option>
                        <option value="point">Pointing</option>
                        <option value="excited">Excited</option>
                        <option value="thinking">Thinking</option>
                        <option value="sad">Downcast</option>
                        <option value="walk">Walking</option>
                      </select>
                      <select
                        value={testEmotion}
                        onChange={(e) => setTestEmotion(e.target.value as CharacterEmotion)}
                        className="rounded-lg bg-[#0B0F17] border border-[#1F2937] px-2 py-1.5 text-xs text-[#F8FAFC]"
                      >
                        <option value="happy">Happy</option>
                        <option value="neutral">Calm</option>
                        <option value="surprised">Surprised</option>
                        <option value="angry">Upset</option>
                        <option value="sad">Sad</option>
                        <option value="focused">Focused</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-9 gap-1">
                      {VISEMES.map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => setTestViseme(v)}
                          className={`py-1 text-xs font-mono rounded border transition-colors cursor-pointer ${
                            testViseme === v
                              ? "bg-[#F59E0B] border-[#F59E0B] text-[#0B0F17]"
                              : "bg-[#0B0F17] border-[#1F2937] text-[#94A3B8] hover:text-[#F8FAFC]"
                          }`}
                        >
                          {v}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#94A3B8] mb-1">Name</label>
                  <input
                    type="text"
                    value={active.name}
                    onChange={(e) =>
                      onUpdateCharacter(active.id, (c) => ({ ...c, name: e.target.value }))
                    }
                    className="w-full rounded-lg bg-[#0B0F17] border border-[#1F2937] px-3 py-1.5 text-sm text-[#F8FAFC]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#94A3B8] mb-1">Role</label>
                  <input
                    type="text"
                    value={active.role}
                    onChange={(e) =>
                      onUpdateCharacter(active.id, (c) => ({ ...c, role: e.target.value }))
                    }
                    className="w-full rounded-lg bg-[#0B0F17] border border-[#1F2937] px-3 py-1.5 text-sm text-[#F8FAFC]"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-[#1F2937] space-y-3">
                <h3 className="text-xs font-semibold text-[#F8FAFC]">Look</h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <select
                    value={active.rig.hairStyle}
                    onChange={(e) =>
                      onUpdateCharacter(active.id, (c) => ({
                        ...c,
                        rig: { ...c.rig, hairStyle: e.target.value as HairStyle },
                      }))
                    }
                    className="rounded-lg bg-[#0B0F17] border border-[#1F2937] px-2.5 py-2 text-xs text-[#F8FAFC]"
                  >
                    {HAIR_STYLES.map((h) => (
                      <option key={h} value={h}>
                        Hair: {h.replace("_", " ")}
                      </option>
                    ))}
                  </select>
                  <select
                    value={active.rig.outfitStyle}
                    onChange={(e) =>
                      onUpdateCharacter(active.id, (c) => ({
                        ...c,
                        rig: { ...c.rig, outfitStyle: e.target.value as OutfitStyle },
                      }))
                    }
                    className="rounded-lg bg-[#0B0F17] border border-[#1F2937] px-2.5 py-2 text-xs text-[#F8FAFC]"
                  >
                    {OUTFITS.map((o) => (
                      <option key={o} value={o}>
                        Outfit: {o}
                      </option>
                    ))}
                  </select>
                  <select
                    value={active.rig.bodyShape}
                    onChange={(e) =>
                      onUpdateCharacter(active.id, (c) => ({
                        ...c,
                        rig: { ...c.rig, bodyShape: e.target.value as BodyShape },
                      }))
                    }
                    className="rounded-lg bg-[#0B0F17] border border-[#1F2937] px-2.5 py-2 text-xs text-[#F8FAFC]"
                  >
                    {BODIES.map((b) => (
                      <option key={b} value={b}>
                        Build: {b}
                      </option>
                    ))}
                  </select>
                  <select
                    value={active.rig.eyeStyle}
                    onChange={(e) =>
                      onUpdateCharacter(active.id, (c) => ({
                        ...c,
                        rig: { ...c.rig, eyeStyle: e.target.value as EyeStyle },
                      }))
                    }
                    className="rounded-lg bg-[#0B0F17] border border-[#1F2937] px-2.5 py-2 text-xs text-[#F8FAFC]"
                  >
                    {EYES.map((ey) => (
                      <option key={ey} value={ey}>
                        Eyes: {ey}
                      </option>
                    ))}
                  </select>
                  <select
                    value={active.rig.accessory}
                    onChange={(e) =>
                      onUpdateCharacter(active.id, (c) => ({
                        ...c,
                        rig: { ...c.rig, accessory: e.target.value as Accessory },
                      }))
                    }
                    className="rounded-lg bg-[#0B0F17] border border-[#1F2937] px-2.5 py-2 text-xs text-[#F8FAFC]"
                  >
                    {ACCESSORIES.map((acc) => (
                      <option key={acc} value={acc}>
                        Extra: {acc}
                      </option>
                    ))}
                  </select>
                  <label className="flex items-center justify-between gap-2 bg-[#0B0F17] border border-[#1F2937] rounded-lg px-2.5 py-1.5 text-xs text-[#94A3B8]">
                    Size
                    <input
                      type="range"
                      min={0.8}
                      max={1.14}
                      step={0.02}
                      value={active.rig.heightScale}
                      onChange={(e) =>
                        onUpdateCharacter(active.id, (c) => ({
                          ...c,
                          rig: { ...c.rig, heightScale: Number(e.target.value) },
                        }))
                      }
                      className="w-20 accent-[#F59E0B]"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                  {(
                    [
                      ["skinColor", "Skin"],
                      ["hairColor", "Hair"],
                      ["outfitColor", "Outfit"],
                      ["accentColor", "Accent"],
                    ] as const
                  ).map(([key, label]) => (
                    <label
                      key={key}
                      className="flex items-center justify-between bg-[#0B0F17] border border-[#1F2937] rounded-lg px-2.5 py-1.5 text-xs text-[#94A3B8]"
                    >
                      {label}
                      <input
                        type="color"
                        value={active.rig[key]}
                        onChange={(e) =>
                          onUpdateCharacter(active.id, (c) => ({
                            ...c,
                            rig: { ...c.rig, [key]: e.target.value },
                          }))
                        }
                        className="w-6 h-5 bg-transparent border-0 cursor-pointer"
                      />
                    </label>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-[#1F2937] space-y-3">
                <h3 className="text-xs font-semibold text-[#F8FAFC]">Voice</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-[#94A3B8] mb-1">Studio Voice</label>
                    <select
                      value={active.voiceName}
                      onChange={(e) =>
                        onUpdateCharacter(active.id, (c) => ({
                          ...c,
                          voiceName: e.target.value as Character["voiceName"],
                        }))
                      }
                      className="w-full rounded-lg bg-[#0B0F17] border border-[#1F2937] px-2.5 py-2 text-xs text-[#F8FAFC]"
                    >
                      {GEMINI_VOICES.map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#94A3B8] mb-1">
                      Backup Free Voice (GitHub)
                    </label>
                    <select
                      value={active.edgeVoiceId}
                      onChange={(e) =>
                        onUpdateCharacter(active.id, (c) => ({
                          ...c,
                          edgeVoiceId: e.target.value,
                        }))
                      }
                      className="w-full rounded-lg bg-[#0B0F17] border border-[#1F2937] px-2.5 py-2 text-xs text-[#F8FAFC]"
                    >
                      {EDGE_VOICES.map((v) => (
                        <option key={v} value={v}>
                          {v.replace("Neural", "")}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
};
