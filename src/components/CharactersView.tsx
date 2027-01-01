import React, { useEffect, useMemo, useState } from "react";
import { Plus, Search, Sparkles, Trash2 } from "lucide-react";
import {
  EDGE_VOICE_OPTIONS,
  VOICE_OPTIONS,
  type Accessory,
  type ActingVerb,
  type BodyShape,
  type Character,
  type CharacterEmotion,
  type CharacterPose,
  type CharacterSpecies,
  type EdgeVoiceId,
  type EyeStyle,
  type HairStyle,
  type OutfitStyle,
  type VoiceName,
} from "../types";
import { evaluateGsapActionBeat } from "../lib/motionTimeline";
import { LayeredCharacterRig } from "../remotion/LayeredCharacterRig";

interface CharactersViewProps {
  characters: Character[];
  onChangeCharacters: (next: Character[]) => void;
  onToast: (message: string, tone?: "info" | "success" | "error") => void;
}

const SPECIES_OPTIONS: CharacterSpecies[] = ["human", "sheep", "dog", "wolf", "fox", "cat", "rabbit", "bear", "bird", "robot"];
const BODY_OPTIONS: BodyShape[] = ["slim", "regular", "broad", "compact"];
const HAIR_OPTIONS: HairStyle[] = ["crown", "turban", "headwrap", "elder_curly", "buns", "short", "spiky", "bob", "ponytail", "curly", "cap", "robot_dome", "fox_ears"];
const OUTFIT_OPTIONS: OutfitStyle[] = ["royal_robe", "robe", "spotted_dress", "guard", "hoodie", "jacket", "apron", "tunic", "suit", "jumpsuit"];
const EYE_OPTIONS: EyeStyle[] = ["round", "sharp", "sleepy", "glasses", "visor"];
const ACCESSORY_OPTIONS: Accessory[] = ["none", "beads", "yellow_glasses", "bell_collar", "spear", "scarf", "glasses", "headphones", "bow", "badge", "antenna"];
const HELD_PROP_OPTIONS = ["", "mug", "book", "clipboard", "coin_jar", "magnifying_glass", "key", "lantern"];

const UNIQUE_NAME_POOL = [
  "Nadia", "Devon", "Sora", "Milo", "Priya", "Owen", "Tessa", "Kofi",
  "Caleb", "Hana", "Jude", "Rina", "Tariq", "Iris", "Nico", "Freya",
  "Arjun", "Zoe", "Bram", "Mina", "Elias", "Kira", "Tomas", "Lina",
];

const UNIQUE_PALETTES = [
  { skin: "#E8B896", hair: "#1E293B", outfit: "#0F766E", accent: "#F59E0B" },
  { skin: "#C68E68", hair: "#27272A", outfit: "#1D4ED8", accent: "#FBBF24" },
  { skin: "#F1C9A5", hair: "#7C2D12", outfit: "#9333EA", accent: "#FDE047" },
  { skin: "#8D5524", hair: "#111827", outfit: "#B45309", accent: "#38BDF8" },
  { skin: "#D9A077", hair: "#3F3F46", outfit: "#BE123C", accent: "#FCD34D" },
  { skin: "#A16B47", hair: "#1C1917", outfit: "#0369A1", accent: "#A7F3D0" },
  { skin: "#EA580C", hair: "#7C2D12", outfit: "#334155", accent: "#FDE68A" },
  { skin: "#94A3B8", hair: "#475569", outfit: "#0F172A", accent: "#38BDF8" },
];

