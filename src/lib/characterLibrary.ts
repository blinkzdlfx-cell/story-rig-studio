import type {
  BackgroundPreset,
  Character,
  ExplainerVisualType,
  OutfitStyle,
  RigConfig,
} from "../types";

export const APPROVED_BACKGROUND_PRESETS: { id: BackgroundPreset; label: string; category: string }[] = [
  { id: "cozy_room", label: "Home Living Room", category: "Interior" },
  { id: "office_desk", label: "Office Workspace", category: "Interior" },
  { id: "market_street", label: "Market Street", category: "Exterior" },
  { id: "bank_vault", label: "Bank & Counter", category: "Interior" },
  { id: "city_street", label: "City Street", category: "Exterior" },
  { id: "classroom_board", label: "Classroom", category: "Interior" },
  { id: "bakery_interior", label: "Bakery Shop", category: "Interior" },
  { id: "rainy_alley", label: "Rainy Alley", category: "Exterior" },
  { id: "rooftop_skyline", label: "Rooftop Skyline", category: "Exterior" },
  { id: "forest_clearing", label: "Forest Clearing", category: "Nature" },
  { id: "meadow_hills", label: "Meadow Hills", category: "Nature" },
  { id: "library_hall", label: "Library Hall", category: "Interior" },
];

export const APPROVED_PROP_IDS = [
  "cage",
  "cheese",
  "food_pile",
  "water_bowl",
  "wooden_table",
  "crate",
  "books",
  "lantern",
  "flowers",
  "treasure_chest",
  "ball",
  "coin_jar",
  "wallet",
  "price_tag",
  "mug",
  "phone",
  "checklist_board",
] as const;

export const APPROVED_EXPLAINER_TYPES: { id: ExplainerVisualType; label: string }[] = [
  { id: "coin_jar", label: "Coin Jar" },
  { id: "wallet", label: "Wallet" },
  { id: "price_tag", label: "Price Tag" },
  { id: "bar_chart", label: "Bar Chart" },
  { id: "line_chart", label: "Line Chart" },
  { id: "balance_scale", label: "Balance Scale" },
  { id: "brain", label: "Brain / Habit Idea" },
  { id: "thought_bubble", label: "Thought Bubble" },
  { id: "before_after_split", label: "Before & After" },
  { id: "large_number", label: "Big Stat Number" },
  { id: "checklist", label: "Animated Checklist" },
];

export interface OutfitSwapPreset {
  id: string;
  label: string;
  outfitStyle: OutfitStyle;
  outfitColor: string;
  accentColor: string;
}

export const APPROVED_OUTFIT_PRESETS: OutfitSwapPreset[] = [
  { id: "everyday", label: "Casual Hoodie", outfitStyle: "hoodie", outfitColor: "#2563EB", accentColor: "#F59E0B" },
  { id: "work_suit", label: "Office Suit", outfitStyle: "suit", outfitColor: "#1E293B", accentColor: "#38BDF8" },
  { id: "creator_jacket", label: "Street Jacket", outfitStyle: "jacket", outfitColor: "#0F766E", accentColor: "#FBBF24" },
  { id: "baker_apron", label: "Workshop Apron", outfitStyle: "apron", outfitColor: "#334155", accentColor: "#FEF3C7" },
  { id: "field_jumpsuit", label: "Utility Jumpsuit", outfitStyle: "jumpsuit", outfitColor: "#475569", accentColor: "#38BDF8" },
];

/**
 * 5 cohesive recurring starter characters built in one unified cartoon style
 * with distinct silhouettes, palettes, personalities, and permanent Kokoro/Gemini voice IDs.
 */
