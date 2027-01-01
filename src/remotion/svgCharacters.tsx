import React from "react";
import type {
  BeatAction,
  Character,
  CharacterEmotion,
  CharacterPose,
  CharacterSpecies,
  CustomPropSpec,
  ViewAngle,
  VisemeShape,
} from "../types";
import {
  computeArmTargets,
  solveTwoBoneIK,
  type Point2D,
} from "../lib/ikKinematics";
import { inferCharacterSpecies, shadeHex } from "../lib/propCoordinates";
import { getActingMotion, getGaitFrame } from "../lib/actingMotion";
import { SvgHeldProp } from "./svgPropsAndSets";

export interface SvgCharacterRigProps {
  character: Character;
  x: number;
  groundY: number;
  scale: number;
  facing: "left" | "right";
  pose: CharacterPose;
  emotion: CharacterEmotion;
  viseme: VisemeShape;
  timeSec: number;
  isSpeaking?: boolean;
  viewAngle?: ViewAngle;
  lookAtOffsetX?: number;
  isListening?: boolean;
  beatAction?: BeatAction;
  heldProp?: string;
  sitOffsetY?: number;
  reachTarget?: Point2D | null;
  customProps?: CustomPropSpec[];
  beatProgress?: number;
  springWeight?: number;
}

const OUTLINE = "#1E293B";

// ============================================================================
// REALLUSION-GRADE CEL SHADING & RIM LIGHTING GRADIENTS
// ============================================================================

const CharacterShaderDefs: React.FC = () => (
  <defs>
    <linearGradient id="reallusionCelShade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.25" />
      <stop offset="50%" stopColor="#000000" stopOpacity="0.0" />
      <stop offset="100%" stopColor="#000000" stopOpacity="0.32" />
    </linearGradient>
    <radialGradient id="reallusionRimLight" cx="30%" cy="20%" r="70%">
      <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.45" />
      <stop offset="60%" stopColor="#FFFFFF" stopOpacity="0.0" />
    </radialGradient>
  </defs>
);

// ============================================================================
// EXPRESSIVE EYES, BROWS & VISEME MOUTHS (SVG)
// ============================================================================

const SvgEyes: React.FC<{
  eyeY: number;
  spacing: number;
  radius: number;
  style: Character["rig"]["eyeStyle"];
  emotion: CharacterEmotion;
  timeSec: number;
  lookX: number;
  lookY: number;
  accentColor: string;
  s: number;
}> = ({ eyeY, spacing, radius, style, emotion, timeSec, lookX, lookY, accentColor, s }) => {
  const blinkPhase = (timeSec * 0.72) % 3.6;
  const isBlinking = blinkPhase > 3.44;
  const pupOffX = Math.max(-radius * 0.34, Math.min(radius * 0.34, lookX * s * 0.85));
  const pupOffY = Math.max(-radius * 0.28, Math.min(radius * 0.28, lookY * s * 0.75));
  const browLift =
    emotion === "surprised"
      ? -4.5 * s
      : emotion === "angry"
      ? 2.2 * s
      : emotion === "sad"
      ? -1.2 * s
      : 0;

  if (style === "visor") {
    return (
      <g>
        <rect
          x={-spacing * 1.15}
          y={eyeY - radius * 1.05}
          width={spacing * 2.3}
          height={radius * 2.1}
          rx={radius * 0.9}
          fill="#0F172A"
          stroke={OUTLINE}
          strokeWidth={2 * s}
        />
        <rect
          x={-spacing * 0.8 + pupOffX * 0.4}
          y={eyeY - radius * 0.3}
          width={spacing * 1.6}
          height={radius * 0.6}
          rx={radius * 0.3}
          fill={accentColor || "#38BDF8"}
        />
      </g>
    );
  }

  return (
    <g>
      {[-1, 1].map((side) => {
        const ex = side * spacing;
        const rx = style === "sharp" ? radius * 1.05 : radius;
        const ry = isBlinking
          ? Math.max(1.2 * s, radius * 0.14)
          : style === "sleepy"
          ? radius * 0.62
          : emotion === "surprised"
          ? radius * 1.18
          : radius;

        const browRot =
          emotion === "angry"
            ? side * 18
            : emotion === "sad"
            ? -side * 16
            : emotion === "happy"
            ? side * -4
            : 0;

        return (
          <g key={side}>
            {/* Sclera */}
            <ellipse
              cx={ex}
              cy={eyeY}
              rx={rx}
              ry={ry}
              fill="#FFFFFF"
              stroke={OUTLINE}
              strokeWidth={1.8 * s}
            />
            {!isBlinking && (
              <>
                <circle
                  cx={ex + pupOffX}
                  cy={eyeY + pupOffY}
                  r={Math.max(2 * s, radius * 0.52)}
                  fill="#0F172A"
                />
                <circle
                  cx={ex + pupOffX - radius * 0.18}
                  cy={eyeY + pupOffY - radius * 0.2}
                  r={Math.max(1.1 * s, radius * 0.2)}
                  fill="#FFFFFF"
                />
              </>
            )}
            {/* Eyebrow */}
            <line
              x1={ex - rx * 0.9}
              y1={eyeY - radius - 4 * s + browLift}
              x2={ex + rx * 0.9}
              y2={eyeY - radius - 4 * s + browLift}
              stroke={OUTLINE}
              strokeWidth={2.4 * s}
              strokeLinecap="round"
              transform={`rotate(${browRot}, ${ex}, ${eyeY - radius - 4 * s + browLift})`}
            />
          </g>
        );
      })}

      {style === "glasses" && (
        <g fill="none" stroke="#0F172A" strokeWidth={1.9 * s}>
          <circle cx={-spacing} cy={eyeY} r={radius * 1.38} />
          <circle cx={spacing} cy={eyeY} r={radius * 1.38} />
          <line x1={-spacing + radius * 1.38} y1={eyeY} x2={spacing - radius * 1.38} y2={eyeY} />
        </g>
      )}
    </g>
  );
};