export const CharactersView: React.FC<CharactersViewProps> = ({
  characters,
  onChangeCharacters,
  onToast,
}) => {
  const [selectedId, setSelectedId] = useState(characters[0]?.id ?? "");
  const [query, setQuery] = useState("");
  const [previewPose, setPreviewPose] = useState<CharacterPose>("present");
  const [previewEmotion, setPreviewEmotion] = useState<CharacterEmotion>("happy");
  const [previewAction, setPreviewAction] = useState<ActingVerb | undefined>(undefined);
  const [previewProp, setPreviewProp] = useState("");
  const [previewTime, setPreviewTime] = useState(0);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Smooth continuous GSAP preview clock (~30fps cap)
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    let lastCommit = 0;
    const tick = (now: number) => {
      if (now - lastCommit >= 33) {
        lastCommit = now;
        setPreviewTime((now - t0) / 1000);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return characters;
    return characters.filter(
      (c) => c.name.toLowerCase().includes(q) || c.role.toLowerCase().includes(q)
    );
  }, [characters, query]);

  const selected =
    characters.find((c) => c.id === selectedId) ?? characters[0] ?? null;

  const updateSelected = (patch: Partial<Character>) => {
    if (!selected) return;
    if (patch.name !== undefined) {
      const candidate = patch.name.trim().toLowerCase();
      const collision = characters.some(
        (c) => c.id !== selected.id && c.name.trim().toLowerCase() === candidate
      );
      if (candidate && collision) {
        onToast(`A character named "${patch.name.trim()}" already exists.`, "error");
        return;
      }
    }
    onChangeCharacters(
      characters.map((c) => (c.id === selected.id ? { ...c, ...patch } : c))
    );
  };

  const updateRig = (patch: Partial<Character["rig"]>) => {
    if (!selected) return;
    updateSelected({ rig: { ...selected.rig, ...patch } });
  };

  const handleCreateUnique = () => {
    const usedNames = new Set(characters.map((c) => c.name.trim().toLowerCase()));
    let pickName = UNIQUE_NAME_POOL.find((n) => !usedNames.has(n.toLowerCase()));
    if (!pickName) {
      let n = characters.length + 1;
      while (usedNames.has(`character ${n}`)) n++;
      pickName = `Character ${n}`;
    }

    const idx = characters.length;
    const palette = UNIQUE_PALETTES[idx % UNIQUE_PALETTES.length];
    const species = SPECIES_OPTIONS[idx % SPECIES_OPTIONS.length];
    const outfit = OUTFIT_OPTIONS[idx % OUTFIT_OPTIONS.length];
    const hair = species === "robot" ? "robot_dome" : species === "fox" ? "fox_ears" : HAIR_OPTIONS[idx % 6];
    const accessory = species === "robot" ? "antenna" : ACCESSORY_OPTIONS[idx % ACCESSORY_OPTIONS.length];
    const voice = VOICE_OPTIONS[idx % VOICE_OPTIONS.length];
    const edgeVoice = EDGE_VOICE_OPTIONS[idx % EDGE_VOICE_OPTIONS.length];

    const created: Character = {
      id: `char_${Date.now().toString(36)}_${idx}`,
      name: pickName,
      role: "Explainer cast member",
      gender: idx % 2 === 0 ? "female" : "male",
      ageGroup: "adult",
      personality: "Expressive, clear, moves naturally to support the voiceover.",
      voiceName: voice.id,
      edgeVoiceId: edgeVoice.id,
      speakingRate: 1.0,
      pitchOffset: 0,
      rig: {
        species,
        bodyShape: BODY_OPTIONS[idx % BODY_OPTIONS.length],
        heightScale: 0.94 + (idx % 4) * 0.04,
        skinColor: palette.skin,
        hairStyle: hair,
        hairColor: palette.hair,
        outfitStyle: outfit,
        outfitColor: palette.outfit,
        accentColor: palette.accent,
        eyeStyle: species === "robot" ? "visor" : EYE_OPTIONS[idx % 4],
        accessory,
        defaultView: "three_quarter",
      },
    };
    onChangeCharacters([...characters, created]);
    setSelectedId(created.id);
    onToast(`Created unique character "${created.name}".`, "success");
  };

  const handleDelete = (id: string) => {
    if (characters.length <= 1) {
      onToast("Keep at least one character in your roster.", "error");
      return;
    }
    const next = characters.filter((c) => c.id !== id);
    onChangeCharacters(next);
    setSelectedId(next[0]?.id ?? "");
    setConfirmDeleteId(null);
    onToast("Character removed.", "info");
  };

  const motion = evaluateGsapActionBeat(
    previewPose,
    previewAction,
    previewAction ? (previewTime % 1.4) / 1.4 : 0,
    previewTime,
    previewEmotion,
    1.45,
    { viewAngle: selected?.rig.defaultView ?? "three_quarter" }
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-100">Characters</h1>
          <p className="mt-1 font-mono text-xs text-slate-400 tabular-nums">
            {characters.length} unique {characters.length === 1 ? "rig" : "rigs"} · duplicate names blocked automatically
          </p>
        </div>

        <button
          type="button"
          onClick={handleCreateUnique}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>New Unique Character</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
        {/* Roster List */}
        <aside className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter roster..."
              className="w-full rounded-lg border border-slate-800 bg-slate-950 py-1.5 pl-8 pr-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            {filtered.map((ch) => {
              const active = ch.id === selected?.id;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setSelectedId(ch.id)}
                  className={`flex w-full items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                    active
                      ? "border-amber-500/60 bg-amber-500/10 text-amber-200"
                      : "border-transparent text-slate-300 hover:bg-slate-800/70"
                  }`}
                >
                  <span
                    className="h-3.5 w-3.5 shrink-0 rounded-full border border-slate-700"
                    style={{ backgroundColor: ch.rig.outfitColor }}
                  />
                  <div className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-semibold">{ch.name}</span>
                    <span className="block truncate font-mono text-[10px] text-slate-400">
                      {ch.rig.species} · {ch.voiceName}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Live Rig Preview + Inspector */}
        {selected && (
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
            {/* Live GSAP Rig Stage */}
            <div className="flex flex-col gap-3">
              <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
                <svg viewBox="0 0 520 420" className="h-[360px] w-full">
                  <defs>
                    <radialGradient id="charStageGlow" cx="50%" cy="62%" r="48%">
                      <stop offset="0%" stopColor="#1E293B" stopOpacity="0.95" />
                      <stop offset="100%" stopColor="#0B0F17" stopOpacity="1" />
                    </radialGradient>
                  </defs>
                  <rect width="520" height="420" fill="url(#charStageGlow)" />
                  <line x1="60" y1="364" x2="460" y2="364" stroke="#334155" strokeWidth="1" strokeDasharray="4 4" />
                  <LayeredCharacterRig
                    character={selected}
                    x={260}
                    groundY={362}
                    scale={1.45}
                    facing="right"
                    motion={motion}
                    heldProp={previewProp || undefined}
                  />
                </svg>
              </div>

              {/* Interactive Acting Test Controls */}
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/60 p-3">
                <span className="inline-flex items-center gap-1 pr-1 text-[11px] font-medium text-slate-400">
                  <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                  Test acting:
                </span>
                {(["present", "point", "thinking", "wave", "excited", "walk", "shrug"] as CharacterPose[]).map((pose) => (
                  <button
                    key={pose}
                    type="button"
                    onClick={() => {
                      setPreviewPose(pose);
                      setPreviewAction(pose === "walk" ? "walk" : pose === "excited" ? "celebrate" : pose === "shrug" ? "shrug" : undefined);
                    }}
                    className={`rounded-md border px-2 py-1 text-[11px] capitalize transition-colors ${
                      previewPose === pose
                        ? "border-amber-500/70 bg-amber-500/15 text-amber-300"
                        : "border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-600"
                    }`}
                  >
                    {pose}
                  </button>
                ))}
                <select
                  value={previewEmotion}
                  onChange={(e) => setPreviewEmotion(e.target.value as CharacterEmotion)}
                  aria-label="Preview emotion"
                  className="ml-auto rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-200"
                >
                  {(["happy", "neutral", "focused", "surprised", "angry", "sad"] as CharacterEmotion[]).map((em) => (
                    <option key={em} value={em}>
                      {em}
                    </option>
                  ))}
                </select>
                <select
                  value={previewProp}
                  onChange={(e) => setPreviewProp(e.target.value)}
                  aria-label="Preview held prop"
                  className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-200"
                >
                  {HELD_PROP_OPTIONS.map((prop) => (
                    <option key={prop || "none"} value={prop}>
                      {prop ? `Hold: ${prop.replace("_", " ")}` : "No prop"}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Character & Voice Editor */}
            <div className="space-y-4 rounded-xl border border-slate-800 bg-slate-900/70 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <label className="mb-1 block text-[11px] font-medium text-slate-400">Name</label>
                  <input
                    type="text"
                    value={selected.name}
                    onChange={(e) => updateSelected({ name: e.target.value })}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-sm font-semibold text-slate-100 focus:border-amber-500 focus:outline-none"
                  />
                </div>
                {confirmDeleteId === selected.id ? (
                  <div className="mt-5 flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleDelete(selected.id)}
                      className="rounded-md bg-red-600 px-2 py-1 text-[11px] font-medium text-white"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="rounded-md border border-slate-700 px-2 py-1 text-[11px] text-slate-300"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={characters.length <= 1}
                    onClick={() => setConfirmDeleteId(selected.id)}
                    aria-label="Delete character"
                    className="mt-5 rounded-lg border border-slate-800 p-2 text-slate-400 hover:border-red-500/40 hover:text-red-400 disabled:opacity-30"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-400">Role</label>
                <input
                  type="text"
                  value={selected.role}
                  onChange={(e) => updateSelected({ role: e.target.value })}
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-500 focus:outline-none"
                />
              </div>

              {/* Dual Voice Mapping */}
              <div className="grid grid-cols-1 gap-2.5 border-t border-slate-800 pt-3">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Voices</span>
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">Studio preview (Gemini TTS)</label>
                  <select
                    value={selected.voiceName}
                    onChange={(e) => updateSelected({ voiceName: e.target.value as VoiceName })}
                    className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2 py-1.5 text-xs text-slate-100"
                  >
                    {VOICE_OPTIONS.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label} — {v.description}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">Cloud pipeline (Edge TTS)</label>
                  <select
                    value={selected.edgeVoiceId}
                    onChange={(e) => updateSelected({ edgeVoiceId: e.target.value as EdgeVoiceId })}
                    className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2 py-1.5 text-xs text-slate-100"
                  >
                    {EDGE_VOICE_OPTIONS.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label} ({v.gender})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Appearance */}
              <div className="grid grid-cols-2 gap-2.5 border-t border-slate-800 pt-3">
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">Species</label>
                  <select
                    value={selected.rig.species}
                    onChange={(e) => updateRig({ species: e.target.value as CharacterSpecies })}
                    className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2 py-1.5 text-xs text-slate-200"
                  >
                    {SPECIES_OPTIONS.map((sp) => (
                      <option key={sp} value={sp}>
                        {sp}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">Build</label>
                  <select
                    value={selected.rig.bodyShape}
                    onChange={(e) => updateRig({ bodyShape: e.target.value as BodyShape })}
                    className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2 py-1.5 text-xs text-slate-200"
                  >
                    {BODY_OPTIONS.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">Hair</label>
                  <select
                    value={selected.rig.hairStyle}
                    onChange={(e) => updateRig({ hairStyle: e.target.value as HairStyle })}
                    className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2 py-1.5 text-xs text-slate-200"
                  >
                    {HAIR_OPTIONS.map((h) => (
                      <option key={h} value={h}>
                        {h.replace("_", " ")}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">Outfit</label>
                  <select
                    value={selected.rig.outfitStyle}
                    onChange={(e) => updateRig({ outfitStyle: e.target.value as OutfitStyle })}
                    className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2 py-1.5 text-xs text-slate-200"
                  >
                    {OUTFIT_OPTIONS.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">Eyes</label>
                  <select
                    value={selected.rig.eyeStyle}
                    onChange={(e) => updateRig({ eyeStyle: e.target.value as EyeStyle })}
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2 py-1.5 text-xs text-slate-200"
                  >
                    {EYE_OPTIONS.map((ey) => (
                      <option key={ey} value={ey}>
                        {ey}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">Accessory</label>
                  <select
                    value={selected.rig.accessory}
                    onChange={(e) => updateRig({ accessory: e.target.value as Accessory })}
                    className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2 py-1.5 text-xs text-slate-200"
                  >
                    {ACCESSORY_OPTIONS.map((ac) => (
                      <option key={ac} value={ac}>
                        {ac}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Colors */}
              <div className="grid grid-cols-4 gap-2 border-t border-slate-800 pt-3">
                {(
                  [
                    ["skinColor", "Skin"],
                    ["hairColor", "Hair"],
                    ["outfitColor", "Outfit"],
                    ["accentColor", "Accent"],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="block text-center">
                    <span className="mb-1 block text-[10px] text-slate-400">{label}</span>
                    <input
                      type="color"
                      value={selected.rig[key]}
                      onChange={(e) => updateRig({ [key]: e.target.value })}
                      className="h-7 w-full cursor-pointer rounded border border-slate-700 bg-slate-950"
                    />
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
