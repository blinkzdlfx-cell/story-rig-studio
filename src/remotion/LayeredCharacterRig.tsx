import React from "react";
import type { Character, CharacterEmotion } from "../types";
import { solveTwoBoneIK, type EvaluatedRigMotion } from "../lib/motionTimeline";
import { shadeHex } from "../lib/propCoordinates";
import { SvgHeldProp } from "./svgPropsAndSets";

// Signature warm dark-plum storybook outline matching high-polish 2D Shorts
const INK = "#341450";

export interface LayeredCharacterRigProps {
  character: Character;
  x: number;
  groundY: number;
  scale: number;
  facing: "left" | "right";
  motion: EvaluatedRigMotion;
  heldProp?: string;
}

const ExpressiveMouth: React.FC<{
  mood: CharacterEmotion;
  s: number;
}> = ({ mood, s }) => {
  switch (mood) {
    case "happy":
      return (
        <g>
          <path
            d={`M ${-9.5 * s} ${-1.5 * s} Q 0 ${11.5 * s} ${9.5 * s} ${-1.5 * s} Z`}
            fill="#5C1D42"
            stroke={INK}
            strokeWidth={2.4 * s}
            strokeLinejoin="round"
          />
          <path
            d={`M ${-4.5 * s} ${4.5 * s} Q 0 ${7.8 * s} ${4.5 * s} ${4.5 * s}`}
            fill="none"
            stroke="#F472B6"
            strokeWidth={2.6 * s}
            strokeLinecap="round"
          />
        </g>
      );
    case "surprised":
      return (
        <ellipse
          cx={0}
          cy={2.8 * s}
          rx={5.8 * s}
          ry={7.4 * s}
          fill="#5C1D42"
          stroke={INK}
          strokeWidth={2.5 * s}
        />
      );
    case "angry":
      // Dramatic teeth-gritting clenched grin like the angry King shot
      return (
        <g>
          <rect
            x={-11 * s}
            y={-2.5 * s}
            width={22 * s}
            height={10.5 * s}
            rx={5 * s}
            fill="#FFFFFF"
            stroke={INK}
            strokeWidth={2.4 * s}
          />
          <line x1={-10.5 * s} y1={2.7 * s} x2={10.5 * s} y2={2.7 * s} stroke={INK} strokeWidth={1.6 * s} />
          <line x1={-4.5 * s} y1={-2.2 * s} x2={-4.5 * s} y2={7.8 * s} stroke={INK} strokeWidth={1.4 * s} />
          <line x1={0} y1={-2.2 * s} x2={0} y2={7.8 * s} stroke={INK} strokeWidth={1.4 * s} />
          <line x1={4.5 * s} y1={-2.2 * s} x2={4.5 * s} y2={7.8 * s} stroke={INK} strokeWidth={1.4 * s} />
        </g>
      );
    case "sad":
      return (
        <path
          d={`M ${-8.5 * s} ${5.5 * s} Q 0 ${-2.5 * s} ${8.5 * s} ${5.5 * s}`}
          fill="none"
          stroke={INK}
          strokeWidth={2.8 * s}
          strokeLinecap="round"
        />
      );
    case "focused":
      return (
        <g>
          <path
            d={`M ${-7.5 * s} ${1 * s} Q 0 ${6.5 * s} ${7.5 * s} ${0.5 * s} Z`}
            fill="#5C1D42"
            stroke={INK}
            strokeWidth={2.2 * s}
            strokeLinejoin="round"
          />
        </g>
      );
    case "neutral":
    default:
      return (
        <path
          d={`M ${-7.5 * s} ${1.8 * s} Q 0 ${6.2 * s} ${7.5 * s} ${1.4 * s}`}
          fill="none"
          stroke={INK}
          strokeWidth={2.6 * s}
          strokeLinecap="round"
        />
      );
  }
};

/**
 * Stylized Quadruped Sheep Rig (curly scalloped wool, red collar + gold bell, crying tear)
 */
