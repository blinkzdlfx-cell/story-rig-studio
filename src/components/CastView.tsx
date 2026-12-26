import React, { useEffect, useRef, useState } from "react";
import { Plus, Copy, Trash2, ChevronDown, Users, User, Volume2, Square, Sparkles } from "lucide-react";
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
  ViewAngle,
  VisemeShape,
} from "../types";
import { KOKORO_VOICE_OPTIONS } from "../types";
import { base64ToBlob } from "../lib/audioDb";
import { APPROVED_OUTFIT_PRESETS, applyOutfitPreset } from "../lib/characterLibrary";
import { fetchJsonWithRetry } from "../lib/retry";
import { SvgCharacterPortrait, SvgCharacterRig } from "../remotion/svgCharacters";
import { ShimmerText, ShimmerWaveBars } from "./ShimmerActivity";

interface CastViewProps {
  project: Project;
  onUpdateCharacter: (charId: string, updater: (ch: Character) => Character) => void;
  onAddCharacter: () => void;
  onCloneCharacter: (charId: string) => void;
  onDeleteCharacter: (charId: string) => void;
  onAutoGenerateUniqueCharacters?: () => void;
  onResetCast?: () => void;
}

const VISEMES: VisemeShape[] = ["X", "A", "B", "C", "D", "E", "F", "G", "H"];
const HAIR_STYLES: HairStyle[] = [
  "short",
  "spiky",
  "bob",
  "ponytail",
  "curly",
  "cap",
  "robot_dome",
  "fox_ears",
];
const OUTFITS: OutfitStyle[] = ["hoodie", "jacket", "apron", "tunic", "suit", "jumpsuit"];
const BODIES: BodyShape[] = ["slim", "regular", "broad", "compact"];
const EYES: EyeStyle[] = ["round", "sharp", "sleepy", "glasses", "visor"];
const ACCESSORIES: Accessory[] = [
  "none",
  "scarf",
  "glasses",
  "headphones",
  "bow",
  "badge",
  "antenna",
];
const GEMINI_VOICES: Character["voiceName"][] = ["Kore", "Puck", "Charon", "Fenrir", "Zephyr"];
const EDGE_VOICES = [
  "en-US-AriaNeural",
  "en-US-GuyNeural",
  "en-US-JennyNeural",
  "en-US-DavisNeural",
  "en-GB-SoniaNeural",
  "en-GB-RyanNeural",
];
const HELD_PROP_OPTIONS = ["", "coin_jar", "wallet", "price_tag", "phone", "mug", "cheese"];

