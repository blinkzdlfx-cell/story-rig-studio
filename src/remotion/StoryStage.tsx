import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import type { CharacterEmotion, CharacterPose, Project } from "../types";
import {
  easeInOutCubic,
  evaluateGsapActionBeat,
  lerp,
  worldToLocalHandTarget,
} from "../lib/motionTimeline";
import { getCustomPropStageCoords, matchesCustomPropId } from "../lib/propCoordinates";
import {
  buildProjectTimeline,
  findTimelineSceneAtTime,
  resolveActiveBeatAtTime,
  type ProjectTimeline,
} from "../lib/timeline";
import { LayeredCharacterRig } from "./LayeredCharacterRig";
import {
  SvgBackground,
  SvgCaptions,
  SvgCustomStageProps,
  SvgExplainerVisual,
  SvgReactionBadge,
  SvgSceneProps,
  SvgSceneTransition,
  SvgStoryOverlay,
} from "./svgPropsAndSets";

export interface StoryStageSvgProps {
  project: Project;
  timeline?: ProjectTimeline;
  globalTimeSec: number;
  width: number;
  height: number;
  showCaptions?: boolean;
}

function slotToNormX(slot: "left" | "center" | "right"): number {
  if (slot === "left") return 0.28;
  if (slot === "right") return 0.72;
  return 0.5;
}

function actionToEmotionFallback(action: string, base: CharacterEmotion): CharacterEmotion {
  if (action === "surprise" || action === "fear") return "surprised";
  if (action === "celebrate") return "happy";
  if (action === "sadness") return "sad";
  if (action === "think" || action === "point" || action === "present_chart") return "focused";
  return base;
}

function actionToPoseFallback(action: string, base: CharacterPose): CharacterPose {
  if (action === "walk" || action === "run") return "walk";
  if (action === "point") return "point";
  if (action === "present_chart") return "present";
  if (action === "think") return "thinking";
  if (action === "shrug") return "shrug";
  if (action === "celebrate") return "excited";
  if (action === "sadness") return "sad";
  return base;
}