const SheepRig: React.FC<{
  character: Character;
  x: number;
  groundY: number;
  s: number;
  facing: "left" | "right";
  motion: EvaluatedRigMotion;
}> = ({ character, x, groundY, s, facing, motion }) => {
  const flip = facing === "left" ? -1 : 1;
  const wool = character.rig.skinColor === "#E8B896" ? "#FAF8F2" : character.rig.skinColor || "#FAF8F2";
  const woolShade = shadeHex(wool, -10);
  const legColor = "#4B3B54";
  const faceColor = "#F0CEB5";
  const bob = motion.hipBounceY * 0.45;
  const step = motion.leftFootOffset.x * 0.55;
  const isSad = motion.mouthMood === "sad";

  return (
    <g transform={`translate(${x + motion.offsetX}, ${groundY})`}>
      <ellipse cx={0} cy={3 * s} rx={58 * s} ry={11 * s} fill="#160B29" opacity={0.34} />
      <g transform={`scale(${flip}, 1) translate(0, ${bob})`}>
        {/* Back legs */}
        <rect x={-34 * s - step} y={-44 * s} width={11 * s} height={44 * s} rx={5 * s} fill={shadeHex(legColor, -14)} stroke={INK} strokeWidth={3.2 * s} />
        <rect x={16 * s + step} y={-44 * s} width={11 * s} height={44 * s} rx={5 * s} fill={shadeHex(legColor, -14)} stroke={INK} strokeWidth={3.2 * s} />
        {/* Front legs */}
        <rect x={-18 * s + step} y={-40 * s} width={12 * s} height={42 * s} rx={5.5 * s} fill={legColor} stroke={INK} strokeWidth={3.2 * s} />
        <rect x={26 * s - step} y={-40 * s} width={12 * s} height={42 * s} rx={5.5 * s} fill={legColor} stroke={INK} strokeWidth={3.2 * s} />

        {/* Fluffy tail */}
        <circle cx={-56 * s} cy={-66 * s} r={14 * s} fill={wool} stroke={INK} strokeWidth={3.4 * s} />

        {/* Scalloped curly wool body */}
        <path
          d={`M ${-48 * s} ${-44 * s}
              C ${-66 * s} ${-50 * s}, ${-64 * s} ${-86 * s}, ${-42 * s} ${-92 * s}
              C ${-34 * s} ${-110 * s}, ${-6 * s} ${-112 * s}, ${8 * s} ${-102 * s}
              C ${26 * s} ${-114 * s}, ${52 * s} ${-100 * s}, ${48 * s} ${-76 * s}
              C ${58 * s} ${-56 * s}, ${42 * s} ${-38 * s}, ${22 * s} ${-42 * s}
              C ${10 * s} ${-34 * s}, ${-18 * s} ${-34 * s}, ${-28 * s} ${-42 * s}
              Z`}
          fill={wool}
          stroke={INK}
          strokeWidth={4 * s}
          strokeLinejoin="round"
        />
        {/* Wool curl texture lines */}
        <path d={`M ${-24 * s} ${-78 * s} A 8 8 0 1 1 ${-10 * s} ${-72 * s}`} fill="none" stroke={woolShade} strokeWidth={3 * s} strokeLinecap="round" />
        <path d={`M ${2 * s} ${-88 * s} A 9 9 0 1 1 ${16 * s} ${-80 * s}`} fill="none" stroke={woolShade} strokeWidth={3 * s} strokeLinecap="round" />
        <path d={`M ${-6 * s} ${-58 * s} A 8 8 0 1 1 ${10 * s} ${-56 * s}`} fill="none" stroke={woolShade} strokeWidth={3 * s} strokeLinecap="round" />

        {/* Head */}
        <g transform={`translate(${48 * s}, ${-82 * s}) rotate(${motion.headTiltDeg * 0.6})`}>
          {/* Red Collar + Gold Bell */}
          <path d={`M ${-16 * s} ${14 * s} Q ${2 * s} ${28 * s} ${18 * s} ${12 * s}`} fill="none" stroke="#EF4444" strokeWidth={11 * s} strokeLinecap="round" />
          <path d={`M ${-16 * s} ${14 * s} Q ${2 * s} ${28 * s} ${18 * s} ${12 * s}`} fill="none" stroke={INK} strokeWidth={2.2 * s} strokeLinecap="round" opacity={0.45} />
          <g transform={`translate(${10 * s}, ${28 * s})`}>
            <polygon points={`${-9 * s},${10 * s} ${9 * s},${10 * s} ${6 * s},${-8 * s} ${-6 * s},${-8 * s}`} fill="#FACC15" stroke={INK} strokeWidth={2.8 * s} strokeLinejoin="round" />
            <circle cx={0} cy={12 * s} r={4 * s} fill="#CA8A04" stroke={INK} strokeWidth={2 * s} />
          </g>

          {/* Back Ear */}
          <ellipse cx={-12 * s} cy={-4 * s} rx={14 * s} ry={7 * s} transform={`rotate(-24, ${-12 * s}, ${-4 * s})`} fill="#E8B69B" stroke={INK} strokeWidth={3 * s} />
          {/* Head oval */}
          <path
            d={`M ${-12 * s} ${-18 * s} Q ${18 * s} ${-24 * s} ${44 * s} ${2 * s} Q ${48 * s} ${16 * s} ${26 * s} ${20 * s} Q ${-6 * s} ${22 * s} ${-16 * s} ${4 * s} Z`}
            fill={faceColor}
            stroke={INK}
            strokeWidth={3.8 * s}
            strokeLinejoin="round"
          />
          {/* Blush */}
          <ellipse cx={16 * s} cy={8 * s} rx={8 * s} ry={5 * s} fill="#F43F5E" opacity={0.28} />
          {/* Nose */}
          <ellipse cx={42 * s} cy={6 * s} rx={5.5 * s} ry={4 * s} fill="#9F4548" stroke={INK} strokeWidth={2 * s} />
          {/* Mouth */}
          <path
            d={isSad ? `M ${22 * s} ${15 * s} Q ${30 * s} ${10 * s} ${38 * s} ${14 * s}` : `M ${24 * s} ${12 * s} Q ${31 * s} ${17 * s} ${38 * s} ${12 * s}`}
            fill="none"
            stroke={INK}
            strokeWidth={2.6 * s}
            strokeLinecap="round"
          />
          {/* Big sparkling eye */}
          <ellipse cx={14 * s} cy={-2 * s} rx={7.5 * s} ry={9.5 * s} fill="#FFFFFF" stroke={INK} strokeWidth={2.8 * s} />
          <circle cx={16 * s} cy={-1 * s} r={5 * s} fill="#1E102E" />
          <circle cx={18 * s} cy={-4 * s} r={2.3 * s} fill="#FFFFFF" />
          <circle cx={13.5 * s} cy={1.5 * s} r={1.2 * s} fill="#FFFFFF" />
          {/* Glistening blue tear if sad */}
          {isSad && (
            <path
              d={`M ${6 * s} ${4 * s} Q ${14 * s} ${14 * s} ${22 * s} ${4 * s} Q ${14 * s} ${8 * s} ${6 * s} ${4 * s} Z`}
              fill="#38BDF8"
              stroke="#0284C7"
              strokeWidth={1.2 * s}
            />
          )}
          {/* Wool tuft on head */}
          <path
            d={`M ${-18 * s} ${-16 * s} C ${-24 * s} ${-34 * s}, ${-2 * s} ${-40 * s}, ${8 * s} ${-26 * s} C ${18 * s} ${-26 * s}, ${16 * s} ${-10 * s}, ${2 * s} ${-10 * s} Z`}
            fill={wool}
            stroke={INK}
            strokeWidth={3.4 * s}
            strokeLinejoin="round"
          />
        </g>
      </g>
    </g>
  );
};

/**
 * Stylized Quadruped Dog / Wolf Rig (matching crisp dark-plum outlined Shorts)
 */