const SvgVisemeMouth: React.FC<{
  cx: number;
  cy: number;
  viseme: VisemeShape;
  emotion: CharacterEmotion;
  s: number;
}> = ({ cx, cy, viseme, emotion, s }) => {
  const sw = Math.max(1.4, 2 * s);
  const smileDir = emotion === "sad" || emotion === "angry" ? 1 : -1;

  if (viseme === "X") {
    const curveY = emotion === "happy" ? 5 * s : emotion === "sad" ? -4 * s : 1.5 * s;
    return (
      <path
        d={`M ${cx - 8 * s} ${cy} Q ${cx} ${cy + curveY} ${cx + 8 * s} ${cy}`}
        fill="none"
        stroke={OUTLINE}
        strokeWidth={sw}
        strokeLinecap="round"
      />
    );
  }
  if (viseme === "A" || viseme === "B") {
    return (
      <rect
        x={cx - 8.5 * s}
        y={cy - 2.2 * s}
        width={17 * s}
        height={viseme === "B" ? 5 * s : 3.2 * s}
        rx={2 * s}
        fill={viseme === "B" ? "#F8FAFC" : "#7F1D1D"}
        stroke={OUTLINE}
        strokeWidth={sw}
      />
    );
  }
  if (viseme === "E" || viseme === "F") {
    return (
      <ellipse
        cx={cx}
        cy={cy + 2 * s}
        rx={(viseme === "F" ? 5.2 : 6.8) * s}
        ry={(viseme === "F" ? 4.8 : 6.5) * s}
        fill="#7F1D1D"
        stroke={OUTLINE}
        strokeWidth={sw}
      />
    );
  }
  // Open vowels C, D, G, H
  const h = viseme === "D" ? 12 * s : viseme === "H" ? 10 * s : 8 * s;
  const w = viseme === "C" ? 11 * s : 9.5 * s;
  return (
    <g>
      <path
        d={`M ${cx - w} ${cy - 2 * s} Q ${cx} ${cy + h + smileDir * 1 * s} ${cx + w} ${cy - 2 * s} Z`}
        fill="#7F1D1D"
        stroke={OUTLINE}
        strokeWidth={sw}
        strokeLinejoin="round"
      />
      <rect x={cx - w * 0.62} y={cy - 1.5 * s} width={w * 1.24} height={2.8 * s} rx={1 * s} fill="#FFFFFF" />
      <ellipse cx={cx} cy={cy + h * 0.56} rx={w * 0.52} ry={2.6 * s} fill="#FB7185" />
    </g>
  );
};

// ============================================================================
// ANIMAL RIGS (EXPRESSIVE ACTING + IK PAWS/WINGS + TAILS + VISEMES)
// ============================================================================

