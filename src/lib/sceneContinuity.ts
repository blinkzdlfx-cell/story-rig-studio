import type { CustomPropSpec, Scene } from "../types";
import { generateTextVisemes } from "./lipsync";

function cloneCustomProps(props?: CustomPropSpec[]): CustomPropSpec[] | undefined {
  if (!props || props.length === 0) return undefined;
  return props.map((p) => ({
    ...p,
    shapes: p.shapes.map((s) => ({ ...s })),
  }));
}

/**
 * Resolves `reuseSceneFromOrder` references across a scene list so a follow-up scene
 * automatically keeps the exact room/backdrop, palette, custom props, and character positions
 * from its referenced earlier scene without regenerating the environment from scratch.
 */
export function resolveSceneContinuity<
  T extends Pick<
    Scene,
    | "order"
    | "reuseSceneFromOrder"
    | "background"
    | "customProps"
    | "activeCharacters"
  >
>(scenes: T[]): T[] {
  const resolved: T[] = [];

  for (let i = 0; i < scenes.length; i++) {
    const cur = scenes[i];
    const refIdx = cur.reuseSceneFromOrder;
    const src =
      typeof refIdx === "number" &&
      Number.isInteger(refIdx) &&
      refIdx >= 0 &&
      refIdx < i
        ? resolved[refIdx]
        : undefined;

    if (!src) {
      resolved.push(cur);
      continue;
    }

    const mergedProps = Array.from(
      new Set([...(src.background.props || []), ...(cur.background.props || [])])
    ).slice(0, 8);

    const customById = new Map<string, CustomPropSpec>();
    for (const cp of src.customProps || []) {
      customById.set(cp.id, { ...cp, shapes: cp.shapes.map((s) => ({ ...s })) });
    }
    for (const cp of cur.customProps || []) {
      customById.set(cp.id, { ...cp, shapes: cp.shapes.map((s) => ({ ...s })) });
    }
    const mergedCustomProps = Array.from(customById.values());

    // Keep character stage positions consistent for cast members carried over from src
    const srcPosMap = new Map(src.activeCharacters.map((a) => [a.characterId, a]));
    const nextActive =
      cur.activeCharacters.length > 0
        ? cur.activeCharacters.map((a) => {
            const prevA = srcPosMap.get(a.characterId);
            if (!prevA) return a;
            return {
              ...a,
              xNormalized: a.xNormalized ?? prevA.xNormalized,
              depthLayer: a.depthLayer ?? prevA.depthLayer,
            };
          })
        : src.activeCharacters.map((a) => ({ ...a }));

    resolved.push({
      ...cur,
      background: {
        preset: src.background.preset,
        timeOfDay: cur.background.timeOfDay || src.background.timeOfDay,
        skyColor: src.background.skyColor,
        groundColor: src.background.groundColor,
        props: mergedProps,
      },
      customProps: mergedCustomProps.length > 0 ? mergedCustomProps : undefined,
      activeCharacters: nextActive,
    });
  }

  return resolved;
}

/**
 * Clones an existing scene's exact set, lighting, props, customProps, and characters
 * right into a brand-new follow-up scene linked via `reuseSceneFromOrder`.
 */
export function cloneSceneForReuse(
  sourceScene: Scene,
  nextOrder: number,
  options?: {
    newId?: string;
    title?: string;
    narrationText?: string;
    durationSec?: number;
  }
): Scene {
  const narration = options?.narrationText ?? sourceScene.narrationText;
  const dur = options?.durationSec ?? Math.max(4, Math.min(12, sourceScene.durationSec));
  return {
    id: options?.newId || `${sourceScene.id}_cont_${Date.now().toString(36)}`,
    order: nextOrder,
    title: options?.title || `${sourceScene.title} (Part 2)`,
    durationSec: dur,
    narrationText: narration,
    speakerCharacterId: sourceScene.speakerCharacterId,
    voiceStyle: sourceScene.voiceStyle,
    sfxCue: sourceScene.sfxCue,
    transition: "fade",
    reuseSceneFromOrder: sourceScene.order,
    activeCharacters: sourceScene.activeCharacters.map((a) => ({ ...a })),
    beats: undefined,
    explainerVisuals: undefined,
    customProps: cloneCustomProps(sourceScene.customProps),
    background: {
      ...sourceScene.background,
      props: [...sourceScene.background.props],
    },
    camera: { ...sourceScene.camera },
    audio: {
      mimeType: "audio/wav",
      durationSec: dur,
      blobKey: undefined,
      byteSize: 0,
      source: "preview",
      visemeTimeline: generateTextVisemes(narration, dur),
    },
    contentHash: "",
    renderStatus: "draft",
  };
}
