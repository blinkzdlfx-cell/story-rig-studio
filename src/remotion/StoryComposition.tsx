import React from "react";
import { AbsoluteFill, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type {
  BeatAction,
  CharacterEmotion,
  CharacterPose,
  Project,
  ViewAngle,
} from "../types";
import { easeInOutCubic, easeOutBack, lerp, worldToShoulderLocalTarget } from "../lib/ikKinematics";
import { getActiveViseme } from "../lib/lipsync";
import { getHandoverPoint } from "../lib/choreography";
import {
  getExplainerAnchorCoords,
  getScenePropWorldCoords,
  hasCageProp,
  hasFoodProp,
} from "../lib/propCoordinates";
import {
  buildProjectTimeline,
  findTimelineSceneAtTime,
  resolveBeatAtLocalTime,
  type ProjectTimeline,
} from "../lib/timeline";
import { SvgCharacterRig } from "./svgCharacters";
import {
  SvgBackground,
  SvgCageBack,
  SvgCageFront,
  SvgCaptions,
  SvgCheeseWedge,
  SvgCustomStageProps,
  SvgExplainerVisual,
  SvgFoodPile,
  SvgHeldProp,
  SvgReactionBadge,
  SvgSceneProps,
  SvgSceneTransition,
  type CageBounds,
} from "./svgPropsAndSets";

export interface StoryStageSvgProps {
  project: Project;
  timeline?: ProjectTimeline;
  globalTimeSec: number;
  width: number;
  height: number;
  showCaptions?: boolean;
  beatSpring?: number;
  cameraZoomBoost?: number;
}

export const StoryStageSvg: React.FC<StoryStageSvgProps> = ({
  project,
  timeline: timelineProp,
  globalTimeSec,
  width,
  height,
  showCaptions = true,
  beatSpring,
  cameraZoomBoost = 0,
}) => {
  const timeline = timelineProp ?? buildProjectTimeline(project);
  const hit = findTimelineSceneAtTime(project, timeline, globalTimeSec);

  if (!hit) {
    return (
      <svg viewBox={`0 0 ${width} ${height}`} width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <rect x={0} y={0} width={width} height={height} fill="#0B0F17" />
        <text
          x={width / 2}
          y={height / 2}
          textAnchor="middle"
          fill="#94A3B8"
          fontFamily="DM Sans, sans-serif"
          fontSize={22}
        >
          No scenes yet
        </text>
      </svg>
    );
  }

  const { entry, scene, localTimeSec } = hit;
  const sceneIndex = entry.sceneIndex;
  const prevScene = sceneIndex > 0 ? project.scenes[sceneIndex - 1] : undefined;
  const dur = Math.max(0.5, entry.durationSec);
  const tNorm = Math.max(0, Math.min(1, localTimeSec / dur));
  const isPortrait = height > width;

  // Resolve word-locked story beat at current time
  const activeBeatInfo = resolveBeatAtLocalTime(scene, localTimeSec, dur);
  const activeBeat = activeBeatInfo?.beat;
  const effectiveBeatProg =
    typeof beatSpring === "number" && activeBeatInfo
      ? Math.max(0, Math.min(1.1, beatSpring))
      : activeBeatInfo?.beatProgress ?? 0;

  // Camera framing & pan
  let zoomStart = scene.camera.zoomStart || 1;
  let zoomEnd = scene.camera.zoomEnd || 1.04;
  if (activeBeat?.shotType === "closeup") {
    zoomStart = Math.max(zoomStart, 1.18);
    zoomEnd = Math.max(zoomEnd, 1.24);
  } else if (activeBeat?.shotType === "wide") {
    zoomStart = 0.96;
    zoomEnd = 1.0;
  }

  const camZoom =
    (zoomStart + (zoomEnd - zoomStart) * tNorm + cameraZoomBoost) *
    (scene.camera.shotType === "closeup" ? 1.12 : 1);
  const panShiftX =
    scene.camera.panDirection === "left"
      ? (0.5 - tNorm) * width * 0.08
      : scene.camera.panDirection === "right"
      ? (tNorm - 0.5) * width * 0.08
      : 0;

  const baseHorizonY = height * 0.72;
  const groundY = height * 0.855;
  const charBaseScale = (isPortrait ? width / 560 : height / 520) * 0.92;

  const activeViseme = getActiveViseme(scene.audio.visemeTimeline, localTimeSec);

  // Depth sort characters (deduplicated by characterId so keys and rigs stay unique)
  const depthRank = (d?: string) => (d === "back" ? 0 : d === "front" ? 2 : 1);
  const seenPlacementIds = new Set<string>();
  const ordered = scene.activeCharacters
    .filter((p) => {
      if (!p?.characterId || seenPlacementIds.has(p.characterId)) return false;
      seenPlacementIds.add(p.characterId);
      return true;
    })
    .sort((a, b) => depthRank(a.depthLayer) - depthRank(b.depthLayer));
  const pairCount = ordered.length;

  const slotXFor = (slot: "left" | "center" | "right", xNormalized?: number, idx = 0): number => {
    if (typeof xNormalized === "number" && Number.isFinite(xNormalized)) {
      return width * Math.max(0.08, Math.min(0.92, xNormalized));
    }
    if (slot === "left") return width * (isPortrait ? 0.28 : 0.27);
    if (slot === "right") return width * (isPortrait ? 0.72 : 0.73);
    if (pairCount >= 3) {
      const spread = isPortrait ? 0.18 + (idx / Math.max(1, pairCount - 1)) * 0.64 : 0.2 + (idx / Math.max(1, pairCount - 1)) * 0.6;
      return width * spread;
    }
    return width * 0.5;
  };

  // Optional cage layout
  const wantsCage = hasCageProp(scene.background.props);
  const wantsFood = hasFoodProp(scene.background.props);
  let cageBounds: CageBounds | null = null;
  let cagedCharId: string | null = null;

  if (wantsCage && ordered.length > 0) {
    const firstPlacement = ordered[0];
    cagedCharId = firstPlacement.characterId;
    const cx = slotXFor(firstPlacement.slot, firstPlacement.xNormalized, 0);
    cageBounds = {
      x: cx,
      groundY,
      w: Math.min(width * 0.42, 230 * charBaseScale),
      h: 220 * charBaseScale,
    };
  }

  interface ResolvedActor {
    x: number;
    facing: "left" | "right";
    pose: CharacterPose;
    emotion: CharacterEmotion;
    viewAngle: ViewAngle;
    sitOffsetY: number;
    beatAction?: BeatAction;
    heldProp?: string;
    scale: number;
  }

  const resolvedMap = new Map<string, ResolvedActor>();
  ordered.forEach((placement, idx) => {
    const ch = project.characters.find((c) => c.id === placement.characterId);
    if (!ch) return;
    const baseTargetX = slotXFor(placement.slot, placement.xNormalized, idx);
    const prevPlacement = prevScene?.activeCharacters.find((p) => p.characterId === ch.id);
    const prevX = prevPlacement ? slotXFor(prevPlacement.slot, prevPlacement.xNormalized, idx) : baseTargetX;

    let drawX = baseTargetX;
    let activeFacing = placement.facing;
    let activePose = placement.pose;
    let activeEmotion = placement.emotion;
    let activeView: ViewAngle = placement.viewAngle ?? ch.rig.defaultView ?? "three_quarter";
    let sitOffsetY = 0;
    let beatAction: BeatAction | undefined;
    let heldProp = placement.heldProp;

    const isCaged = ch.id === cagedCharId && Boolean(cageBounds);
    const isBeatActor = Boolean(activeBeat && activeBeat.actorId === ch.id);
    const isInteractionReceiver = Boolean(activeBeat?.action === "hand_over" && activeBeat.targetCharacterId === ch.id);

    if (isBeatActor && activeBeat && activeBeatInfo) {
      const bProg = Math.max(0, Math.min(1, effectiveBeatProg));
      const eased =
        activeBeat.action === "excitement" || activeBeat.action === "surprise"
          ? easeOutBack(bProg)
          : easeInOutCubic(bProg);
      const startX = activeBeat.startPosition
        ? slotXFor(activeBeat.startPosition.slot ?? placement.slot, activeBeat.startPosition.xNormalized, idx)
        : prevX;
      const endX = activeBeat.endPosition
        ? slotXFor(activeBeat.endPosition.slot ?? placement.slot, activeBeat.endPosition.xNormalized, idx)
        : baseTargetX;

      drawX = isCaged ? baseTargetX : lerp(startX, endX, eased);
      const startFacing = activeBeat.startPosition?.facing ?? placement.facing;
      const endFacing = activeBeat.endPosition?.facing ?? startFacing;
      const startView = activeBeat.startPosition?.viewAngle ?? placement.viewAngle ?? ch.rig.defaultView ?? "three_quarter";
      const endView = activeBeat.endPosition?.viewAngle ?? startView;
      // A turn changes direction at the action's midpoint instead of snapping at beat start.
      activeFacing = activeBeat.action === "turn" && startFacing !== endFacing
        ? (bProg < 0.52 ? startFacing : endFacing)
        : endFacing;
      activeView = bProg < 0.52 ? startView : endView;
      if (activeBeat.emotion) activeEmotion = activeBeat.emotion;
      beatAction = activeBeat.action;
      if (activeBeat.action === "hand_over") {
        heldProp = bProg < 0.22 ? (activeBeat.heldProp || activeBeat.targetPropId || heldProp) : undefined;
      } else if (activeBeat.heldProp) heldProp = activeBeat.heldProp;
      else if (activeBeat.targetPropId && (activeBeat.action === "hold_object" || (activeBeat.action === "pick_up" && bProg >= 0.72))) heldProp = activeBeat.targetPropId;

      if (activeBeat.action === "walk" || activeBeat.action === "run") activePose = "walk";
      else if (activeBeat.action === "point") activePose = "point";
      else if (activeBeat.action === "think") activePose = "thinking";
      else if (activeBeat.action === "excitement") activePose = "excited";
      else if (activeBeat.action === "sadness") activePose = "sad";
      else if (activeBeat.action === "sit") sitOffsetY = 22 * charBaseScale * ch.rig.heightScale;
      else if (activeBeat.action === "stand_up") {
        sitOffsetY = lerp(22, 0, eased) * charBaseScale * ch.rig.heightScale;
      }
    } else if (isInteractionReceiver && activeBeat && activeBeatInfo) {
      const actorPlacement = ordered.find((p) => p.characterId === activeBeat.actorId);
      const actorX = actorPlacement ? slotXFor(actorPlacement.slot, actorPlacement.xNormalized, ordered.indexOf(actorPlacement)) : baseTargetX;
      activeFacing = actorX < baseTargetX ? "left" : "right";
      beatAction = "interact";
      activeEmotion = activeBeatInfo.beatProgress > 0.7 ? "happy" : "focused";
      heldProp = activeBeatInfo.beatProgress >= 0.84 ? (activeBeat.heldProp || activeBeat.targetPropId || heldProp) : undefined;
    } else if (!isCaged && localTimeSec < 0.65 && prevPlacement) {
      const enterT = Math.max(0, Math.min(1, localTimeSec / 0.65));
      drawX = lerp(prevX, baseTargetX, 1 - Math.pow(1 - enterT, 3));
    }

    if (isCaged && cageBounds) {
      drawX = cageBounds.x - (wantsFood ? cageBounds.w * 0.08 : 0);
    }

    const crowdedScale = pairCount >= 4 ? 0.84 : pairCount === 3 ? 0.92 : 1;
    resolvedMap.set(ch.id, {
      x: drawX,
      facing: activeFacing,
      pose: activePose,
      emotion: activeEmotion,
      viewAngle: activeView,
      sitOffsetY,
      beatAction,
      heldProp,
      scale: charBaseScale * crowdedScale,
    });
  });

  const activeExplainer = (scene.explainerVisuals || []).find((vis) => {
    const vStart = vis.startSec ?? 0;
    const vEnd = vis.endSec ?? dur;
    return localTimeSec >= vStart && localTimeSec <= vEnd;
  });
  const activeExplainerAnchor = activeExplainer
    ? getExplainerAnchorCoords(activeExplainer, width, height)
    : null;

  const speakerCoords = resolvedMap.get(scene.speakerCharacterId);
  const pickedUpPropId =
    activeBeat?.action === "pick_up" &&
    activeBeat.targetPropId &&
    activeBeatInfo &&
    activeBeatInfo.beatProgress >= 0.72
      ? activeBeat.targetPropId
      : undefined;
  const stageBackgroundProps = pickedUpPropId
    ? scene.background.props.filter((prop) => prop.toLowerCase() !== pickedUpPropId.toLowerCase())
    : scene.background.props;
  const stageCustomProps = pickedUpPropId
    ? scene.customProps?.filter((prop) => prop.id !== pickedUpPropId)
    : scene.customProps;
  const cameraTransform = `translate(${width / 2 + panShiftX}, ${baseHorizonY}) scale(${camZoom}) translate(${-width / 2}, ${-baseHorizonY})`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width="100%"
      height="100%"
      xmlns="http://www.w3.org/2000/svg"
      style={{ display: "block", backgroundColor: "#0B0F17" }}
    >
      <g transform={cameraTransform}>
        <SvgBackground
          bg={scene.background}
          w={width}
          h={height}
          localTime={localTimeSec}
          parallaxX={panShiftX}
        />

        {/* Back layer of Cage */}
        {cageBounds && <SvgCageBack cage={cageBounds} s={charBaseScale * 0.9} />}

        {/* Stage & AI-Generated Articulated Custom Props */}
        <SvgSceneProps
          props={stageBackgroundProps}
          width={width}
          groundY={groundY}
          s={charBaseScale * 0.9}
          timeSec={localTimeSec}
          skipFood={Boolean(cageBounds)}
        />

        <SvgCustomStageProps
          customProps={stageCustomProps}
          width={width}
          groundY={groundY}
          baseScale={charBaseScale * 0.9}
          timeSec={localTimeSec}
          targetPropId={activeBeat?.targetPropId}
          beatAction={activeBeat?.action}
          beatProgress={activeBeatInfo?.beatProgress ?? 0}
        />

        {cageBounds && wantsFood && (
          scene.background.props.some((p) => /\bcheese\b/i.test(p)) ? (
            <SvgCheeseWedge x={cageBounds.x + cageBounds.w * 0.22} y={groundY} s={charBaseScale * 0.72} />
          ) : (
            <SvgFoodPile x={cageBounds.x + cageBounds.w * 0.22} y={groundY} s={charBaseScale * 0.72} />
          )
        )}

        {/* Articulated Cast */}
        {ordered.map((placement) => {
          const character = project.characters.find((c) => c.id === placement.characterId);
          const coords = resolvedMap.get(placement.characterId);
          if (!character || !coords) return null;

          const isSpeaking = character.id === scene.speakerCharacterId;
          const isListening = pairCount >= 2 && !isSpeaking;
          const isBeatActor = Boolean(activeBeat && activeBeat.actorId === character.id);
          const isInteractionReceiver = Boolean(activeBeat?.action === "hand_over" && activeBeat.targetCharacterId === character.id);

          let worldTarget: { x: number; y: number } | null = null;
          if ((isBeatActor || isInteractionReceiver) && activeBeat) {
            if (activeBeat.action === "hand_over" && activeBeat.targetCharacterId && activeBeatInfo) {
              const fromC = resolvedMap.get(activeBeat.actorId);
              const toC = resolvedMap.get(activeBeat.targetCharacterId);
              if (fromC && toC) worldTarget = getHandoverPoint(fromC, toC, groundY, activeBeatInfo.beatProgress);
            } else if (
              activeBeat.targetPropId &&
              (activeBeat.action === "pick_up" ||
                activeBeat.action === "open_close" ||
                activeBeat.action === "point" ||
                activeBeat.action === "interact")
            ) {
              worldTarget = getScenePropWorldCoords(
                scene.background.props,
                scene.customProps,
                width,
                groundY,
                charBaseScale * 0.9,
                activeBeat.targetPropId
              );
            } else if (activeBeat.action === "point" && activeExplainerAnchor) {
              worldTarget = activeExplainerAnchor;
            }
          }

          // After contact, lift the picked-up prop with the hand so it does not
          // remain glued to the floor or appear twice on the stage.
          if (worldTarget && activeBeat?.action === "pick_up" && activeBeatInfo) {
            const liftProgress = easeInOutCubic(
              Math.max(0, Math.min(1, (activeBeatInfo.beatProgress - 0.68) / 0.32))
            );
            const carryX = coords.x + (coords.facing === "right" ? 22 : -22) * coords.scale;
            worldTarget = {
              x: lerp(worldTarget.x, carryX, liftProgress * 0.25),
              y: worldTarget.y - 42 * coords.scale * liftProgress,
            };
          }

          let lookAtOffsetX = 0;
          if (worldTarget) {
            const dir = worldTarget.x >= coords.x ? 1 : -1;
            const faceSign = coords.facing === "right" ? 1 : -1;
            lookAtOffsetX = dir * faceSign * 1.8;
          } else {
            const lookTarget = placement.lookAtCharacterId
              ? resolvedMap.get(placement.lookAtCharacterId)
              : isListening
              ? speakerCoords
              : undefined;
            if (lookTarget) {
              const dir = lookTarget.x >= coords.x ? 1 : -1;
              const faceSign = coords.facing === "right" ? 1 : -1;
              lookAtOffsetX = dir * faceSign * 1.6;
            }
          }

          const s = coords.scale * character.rig.heightScale;
          const armScale = character.rig.pivots?.armLengthScale ?? 1;
          const torsoWidth =
            (character.rig.bodyShape === "broad"
              ? 68
              : character.rig.bodyShape === "slim"
              ? 48
              : character.rig.bodyShape === "compact"
              ? 56
              : 58) *
            s *
            (character.rig.pivots?.shoulderWidthRatio ?? 1);
          const torsoH = (character.rig.bodyShape === "compact" ? 68 : 84) * s;
          const legH = (character.rig.bodyShape === "compact" ? 46 : 60) * s * (character.rig.pivots?.legLengthScale ?? 1);
          const reachTarget = worldTarget
            ? worldToShoulderLocalTarget(
                worldTarget,
                coords.x,
                groundY + coords.sitOffsetY,
                coords.facing,
                s,
                torsoWidth * 0.44,
                -legH - torsoH + 14 * s,
                64 * s * armScale
              )
            : null;

          const handingOverInFlight =
            coords.beatAction === "hand_over" &&
            activeBeat?.targetCharacterId &&
            activeBeatInfo &&
            activeBeatInfo.beatProgress > 0.25;

          const headTopY = groundY - 224 * s + coords.sitOffsetY;
          const sideSign = coords.facing === "left" ? -1 : 1;

          return (
            <React.Fragment key={character.id}>
              <SvgCharacterRig
                character={character}
                x={coords.x}
                groundY={groundY}
                scale={coords.scale}
                facing={coords.facing}
                pose={coords.pose}
                emotion={coords.emotion}
                viseme={isSpeaking ? activeViseme : "X"}
                timeSec={localTimeSec}
                isSpeaking={isSpeaking}
                viewAngle={coords.viewAngle}
                lookAtOffsetX={lookAtOffsetX}
                isListening={isListening}
                beatAction={coords.beatAction}
                heldProp={handingOverInFlight ? undefined : coords.heldProp}
                sitOffsetY={coords.sitOffsetY}
                reachTarget={reachTarget}
                customProps={scene.customProps}
                beatProgress={activeBeatInfo?.beatProgress}
              />
              {(isSpeaking || coords.emotion === "surprised" || coords.emotion === "angry") && (
                <SvgReactionBadge
                  emotion={coords.emotion}
                  pose={coords.pose}
                  x={coords.x + sideSign * 36 * coords.scale}
                  y={headTopY}
                  s={coords.scale * 0.88}
                  t={localTimeSec}
                  isPaired={pairCount >= 2}
                />
              )}
            </React.Fragment>
          );
        })}

        {/* Hand-over Parabolic Prop Transfer */}
        {activeBeat?.action === "hand_over" &&
          activeBeat.targetCharacterId &&
          activeBeatInfo &&
          activeBeatInfo.beatProgress > 0.22 && activeBeatInfo.beatProgress < 0.84 && (() => {
            const fromC = resolvedMap.get(activeBeat.actorId);
            const toC = resolvedMap.get(activeBeat.targetCharacterId);
            if (!fromC || !toC) return null;
            const { x: px, y: py } = getHandoverPoint(fromC, toC, groundY, activeBeatInfo.beatProgress);
            return (
              <SvgHeldProp
                propName={activeBeat.heldProp || activeBeat.targetPropId || "coin_jar"}
                handX={px}
                handY={py}
                s={charBaseScale}
                customProps={scene.customProps}
                timeSec={localTimeSec}
                beatAction={activeBeat.action}
                beatProgress={activeBeatInfo.beatProgress}
              />
            );
          })()}

        {/* Front Cage Layer */}
        {cageBounds && <SvgCageFront cage={cageBounds} s={charBaseScale * 0.9} />}

        {/* Explainer Cards */}
        {(scene.explainerVisuals || []).map((vis) => {
          const vStart = vis.startSec ?? 0;
          const vEnd = vis.endSec ?? dur;
          if (localTimeSec < vStart || localTimeSec > vEnd) return null;
          return (
            <SvgExplainerVisual
              key={vis.id}
              vis={vis}
              width={width}
              height={height}
              elapsedSec={Math.max(0, localTimeSec - vStart)}
            />
          );
        })}
      </g>

      {/* Scene Transition Overlay */}
      <SvgSceneTransition
        transition={entry.transition}
        localTime={localTimeSec}
        dur={dur}
        w={width}
        h={height}
      />

      {/* Synchronized Word-Highlighted Subtitles */}
      {showCaptions && scene.narrationText.trim() && (
        <SvgCaptions
          text={scene.narrationText}
          localTime={localTimeSec}
          capStart={Math.max(0.04, entry.captionStartSec - entry.startSec)}
          capEnd={Math.max(0.45, entry.captionEndSec - entry.startSec)}
          w={width}
          h={height}
          isPortrait={isPortrait}
          wordTimestamps={scene.audio.wordTimestamps}
        />
      )}
    </svg>
  );
};