const SvgAnimalRig: React.FC<SvgCharacterRigProps & { species: CharacterSpecies }> = ({
  character,
  species,
  x,
  groundY,
  scale,
  facing,
  pose,
  emotion,
  viseme,
  timeSec,
  isSpeaking = false,
  lookAtOffsetX = 0,
  beatAction,
  heldProp,
  sitOffsetY = 0,
  reachTarget,
  customProps,
  beatProgress = 0.5,
}) => {
  const s = scale * character.rig.heightScale;
  const flip = facing === "left" ? -1 : 1;
  const sw = Math.max(1.5, 2.2 * s);

  const c = character.rig.skinColor.toLowerCase();
  const isHumanDefaultSkin =
    c === "#f1c7a3" || c === "#f5d0b5" || c === "#e0ac69" || c === "#c68642" || c === "#8d5524";
  const baseFur = !isHumanDefaultSkin && /^#[0-9a-f]{6}$/i.test(c)
    ? character.rig.skinColor
    : species === "rat"
    ? "#7A7370"
    : species === "mouse"
    ? "#A8A29E"
    : species === "cat"
    ? "#E68A3E"
    : species === "dog"
    ? "#C68642"
    : species === "bird"
    ? "#38BDF8"
    : species === "rabbit"
    ? "#E7E5E4"
    : species === "fox"
    ? "#EA580C"
    : "#78350F";

  const bellyColor = species === "bear" ? "#D6B08C" : shadeHex(baseFur, 28);
  const tailWag = Math.sin(timeSec * (emotion === "happy" ? 8 : 3.5)) * 18;
  const breath = Math.sin(timeSec * 2.4) * 1.4 * s;
  const isWalking = pose === "walk" || beatAction === "walk" || beatAction === "run";
  const gait = getGaitFrame(timeSec, isWalking ? (beatAction === "run" ? "run" : "walk") : undefined);
  const acting = getActingMotion(beatAction, beatProgress, timeSec, emotion, isSpeaking);
  const walkPhase = gait.armSwing;

  // Conversational forearm phrasing gesture (no speech vertical bounce!)
  const bodyW = (species === "bear" ? 56 : species === "bird" ? 36 : 42) * s;
  const bodyH = (species === "bear" ? 68 : 54) * s;
  const hipY = -22 * s + sitOffsetY + acting.crouch * bodyH * 0.2 - gait.rootLift * s - acting.rootLift * s;
  const shoulderY = hipY - bodyH * 0.72 + breath - acting.shoulderLift * s;
  const headY = hipY - bodyH - 18 * s + breath * 0.7 - acting.shoulderLift * s * 0.35;

  const speechGest = isSpeaking
    ? {
        x: bodyW * 0.45 + 14 * s + Math.sin(timeSec * 5.2) * 5 * s,
        y: shoulderY + 10 * s + Math.cos(timeSec * 4.4) * 6 * s,
      }
    : null;

  const armTargets = computeArmTargets(
    pose,
    beatAction,
    timeSec,
    s * 0.78,
    shoulderY,
    bodyW,
    "three_quarter",
    reachTarget ?? speechGest,
    beatProgress
  );

  const armLen1 = 22 * s * (character.rig.pivots?.armLengthScale ?? 1);
  const armLen2 = 20 * s * (character.rig.pivots?.armLengthScale ?? 1);
  const shoulderFront: Point2D = { x: bodyW * 0.34, y: shoulderY };
  const shoulderBack: Point2D = { x: -bodyW * 0.28, y: shoulderY };

  const frontArmIK = solveTwoBoneIK(shoulderFront, armTargets.frontHandTarget, armLen1, armLen2, armTargets.frontBend);
  const backArmIK = solveTwoBoneIK(shoulderBack, armTargets.backHandTarget, armLen1, armLen2, armTargets.backBend);

  const leanDeg = acting.leanDeg + (isWalking ? gait.leanDeg : 0);
  const upperBodyRotation = leanDeg + acting.torsoTwistDeg;
  const nodDeg = acting.headTiltDeg;

  return (
    <g transform={`translate(${x}, ${groundY}) scale(${flip}, 1)`}>
      <CharacterShaderDefs />
      {/* Contact Shadow */}
      <ellipse cx={0} cy={4 * s} rx={bodyW * 0.72} ry={9 * s} fill="rgba(0,0,0,0.28)" />

      <g transform={`rotate(${upperBodyRotation}, 0, ${hipY})`}>
        {/* Tail */}
        {species !== "bird" && species !== "bear" && (
          <path
            d={
              species === "rat" || species === "mouse"
                ? `M ${-bodyW * 0.3} ${hipY} Q ${-bodyW * 1.1} ${hipY - 8 * s + tailWag * 0.35 * s} ${-bodyW * 1.45} ${hipY - 22 * s}`
                : `M ${-bodyW * 0.3} ${hipY - 4 * s} Q ${-bodyW * 0.95} ${hipY - 26 * s + tailWag * 0.4 * s} ${-bodyW * 1.1} ${hipY - 44 * s}`
            }
            fill="none"
            stroke={species === "rat" || species === "mouse" ? "#F4A5AE" : baseFur}
            strokeWidth={(species === "rat" || species === "mouse" ? 5 : 14) * s}
            strokeLinecap="round"
          />
        )}

        {/* Back Arm / Wing */}
        {species === "bird" ? (
          <ellipse
            cx={-bodyW * 0.38}
            cy={shoulderY + 14 * s}
            rx={11 * s}
            ry={20 * s}
            fill={shadeHex(baseFur, -14)}
            stroke={OUTLINE}
            strokeWidth={sw}
            transform={`rotate(${pose === "excited" ? 34 : 12}, ${-bodyW * 0.38}, ${shoulderY})`}
          />
        ) : (
          <g>
            <polyline
              points={`${shoulderBack.x},${shoulderBack.y} ${backArmIK.joint.x},${backArmIK.joint.y} ${backArmIK.end.x},${backArmIK.end.y}`}
              fill="none"
              stroke={shadeHex(baseFur, -14)}
              strokeWidth={11 * s}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx={backArmIK.end.x} cy={backArmIK.end.y} r={6 * s} fill={bellyColor} stroke={OUTLINE} strokeWidth={sw * 0.85} />
          </g>
        )}

        {/* Feet / Legs */}
        {[-1, 1].map((side) => {
          const footX = side * bodyW * 0.25 + walkPhase * side * 12 * s;
          const footY = -4 * s - Math.max(0, walkPhase * side) * 6 * s;
          return (
            <g key={side}>
              <line
                x1={side * bodyW * 0.2}
                y1={hipY}
                x2={footX}
                y2={footY}
                stroke={shadeHex(baseFur, -10)}
                strokeWidth={11 * s}
                strokeLinecap="round"
              />
              <ellipse
                cx={footX + 5 * s}
                cy={footY}
                rx={11 * s}
                ry={5.5 * s}
                fill={species === "bird" ? "#F59E0B" : bellyColor}
                stroke={OUTLINE}
                strokeWidth={sw}
              />
            </g>
          );
        })}

        {/* Body */}
        <ellipse cx={0} cy={hipY - bodyH * 0.44} rx={bodyW * 0.56} ry={bodyH * 0.58} fill={baseFur} stroke={OUTLINE} strokeWidth={sw} />
        <ellipse cx={bodyW * 0.08} cy={hipY - bodyH * 0.4} rx={bodyW * 0.34} ry={bodyH * 0.42} fill={bellyColor} />

        {/* Optional Outfit Vest/Scarf accent */}
        {character.rig.outfitStyle !== "tunic" && (
          <path
            d={`M ${-bodyW * 0.42} ${shoulderY} Q 0 ${shoulderY + 12 * s} ${bodyW * 0.42} ${shoulderY} L ${bodyW * 0.46} ${hipY - 4 * s} Q 0 ${hipY + 6 * s} ${-bodyW * 0.46} ${hipY - 4 * s} Z`}
            fill={character.rig.outfitColor}
            stroke={OUTLINE}
            strokeWidth={sw * 0.9}
          />
        )}

        {/* Head */}
        <g transform={`translate(0, ${headY}) rotate(${nodDeg})`}>
          {/* Ears */}
          {(species === "rat" || species === "mouse" || species === "bear") && (
            <>
              <circle cx={-16 * s} cy={-20 * s} r={(species === "mouse" ? 13 : 10) * s} fill={baseFur} stroke={OUTLINE} strokeWidth={sw} />
              <circle cx={15 * s} cy={-20 * s} r={(species === "mouse" ? 13 : 10) * s} fill={baseFur} stroke={OUTLINE} strokeWidth={sw} />
              <circle cx={-16 * s} cy={-20 * s} r={6 * s} fill="#F4A5AE" />
              <circle cx={15 * s} cy={-20 * s} r={6 * s} fill="#F4A5AE" />
            </>
          )}
          {(species === "cat" || species === "fox") && (
            <>
              <polygon points={`${-20 * s},${-8 * s} ${-14 * s},${-32 * s} ${-3 * s},${-14 * s}`} fill={baseFur} stroke={OUTLINE} strokeWidth={sw} strokeLinejoin="round" />
              <polygon points={`${6 * s},${-14 * s} ${16 * s},${-32 * s} ${21 * s},${-8 * s}`} fill={baseFur} stroke={OUTLINE} strokeWidth={sw} strokeLinejoin="round" />
            </>
          )}
          {species === "rabbit" && (
            <>
              <ellipse cx={-10 * s} cy={-34 * s} rx={6 * s} ry={22 * s} fill={baseFur} stroke={OUTLINE} strokeWidth={sw} />
              <ellipse cx={8 * s} cy={-34 * s} rx={6 * s} ry={22 * s} fill={baseFur} stroke={OUTLINE} strokeWidth={sw} />
            </>
          )}
          {species === "dog" && (
            <>
              <ellipse cx={-21 * s} cy={-4 * s} rx={7 * s} ry={16 * s} fill={shadeHex(baseFur, -20)} stroke={OUTLINE} strokeWidth={sw} transform="rotate(14)" />
              <ellipse cx={21 * s} cy={-4 * s} rx={7 * s} ry={16 * s} fill={shadeHex(baseFur, -20)} stroke={OUTLINE} strokeWidth={sw} transform="rotate(-14)" />
            </>
          )}

          {/* Cranium */}
          <ellipse cx={2 * s} cy={0} rx={24 * s} ry={22 * s} fill={baseFur} stroke={OUTLINE} strokeWidth={sw} />
          <ellipse cx={8 * s} cy={6 * s} rx={14 * s} ry={11 * s} fill={bellyColor} />

          {/* Eyes */}
          <SvgEyes
            eyeY={-5 * s}
            spacing={9.5 * s}
            radius={5.2 * s}
            style={character.rig.eyeStyle}
            emotion={emotion}
            timeSec={timeSec}
            lookX={lookAtOffsetX + 0.8}
            lookY={0}
            accentColor={character.rig.accentColor}
            s={s * 0.86}
          />

          {/* Nose / Beak */}
          {species === "bird" ? (
            <polygon
              points={`${10 * s},0 ${24 * s},${4 * s} ${10 * s},${9 * s}`}
              fill="#F59E0B"
              stroke={OUTLINE}
              strokeWidth={sw * 0.9}
              strokeLinejoin="round"
            />
          ) : (
            <ellipse
              cx={14 * s}
              cy={3 * s}
              rx={4.6 * s}
              ry={3.4 * s}
              fill={species === "rat" || species === "mouse" ? "#F472B6" : "#0F172A"}
            />
          )}

          {/* Viseme Mouth */}
          <SvgVisemeMouth cx={9 * s} cy={12 * s} viseme={viseme} emotion={emotion} s={s * 0.72} />
        </g>

        {/* Front Articulated Arm / Wing */}
        {species === "bird" ? (
          <ellipse
            cx={bodyW * 0.25}
            cy={shoulderY + 14 * s}
            rx={11 * s}
            ry={20 * s}
            fill={shadeHex(baseFur, 10)}
            stroke={OUTLINE}
            strokeWidth={sw}
            transform={`rotate(${pose === "excited" || pose === "wave" ? -42 : -10}, ${bodyW * 0.25}, ${shoulderY})`}
          />
        ) : (
          <g>
            <polyline
              points={`${shoulderFront.x},${shoulderFront.y} ${frontArmIK.joint.x},${frontArmIK.joint.y} ${frontArmIK.end.x},${frontArmIK.end.y}`}
              fill="none"
              stroke={baseFur}
              strokeWidth={11 * s}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <polyline
              points={`${shoulderFront.x},${shoulderFront.y} ${frontArmIK.joint.x},${frontArmIK.joint.y} ${frontArmIK.end.x},${frontArmIK.end.y}`}
              fill="none"
              stroke={OUTLINE}
              strokeWidth={sw * 0.85}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={0.35}
            />
            <circle cx={frontArmIK.end.x} cy={frontArmIK.end.y} r={6.2 * s} fill={bellyColor} stroke={OUTLINE} strokeWidth={sw * 0.9} />
          </g>
        )}

        {heldProp && (
          <SvgHeldProp
            propName={heldProp}
            handX={frontArmIK.end.x + 4 * s}
            handY={frontArmIK.end.y - 2 * s}
            s={s}
            customProps={customProps}
            timeSec={timeSec}
            beatAction={beatAction}
            beatProgress={beatProgress}
          />
        )}
      </g>
    </g>
  );
};