const CanineRig: React.FC<{
  character: Character;
  x: number;
  groundY: number;
  s: number;
  facing: "left" | "right";
  motion: EvaluatedRigMotion;
  isWolf?: boolean;
}> = ({ character, x, groundY, s, facing, motion, isWolf = false }) => {
  const flip = facing === "left" ? -1 : 1;
  const fur = isWolf ? "#1E1630" : character.rig.outfitColor || "#3B4052";
  const chest = isWolf ? "#2F234A" : "#F8FAFC";
  const collar = character.rig.accentColor || "#2DD4BF";
  const bob = motion.hipBounceY * 0.4;
  const step = motion.leftFootOffset.x * 0.5;

  return (
    <g transform={`translate(${x + motion.offsetX}, ${groundY})`}>
      <ellipse cx={0} cy={3 * s} rx={54 * s} ry={10 * s} fill="#160B29" opacity={0.34} />
      <g transform={`scale(${flip}, 1) translate(0, ${bob})`}>
        {/* Bushy Tail */}
        <path
          d={`M ${-46 * s} ${-56 * s} Q ${-78 * s} ${-72 * s} ${-70 * s} ${-96 * s} Q ${-50 * s} ${-82 * s} ${-38 * s} ${-62 * s} Z`}
          fill={fur}
          stroke={INK}
          strokeWidth={3.4 * s}
          strokeLinejoin="round"
        />
        {/* Legs */}
        <rect x={-38 * s - step} y={-40 * s} width={11 * s} height={42 * s} rx={4 * s} fill={shadeHex(fur, -14)} stroke={INK} strokeWidth={3 * s} />
        <rect x={16 * s + step} y={-40 * s} width={11 * s} height={42 * s} rx={4 * s} fill={shadeHex(fur, -14)} stroke={INK} strokeWidth={3 * s} />
        <rect x={-22 * s + step} y={-38 * s} width={12 * s} height={40 * s} rx={4 * s} fill={chest} stroke={INK} strokeWidth={3 * s} />
        <rect x={28 * s - step} y={-38 * s} width={12 * s} height={40 * s} rx={4 * s} fill={chest} stroke={INK} strokeWidth={3 * s} />

        {/* Sleek Body */}
        <path
          d={`M ${-46 * s} ${-58 * s} Q ${-10 * s} ${-76 * s} ${38 * s} ${-64 * s} Q ${50 * s} ${-48 * s} ${32 * s} ${-34 * s} L ${-34 * s} ${-36 * s} Q ${-52 * s} ${-44 * s} ${-46 * s} ${-58 * s} Z`}
          fill={fur}
          stroke={INK}
          strokeWidth={3.6 * s}
          strokeLinejoin="round"
        />
        <path d={`M ${6 * s} ${-60 * s} Q ${36 * s} ${-56 * s} ${30 * s} ${-36 * s} L ${2 * s} ${-36 * s} Z`} fill={chest} />

        {/* Head */}
        <g transform={`translate(${42 * s}, ${-68 * s}) rotate(${motion.headTiltDeg * 0.5})`}>
          {!isWolf && (
            <path d={`M ${-14 * s} ${10 * s} Q ${2 * s} ${22 * s} ${16 * s} ${6 * s}`} fill="none" stroke={collar} strokeWidth={9 * s} strokeLinecap="round" />
          )}
          {/* Ears */}
          <polygon points={`${-12 * s},${-14 * s} ${-18 * s},${-42 * s} ${2 * s},${-20 * s}`} fill={fur} stroke={INK} strokeWidth={3.2 * s} strokeLinejoin="round" />
          <polygon points={`${0 * s},${-16 * s} ${4 * s},${-42 * s} ${16 * s},${-16 * s}`} fill={fur} stroke={INK} strokeWidth={3.2 * s} strokeLinejoin="round" />
          {/* Snout & Head */}
          <path
            d={`M ${-14 * s} ${-14 * s} Q ${14 * s} ${-24 * s} ${46 * s} ${2 * s} Q ${52 * s} ${12 * s} ${22 * s} ${14 * s} Q ${-10 * s} ${16 * s} ${-18 * s} ${2 * s} Z`}
            fill={isWolf ? fur : chest}
            stroke={INK}
            strokeWidth={3.4 * s}
            strokeLinejoin="round"
          />
          {!isWolf && (
            <path d={`M ${-14 * s} ${-14 * s} Q ${6 * s} ${-22 * s} ${20 * s} ${-6 * s} Q ${2 * s} ${2 * s} ${-14 * s} ${-4 * s} Z`} fill={fur} />
          )}
          <circle cx={46 * s} cy={4 * s} r={4.5 * s} fill={isWolf ? "#09040F" : INK} />
          {/* Eye */}
          <ellipse cx={14 * s} cy={-4 * s} rx={5.5 * s} ry={6.5 * s} fill={isWolf ? "#FACC15" : "#FFFFFF"} stroke={INK} strokeWidth={2.2 * s} />
          <circle cx={15.5 * s} cy={-3.5 * s} r={3 * s} fill={INK} />
          <circle cx={16.5 * s} cy={-5 * s} r={1.2 * s} fill="#FFFFFF" />
        </g>
      </g>
    </g>
  );
};

/**
 * Depth-sorted, charming bold-plum-outlined storybook 2D character rig.
 * Big expressive head, rich cultural/story outfits, multi-state faces (awe, angry teeth, tears, happy arcs),
 * full back view for over-the-shoulder shots, plus stylized sheep & dog/wolf rigs.
 */