export const StoryStageSvg: React.FC<StoryStageSvgProps> = ({
  project,
  timeline: timelineProp,
  globalTimeSec,
  width,
  height,
  showCaptions = true,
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
          No scenes directed yet
        </text>
      </svg>
    );
  }

  const { entry, scene, localTimeSec } = hit;
  const dur = Math.max(0.5, entry.durationSec);
  const tNorm = Math.max(0, Math.min(1, localTimeSec / dur));
  const isPortrait = height > width;
  const activeBeatInfo = resolveActiveBeatAtTime(scene, localTimeSec, dur);
  const activeBeat = activeBeatInfo?.beat;
  const beatProgress = activeBeatInfo?.progress ?? 0;

  // Smooth cinematic camera choreography including extreme emotional close-ups
  let zStart = scene.camera.zoomStart || 1.0;
  let zEnd = scene.camera.zoomEnd || 1.05;
  const activeShot = activeBeat?.shotType || scene.camera.shotType;
  let focusYShift = 0;
  if (activeShot === "extreme_closeup") {
    zStart = Math.max(zStart, 1.52);
    zEnd = Math.max(zEnd, 1.62);
    focusYShift = height * 0.14;
  } else if (activeShot === "closeup") {
    zStart = Math.max(zStart, 1.24);
    zEnd = Math.max(zEnd, 1.32);
    focusYShift = height * 0.08;
  } else if (activeShot === "wide") {
    zStart = 1.0;
    zEnd = 1.03;
  }
  const easedCam = easeInOutCubic(tNorm);
  const camZoom = lerp(zStart, zEnd, easedCam);
  const panShiftX =
    scene.camera.panDirection === "left"
      ? lerp(width * 0.035, -width * 0.035, easedCam)
      : scene.camera.panDirection === "right"
      ? lerp(-width * 0.035, width * 0.035, easedCam)
      : 0;

  const groundY = height * 0.84;
  const baseScale = isPortrait ? (width / 540) * 1.18 : (height / 720) * 1.52;

  const charsById = new Map(project.characters.map((c) => [c.id, c]));

  // Subtle parallax drift across background vs foreground actors
  const camTransform = `translate(${width / 2 + panShiftX}, ${height / 2 + focusYShift}) scale(${camZoom}) translate(${-width / 2}, ${-height / 2})`;
  const overlay = scene.visualOverlay;
  const isForegroundOverlay = overlay?.type === "prison_bars";
  const isSadOrDramatic =
    overlay?.type === "prison_bars" ||
    overlay?.type === "moon_silhouette" ||
    scene.activeCharacters.some((c) => c.emotion === "sad");

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width="100%"
      height="100%"
      xmlns="http://www.w3.org/2000/svg"
      style={{ display: "block", backgroundColor: "#0B0F17" }}
    >
      <g transform={camTransform}>
        {/* Layer 1: Parallax Background Environment */}
        <g transform={`translate(${-panShiftX * 0.25}, 0)`}>
          <SvgBackground bg={scene.background} w={width} h={height} localTime={localTimeSec} />
        </g>

        {/* Layer 2: Scene Library Props */}
        <SvgSceneProps
          props={scene.background.props || []}
          width={width}
          groundY={groundY}
          s={baseScale * 0.92}
          timeSec={localTimeSec}
        />

        {/* Layer 3: Custom Story Props (with interactive motion synced to active beat) */}
        {scene.customProps && scene.customProps.length > 0 && (
          <SvgCustomStageProps
            customProps={scene.customProps}
            width={width}
            groundY={groundY}
            baseScale={baseScale * 0.92}
            timeSec={globalTimeSec}
            targetPropId={activeBeat?.targetPropId}
            beatAction={activeBeat?.action}
            beatProgress={beatProgress}
          />
        )}

        {/* Layer 4: Layered 2D Articulated Character Rigs (GSAP timeline evaluated per frame) */}
        {scene.activeCharacters.map((placement, pIdx) => {
          const character = charsById.get(placement.characterId) ?? project.characters[0];
          if (!character) return null;

          const baseXNorm =
            typeof placement.xNormalized === "number"
              ? placement.xNormalized
              : slotToNormX(placement.slot);
          const isActor = activeBeat?.actorId === character.id;
          const endXNorm =
            isActor && typeof activeBeat?.endPosition?.xNormalized === "number"
              ? activeBeat.endPosition.xNormalized
              : baseXNorm;
          const moveT = isActor && endXNorm !== baseXNorm ? easeInOutCubic(beatProgress) : 0;
          const currentX = width * lerp(baseXNorm, endXNorm, moveT);
          const facing =
            isActor && activeBeat?.endPosition?.facing
              ? activeBeat.endPosition.facing
              : endXNorm < baseXNorm - 0.02
              ? "left"
              : endXNorm > baseXNorm + 0.02
              ? "right"
              : placement.facing;

          const activeEmotion = isActor
            ? actionToEmotionFallback(activeBeat!.action, activeBeat!.emotion || placement.emotion)
            : placement.emotion;
          const activePose = isActor
            ? actionToPoseFallback(activeBeat!.action, placement.pose)
            : placement.pose;

          // If the beat targets a custom prop on stage, reach toward it via 2-bone IK
          let reachTarget = null;
          if (
            isActor &&
            activeBeat?.targetPropId &&
            (activeBeat.action === "point" || activeBeat.action === "pick_up" || activeBeat.action === "open_close")
          ) {
            const matchedProp = scene.customProps.find((cp) =>
              matchesCustomPropId(cp, activeBeat.targetPropId)
            );
            if (matchedProp) {
              const anchor = getCustomPropStageCoords(matchedProp, width, groundY, baseScale * 0.92);
              reachTarget = worldToLocalHandTarget(
                { x: anchor.x, y: anchor.y - 34 * baseScale },
                currentX,
                groundY,
                facing,
                16 * baseScale,
                -94 * baseScale,
                72 * baseScale
              );
            }
          }

          const motion = evaluateGsapActionBeat(
            activePose,
            isActor ? activeBeat?.action : undefined,
            isActor ? beatProgress : 0,
            globalTimeSec + pIdx * 0.37,
            activeEmotion,
            baseScale,
            {
              worldReachTarget: reachTarget,
              viewAngle: placement.viewAngle,
              isMoving: Math.abs(endXNorm - baseXNorm) > 0.015,
            }
          );

          const heldProp = (isActor && activeBeat?.heldProp) || placement.heldProp;

          return (
            <g key={character.id}>
              <LayeredCharacterRig
                character={character}
                x={currentX}
                groundY={groundY}
                scale={baseScale}
                facing={facing}
                motion={motion}
                heldProp={heldProp}
              />
              {isActor &&
                (activeBeat?.action === "surprise" ||
                  activeBeat?.action === "think" ||
                  activeBeat?.action === "celebrate") && (
                  <SvgReactionBadge
                    x={currentX + (facing === "right" ? 28 : -28) * baseScale}
                    y={groundY - 190 * baseScale}
                    emotion={activeEmotion}
                    pose={activePose}
                    s={baseScale * 0.9}
                    t={localTimeSec}
                    isPaired={scene.activeCharacters.length > 1}
                  />
                )}
            </g>
          );
        })}

        {/* Layer 5: Animated Explainer Cards & Visual Metaphors */}
        {scene.explainerVisuals &&
          scene.explainerVisuals.map((visual, vIdx) => {
            const vStart = visual.startSec ?? 0.25;
            const vEnd = visual.endSec ?? dur;
            if (localTimeSec < vStart || localTimeSec > vEnd) return null;
            return (
              <SvgExplainerVisual
                key={visual.id || `exp_${vIdx}`}
                vis={visual}
                width={width}
                height={height}
                elapsedSec={Math.max(0, localTimeSec - vStart)}
              />
            );
          })}
      </g>

      {/* Layer 5B: Literal Visual Storytelling Overlays (thought bubbles, chat bubbles, coin jar, tether, prison bars, moon silhouette) */}
      {overlay && overlay.type !== "none" && (
        <SvgStoryOverlay
          overlay={overlay}
          w={width}
          h={height}
          localTime={localTimeSec}
          isPortrait={isPortrait}
        />
      )}

      {/* Subtle top-bottom edge polish on dramatic foreground bars */}
      {isForegroundOverlay && (
        <rect x={0} y={0} width={width} height={height} fill="#0F091A" opacity={0.08} pointerEvents="none" />
      )}

      {/* Layer 6: Synced Viral Outlined Word-Pop Captions */}
      {showCaptions && scene.narrationText && (
        <SvgCaptions
          text={scene.narrationText}
          w={width}
          h={height}
          isPortrait={isPortrait}
          localTime={localTimeSec}
          capStart={0.06}
          capEnd={Math.max(0.6, dur - 0.14)}
          wordTimestamps={scene.audio.wordTimestamps}
          highlightColor={isSadOrDramatic ? "#FB7185" : "#FDE047"}
        />
      )}

      {/* Layer 7: Crisp Scene Transitions */}
      <SvgSceneTransition
        transition={entry.transition}
        w={width}
        h={height}
        localTime={localTimeSec}
        dur={dur}
      />
    </svg>
  );
};

export interface RemotionStageProps {
  project: Project;
  timeline: ProjectTimeline;
  showCaptions: boolean;
}

export const RemotionStoryStage: React.FC<RemotionStageProps> = React.memo(({
  project,
  timeline,
  showCaptions,
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const globalTimeSec = frame / Math.max(1, fps);

  return (
    <AbsoluteFill style={{ backgroundColor: "#0B0F17" }}>
      <StoryStageSvg
        project={project}
        timeline={timeline}
        globalTimeSec={globalTimeSec}
        width={width}
        height={height}
        showCaptions={showCaptions}
      />
    </AbsoluteFill>
  );
});