// ============================================================================
// ARTICULATED HUMAN & ROBOT SVG RIG (ZERO SPEECH BOUNCE, REAL ACTING)
// ============================================================================

export const SvgCharacterRig: React.FC<SvgCharacterRigProps> = (props) => {
  const {
    character,
    x,
    groundY,
    scale,
    facing,
    pose,
    emotion,
    viseme,
    timeSec,
    isSpeaking = false,
    viewAngle = character.rig.defaultView ?? "three_quarter",
    lookAtOffsetX = 0,
    beatAction,
    heldProp,
    sitOffsetY = 0,
    reachTarget,
    customProps,
    beatProgress = 0.5,
  } = props;

  const species = inferCharacterSpecies(character);
  if (species !== "human" && species !== "robot") {
    return <SvgAnimalRig {...props} species={species} />;
  }

  const rig = character.rig;
  const s = scale * rig.heightScale;
  const flip = facing === "left" ? -1 : 1;
  const sw = Math.max(1.6, 2.3 * s);
  const isRobot = species === "robot";

  const shoulderRatio = rig.pivots?.shoulderWidthRatio ?? 1;
  const armLenScale = rig.pivots?.armLengthScale ?? 1;
  const legLenScale = rig.pivots?.legLengthScale ?? 1;
  const neckShift = rig.pivots?.neckYOffset ?? 0;

  const torsoW =
    (rig.bodyShape === "broad"
      ? 68
      : rig.bodyShape === "slim"
      ? 48
      : rig.bodyShape === "compact"
      ? 56
      : 58) *
    s *
    shoulderRatio;
  const torsoH = (rig.bodyShape === "compact" ? 68 : 84) * s;
  const legH = (rig.bodyShape === "compact" ? 46 : 60) * s * legLenScale;

  // Grounded gait and action-specific body mechanics; all values are frame deterministic.
  const breathY = Math.sin(timeSec * 2.15) * 1.4 * s;
  const isWalking = pose === "walk" || beatAction === "walk" || beatAction === "run";
  const gait = getGaitFrame(timeSec, isWalking ? (beatAction === "run" ? "run" : "walk") : undefined);
  const acting = getActingMotion(beatAction, beatProgress, timeSec, emotion, isSpeaking);

  const hipY = -legH + sitOffsetY + acting.crouch * legH * 0.24 - (gait.rootLift + acting.rootLift) * s;
  const shoulderY = hipY - torsoH + 14 * s + breathY - acting.shoulderLift * s;
  const headCenterY = hipY - torsoH - 36 * s + neckShift * s + breathY * 0.7 - acting.shoulderLift * s * 0.35;

  // Conversational hand gesture when speaking & no external beat target
  const speakHandTarget: Point2D | null =
    isSpeaking && !reachTarget && !beatAction
      ? {
          x: torsoW * 0.62 + Math.sin(timeSec * 4.8) * 9 * s,
          y: shoulderY + 26 * s + Math.cos(timeSec * 3.9) * 8 * s,
        }
      : null;

  const armTargets = computeArmTargets(
    pose,
    beatAction,
    timeSec,
    s,
    shoulderY,
    torsoW,
    viewAngle,
    reachTarget ?? speakHandTarget,
    beatProgress
  );

  const upperArmL = 33 * s * armLenScale;
  const foreArmL = 31 * s * armLenScale;
  const backShoulder: Point2D = { x: -torsoW * 0.44, y: shoulderY + 4 * s };
  const frontShoulder: Point2D = { x: torsoW * 0.44, y: shoulderY + 4 * s };

  const backIK = solveTwoBoneIK(backShoulder, armTargets.backHandTarget, upperArmL, foreArmL, armTargets.backBend);
  const frontIK = solveTwoBoneIK(frontShoulder, armTargets.frontHandTarget, upperArmL, foreArmL, armTargets.frontBend);

  // Two-bone leg IK so feet stay planted or bend naturally while sitting
  const thighL = legH * 0.52;
  const shinL = legH * 0.52;
  const backHip: Point2D = { x: -torsoW * 0.2, y: hipY };
  const frontHip: Point2D = { x: torsoW * 0.2, y: hipY };

  const sitKneePush = sitOffsetY > 4 ? 22 * s : 0;
  const backFootTarget: Point2D = {
    x: -torsoW * 0.22 + sitKneePush + gait.backFoot.x * s,
    y: -3 * s + gait.backFoot.y * s,
  };
  const frontFootTarget: Point2D = {
    x: torsoW * 0.22 + sitKneePush + gait.frontFoot.x * s,
    y: -3 * s + gait.frontFoot.y * s,
  };

  const backLegIK = solveTwoBoneIK(backHip, backFootTarget, thighL, shinL, -1);
  const frontLegIK = solveTwoBoneIK(frontHip, frontFootTarget, thighL, shinL, -1);

  const leanDeg = acting.leanDeg + (isWalking ? gait.leanDeg : 0);
  const upperBodyRotation = leanDeg + acting.torsoTwistDeg;
  const headNodDeg = acting.headTiltDeg;

  const sleeveColor = shadeHex(rig.outfitColor, 8);
  const trouserColor = "#1E293B";
  const shoeColor = "#0F172A";
  const faceFill = isRobot ? "#CBD5E1" : rig.skinColor;
  const gazeX = lookAtOffsetX + (viewAngle === "three_quarter" ? 1.8 : 0);

  return (
    <g transform={`translate(${x}, ${groundY}) scale(${flip}, 1)`}>
      <CharacterShaderDefs />
      {/* Grounded contact shadow */}
      <ellipse cx={0} cy={4 * s} rx={torsoW * 0.7} ry={10 * s} fill="rgba(0,0,0,0.3)" />

      {/* Articulated Legs */}
      {[backLegIK, frontLegIK].map((leg, lIdx) => (
        <g key={lIdx}>
          <polyline
            points={`${lIdx === 0 ? backHip.x : frontHip.x},${hipY} ${leg.joint.x},${leg.joint.y} ${leg.end.x},${leg.end.y}`}
            fill="none"
            stroke={lIdx === 0 ? shadeHex(trouserColor, -14) : trouserColor}
            strokeWidth={15 * s}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polyline
            points={`${lIdx === 0 ? backHip.x : frontHip.x},${hipY} ${leg.joint.x},${leg.joint.y} ${leg.end.x},${leg.end.y}`}
            fill="none"
            stroke={OUTLINE}
            strokeWidth={sw * 0.75}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={0.4}
          />
          <ellipse
            cx={leg.end.x + 6 * s}
            cy={leg.end.y}
            rx={13 * s}
            ry={6 * s}
            fill={shoeColor}
            stroke={OUTLINE}
            strokeWidth={sw}
          />
        </g>
      ))}

      {/* Upper Body Group with natural acting lean */}
      <g transform={`rotate(${upperBodyRotation}, 0, ${hipY})`}>
        {/* Back Arm */}
        <g>
          <polyline
            points={`${backShoulder.x},${backShoulder.y} ${backIK.joint.x},${backIK.joint.y} ${backIK.end.x},${backIK.end.y}`}
            fill="none"
            stroke={shadeHex(sleeveColor, -16)}
            strokeWidth={13 * s}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx={backIK.end.x} cy={backIK.end.y} r={7.2 * s} fill={shadeHex(faceFill, -8)} stroke={OUTLINE} strokeWidth={sw * 0.9} />
        </g>

        {/* Torso & Outfit */}
        <path
          d={`M ${-torsoW * 0.45} ${shoulderY} Q 0 ${shoulderY - 10 * s} ${torsoW * 0.45} ${shoulderY} L ${torsoW * 0.48} ${hipY} Q 0 ${hipY + 8 * s} ${-torsoW * 0.48} ${hipY} Z`}
          fill={rig.outfitColor}
          stroke={OUTLINE}
          strokeWidth={sw}
          strokeLinejoin="round"
        />

        {/* Outfit Details */}
        {rig.outfitStyle === "suit" && (
          <>
            <polygon points={`0,${shoulderY + 2 * s} ${-11 * s},${shoulderY + 26 * s} ${11 * s},${shoulderY + 26 * s}`} fill="#F8FAFC" stroke={OUTLINE} strokeWidth={sw * 0.7} />
            <polygon points={`0,${shoulderY + 12 * s} ${-4 * s},${shoulderY + 46 * s} 0,${shoulderY + 54 * s} ${4 * s},${shoulderY + 46 * s}`} fill={rig.accentColor} />
          </>
        )}
        {rig.outfitStyle === "jacket" && (
          <line x1={0} y1={shoulderY + 2 * s} x2={0} y2={hipY + 2 * s} stroke={rig.accentColor} strokeWidth={3 * s} />
        )}
        {rig.outfitStyle === "hoodie" && (
          <rect x={-torsoW * 0.28} y={hipY - 28 * s} width={torsoW * 0.56} height={22 * s} rx={6 * s} fill={shadeHex(rig.outfitColor, -14)} stroke={OUTLINE} strokeWidth={sw * 0.75} />
        )}
        {rig.outfitStyle === "apron" && (
          <rect x={-torsoW * 0.34} y={shoulderY + 18 * s} width={torsoW * 0.68} height={torsoH * 0.72} rx={6 * s} fill="#F8FAFC" stroke={OUTLINE} strokeWidth={sw * 0.85} />
        )}
        {rig.accessory === "scarf" && (
          <rect x={-torsoW * 0.32} y={shoulderY - 8 * s} width={torsoW * 0.64} height={14 * s} rx={7 * s} fill={rig.accentColor} stroke={OUTLINE} strokeWidth={sw * 0.85} />
        )}

        {/* Neck */}
        <rect
          x={-8 * s}
          y={headCenterY + 22 * s}
          width={16 * s}
          height={shoulderY - headCenterY - 12 * s}
          rx={5 * s}
          fill={shadeHex(faceFill, -8)}
          stroke={OUTLINE}
          strokeWidth={sw * 0.8}
        />

        {/* Articulated Head */}
        <g transform={`translate(0, ${headCenterY}) rotate(${headNodDeg})`}>
          {/* Back Ear / Ponytail */}
          {rig.hairStyle === "ponytail" && (
            <path
              d={`M ${-22 * s} ${-8 * s} Q ${-42 * s} ${2 * s} ${-34 * s} ${28 * s}`}
              fill="none"
              stroke={rig.hairColor}
              strokeWidth={14 * s}
              strokeLinecap="round"
            />
          )}
          <circle cx={-28 * s} cy={2 * s} r={6.5 * s} fill={faceFill} stroke={OUTLINE} strokeWidth={sw * 0.85} />

          {/* Head Cranium */}
          {isRobot ? (
            <rect x={-29 * s} y={-28 * s} width={58 * s} height={54 * s} rx={16 * s} fill={faceFill} stroke={OUTLINE} strokeWidth={sw} />
          ) : (
            <ellipse cx={0} cy={0} rx={29 * s} ry={30 * s} fill={faceFill} stroke={OUTLINE} strokeWidth={sw} />
          )}

          {/* Hair / Dome */}
          {rig.hairStyle === "short" && (
            <path
              d={`M ${-30 * s} ${-4 * s} Q ${-28 * s} ${-36 * s} 0 ${-36 * s} Q ${28 * s} ${-36 * s} ${29 * s} ${-6 * s} Q ${10 * s} ${-18 * s} ${-30 * s} ${-4 * s} Z`}
              fill={rig.hairColor}
              stroke={OUTLINE}
              strokeWidth={sw}
            />
          )}
          {rig.hairStyle === "spiky" && (
            <polygon
              points={`${-30 * s},${-4 * s} ${-26 * s},${-32 * s} ${-12 * s},${-24 * s} ${-2 * s},${-42 * s} ${10 * s},${-26 * s} ${24 * s},${-36 * s} ${30 * s},${-6 * s} ${10 * s},${-18 * s}`}
              fill={rig.hairColor}
              stroke={OUTLINE}
              strokeWidth={sw}
              strokeLinejoin="round"
            />
          )}
          {rig.hairStyle === "bob" && (
            <path
              d={`M ${-32 * s} ${14 * s} Q ${-34 * s} ${-38 * s} 0 ${-38 * s} Q ${34 * s} ${-38 * s} ${31 * s} ${10 * s} Q ${22 * s} ${-14 * s} ${-14 * s} ${-14 * s} Q ${-24 * s} ${10 * s} ${-32 * s} ${14 * s} Z`}
              fill={rig.hairColor}
              stroke={OUTLINE}
              strokeWidth={sw}
            />
          )}
          {rig.hairStyle === "curly" && (
            <g fill={rig.hairColor} stroke={OUTLINE} strokeWidth={sw * 0.9}>
              <circle cx={-18 * s} cy={-26 * s} r={12 * s} />
              <circle cx={0} cy={-32 * s} r={13 * s} />
              <circle cx={18 * s} cy={-25 * s} r={12 * s} />
              <circle cx={-26 * s} cy={-12 * s} r={10 * s} />
            </g>
          )}
          {rig.hairStyle === "cap" && (
            <g>
              <path
                d={`M ${-30 * s} ${-10 * s} Q 0 ${-40 * s} ${30 * s} ${-10 * s} Z`}
                fill={rig.accentColor}
                stroke={OUTLINE}
                strokeWidth={sw}
              />
              <rect x={4 * s} y={-12 * s} width={34 * s} height={7 * s} rx={3.5 * s} fill={shadeHex(rig.accentColor, -14)} stroke={OUTLINE} strokeWidth={sw} />
            </g>
          )}
          {rig.hairStyle === "ponytail" && (
            <path
              d={`M ${-29 * s} ${-6 * s} Q 0 ${-38 * s} ${29 * s} ${-6 * s} Q ${8 * s} ${-18 * s} ${-29 * s} ${-6 * s} Z`}
              fill={rig.hairColor}
              stroke={OUTLINE}
              strokeWidth={sw}
            />
          )}
          {(rig.hairStyle === "robot_dome" || rig.accessory === "antenna") && (
            <g>
              <line x1={0} y1={-30 * s} x2={0} y2={-46 * s} stroke={OUTLINE} strokeWidth={3 * s} />
              <circle cx={0} cy={-48 * s} r={5 * s} fill={rig.accentColor} stroke={OUTLINE} strokeWidth={sw * 0.8} />
            </g>
          )}

          {/* Expressive Eyes */}
          <SvgEyes
            eyeY={-3 * s}
            spacing={10.5 * s}
            radius={5.5 * s}
            style={rig.eyeStyle}
            emotion={emotion}
            timeSec={timeSec}
            lookX={gazeX}
            lookY={0}
            accentColor={rig.accentColor}
            s={s}
          />

          {/* Nose */}
          <path
            d={`M ${gazeX * 1.4 * s} ${2 * s} Q ${gazeX * 1.4 * s + 4 * s} ${6 * s} ${gazeX * 1.4 * s} ${8 * s}`}
            fill="none"
            stroke={shadeHex(faceFill, -24)}
            strokeWidth={2 * s}
            strokeLinecap="round"
          />

          {/* Lip-synced Viseme Mouth */}
          <SvgVisemeMouth cx={gazeX * 1.2 * s} cy={15 * s} viseme={viseme} emotion={emotion} s={s} />

          {/* Headphones */}
          {rig.accessory === "headphones" && (
            <g>
              <path d={`M ${-31 * s} 0 A ${31 * s} ${31 * s} 0 0 1 ${31 * s} 0`} fill="none" stroke="#1E293B" strokeWidth={5 * s} />
              <rect x={-35 * s} y={-8 * s} width={9 * s} height={18 * s} rx={4 * s} fill={rig.accentColor} stroke={OUTLINE} strokeWidth={sw * 0.8} />
              <rect x={26 * s} y={-8 * s} width={9 * s} height={18 * s} rx={4 * s} fill={rig.accentColor} stroke={OUTLINE} strokeWidth={sw * 0.8} />
            </g>
          )}
        </g>

        {/* Front Arm (IK) + Handheld Prop */}
        <g>
          <polyline
            points={`${frontShoulder.x},${frontShoulder.y} ${frontIK.joint.x},${frontIK.joint.y} ${frontIK.end.x},${frontIK.end.y}`}
            fill="none"
            stroke={sleeveColor}
            strokeWidth={13 * s}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polyline
            points={`${frontShoulder.x},${frontShoulder.y} ${frontIK.joint.x},${frontIK.joint.y} ${frontIK.end.x},${frontIK.end.y}`}
            fill="none"
            stroke={OUTLINE}
            strokeWidth={sw * 0.75}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={0.4}
          />
          <circle cx={frontIK.end.x} cy={frontIK.end.y} r={7.6 * s} fill={faceFill} stroke={OUTLINE} strokeWidth={sw * 0.9} />
          {heldProp && (
            <SvgHeldProp
              propName={heldProp}
              handX={frontIK.end.x + 4 * s}
              handY={frontIK.end.y - 3 * s}
              s={s}
              customProps={customProps}
              timeSec={timeSec}
              beatAction={beatAction}
              beatProgress={beatProgress}
            />
          )}
        </g>
      </g>
    </g>
  );
};