export const LayeredCharacterRig: React.FC<LayeredCharacterRigProps> = ({
  character,
  x,
  groundY,
  scale,
  facing,
  motion,
  heldProp,
}) => {
  const { rig } = character;
  const s = scale * (rig.heightScale || 1);
  const species = rig.species || "human";

  if (species === "sheep") {
    return <SheepRig character={character} x={x} groundY={groundY} s={s} facing={facing} motion={motion} />;
  }
  if (species === "dog" || species === "wolf") {
    return <CanineRig character={character} x={x} groundY={groundY} s={s} facing={facing} motion={motion} isWolf={species === "wolf"} />;
  }

  const flip = facing === "left" ? -1 : 1;
  const isBackView = motion.viewAngle === "back";
  const isThreeQ = motion.viewAngle === "three_quarter";
  const isRobe = rig.outfitStyle === "royal_robe" || rig.outfitStyle === "robe" || rig.outfitStyle === "spotted_dress";

  const widthMul =
    rig.bodyShape === "slim"
      ? 0.92
      : rig.bodyShape === "broad"
      ? 1.15
      : rig.bodyShape === "compact"
      ? 1.06
      : 1.0;

  // Chibi storybook proportions: big expressive head + compact charming body
  const torsoW = 54 * widthMul * s;
  const torsoH = (isRobe ? 66 : 54) * s;
  const hipY = -36 * s + motion.hipBounceY * 0.85;
  const shoulderY = hipY - torsoH + (isRobe ? 14 : 10) * s;
  const headR = (species === "robot" ? 31 : 34) * s;
  const headCenterY = shoulderY - headR * 0.86 + motion.headBobY * 0.85;

  const skinBase = rig.skinColor || "#B97D56";
  const skinShadow = shadeHex(skinBase, -14);
  const outfitBase = rig.outfitColor || "#DC2626";
  const outfitShadow = shadeHex(outfitBase, -18);
  const outfitHighlight = shadeHex(outfitBase, 16);
  const hairBase = rig.hairColor || "#2B1928";
  const accent = rig.accentColor || "#FACC15";

  const backShoulder = { x: -torsoW * 0.43, y: shoulderY + 4 * s };
  const frontShoulder = { x: torsoW * 0.43, y: shoulderY + 4 * s };
  const upperArmLen = 25 * s;
  const lowerArmLen = 24 * s;

  const backArmIK = solveTwoBoneIK(backShoulder, motion.backHandTarget, upperArmLen, lowerArmLen, motion.backBend);
  const frontArmIK = solveTwoBoneIK(frontShoulder, motion.frontHandTarget, upperArmLen, lowerArmLen, motion.frontBend);

  const backHip = { x: -11 * s, y: hipY + 4 * s };
  const frontHip = { x: 11 * s, y: hipY + 4 * s };
  const legSeg = 20 * s;

  const backFootTarget = { x: backHip.x + motion.leftFootOffset.x, y: -5 * s + motion.leftFootOffset.y };
  const frontFootTarget = { x: frontHip.x + motion.rightFootOffset.x, y: -5 * s + motion.rightFootOffset.y };

  const backLegIK = solveTwoBoneIK(backHip, backFootTarget, legSeg, legSeg, 1);
  const frontLegIK = solveTwoBoneIK(frontHip, frontFootTarget, legSeg, legSeg, 1);

  const eyeShiftX = isThreeQ && !isBackView ? 3.5 * s : 0;
  const eyeSpacing = (isThreeQ ? 12.2 : 13) * s;
  const eyeY = -1 * s;
  const eyeR = 6.2 * s;
  const blinkScaleY = Math.max(0.14, 1 - motion.blinkAmount);
  const showMustache =
    character.gender === "male" &&
    (rig.hairStyle === "crown" || rig.outfitStyle === "royal_robe" || character.ageGroup === "elder");

  const browTilt =
    motion.mouthMood === "angry"
      ? 20
      : motion.mouthMood === "sad"
      ? -18
      : motion.mouthMood === "focused"
      ? 8
      : 0;
  const browLift = motion.mouthMood === "surprised" ? -5.5 * s : motion.mouthMood === "happy" ? -2.5 * s : 0;

  const pantsColor = shadeHex(outfitBase, -36);

  return (
    <g transform={`translate(${x + motion.offsetX}, ${groundY})`}>
      {/* Soft Ground Contact Shadow */}
      <ellipse
        cx={0}
        cy={3 * s}
        rx={38 * widthMul * s * motion.squashShadowScale}
        ry={9 * s * motion.squashShadowScale}
        fill="#1D0B30"
        opacity={0.34}
      />

      <g transform={`scale(${flip * motion.scaleX}, ${motion.scaleY}) translate(0, ${motion.offsetY})`}>
        {/* Species Tail */}
        {(species === "fox" || species === "cat") && (
          <path
            d={`M ${-torsoW * 0.4} ${hipY} Q ${-58 * s} ${hipY - 14 * s} ${-48 * s} ${hipY - 44 * s}`}
            fill="none"
            stroke={INK}
            strokeWidth={18 * s}
            strokeLinecap="round"
          />
        )}
        {(species === "fox" || species === "cat") && (
          <path
            d={`M ${-torsoW * 0.4} ${hipY} Q ${-58 * s} ${hipY - 14 * s} ${-48 * s} ${hipY - 44 * s}`}
            fill="none"
            stroke={skinBase}
            strokeWidth={12 * s}
            strokeLinecap="round"
          />
        )}

        {/* Back Hair Layer */}
        {rig.hairStyle === "bob" && (
          <path
            d={`M ${-headR * 1.1} ${headCenterY} Q ${-headR * 1.18} ${headCenterY + 32 * s} ${-headR * 0.6} ${headCenterY + 34 * s} L ${headR * 0.6} ${headCenterY + 34 * s} Q ${headR * 1.18} ${headCenterY + 32 * s} ${headR * 1.1} ${headCenterY} Z`}
            fill={shadeHex(hairBase, -10)}
            stroke={INK}
            strokeWidth={3.4 * s}
          />
        )}
        {rig.hairStyle === "ponytail" && (
          <path
            d={`M ${-headR * 0.78} ${headCenterY - 8 * s} Q ${-headR * 1.6} ${headCenterY + 8 * s} ${-headR * 1.2} ${headCenterY + 32 * s}`}
            fill="none"
            stroke={INK}
            strokeWidth={16 * s}
            strokeLinecap="round"
          />
        )}

        {/* Little cute shoes / legs */}
        {!isRobe && (
          <>
            <g strokeLinecap="round" strokeLinejoin="round">
              <path
                d={`M ${backHip.x} ${backHip.y} L ${backLegIK.joint.x} ${backLegIK.joint.y} L ${backLegIK.end.x} ${backLegIK.end.y}`}
                fill="none"
                stroke={INK}
                strokeWidth={19 * s}
              />
              <path
                d={`M ${backHip.x} ${backHip.y} L ${backLegIK.joint.x} ${backLegIK.joint.y} L ${backLegIK.end.x} ${backLegIK.end.y}`}
                fill="none"
                stroke={shadeHex(pantsColor, -10)}
                strokeWidth={13 * s}
              />
              <ellipse cx={backLegIK.end.x + 3 * s} cy={backLegIK.end.y + 4 * s} rx={10 * s} ry={5.5 * s} fill="#F8FAFC" stroke={INK} strokeWidth={2.8 * s} />
            </g>
            <g strokeLinecap="round" strokeLinejoin="round">
              <path
                d={`M ${frontHip.x} ${frontHip.y} L ${frontLegIK.joint.x} ${frontLegIK.joint.y} L ${frontLegIK.end.x} ${frontLegIK.end.y}`}
                fill="none"
                stroke={INK}
                strokeWidth={19 * s}
              />
              <path
                d={`M ${frontHip.x} ${frontHip.y} L ${frontLegIK.joint.x} ${frontLegIK.joint.y} L ${frontLegIK.end.x} ${frontLegIK.end.y}`}
                fill="none"
                stroke={pantsColor}
                strokeWidth={13 * s}
              />
              <ellipse cx={frontLegIK.end.x + 4 * s} cy={frontLegIK.end.y + 4 * s} rx={10.5 * s} ry={5.5 * s} fill="#F8FAFC" stroke={INK} strokeWidth={2.8 * s} />
            </g>
          </>
        )}
        {isRobe && (
          <g>
            <ellipse cx={-12 * s} cy={-4 * s} rx={11 * s} ry={5.5 * s} fill="#FAF5EB" stroke={INK} strokeWidth={2.8 * s} />
            <ellipse cx={12 * s} cy={-4 * s} rx={11 * s} ry={5.5 * s} fill="#FAF5EB" stroke={INK} strokeWidth={2.8 * s} />
          </g>
        )}

        {/* Back Arm (in back view put arms akimbo on hips for dramatic stance!) */}
        {!isBackView && (
          <g strokeLinecap="round" strokeLinejoin="round">
            <path
              d={`M ${backShoulder.x} ${backShoulder.y} L ${backArmIK.joint.x} ${backArmIK.joint.y} L ${backArmIK.end.x} ${backArmIK.end.y}`}
              fill="none"
              stroke={INK}
              strokeWidth={18 * s}
            />
            <path
              d={`M ${backShoulder.x} ${backShoulder.y} L ${backArmIK.joint.x} ${backArmIK.joint.y} L ${backArmIK.end.x} ${backArmIK.end.y}`}
              fill="none"
              stroke={outfitShadow}
              strokeWidth={11.5 * s}
            />
            <circle cx={backArmIK.end.x} cy={backArmIK.end.y} r={7.2 * s} fill={skinShadow} stroke={INK} strokeWidth={2.8 * s} />
          </g>
        )}

        {/* Torso + Upper Body Group */}
        <g transform={`rotate(${motion.torsoLeanDeg * 0.7}, 0, ${hipY})`}>
          {/* Body / Robe / Spotted Dress */}
          {isRobe ? (
            <path
              d={`M ${-torsoW * 0.48} ${shoulderY} Q 0 ${shoulderY - 8 * s} ${torsoW * 0.48} ${shoulderY} L ${torsoW * 0.66} ${-8 * s} Q 0 ${-2 * s} ${-torsoW * 0.66} ${-8 * s} Z`}
              fill={outfitBase}
              stroke={INK}
              strokeWidth={3.6 * s}
              strokeLinejoin="round"
            />
          ) : (
            <rect
              x={-torsoW / 2}
              y={shoulderY}
              width={torsoW}
              height={torsoH}
              rx={19 * s}
              fill={outfitBase}
              stroke={INK}
              strokeWidth={3.6 * s}
            />
          )}

          {/* Soft Cel Highlight */}
          <path
            d={`M ${-torsoW * 0.36} ${shoulderY + 10 * s} Q ${-torsoW * 0.4} ${shoulderY + torsoH * 0.45} ${-torsoW * 0.36} ${shoulderY + torsoH * 0.8}`}
            fill="none"
            stroke={outfitHighlight}
            strokeWidth={4.5 * s}
            strokeLinecap="round"
            opacity={0.45}
          />

          {/* Outfit Details (front view) */}
          {!isBackView && rig.outfitStyle === "royal_robe" && (
            <g>
              {/* Gold center panel with coral diamonds like the King/Royal Advisor */}
              <rect x={-11 * s} y={shoulderY + 2 * s} width={22 * s} height={torsoH - 2 * s} fill={accent} stroke={INK} strokeWidth={2.2 * s} />
              <polygon points={`0,${shoulderY + 12 * s} ${6 * s},${shoulderY + 20 * s} 0,${shoulderY + 28 * s} ${-6 * s},${shoulderY + 20 * s}`} fill="#DC2626" stroke={INK} strokeWidth={1.6 * s} />
              <polygon points={`0,${shoulderY + 34 * s} ${6 * s},${shoulderY + 42 * s} 0,${shoulderY + 50 * s} ${-6 * s},${shoulderY + 42 * s}`} fill="#DC2626" stroke={INK} strokeWidth={1.6 * s} />
            </g>
          )}
          {!isBackView && rig.outfitStyle === "spotted_dress" && (
            <g fill="#FFFFFF" opacity={0.85}>
              <circle cx={-12 * s} cy={shoulderY + 22 * s} r={3.5 * s} />
              <circle cx={10 * s} cy={shoulderY + 18 * s} r={3 * s} />
              <circle cx={-2 * s} cy={shoulderY + 36 * s} r={3.4 * s} />
              <circle cx={-18 * s} cy={shoulderY + 44 * s} r={3.2 * s} />
              <circle cx={16 * s} cy={shoulderY + 40 * s} r={3.6 * s} />
            </g>
          )}
          {!isBackView && rig.outfitStyle === "robe" && (
            <path
              d={`M ${-12 * s} ${shoulderY + 2 * s} L 0 ${shoulderY + 18 * s} L ${12 * s} ${shoulderY + 2 * s}`}
              fill="none"
              stroke={accent}
              strokeWidth={4 * s}
              strokeLinejoin="round"
            />
          )}
          {!isBackView && rig.outfitStyle === "suit" && (
            <g>
              <path d={`M ${-9 * s} ${shoulderY + 2 * s} L 0 ${shoulderY + 32 * s} L ${9 * s} ${shoulderY + 2 * s}`} fill="#F8FAFC" stroke={INK} strokeWidth={1.8 * s} />
              <polygon points={`${-11 * s},${shoulderY + 2 * s} 0,${shoulderY + 8 * s} ${-11 * s},${shoulderY + 14 * s}`} fill={accent} stroke={INK} strokeWidth={1.8 * s} />
              <polygon points={`${11 * s},${shoulderY + 2 * s} 0,${shoulderY + 8 * s} ${11 * s},${shoulderY + 14 * s}`} fill={accent} stroke={INK} strokeWidth={1.8 * s} />
            </g>
          )}
          {!isBackView && rig.outfitStyle === "jacket" && (
            <g>
              <line x1={0} y1={shoulderY + 3 * s} x2={0} y2={shoulderY + torsoH - 3 * s} stroke={accent} strokeWidth={4 * s} />
            </g>
          )}
          {!isBackView && rig.outfitStyle === "apron" && (
            <rect
              x={-torsoW * 0.34}
              y={shoulderY + 16 * s}
              width={torsoW * 0.68}
              height={torsoH - 16 * s}
              rx={8 * s}
              fill={accent}
              stroke={INK}
              strokeWidth={2.6 * s}
            />
          )}

          {/* Chunky Coral & Gold Bead Necklace */}
          {!isBackView && (rig.accessory === "beads" || rig.outfitStyle === "royal_robe") && (
            <g>
              {[-18, -12, -6, 0, 6, 12, 18].map((dx, i) => (
                <circle
                  key={`b1_${i}`}
                  cx={dx * s}
                  cy={shoulderY + (7 + Math.abs(dx) * -0.18 + 3) * s}
                  r={4.2 * s}
                  fill={i % 2 === 0 ? "#F97316" : "#FACC15"}
                  stroke={INK}
                  strokeWidth={1.8 * s}
                />
              ))}
              {[-12, -6, 0, 6, 12].map((dx, i) => (
                <circle
                  key={`b2_${i}`}
                  cx={dx * s}
                  cy={shoulderY + (15 + Math.abs(dx) * -0.18 + 3) * s}
                  r={4.2 * s}
                  fill={i % 2 === 0 ? "#FACC15" : "#EF4444"}
                  stroke={INK}
                  strokeWidth={1.8 * s}
                />
              ))}
            </g>
          )}
          {!isBackView && rig.accessory === "scarf" && (
            <g>
              <rect x={-20 * s} y={shoulderY - 4 * s} width={40 * s} height={12 * s} rx={6 * s} fill={accent} stroke={INK} strokeWidth={2.8 * s} />
              <path d={`M ${6 * s} ${shoulderY + 6 * s} L ${16 * s} ${shoulderY + 26 * s} L ${4 * s} ${shoulderY + 28 * s} L ${0} ${shoulderY + 6 * s} Z`} fill={shadeHex(accent, -10)} stroke={INK} strokeWidth={2.4 * s} />
            </g>
          )}
          {!isBackView && rig.accessory === "bow" && (
            <g transform={`translate(0, ${shoulderY + 6 * s})`}>
              <polygon points={`${-12 * s},${-7 * s} 0,0 ${-12 * s},${7 * s}`} fill={accent} stroke={INK} strokeWidth={2.2 * s} />
              <polygon points={`${12 * s},${-7 * s} 0,0 ${12 * s},${7 * s}`} fill={accent} stroke={INK} strokeWidth={2.2 * s} />
              <circle cx={0} cy={0} r={4 * s} fill={shadeHex(accent, 18)} stroke={INK} strokeWidth={2 * s} />
            </g>
          )}

          {/* Back-view arms akimbo on hips (exact advisor pose from throne room shot!) */}
          {isBackView && (
            <g strokeLinecap="round" strokeLinejoin="round">
              <path d={`M ${-torsoW * 0.45} ${shoulderY + 6 * s} L ${-torsoW * 0.78} ${shoulderY + 26 * s} L ${-torsoW * 0.44} ${hipY - 2 * s}`} fill="none" stroke={INK} strokeWidth={18 * s} />
              <path d={`M ${-torsoW * 0.45} ${shoulderY + 6 * s} L ${-torsoW * 0.78} ${shoulderY + 26 * s} L ${-torsoW * 0.44} ${hipY - 2 * s}`} fill="none" stroke={outfitBase} strokeWidth={11.5 * s} />
              <circle cx={-torsoW * 0.42} cy={hipY - 1 * s} r={7 * s} fill={skinBase} stroke={INK} strokeWidth={2.8 * s} />
              <path d={`M ${torsoW * 0.45} ${shoulderY + 6 * s} L ${torsoW * 0.78} ${shoulderY + 26 * s} L ${torsoW * 0.44} ${hipY - 2 * s}`} fill="none" stroke={INK} strokeWidth={18 * s} />
              <path d={`M ${torsoW * 0.45} ${shoulderY + 6 * s} L ${torsoW * 0.78} ${shoulderY + 26 * s} L ${torsoW * 0.44} ${hipY - 2 * s}`} fill="none" stroke={outfitBase} strokeWidth={11.5 * s} />
              <circle cx={torsoW * 0.42} cy={hipY - 1 * s} r={7 * s} fill={skinBase} stroke={INK} strokeWidth={2.8 * s} />
            </g>
          )}

          {/* Articulated Expressive Head Group */}
          <g transform={`translate(0, ${headCenterY}) rotate(${motion.headTiltDeg * 0.65})`}>
            {/* Double Hair Buns behind head */}
            {rig.hairStyle === "buns" && (
              <g>
                <circle cx={-headR * 0.78} cy={-headR * 0.72} r={14 * s} fill={hairBase} stroke={INK} strokeWidth={3.4 * s} />
                <circle cx={headR * 0.78} cy={-headR * 0.72} r={14 * s} fill={hairBase} stroke={INK} strokeWidth={3.4 * s} />
              </g>
            )}

            {/* Cute Rounded Ears */}
            {species === "fox" || species === "cat" ? (
              <g>
                <polygon points={`${-24 * s},${-16 * s} ${-34 * s},${-52 * s} ${-6 * s},${-26 * s}`} fill={skinBase} stroke={INK} strokeWidth={3.4 * s} strokeLinejoin="round" />
                <polygon points={`${24 * s},${-16 * s} ${34 * s},${-52 * s} ${6 * s},${-26 * s}`} fill={skinBase} stroke={INK} strokeWidth={3.4 * s} strokeLinejoin="round" />
                <polygon points={`${-21 * s},${-22 * s} ${-28 * s},${-42 * s} ${-11 * s},${-28 * s}`} fill="#FDE68A" />
                <polygon points={`${21 * s},${-22 * s} ${28 * s},${-42 * s} ${11 * s},${-28 * s}`} fill="#FDE68A" />
              </g>
            ) : species === "rabbit" ? (
              <g>
                <ellipse cx={-12 * s} cy={-44 * s} rx={8 * s} ry={25 * s} fill={skinBase} stroke={INK} strokeWidth={3.4 * s} />
                <ellipse cx={12 * s} cy={-44 * s} rx={8 * s} ry={25 * s} fill={skinBase} stroke={INK} strokeWidth={3.4 * s} />
              </g>
            ) : species === "bear" ? (
              <g>
                <circle cx={-25 * s} cy={-24 * s} r={11 * s} fill={skinBase} stroke={INK} strokeWidth={3.4 * s} />
                <circle cx={25 * s} cy={-24 * s} r={11 * s} fill={skinBase} stroke={INK} strokeWidth={3.4 * s} />
              </g>
            ) : (
              <>
                <circle cx={-headR * 1.03} cy={2 * s} r={8 * s} fill={skinBase} stroke={INK} strokeWidth={3.4 * s} />
                <circle cx={headR * 1.03} cy={2 * s} r={8 * s} fill={skinBase} stroke={INK} strokeWidth={3.4 * s} />
              </>
            )}

            {/* Antenna */}
            {(species === "robot" || rig.accessory === "antenna") && (
              <g>
                <line x1={0} y1={-headR} x2={0} y2={-headR - 16 * s} stroke={INK} strokeWidth={4 * s} />
                <circle cx={0} cy={-headR - 18 * s} r={6.5 * s} fill={accent} stroke={INK} strokeWidth={2.6 * s} />
              </g>
            )}

            {/* Elder Curly Cloud Hair (drawn behind face) */}
            {rig.hairStyle === "elder_curly" && (
              <g fill="#F8FAFC" stroke={INK} strokeWidth={3.6 * s}>
                <circle cx={-headR * 0.85} cy={-headR * 0.45} r={14 * s} />
                <circle cx={headR * 0.85} cy={-headR * 0.45} r={14 * s} />
                <circle cx={-headR * 0.55} cy={-headR * 0.82} r={15 * s} />
                <circle cx={headR * 0.55} cy={-headR * 0.82} r={15 * s} />
                <circle cx={0} cy={-headR * 0.92} r={16 * s} />
                <circle cx={-headR * 0.96} cy={0} r={12 * s} />
                <circle cx={headR * 0.96} cy={0} r={12 * s} />
              </g>
            )}

            {/* Big Rounded Chibi Head */}
            {species === "robot" ? (
              <rect x={-headR} y={-headR * 0.9} width={headR * 2} height={headR * 1.8} rx={15 * s} fill={skinBase} stroke={INK} strokeWidth={3.8 * s} />
            ) : (
              <ellipse cx={0} cy={0} rx={headR * 1.07} ry={headR * 0.95} fill={skinBase} stroke={INK} strokeWidth={3.8 * s} />
            )}

            {/* Soft top specular highlight */}
            <path
              d={`M ${-headR * 0.62} ${-headR * 0.5} Q ${-headR * 0.2} ${-headR * 0.78} ${headR * 0.28} ${-headR * 0.62}`}
              fill="none"
              stroke="#FFFFFF"
              strokeWidth={4 * s}
              strokeLinecap="round"
              opacity={0.32}
            />

            {/* Back View: Solid back of hair */}
            {isBackView ? (
              <path
                d={`M ${-headR * 1.06} ${-2 * s} A ${headR * 1.06} ${headR * 0.95} 0 0 1 ${headR * 1.06} ${-2 * s} Z`}
                fill={hairBase}
                stroke={INK}
                strokeWidth={3.4 * s}
              />
            ) : (
              /* Front Expressive Face */
              <>
                {species !== "robot" && (
                  <g opacity={0.28}>
                    <ellipse cx={eyeShiftX - eyeSpacing * 1.15} cy={8 * s} rx={7 * s} ry={4 * s} fill="#F43F5E" />
                    <ellipse cx={eyeShiftX + eyeSpacing * 1.1} cy={8 * s} rx={7 * s} ry={4 * s} fill="#F43F5E" />
                  </g>
                )}

                <g transform={`translate(${eyeShiftX}, 0)`}>
                  {rig.eyeStyle === "visor" ? (
                    <g>
                      <rect x={-eyeSpacing * 1.45} y={eyeY - 8 * s} width={eyeSpacing * 2.9} height={16 * s} rx={8 * s} fill="#1E102E" stroke={INK} strokeWidth={2.6 * s} />
                      <rect x={-eyeSpacing * 0.9 + motion.lookX * s * 0.7} y={eyeY - 3 * s} width={eyeSpacing * 1.8} height={6 * s} rx={3 * s} fill={accent} />
                    </g>
                  ) : (
                    [-1, 1].map((side) => {
                      const ex = side * eyeSpacing;
                      return (
                        <g key={side}>
                          {/* Expressive Brows */}
                          <path
                            d={`M ${ex - 8 * s} ${eyeY - 12.5 * s + browLift} Q ${ex} ${eyeY - 16 * s + browLift} ${ex + 8 * s} ${eyeY - 12.5 * s + browLift}`}
                            transform={`rotate(${side * browTilt}, ${ex}, ${eyeY - 13 * s + browLift})`}
                            fill="none"
                            stroke={hairBase === "#F8FAFC" ? "#94A3B8" : INK}
                            strokeWidth={3.8 * s}
                            strokeLinecap="round"
                          />

                          {/* Multi-State Storybook Eyes */}
                          {motion.mouthMood === "happy" ? (
                            /* Joyful curved ^ ^ arcs */
                            <path
                              d={`M ${ex - 7.5 * s} ${eyeY + 2 * s} Q ${ex} ${eyeY - 8 * s} ${ex + 7.5 * s} ${eyeY + 2 * s}`}
                              fill="none"
                              stroke={INK}
                              strokeWidth={3.8 * s}
                              strokeLinecap="round"
                            />
                          ) : motion.mouthMood === "sad" ? (
                            /* Watery sad eyes with glistening blue tears */
                            <g>
                              <ellipse cx={ex} cy={eyeY} rx={eyeR * 0.95} ry={eyeR * 1.08} fill="#FFFFFF" stroke={INK} strokeWidth={2.6 * s} />
                              <circle cx={ex} cy={eyeY + 1.5 * s} r={eyeR * 0.62} fill="#1E102E" />
                              <circle cx={ex + 1.8 * s} cy={eyeY - 1.5 * s} r={eyeR * 0.28} fill="#FFFFFF" />
                              <path
                                d={`M ${ex - 5 * s} ${eyeY + 6 * s} Q ${ex} ${eyeY + 11 * s} ${ex + 5 * s} ${eyeY + 6 * s}`}
                                fill="#38BDF8"
                              />
                              <path
                                d={`M ${ex + side * 4 * s} ${eyeY + 9 * s} Q ${ex + side * 8 * s} ${eyeY + 18 * s} ${ex + side * 4 * s} ${eyeY + 21 * s} Q ${ex} ${eyeY + 18 * s} ${ex + side * 4 * s} ${eyeY + 9 * s} Z`}
                                fill="#38BDF8"
                                stroke="#0284C7"
                                strokeWidth={1.2 * s}
                              />
                            </g>
                          ) : (
                            /* Wide sparkling eyes with crisp glossy catchlights */
                            <g transform={`translate(${ex}, ${eyeY}) scale(1, ${blinkScaleY})`}>
                              <ellipse cx={0} cy={0} rx={eyeR * 0.98} ry={eyeR * 1.12} fill="#FFFFFF" stroke={INK} strokeWidth={2.5 * s} />
                              <circle cx={motion.lookX * s * 0.45} cy={motion.lookY * s * 0.45} r={eyeR * 0.62} fill="#1E102E" />
                              <circle cx={motion.lookX * s * 0.45 + 2 * s} cy={motion.lookY * s * 0.45 - 2 * s} r={eyeR * 0.28} fill="#FFFFFF" />
                              <circle cx={motion.lookX * s * 0.45 - 1.6 * s} cy={motion.lookY * s * 0.45 + 1.8 * s} r={eyeR * 0.14} fill="#FFFFFF" />
                            </g>
                          )}
                        </g>
                      );
                    })
                  )}

                  {/* Thick Sunny-Yellow Spectacles OR Classic Glasses */}
                  {(rig.accessory === "yellow_glasses" || rig.eyeStyle === "glasses" || rig.accessory === "glasses") && (
                    <g
                      fill="none"
                      stroke={rig.accessory === "yellow_glasses" ? "#FACC15" : INK}
                      strokeWidth={(rig.accessory === "yellow_glasses" ? 3.8 : 2.6) * s}
                    >
                      <circle cx={-eyeSpacing} cy={eyeY} r={eyeR * 1.72} />
                      <circle cx={eyeSpacing} cy={eyeY} r={eyeR * 1.72} />
                      <line x1={-eyeSpacing + eyeR * 1.72} y1={eyeY} x2={eyeSpacing - eyeR * 1.72} y2={eyeY} />
                    </g>
                  )}

                  {/* Optional Royal Mustache */}
                  {showMustache && (
                    <path
                      d={`M ${-14 * s} ${10 * s} Q ${-6 * s} ${3.5 * s} 0 ${8.5 * s} Q ${6 * s} ${3.5 * s} ${14 * s} ${10 * s}`}
                      fill="none"
                      stroke={INK}
                      strokeWidth={3.8 * s}
                      strokeLinecap="round"
                    />
                  )}

                  {/* Expressive Storybook Mouth */}
                  <g transform={`translate(0, ${showMustache ? 16 * s : 13.5 * s})`}>
                    <ExpressiveMouth mood={motion.mouthMood} s={s} />
                  </g>
                </g>
              </>
            )}

            {/* Front Hair / Crown / Turban / Headwrap */}
            {species !== "robot" && rig.hairStyle !== "fox_ears" && rig.hairStyle !== "elder_curly" && (
              <g>
                {rig.hairStyle === "crown" && (
                  <g>
                    {/* Hair fringe under crown */}
                    <path d={`M ${-headR * 0.96} ${-16 * s} Q 0 ${-28 * s} ${headR * 0.96} ${-16 * s} L ${headR * 0.9} ${-24 * s} L ${-headR * 0.9} ${-24 * s} Z`} fill={hairBase} />
                    {/* Beaded Golden Crown */}
                    <polygon
                      points={`${-28 * s},${-22 * s} ${-36 * s},${-54 * s} ${-14 * s},${-36 * s} 0,${-60 * s} ${14 * s},${-36 * s} ${36 * s},${-54 * s} ${28 * s},${-22 * s}`}
                      fill="#FACC15"
                      stroke={INK}
                      strokeWidth={3.2 * s}
                      strokeLinejoin="round"
                    />
                    <circle cx={-36 * s} cy={-55 * s} r={4.5 * s} fill="#EF4444" stroke={INK} strokeWidth={2 * s} />
                    <circle cx={0} cy={-61 * s} r={5 * s} fill="#EF4444" stroke={INK} strokeWidth={2 * s} />
                    <circle cx={36 * s} cy={-55 * s} r={4.5 * s} fill="#EF4444" stroke={INK} strokeWidth={2 * s} />
                    {/* Coral beads draped along crown rim & cheeks */}
                    {[-28, -21, -14, -7, 0, 7, 14, 21, 28].map((bx, i) => (
                      <circle key={i} cx={bx * s} cy={-22 * s} r={4.2 * s} fill="#F97316" stroke={INK} strokeWidth={1.8 * s} />
                    ))}
                    {[-14, -6, 2].map((by, i) => (
                      <g key={`side_${i}`}>
                        <circle cx={(-31 - i * 1.5) * s} cy={by * s} r={3.8 * s} fill="#F97316" stroke={INK} strokeWidth={1.6 * s} />
                        <circle cx={(31 + i * 1.5) * s} cy={by * s} r={3.8 * s} fill="#F97316" stroke={INK} strokeWidth={1.6 * s} />
                      </g>
                    ))}
                  </g>
                )}

                {rig.hairStyle === "turban" && (
                  <g>
                    <path
                      d={`M ${-headR * 1.02} ${-14 * s} Q ${-headR * 1.05} ${-headR * 1.48} 0 ${-headR * 1.44} Q ${headR * 1.05} ${-headR * 1.48} ${headR * 1.02} ${-14 * s} Z`}
                      fill="#10B981"
                      stroke={INK}
                      strokeWidth={3.4 * s}
                    />
                    {/* Gold diagonal stripes */}
                    {[-16, -2, 12].map((sx, i) => (
                      <path
                        key={i}
                        d={`M ${(sx - 6) * s} ${-16 * s} L ${(sx + 6) * s} ${-46 * s}`}
                        stroke="#FACC15"
                        strokeWidth={4.5 * s}
                        strokeLinecap="round"
                      />
                    ))}
                  </g>
                )}

                {rig.hairStyle === "headwrap" && (
                  <g>
                    <path
                      d={`M ${-headR * 1.08} ${-16 * s} C ${-headR * 1.25} ${-headR * 1.38}, ${-12 * s} ${-headR * 1.52}, 0 ${-headR * 1.25} C ${12 * s} ${-headR * 1.52}, ${headR * 1.25} ${-headR * 1.38}, ${headR * 1.08} ${-16 * s} Z`}
                      fill={accent}
                      stroke={INK}
                      strokeWidth={3.4 * s}
                    />
                    <path d={`M ${-headR * 0.96} ${-20 * s} Q 0 ${-30 * s} ${headR * 0.96} ${-20 * s}`} fill="none" stroke={INK} strokeWidth={2.2 * s} />
                  </g>
                )}

                {(rig.hairStyle === "short" || rig.hairStyle === "curly" || rig.hairStyle === "buns" || rig.hairStyle === "ponytail") && !isBackView && (
                  <path
                    d={`M ${-headR * 1.06} ${-4 * s} Q ${-headR * 0.95} ${-headR * 1.18} 0 ${-headR * 1.14} Q ${headR * 0.95} ${-headR * 1.18} ${headR * 1.06} ${-4 * s} Q ${10 * s} ${-22 * s} ${-12 * s} ${-20 * s} Z`}
                    fill={hairBase}
                    stroke={INK}
                    strokeWidth={3.2 * s}
                  />
                )}
                {rig.hairStyle === "spiky" && !isBackView && (
                  <path
                    d={`M ${-headR * 1.0} ${-6 * s} Q ${-headR * 0.85} ${-headR * 1.15} ${-8 * s} ${-headR * 1.15} L ${-2 * s} ${-headR * 1.44} L ${10 * s} ${-headR * 1.12} L ${24 * s} ${-headR * 1.3} Q ${headR * 1.08} ${-headR * 0.72} ${headR * 1.0} ${-6 * s} Q ${12 * s} ${-22 * s} 0 ${-19 * s} Q ${-14 * s} ${-22 * s} ${-headR * 1.0} ${-6 * s} Z`}
                    fill={hairBase}
                    stroke={INK}
                    strokeWidth={3.2 * s}
                  />
                )}
                {rig.hairStyle === "bob" && !isBackView && (
                  <path
                    d={`M ${-headR * 1.08} ${2 * s} Q ${-headR * 0.98} ${-headR * 1.2} 0 ${-headR * 1.16} Q ${headR * 0.98} ${-headR * 1.2} ${headR * 1.08} ${2 * s} Q ${headR * 0.5} ${-20 * s} ${-4 * s} ${-20 * s} Q ${-headR * 0.6} ${-16 * s} ${-headR * 1.08} ${2 * s} Z`}
                    fill={hairBase}
                    stroke={INK}
                    strokeWidth={3.2 * s}
                  />
                )}
                {rig.hairStyle === "cap" && (
                  <g>
                    <path d={`M ${-headR * 1.04} ${-10 * s} Q 0 ${-headR * 1.34} ${headR * 1.04} ${-10 * s} Z`} fill={accent} stroke={INK} strokeWidth={3.2 * s} />
                    <path d={`M ${-headR * 0.4} ${-10 * s} L ${headR * 1.28} ${-7 * s} Q ${headR * 1.34} ${-2 * s} ${headR * 1.16} ${-2 * s} L ${-headR * 0.4} ${-4 * s} Z`} fill={shadeHex(accent, -16)} stroke={INK} strokeWidth={2.8 * s} />
                  </g>
                )}
              </g>
            )}

            {/* Headphones */}
            {rig.accessory === "headphones" && (
              <g>
                <path d={`M ${-headR * 1.04} ${-2 * s} Q 0 ${-headR * 1.36} ${headR * 1.04} ${-2 * s}`} fill="none" stroke={INK} strokeWidth={6 * s} />
                <rect x={-headR * 1.18} y={-10 * s} width={11 * s} height={22 * s} rx={5 * s} fill={accent} stroke={INK} strokeWidth={2.6 * s} />
              </g>
            )}
          </g>

          {/* Front Arm (drawn over torso for natural silhouette overlap) */}
          {!isBackView && (
            <g strokeLinecap="round" strokeLinejoin="round">
              <path
                d={`M ${frontShoulder.x} ${frontShoulder.y} L ${frontArmIK.joint.x} ${frontArmIK.joint.y} L ${frontArmIK.end.x} ${frontArmIK.end.y}`}
                fill="none"
                stroke={INK}
                strokeWidth={18.5 * s}
              />
              <path
                d={`M ${frontShoulder.x} ${frontShoulder.y} L ${frontArmIK.joint.x} ${frontArmIK.joint.y} L ${frontArmIK.end.x} ${frontArmIK.end.y}`}
                fill="none"
                stroke={outfitBase}
                strokeWidth={12 * s}
              />
              <circle cx={frontArmIK.end.x} cy={frontArmIK.end.y} r={7.4 * s} fill={skinBase} stroke={INK} strokeWidth={2.8 * s} />
            </g>
          )}

          {/* Guard Spear */}
          {rig.accessory === "spear" && !isBackView && (
            <g transform={`translate(${frontArmIK.end.x}, 0)`}>
              <line x1={0} y1={-4 * s} x2={0} y2={-195 * s} stroke={INK} strokeWidth={8 * s} strokeLinecap="round" />
              <line x1={0} y1={-4 * s} x2={0} y2={-195 * s} stroke="#92400E" strokeWidth={4.5 * s} strokeLinecap="round" />
              <polygon points={`${-12 * s},${-188 * s} 0,${-222 * s} ${12 * s},${-188 * s} 0,${-174 * s}`} fill="#F8FAFC" stroke={INK} strokeWidth={3 * s} strokeLinejoin="round" />
            </g>
          )}

          {/* Held Story Prop Attached Directly to Front Hand */}
          {heldProp && !isBackView && (
            <SvgHeldProp
              propName={heldProp}
              handX={frontArmIK.end.x + 8 * s}
              handY={frontArmIK.end.y}
              s={s * 1.0}
            />
          )}
        </g>
      </g>
    </g>
  );
};
