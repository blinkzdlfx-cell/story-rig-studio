import type {
  BeatAction,
  Character,
  CharacterSpecies,
  CustomPropMotionType,
  CustomPropShape,
  CustomPropSpec,
  ExplainerVisual,
} from "../types";

export function shadeHex(hex: string, percent: number): string {
  const clean = (hex || "#64748B").replace("#", "");
  if (clean.length !== 6) return hex || "#64748B";
  const num = parseInt(clean, 16);
  const r = Math.min(255, Math.max(0, ((num >> 16) & 255) + Math.round(2.55 * percent)));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 255) + Math.round(2.55 * percent)));
  const b = Math.min(255, Math.max(0, (num & 255) + Math.round(2.55 * percent)));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

export function inferCharacterSpecies(character: Character): CharacterSpecies {
  const explicit = character.rig.species;
  if (explicit && explicit !== "human") return explicit;
  if (character.rig.hairStyle === "robot_dome") return "robot";

  const haystack = `${character.name} ${character.role}`.toLowerCase();
  if (/\b(rat|rodent|vermin|sewer rat)\b/.test(haystack)) return "rat";
  if (/\b(mouse|mice)\b/.test(haystack)) return "mouse";
  if (/\b(cat|kitten|kitty|feline|tabby)\b/.test(haystack)) return "cat";
  if (/\b(dog|puppy|pup|hound|canine)\b/.test(haystack)) return "dog";
  if (/\b(bird|crow|raven|owl|parrot|sparrow|pigeon|eagle|robin|chick|duck|hawk)\b/.test(haystack))
    return "bird";
  if (/\b(rabbit|bunny|hare)\b/.test(haystack)) return "rabbit";
  if (/\b(fox|vixen|kitsune)\b/.test(haystack)) return "fox";
  if (/\b(bear|cub|panda|grizzly)\b/.test(haystack)) return "bear";
  if (/\b(robot|bot|android|mech|droid)\b/.test(haystack)) return "robot";

  return explicit ?? "human";
}

export function hasCageProp(props: string[]): boolean {
  return (props || []).some((p) => /\b(cage|birdcage|prison|bars|jail|pen|trap)\b/i.test(p));
}

export function hasFoodProp(props: string[]): boolean {
  return (props || []).some((p) =>
    /\b(food|cheese|bread|apple|fruit|cake|feast|pile|grain|seed|crumb|snack|meat|pie|pastry|donut|cookie|pizza|carrot|fish|bone)\b/i.test(
      p
    )
  );
}

export function matchesCustomPropId(prop: CustomPropSpec, targetId?: string): boolean {
  if (!targetId) return false;
  const q = targetId.trim().toLowerCase();
  return prop.id.toLowerCase() === q || prop.label.toLowerCase().includes(q);
}

export interface CustomPropWorldAnchor {
  id: string;
  label: string;
  x: number;
  y: number;
  scale: number;
}

export function getCustomPropStageCoords(
  prop: CustomPropSpec,
  width: number,
  groundY: number,
  baseScale: number
): CustomPropWorldAnchor {
  const defaultX =
    prop.placement === "ground_left"
      ? 0.16
      : prop.placement === "ground_right"
      ? 0.84
      : prop.placement === "table_top"
      ? 0.52
      : 0.5;
  const xNorm =
    typeof prop.xNormalized === "number" && Number.isFinite(prop.xNormalized)
      ? Math.max(0.08, Math.min(0.92, prop.xNormalized))
      : defaultX;

  const y =
    prop.placement === "table_top"
      ? groundY - 62 * baseScale
      : groundY - 2 * baseScale;

  const scale =
    baseScale *
    (typeof prop.scale === "number" && Number.isFinite(prop.scale)
      ? Math.max(0.5, Math.min(1.8, prop.scale))
      : 1.0);

  return {
    id: prop.id,
    label: prop.label,
    x: width * xNorm,
    y,
    scale,
  };
}