// ============================================================================
// STANDALONE SVG PORTRAIT COMPONENT (USED IN CAST STUDIO)
// ============================================================================

export const SvgCharacterPortrait: React.FC<{
  character: Character;
  pose?: CharacterPose;
  emotion?: CharacterEmotion;
  viseme?: VisemeShape;
  viewAngle?: ViewAngle;
  heldProp?: string;
  timeSec?: number;
  width?: number;
  height?: number;
  className?: string;
}> = ({
  character,
  pose = "idle",
  emotion = "happy",
  viseme = "X",
  viewAngle,
  heldProp,
  timeSec = 0,
  width = 360,
  height = 320,
  className = "",
}) => {
  const s = Math.min(width, height) / 235;
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={className}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id={`portraitBg_${character.id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1E293B" />
          <stop offset="100%" stopColor="#0F172A" />
        </linearGradient>
      </defs>
      <rect x={0} y={0} width={width} height={height} fill={`url(#portraitBg_${character.id})`} />
      <SvgCharacterRig
        character={character}
        x={width / 2}
        groundY={height * 0.89}
        scale={s}
        facing="right"
        pose={pose}
        emotion={emotion}
        viseme={viseme}
        timeSec={timeSec}
        isSpeaking={viseme !== "X"}
        viewAngle={viewAngle ?? character.rig.defaultView ?? "front"}
        heldProp={heldProp}
      />
    </svg>
  );
};