// ============================================================================
// REMOTION PLAYER COMPOSITION
// ============================================================================

export interface RemotionStoryCompositionProps extends Record<string, unknown> {
  project: Project;
  timeline?: ProjectTimeline;
  showCaptions?: boolean;
}

export const RemotionStoryComposition: React.FC<RemotionStoryCompositionProps> = ({
  project,
  timeline: timelineProp,
  showCaptions = true,
}) => {
  const rawFrame = useCurrentFrame();
  const { fps: rawFps, width, height } = useVideoConfig();
  const safeFps = Number.isFinite(rawFps) && rawFps > 0 ? rawFps : 24;
  const safeFrame = Number.isFinite(rawFrame) ? Math.max(0, rawFrame) : 0;
  const globalTimeSec = safeFrame / safeFps;

  const timeline = timelineProp ?? buildProjectTimeline(project);
  const hit = findTimelineSceneAtTime(project, timeline, globalTimeSec);

  let beatSpringVal: number | undefined;
  let camBoost = 0;

  if (hit) {
    const safeDur = Number.isFinite(hit.entry.durationSec) && hit.entry.durationSec > 0.5 ? hit.entry.durationSec : 1;
    const safeLocalTime = Number.isFinite(hit.localTimeSec) ? Math.max(0, hit.localTimeSec) : 0;
    const activeBeatInfo = resolveBeatAtLocalTime(hit.scene, safeLocalTime, safeDur);
    if (activeBeatInfo && Number.isFinite(activeBeatInfo.beatElapsedSec)) {
      const beatStartFrame = Math.max(0, Math.round(activeBeatInfo.beatElapsedSec * safeFps));
      if (Number.isFinite(beatStartFrame)) {
        beatSpringVal = spring({
          frame: beatStartFrame,
          fps: safeFps,
          config: { damping: 16, stiffness: 135, mass: 0.9 },
        });
      }
    }
    const sceneLocalFrame = Math.max(0, Math.round(safeLocalTime * safeFps));
    if (Number.isFinite(sceneLocalFrame)) {
      camBoost =
        (1 -
          spring({
            frame: sceneLocalFrame,
            fps: safeFps,
            config: { damping: 20, stiffness: 90, mass: 1 },
          })) *
        0.025;
    }
  }

  return (
    <AbsoluteFill style={{ backgroundColor: "#0B0F17" }}>
      <StoryStageSvg
        project={project}
        timeline={timeline}
        globalTimeSec={globalTimeSec}
        width={Number.isFinite(width) && width > 0 ? width : 1280}
        height={Number.isFinite(height) && height > 0 ? height : 720}
        showCaptions={showCaptions}
        beatSpring={beatSpringVal}
        cameraZoomBoost={camBoost}
      />
    </AbsoluteFill>
  );
};