export function resolveCustomPropMotionPhase(
  motionType: CustomPropMotionType | undefined,
  partRole: CustomPropShape["partRole"],
  timeSec: number,
  isTargetedBeat: boolean,
  beatAction?: BeatAction,
  beatProgress = 0
): number {
  const effectiveMotion: CustomPropMotionType =
    motionType && motionType !== "none"
      ? motionType
      : partRole === "movable_lid"
      ? "lid_open"
      : partRole === "movable_wheel"
      ? "spin"
      : partRole === "movable_arm"
      ? "swing"
      : partRole === "fill_level"
      ? "fill_rise"
      : partRole === "glow"
      ? "pulse"
      : "none";

  if (effectiveMotion === "none") return 0;

  if (isTargetedBeat && (beatAction === "open_close" || beatAction === "interact")) {
    return Math.sin(Math.min(1, beatProgress) * Math.PI);
  }
  if (effectiveMotion === "lid_open") {
    return isTargetedBeat
      ? Math.min(1, Math.sin(Math.min(1, beatProgress) * Math.PI) * 1.1)
      : 0.14 + 0.1 * Math.sin(timeSec * 2.1);
  }
  if (effectiveMotion === "spin") {
    return timeSec * (isTargetedBeat ? 3.2 : 1.4);
  }
  if (effectiveMotion === "swing") {
    return Math.sin(timeSec * (isTargetedBeat ? 7.2 : 2.8));
  }
  if (effectiveMotion === "fill_rise") {
    return isTargetedBeat
      ? 0.35 + 0.65 * Math.min(1, beatProgress * 1.2)
      : 0.55 + 0.25 * Math.sin(timeSec * 1.8);
  }
  return 0.5 + 0.5 * Math.sin(timeSec * 3.6);
}

export function getScenePropWorldCoords(
  props: string[],
  customProps: CustomPropSpec[] | undefined,
  width: number,
  groundY: number,
  baseScale: number,
  targetPropId?: string
): { x: number; y: number } | null {
  if (targetPropId && customProps && customProps.length > 0) {
    const customMatch = customProps.find((p) => matchesCustomPropId(p, targetPropId));
    if (customMatch && customMatch.placement !== "hand_held") {
      const coords = getCustomPropStageCoords(customMatch, width, groundY, baseScale);
      return { x: coords.x, y: coords.y - 26 * coords.scale };
    }
  }

  if (customProps && customProps.length > 0 && !targetPropId) {
    const firstStage = customProps.find((p) => p.placement !== "hand_held");
    if (firstStage) {
      const coords = getCustomPropStageCoords(firstStage, width, groundY, baseScale);
      return { x: coords.x, y: coords.y - 26 * coords.scale };
    }
  }

  const spots = [
    width * 0.14,
    width * 0.86,
    width * 0.24,
    width * 0.78,
    width * 0.08,
    width * 0.92,
  ];
  let spotIdx = 0;
  const query = targetPropId?.toLowerCase().trim() || "";

  for (const raw of props || []) {
    const p = raw.toLowerCase();
    if (/\b(cage|birdcage|prison|bars|jail|pen|trap)\b/.test(p)) continue;
    const px = spots[spotIdx % spots.length];
    const py = /\b(table|desk|counter|stand|lamp|lantern|treasure|chest)\b/.test(p)
      ? groundY - 46 * baseScale
      : groundY - 22 * baseScale;
    if (!query || p.includes(query) || query.includes(p)) {
      return { x: px, y: py };
    }
    spotIdx++;
  }
  return null;
}

export function getExplainerAnchorCoords(
  vis: ExplainerVisual,
  width: number,
  height: number
): { x: number; y: number } {
  const isPortrait = height > width;
  const placement = vis.placement || "top_right";
  const anchorX =
    placement === "top_left"
      ? width * 0.22
      : placement === "center_stage" || placement === "overlay_card"
      ? width * 0.5
      : width * 0.77;
  const anchorY =
    placement === "center_stage" || placement === "overlay_card"
      ? height * (isPortrait ? 0.36 : 0.42)
      : height * (isPortrait ? 0.22 : 0.28);
  return { x: anchorX, y: anchorY };
}