export const STARTER_CAST_CHARACTERS: Character[] = (() => {
  const base = [
    {
      id: "char_maya",
      name: "Maya",
      role: "Curious everyday strategist",
      personality: "Warm, relatable, asks the questions viewers are secretly thinking.",
      voiceName: "Kore" as const,
      kokoroVoiceId: "af_heart",
      speakingRate: 1.0,
      edgeVoiceId: "en-US-AriaNeural",
      pitchOffset: 2,
      rig: {
        species: "human" as const,
        bodyShape: "regular" as const,
        heightScale: 1.0,
        skinColor: "#E8B48A",
        hairStyle: "ponytail" as const,
        hairColor: "#1E293B",
        outfitStyle: "hoodie" as const,
        outfitColor: "#2563EB",
        accentColor: "#FBBF24",
        eyeStyle: "round" as const,
        accessory: "none" as const,
        defaultView: "three_quarter" as const,
      },
    },
    {
      id: "char_leo",
      name: "Leo",
      role: "Impulsive big-idea friend",
      personality: "Fast-talking optimist who falls for shiny deals before doing the math.",
      voiceName: "Puck" as const,
      kokoroVoiceId: "am_adam",
      speakingRate: 1.05,
      edgeVoiceId: "en-US-GuyNeural",
      pitchOffset: 3,
      rig: {
        species: "human" as const,
        bodyShape: "slim" as const,
        heightScale: 1.02,
        skinColor: "#F2C6A0",
        hairStyle: "spiky" as const,
        hairColor: "#78350F",
        outfitStyle: "jacket" as const,
        outfitColor: "#EA580C",
        accentColor: "#FEF08A",
        eyeStyle: "sharp" as const,
        accessory: "scarf" as const,
        defaultView: "three_quarter" as const,
      },
    },
    {
      id: "char_nora",
      name: "Nora",
      role: "Calm grounded mentor",
      personality: "Observant, sharp, breaks tricky habits down into clear steps.",
      voiceName: "Zephyr" as const,
      kokoroVoiceId: "bf_emma",
      speakingRate: 0.96,
      edgeVoiceId: "en-GB-SoniaNeural",
      pitchOffset: 0,
      rig: {
        species: "human" as const,
        bodyShape: "regular" as const,
        heightScale: 0.98,
        skinColor: "#8D5524",
        hairStyle: "bob" as const,
        hairColor: "#0F172A",
        outfitStyle: "suit" as const,
        outfitColor: "#0F766E",
        accentColor: "#FDE68A",
        eyeStyle: "glasses" as const,
        accessory: "glasses" as const,
        defaultView: "three_quarter" as const,
      },
    },
    {
      id: "char_sam",
      name: "Sam",
      role: "Practical builder",
      personality: "Patient problem-solver who checks numbers and stays calm under pressure.",
      voiceName: "Charon" as const,
      kokoroVoiceId: "am_michael",
      speakingRate: 0.95,
      edgeVoiceId: "en-US-DavisNeural",
      pitchOffset: -5,
      rig: {
        species: "human" as const,
        bodyShape: "broad" as const,
        heightScale: 1.06,
        skinColor: "#C68642",
        hairStyle: "cap" as const,
        hairColor: "#334155",
        outfitStyle: "apron" as const,
        outfitColor: "#334155",
        accentColor: "#38BDF8",
        eyeStyle: "round" as const,
        accessory: "badge" as const,
        defaultView: "three_quarter" as const,
      },
    },
    {
      id: "char_pip",
      name: "Pip",
      role: "Clever fox sidekick",
      personality: "Expressive, playful, reacts physically to surprises and hidden traps.",
      voiceName: "Fenrir" as const,
      kokoroVoiceId: "af_bella",
      speakingRate: 1.08,
      edgeVoiceId: "en-US-JennyNeural",
      pitchOffset: 6,
      rig: {
        species: "fox" as const,
        bodyShape: "compact" as const,
        heightScale: 0.9,
        skinColor: "#EA580C",
        hairStyle: "fox_ears" as const,
        hairColor: "#C2410C",
        outfitStyle: "tunic" as const,
        outfitColor: "#0D9488",
        accentColor: "#FEF3C7",
        eyeStyle: "round" as const,
        accessory: "scarf" as const,
        defaultView: "three_quarter" as const,
      },
    },
  ];

  const firstNames = [
    "Aria", "Kai", "Luna", "Jax", "Zara", "Milo", "Chloe", "Orion", "Nova", "Felix",
    "Ruby", "Atlas", "Kona", "Finn", "Sienna", "Dante", "Iris", "Zane", "Cleo", "Rex",
    "Stella", "Jasper", "Hazel", "Caleb", "Vera", "Otis", "Daisy", "Miles", "Tessa", "Hugo",
    "Freya", "Axel", "Gemma", "Lukas", "Wren", "Jonah", "Sage", "Oscar", "Perla", "Ezra",
    "Ivy", "Jules", "Flora", "Rory", "Amber", "Blaze", "Echo", "Kian", "Lyra", "Orson"
  ];
  const middleEpithets = [
    "Bright", "Swift", "Brave", "Clever", "Calm", "Bold", "Witty", "Keen", "Fierce", "Noble",
    "Gentle", "Sharp", "Grand", "Vivid", "Cosmic", "Solar", "Lunar", "Astral", "Sleek", "Daring"
  ];
  const lastRoles = [
    "Storyteller", "Inventor", "Botanist", "Navigator", "Alchemist", "Chronicle Guide", "Astronomer",
    "Sculptor", "Bard", "Architect", "Cartographer", "Naturalist", "Librarian", "Magician",
    "Tinker", "Dreamer", "Explorer", "Chef", "Guardian", "Scribe", "Mechanic", "Seer",
    "Courier", "Stargazer", "Ranger", "Artisan", "Philosopher", "Curator", "Nomad", "Pioneer"
  ];
  const speciesList: Array<"human" | "rat" | "mouse" | "cat" | "dog" | "bird" | "rabbit" | "fox" | "bear" | "robot"> = [
    "human", "rat", "mouse", "cat", "dog", "bird", "rabbit", "fox", "bear", "robot"
  ];
  const hairStyles = ["short", "spiky", "bob", "ponytail", "curly", "cap", "robot_dome", "fox_ears"] as const;
  const outfitStyles = ["hoodie", "jacket", "apron", "tunic", "suit", "jumpsuit"] as const;
  const eyeStyles = ["round", "sharp", "sleepy", "glasses", "visor"] as const;
  const accessories = ["none", "scarf", "glasses", "headphones", "bow", "badge", "antenna"] as const;
  const voices = ["Kore", "Puck", "Zephyr", "Charon", "Fenrir"] as const;
  const colors = ["#2563EB", "#EA580C", "#0D9488", "#7C3AED", "#DB2777", "#16A34A", "#CA8A04", "#2563EB", "#4F46E5", "#0284C7"];
  const skinColors = ["#E8B48A", "#F2C6A0", "#C68642", "#8D5524", "#F5D0B5", "#EA580C", "#38BDF8", "#A8A29E"];

  const generated: Character[] = [];
  for (let i = 6; i <= 500; i++) {
    const fName = firstNames[(i * 7) % firstNames.length];
    const epithet = middleEpithets[(i * 11) % middleEpithets.length];
    const name = `${fName} ${epithet} #${i}`;
    const role = lastRoles[(i * 13) % lastRoles.length];
    const species = speciesList[i % speciesList.length];
    const hair = hairStyles[i % hairStyles.length];
    const outfit = outfitStyles[i % outfitStyles.length];
    const eye = eyeStyles[i % eyeStyles.length];
    const acc = accessories[i % accessories.length];
    const voice = voices[i % voices.length];
    const color = colors[i % colors.length];
    const skin = skinColors[i % skinColors.length];

    generated.push({
      id: `char_gen_${i}`,
      name,
      role,
      personality: `Creative and expressive ${species} character ready for dynamic animated series and adventures.`,
      voiceName: voice,
      kokoroVoiceId: voice === "Kore" ? "af_heart" : voice === "Puck" ? "am_adam" : voice === "Zephyr" ? "bf_emma" : voice === "Charon" ? "am_michael" : "af_bella",
      speakingRate: 0.95 + ((i % 5) * 0.03),
      edgeVoiceId: "en-US-AriaNeural",
      pitchOffset: (i % 12) - 6,
      rig: {
        species,
        bodyShape: i % 4 === 0 ? "broad" : i % 3 === 0 ? "slim" : i % 5 === 0 ? "compact" : "regular",
        heightScale: 0.92 + ((i % 7) * 0.03),
        skinColor: skin,
        hairStyle: hair,
        hairColor: colors[(i + 3) % colors.length],
        outfitStyle: outfit,
        outfitColor: color,
        accentColor: colors[(i + 5) % colors.length],
        eyeStyle: eye,
        accessory: acc,
        defaultView: "three_quarter",
      },
    });
  }

  return [...base, ...generated];
})();

export function cloneCharacterWithRig(ch: Character): Character {
  return {
    ...ch,
    rig: {
      ...ch.rig,
      pivots: ch.rig.pivots ? { ...ch.rig.pivots } : undefined,
      partAssets: ch.rig.partAssets ? { ...ch.rig.partAssets } : undefined,
    },
  };
}

export function applyOutfitPreset(rig: RigConfig, preset: OutfitSwapPreset): RigConfig {
  return {
    ...rig,
    outfitStyle: preset.outfitStyle,
    outfitColor: preset.outfitColor,
    accentColor: preset.accentColor,
  };
}