const CharacterCardCanvas: React.FC<{
  character: Character;
  pose: CharacterPose;
  emotion: CharacterEmotion;
  viseme: VisemeShape;
  viewAngle?: ViewAngle;
  heldProp?: string;
  large?: boolean;
}> = ({ character, pose, emotion, viseme, viewAngle, heldProp, large }) => {
  const [timeSec, setTimeSec] = useState(0);

  useEffect(() => {
    if (!large && viseme === "X") return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      setTimeSec((now - t0) / 1000);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [large, viseme]);

  return (
    <SvgCharacterPortrait
      character={character}
      pose={pose}
      emotion={emotion}
      viseme={viseme}
      viewAngle={viewAngle}
      heldProp={heldProp || undefined}
      timeSec={timeSec}
      width={large ? 360 : 120}
      height={large ? 320 : 110}
      className={
        large
          ? "w-full h-[300px] rounded-xl border border-[#1F2937] bg-[#0F172A] block"
          : "w-14 h-14 rounded-lg border border-[#1F2937] bg-[#0F172A] shrink-0 block"
      }
    />
  );
};

const CastLineupStage: React.FC<{
  characters: Character[];
  viewAngle: ViewAngle;
  pose: CharacterPose;
}> = ({ characters, viewAngle, pose }) => {
  const [timeSec, setTimeSec] = useState(0);
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      setTimeSec((now - t0) / 1000);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const w = 1080;
  const h = 380;
  const groundY = h * 0.82;
  const count = Math.max(1, characters.length);
  const scale = Math.min(1.05, Math.max(0.68, 4.2 / count));

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="w-full h-auto rounded-xl border border-[#1F2937] bg-[#0B0F17] block"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id="castLineupBg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1E293B" />
          <stop offset="100%" stopColor="#0B0F17" />
        </linearGradient>
      </defs>
      <rect x={0} y={0} width={w} height={h} fill="url(#castLineupBg)" />
      <rect x={0} y={groundY} width={w} height={h - groundY} fill="#161F31" />
      <line x1={0} y1={groundY} x2={w} y2={groundY} stroke="#334155" strokeWidth={2} />
      {characters.map((ch, idx) => {
        const cx = (w / (count + 1)) * (idx + 1);
        return (
          <g key={ch.id}>
            <SvgCharacterRig
              character={ch}
              x={cx}
              groundY={groundY}
              scale={scale}
              facing="right"
              pose={pose}
              emotion="happy"
              viseme="X"
              timeSec={timeSec + idx * 0.5}
              isSpeaking={false}
              viewAngle={viewAngle}
            />
            <text
              x={cx}
              y={h - 18}
              textAnchor="middle"
              fill="#CBD5E1"
              fontFamily="DM Sans, sans-serif"
              fontWeight={600}
              fontSize={13}
            >
              {ch.name}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

export const CastView: React.FC<CastViewProps> = ({
  project,
  onUpdateCharacter,
  onAddCharacter,
  onCloneCharacter,
  onDeleteCharacter,
  onAutoGenerateUniqueCharacters,
  onResetCast,
}) => {
  const [selectedId, setSelectedId] = useState<string>(project.characters[0]?.id ?? "");
  const [lineupMode, setLineupMode] = useState(false);
  const [testPose, setTestPose] = useState<CharacterPose>("wave");
  const [testEmotion, setTestEmotion] = useState<CharacterEmotion>("happy");
  const [testViseme, setTestViseme] = useState<VisemeShape>("D");
  const [testView, setTestView] = useState<ViewAngle>("three_quarter");
  const [testProp, setTestProp] = useState<string>("");
  const [showMouthTest, setShowMouthTest] = useState(false);

  const active =
    project.characters.find((c) => c.id === selectedId) ?? project.characters[0] ?? null;

  return (
    <div className="max-w-[1160px] mx-auto px-6 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-[#1F2937]">
        <div>
          <h1 className="text-2xl font-semibold text-[#F8FAFC] tracking-tight">Characters</h1>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Customize your characters once and inspect side-by-side cast cohesion.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {onResetCast && (
            <button
              type="button"
              onClick={onResetCast}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#1F2937] hover:bg-[#334155] border border-[#334155] text-[#FCA5A5] transition-colors cursor-pointer"
              title="Delete all mass-generated characters and reset cast to clean default heroes"
            >
              <Trash2 className="w-3.5 h-3.5 text-[#EF4444]" />
              Reset Cast
            </button>
          )}
          {onAutoGenerateUniqueCharacters && (
            <button
              type="button"
              onClick={onAutoGenerateUniqueCharacters}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#161F31] hover:bg-[#1F2937] border border-[#334155] text-[#F8FAFC] transition-colors cursor-pointer"
              title="Auto-generate 10 unique characters with distinct clothing, dresses, and color palettes"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#F59E0B]" />
              Auto-Generate Unique
            </button>
          )}
          <button
            type="button"
            onClick={() => setLineupMode((v) => !v)}
            className={`flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
              lineupMode
                ? "bg-[#161F31] border-[#F59E0B] text-[#F59E0B]"
                : "bg-[#111827] border-[#1F2937] text-[#CBD5E1] hover:border-[#334155]"
            }`}
          >
            {lineupMode ? <User className="w-3.5 h-3.5" /> : <Users className="w-3.5 h-3.5" />}
            {lineupMode ? "Back to Editor" : "Cast Lineup"}
          </button>
          <button
            type="button"
            onClick={onAddCharacter}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#F59E0B] hover:bg-[#FBBF24] text-[#0B0F17] transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New Character
          </button>
        </div>
      </div>

      {lineupMode ? (
        <div className="pt-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#111827] border border-[#1F2937] rounded-xl p-4">
            <div className="text-xs text-[#94A3B8]">
              Compare relative scale, silhouettes, palettes, and front vs 3/4 turnaround across all{" "}
              <span className="text-[#F8FAFC] font-medium">{project.characters.length}</span> cast members.
            </div>
            <div className="flex items-center gap-2">
              <select
                value={testView}
                onChange={(e) => setTestView(e.target.value as ViewAngle)}
                className="rounded-lg bg-[#0B0F17] border border-[#1F2937] px-2.5 py-1.5 text-xs text-[#F8FAFC]"
              >
                <option value="front">Front View</option>
                <option value="three_quarter">3/4 View</option>
              </select>
              <select
                value={testPose}
                onChange={(e) => setTestPose(e.target.value as CharacterPose)}
                className="rounded-lg bg-[#0B0F17] border border-[#1F2937] px-2.5 py-1.5 text-xs text-[#F8FAFC]"
              >
                <option value="idle">Idle Pose</option>
                <option value="wave">Wave Pose</option>
                <option value="walk">Walk Cycle</option>
                <option value="excited">Excited</option>
              </select>
            </div>
          </div>

          <CastLineupStage characters={project.characters} viewAngle={testView} pose={testPose} />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {project.characters.map((ch) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => {
                  setSelectedId(ch.id);
                  setLineupMode(false);
                }}
                className="text-left p-3.5 rounded-xl bg-[#111827] border border-[#1F2937] hover:border-[#F59E0B]/60 transition-colors cursor-pointer space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#F8FAFC]">{ch.name}</span>
                  <span className="text-[11px] font-mono text-[#F59E0B]">
                    {ch.kokoroVoiceId || ch.voiceName}
                  </span>
                </div>
                <div className="text-xs text-[#94A3B8]">{ch.role}</div>
                {ch.personality && (
                  <p className="text-[11px] text-[#64748B] line-clamp-2">{ch.personality}</p>
                )}
              </button>
            ))}
          </div>
        </div>
      ) : (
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
                  viewAngle={testView}
                  heldProp={testProp}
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

                {/* Optional pose/mouth/view/prop tester */}
                <div className="pt-2 border-t border-[#1F2937]">
                  <button
                    type="button"
                    onClick={() => setShowMouthTest((v) => !v)}
                    className="w-full flex items-center justify-between text-xs text-[#94A3B8] hover:text-[#F8FAFC] py-1 cursor-pointer"
                  >
                    <span>Test rig pose, view & mouth</span>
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
                        <select
                          value={testView}
                          onChange={(e) => setTestView(e.target.value as ViewAngle)}
                          className="rounded-lg bg-[#0B0F17] border border-[#1F2937] px-2 py-1.5 text-xs text-[#F8FAFC]"
                        >
                          <option value="front">Front View</option>
                          <option value="three_quarter">3/4 View</option>
                        </select>
                        <select
                          value={testProp}
                          onChange={(e) => setTestProp(e.target.value)}
                          className="rounded-lg bg-[#0B0F17] border border-[#1F2937] px-2 py-1.5 text-xs text-[#F8FAFC]"
                        >
                          {HELD_PROP_OPTIONS.map((p) => (
                            <option key={p || "none"} value={p}>
                              {p ? `Hold: ${p.replace("_", " ")}` : "No held prop"}
                            </option>
                          ))}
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

                <div>
                  <label className="block text-xs text-[#94A3B8] mb-1">
                    Personality & Speaking Traits
                  </label>
                  <input
                    type="text"
                    value={active.personality || ""}
                    onChange={(e) =>
                      onUpdateCharacter(active.id, (c) => ({ ...c, personality: e.target.value }))
                    }
                    placeholder="Warm, curious, speaks plainly and reacts expressively"
                    className="w-full rounded-lg bg-[#0B0F17] border border-[#1F2937] px-3 py-1.5 text-xs text-[#F8FAFC]"
                  />
                </div>

                <div className="pt-4 border-t border-[#1F2937] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-[#F8FAFC]">Look & Rig</h3>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {APPROVED_OUTFIT_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() =>
                            onUpdateCharacter(active.id, (c) => ({
                              ...c,
                              rig: applyOutfitPreset(c.rig, preset),
                            }))
                          }
                          className="px-2 py-1 text-[10px] rounded bg-[#0B0F17] hover:bg-[#161F31] border border-[#1F2937] text-[#CBD5E1] cursor-pointer"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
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
                    <select
                      value={active.rig.defaultView ?? "three_quarter"}
                      onChange={(e) =>
                        onUpdateCharacter(active.id, (c) => ({
                          ...c,
                          rig: { ...c.rig, defaultView: e.target.value as ViewAngle },
                        }))
                      }
                      className="rounded-lg bg-[#0B0F17] border border-[#1F2937] px-2.5 py-2 text-xs text-[#F8FAFC]"
                    >
                      <option value="three_quarter">View: 3/4 Turn</option>
                      <option value="front">View: Front</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-1">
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
                        className="w-14 accent-[#F59E0B]"
                      />
                    </label>
                  </div>
                </div>

                <div className="pt-4 border-t border-[#1F2937] space-y-3">
                  <h3 className="text-xs font-semibold text-[#F8FAFC]">Voice Mapping</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] text-[#94A3B8] mb-1">
                        Kokoro Neural Voice (Render Pipeline Default)
                      </label>
                      <select
                        value={active.kokoroVoiceId || "af_heart"}
                        onChange={(e) =>
                          onUpdateCharacter(active.id, (c) => ({
                            ...c,
                            kokoroVoiceId: e.target.value,
                          }))
                        }
                        className="w-full rounded-lg bg-[#0B0F17] border border-[#1F2937] px-2.5 py-2 text-xs text-[#F8FAFC]"
                      >
                        {KOKORO_VOICE_OPTIONS.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.label} — {v.tone}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#94A3B8] mb-1">
                        Studio Live Preview Voice (Gemini)
                      </label>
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
                        Backup Free Voice (Edge)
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
                    <label className="flex flex-col justify-between bg-[#0B0F17] border border-[#1F2937] rounded-lg px-2.5 py-2 text-[11px] text-[#94A3B8]">
                      <span className="flex items-center justify-between">
                        <span>Speaking Rate</span>
                        <span className="font-mono text-[#F8FAFC]">
                          {(active.speakingRate ?? 1.0).toFixed(2)}x
                        </span>
                      </span>
                      <input
                        type="range"
                        min={0.85}
                        max={1.2}
                        step={0.05}
                        value={active.speakingRate ?? 1.0}
                        onChange={(e) =>
                          onUpdateCharacter(active.id, (c) => ({
                            ...c,
                            speakingRate: Number(e.target.value),
                          }))
                        }
                        className="w-full mt-1.5 accent-[#F59E0B]"
                      />
                    </label>
                  </div>

                  <VoiceAuditionBar character={active} model={project.geminiTtsModel} />
                </div>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
};

const VoiceAuditionBar: React.FC<{
  character: Character;
  model: Project["geminiTtsModel"];
}> = ({ character, model }) => {
  const [status, setStatus] = useState<"idle" | "loading" | "playing">("idle");
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urlRef = useRef<string | null>(null);

  const stopAudition = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = null;
      audioRef.current = null;
    }
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    }
    setStatus("idle");
  };

  useEffect(() => {
    return () => stopAudition();
  }, [character.id]);

  const handleAudition = async () => {
    if (status !== "idle") {
      stopAudition();
      return;
    }
    setError(null);
    setStatus("loading");
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const sampleLine = `Hi! I'm ${character.name}, ${character.role}. Ready for today's scene!`;
      const data = await fetchJsonWithRetry<{ mimeType?: string; base64: string }>("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          text: sampleLine,
          voice: character.voiceName,
          style: character.personality || "Warm animated character",
          model,
        }),
      });
      if (controller.signal.aborted) return;

      const blob = base64ToBlob(data.base64, data.mimeType || "audio/wav");
      const url = URL.createObjectURL(blob);
      urlRef.current = url;
      const el = new Audio(url);
      el.playbackRate = Math.max(0.85, Math.min(1.2, character.speakingRate ?? 1.0));
      audioRef.current = el;
      setStatus("playing");
      el.onended = () => stopAudition();
      el.onerror = () => stopAudition();
      await el.play();
    } catch (err) {
      if (
        (err instanceof DOMException && err.name === "AbortError") ||
        controller.signal.aborted
      ) {
        return;
      }
      setError(err instanceof Error ? err.message : "Could not preview voice.");
      stopAudition();
    }
  };

  return (
    <div className="pt-2 space-y-2">
      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3 py-2.5 transition-colors ${
          status !== "idle"
            ? "bg-[#161F31] border-[#334155]"
            : "bg-[#0B0F17] border-[#1F2937]"
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {status !== "idle" ? (
            <ShimmerWaveBars bars={5} />
          ) : (
            <Volume2 className="w-4 h-4 text-[#F59E0B] shrink-0" />
          )}
          <div className="min-w-0 text-xs">
            {status === "loading" ? (
              <ShimmerText>Synthesizing audition for {character.name}…</ShimmerText>
            ) : status === "playing" ? (
              <ShimmerText>
                Playing {character.voiceName} · {(character.speakingRate ?? 1).toFixed(2)}x
              </ShimmerText>
            ) : (
              <span className="text-[#CBD5E1]">
                Audition {character.name}&apos;s live voice sample ({character.voiceName})
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleAudition()}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            status !== "idle"
              ? "bg-[#0B0F17] border-[#334155] text-[#F8FAFC] hover:bg-[#1F2937]"
              : "bg-[#161F31] border-[#334155] text-[#FBBF24] hover:border-[#F59E0B]"
          }`}
        >
          {status !== "idle" ? (
            <>
              <Square className="w-2.5 h-2.5 fill-current text-[#F59E0B]" />
              Stop
            </>
          ) : (
            <>
              <Volume2 className="w-3.5 h-3.5" />
              Audition Voice
            </>
          )}
        </button>
      </div>
      {error && <div className="text-[11px] text-[#FCA5A5]">{error}</div>}
    </div>
  );
};
