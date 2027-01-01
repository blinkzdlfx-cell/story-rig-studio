import React from "react";
import type {
  BackgroundConfig,
  ActingVerb as BeatAction,
  CharacterEmotion,
  CharacterPose,
  CustomPropShape,
  CustomPropSpec,
  ExplainerVisual,
  SceneTransition,
  SceneVisualOverlay,
  WordTimestamp,
} from "../types";
import { easeInOutCubic, easeOutBack } from "../lib/ikKinematics";
import {
  getCustomPropStageCoords,
  getExplainerAnchorCoords,
  hasCageProp,
  hasFoodProp,
  matchesCustomPropId,
  resolveCustomPropMotionPhase,
  shadeHex,
} from "../lib/propCoordinates";
import { resolveCaptionWordTimings } from "../lib/timeline";

export interface CageBounds {
  x: number;
  groundY: number;
  w: number;
  h: number;
}

// ============================================================================
// 1. LAYERED VECTOR ENVIRONMENTS (SVG BACKGROUNDS)
// ============================================================================

export const SvgBackground: React.FC<{
  bg: BackgroundConfig;
  w: number;
  h: number;
  localTime: number;
  parallaxX?: number;
}> = ({ bg, w, h, localTime, parallaxX = 0 }) => {
  const horizonY = h * 0.72;
  const farShift = parallaxX * 0.22;
  const midShift = parallaxX * 0.52;
  const nearShift = parallaxX * 0.88;

  const isInterior =
    bg.preset === "throne_room" ||
    bg.preset === "sofa_night" ||
    bg.preset === "sunny_counter" ||
    bg.preset === "bakery_interior" ||
    bg.preset === "cozy_room" ||
    bg.preset === "library_hall" ||
    bg.preset === "office_desk" ||
    bg.preset === "bank_vault" ||
    bg.preset === "classroom_board";

  const skyTop =
    bg.timeOfDay === "night"
      ? shadeHex(bg.skyColor, -28)
      : bg.timeOfDay === "sunset"
      ? shadeHex(bg.skyColor, 8)
      : shadeHex(bg.skyColor, -8);
  const skyBot =
    bg.timeOfDay === "sunset"
      ? "#F59E0B"
      : bg.timeOfDay === "morning"
      ? shadeHex(bg.skyColor, 26)
      : shadeHex(bg.skyColor, 16);

  const gradId = `skyGrad_${bg.preset}_${bg.timeOfDay}`;
  const groundGradId = `groundGrad_${bg.preset}_${bg.timeOfDay}`;

  return (
    <g>
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={skyTop} />
          <stop offset="100%" stopColor={skyBot} />
        </linearGradient>
        <linearGradient id={groundGradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={shadeHex(bg.groundColor, 8)} />
          <stop offset="100%" stopColor={shadeHex(bg.groundColor, -14)} />
        </linearGradient>
      </defs>

      {/* Sky / Wall Backdrop */}
      <rect x={0} y={0} width={w} height={h} fill={`url(#${gradId})`} />

      {/* Far Layer: Stars/Moon or Sun/Clouds */}
      <g transform={`translate(${farShift}, 0)`}>
        {bg.timeOfDay === "night" && !isInterior ? (
          <>
            {Array.from({ length: 24 }, (_, i) => {
              const sx = (i * 197.3) % w;
              const sy = (i * 89.7) % (horizonY * 0.72);
              const twinkle = 0.4 + 0.55 * Math.sin(localTime * 2.1 + i * 1.7);
              const r = (i % 3 === 0 ? 2.4 : 1.4) * (w / 960);
              return (
                <circle
                  key={i}
                  cx={sx}
                  cy={sy}
                  r={r}
                  fill="#FFFCF0"
                  opacity={twinkle}
                />
              );
            })}
            <circle cx={w * 0.8} cy={h * 0.2} r={Math.min(w, h) * 0.11} fill="#FEF3C7" opacity={0.14} />
            <circle cx={w * 0.8} cy={h * 0.2} r={Math.min(w, h) * 0.058} fill="#FEF3C7" />
          </>
        ) : !isInterior ? (
          <>
            <circle
              cx={w * 0.78}
              cy={h * 0.22}
              r={Math.min(w, h) * 0.072}
              fill={bg.timeOfDay === "sunset" ? "#FED7AA" : "#FFFBEB"}
              opacity={0.86}
            />
            {[0, 1, 2, 3].map((i) => {
              const cx = ((i * w * 0.34 + localTime * (10 + i * 2.6)) % (w + 220)) - 110;
              const cy = h * (0.14 + (i % 2) * 0.1);
              return (
                <g key={i} opacity={0.24}>
                  <ellipse cx={cx} cy={cy} rx={w * 0.075} ry={h * 0.03} fill="#FFFFFF" />
                  <ellipse
                    cx={cx + w * 0.042}
                    cy={cy - h * 0.014}
                    rx={w * 0.052}
                    ry={h * 0.025}
                    fill="#FFFFFF"
                  />
                </g>
              );
            })}
          </>
        ) : null}
      </g>

      {/* Midground Set Design */}
      <g transform={`translate(${midShift}, 0)`}>
        {bg.preset === "bakery_interior" && (
          <>
            <rect x={-w * 0.1} y={horizonY - h * 0.28} width={w * 1.2} height={h * 0.28} fill={shadeHex(bg.skyColor, -12)} />
            <rect
              x={w * 0.33}
              y={h * 0.16}
              width={w * 0.34}
              height={h * 0.34}
              rx={w * 0.04}
              fill={bg.timeOfDay === "night" ? "#0F172A" : "#BAE6FD"}
              stroke="#78350F"
              strokeWidth={Math.max(4, w * 0.007)}
            />
            <line x1={w * 0.5} y1={h * 0.16} x2={w * 0.5} y2={h * 0.5} stroke="#78350F" strokeWidth={Math.max(3, w * 0.005)} />
            <line x1={w * 0.33} y1={h * 0.34} x2={w * 0.67} y2={h * 0.34} stroke="#78350F" strokeWidth={Math.max(3, w * 0.005)} />
            {[w * 0.22, w * 0.78].map((lx, idx) => (
              <g key={idx}>
                <line x1={lx} y1={0} x2={lx} y2={h * 0.18} stroke="#334155" strokeWidth={Math.max(2, w * 0.003)} />
                <circle cx={lx} cy={h * 0.2} r={Math.min(w, h) * 0.038} fill="#F59E0B" />
                <circle cx={lx} cy={h * 0.22} r={Math.min(w, h) * 0.14} fill="#FBBF24" opacity={0.14} />
              </g>
            ))}
            <rect x={w * 0.06} y={h * 0.36} width={w * 0.22} height={h * 0.018} rx={4} fill="#92400E" />
            <rect x={w * 0.72} y={h * 0.36} width={w * 0.22} height={h * 0.018} rx={4} fill="#92400E" />
          </>
        )}

        {bg.preset === "office_desk" && (
          <>
            <rect
              x={w * 0.54}
              y={h * 0.14}
              width={w * 0.34}
              height={h * 0.36}
              rx={8}
              fill={bg.timeOfDay === "night" ? "#0F172A" : "#E0F2FE"}
              stroke="#334155"
              strokeWidth={Math.max(3, w * 0.005)}
            />
            <rect
              x={w * 0.08}
              y={h * 0.18}
              width={w * 0.32}
              height={h * 0.25}
              rx={6}
              fill="#F8FAFC"
              stroke="#475569"
              strokeWidth={Math.max(2, w * 0.004)}
            />
            <polyline
              points={`${w * 0.12},${h * 0.34} ${w * 0.2},${h * 0.29} ${w * 0.27},${h * 0.31} ${w * 0.35},${h * 0.23}`}
              fill="none"
              stroke="#F59E0B"
              strokeWidth={Math.max(2.5, w * 0.0035)}
              strokeLinecap="round"
            />
          </>
        )}

        {bg.preset === "classroom_board" && (
          <>
            <rect
              x={w * 0.16}
              y={h * 0.14}
              width={w * 0.68}
              height={h * 0.36}
              rx={8}
              fill="#14532D"
              stroke="#78350F"
              strokeWidth={Math.max(5, w * 0.008)}
            />
            <text
              x={w * 0.24}
              y={h * 0.29}
              fill="#F8FAFC"
              opacity={0.75}
              fontFamily="Plus Jakarta Sans, sans-serif"
              fontWeight={700}
              fontSize={Math.round(h * 0.042)}
            >
              A + B = C
            </text>
            <rect x={w * 0.24} y={h * 0.34} width={w * 0.36} height={3} fill="#F8FAFC" opacity={0.4} />
          </>
        )}

        {bg.preset === "bank_vault" && (
          <>
            <rect x={w * 0.08} y={h * 0.08} width={w * 0.07} height={horizonY - h * 0.08} fill={shadeHex(bg.skyColor, -14)} />
            <rect x={w * 0.85} y={h * 0.08} width={w * 0.07} height={horizonY - h * 0.08} fill={shadeHex(bg.skyColor, -14)} />
            <circle
              cx={w * 0.5}
              cy={h * 0.38}
              r={Math.min(w, h) * 0.16}
              fill="#334155"
              stroke="#94A3B8"
              strokeWidth={Math.max(4, w * 0.006)}
            />
            <circle cx={w * 0.5} cy={h * 0.38} r={Math.min(w, h) * 0.06} fill="#64748B" />
          </>
        )}

        {(bg.preset === "cozy_room" || bg.preset === "library_hall") && (
          <>
            <rect
              x={w * 0.14}
              y={h * 0.18}
              width={w * 0.26}
              height={h * 0.32}
              rx={8}
              fill={bg.timeOfDay === "night" ? "#0F172A" : "#BAE6FD"}
              stroke="#78350F"
              strokeWidth={Math.max(4, w * 0.006)}
            />
            <rect x={w * 0.62} y={h * 0.16} width={w * 0.26} height={h * 0.44} rx={4} fill="#78350F" />
            {[0.24, 0.34, 0.44].map((ry, idx) => (
              <rect
                key={idx}
                x={w * 0.64}
                y={h * ry}
                width={w * 0.22}
                height={h * 0.015}
                fill="#B45309"
              />
            ))}
          </>
        )}

        {(bg.preset === "city_street" ||
          bg.preset === "market_street" ||
          bg.preset === "rooftop_skyline" ||
          bg.preset === "rainy_alley") && (
          <>
            {[0.05, 0.19, 0.34, 0.52, 0.69, 0.84].map((bx, i) => {
              const bh = h * (0.24 + ((i * 37) % 24) / 100);
              const bw = w * 0.14;
              return (
                <g key={i}>
                  <rect
                    x={w * bx}
                    y={horizonY - bh}
                    width={bw}
                    height={bh}
                    rx={3}
                    fill={shadeHex(bg.skyColor, -22 - (i % 3) * 6)}
                  />
                  {[0, 1, 2].map((wy) => (
                    <rect
                      key={wy}
                      x={w * bx + bw * 0.2}
                      y={horizonY - bh + h * 0.04 + wy * h * 0.06}
                      width={bw * 0.22}
                      height={h * 0.028}
                      fill={bg.timeOfDay === "night" ? "#FDE68A" : "#E0F2FE"}
                      opacity={bg.timeOfDay === "night" ? 0.72 : 0.45}
                    />
                  ))}
                </g>
              );
            })}
          </>
        )}

        {bg.preset === "throne_room" && (
          <>
            {/* Rich burnt-orange palace wall */}
            <rect x={0} y={0} width={w} height={horizonY} fill="#D95D14" />
            <rect x={0} y={horizonY - h * 0.24} width={w} height={h * 0.24} fill="#C2410C" opacity={0.55} />
            {/* Giant radiant royal sun disc behind throne */}
            <g transform={`translate(${w * 0.5}, ${h * 0.26})`}>
              {[0, 45, 90, 135, 180, 225, 270, 315].map((deg, idx) => (
                <rect
                  key={idx}
                  x={-Math.min(w, h) * 0.022}
                  y={-Math.min(w, h) * 0.3}
                  width={Math.min(w, h) * 0.044}
                  height={Math.min(w, h) * 0.11}
                  rx={6}
                  fill="#FACC15"
                  opacity={idx % 2 === 0 ? 0.85 : 0.6}
                  transform={`rotate(${deg})`}
                />
              ))}
              <circle r={Math.min(w, h) * 0.21} fill="#FACC15" />
              <circle r={Math.min(w, h) * 0.165} fill="#EA580C" />
              <circle r={Math.min(w, h) * 0.125} fill="#FDE047" />
            </g>
            {/* Diamond frieze band along mid-wall */}
            {Array.from({ length: 12 }, (_, i) => (
              <polygon
                key={i}
                points={`${(i + 0.5) * (w / 12)},${horizonY - h * 0.14} ${(i + 0.5) * (w / 12) + 14},${horizonY - h * 0.115} ${(i + 0.5) * (w / 12)},${horizonY - h * 0.09} ${(i + 0.5) * (w / 12) - 14},${horizonY - h * 0.115}`}
                fill="#FED7AA"
                opacity={0.45}
              />
            ))}
            {/* Royal blue & gold patterned hanging banners */}
            {[w * 0.06, w * 0.82].map((bx, bIdx) => (
              <g key={bIdx}>
                <rect x={bx} y={0} width={w * 0.12} height={h * 0.44} fill="#1E2942" stroke="#341450" strokeWidth={3} />
                {Array.from({ length: 5 }, (_, row) =>
                  [0.24, 0.72].map((rx, col) => (
                    <g key={`${row}_${col}`} transform={`translate(${bx + w * 0.12 * rx}, ${h * 0.05 + row * h * 0.075})`}>
                      <rect x={-10} y={-8} width={20} height={5} fill="#FACC15" />
                      <rect x={-5} y={-3} width={10} height={10} fill="#EA580C" />
                      <rect x={-9} y={7} width={18} height={3} fill="#FACC15" />
                    </g>
                  ))
                )}
              </g>
            ))}
            {/* Ornate Golden Throne */}
            <g transform={`translate(${w * 0.5}, ${horizonY})`}>
              <rect x={-w * 0.18} y={-h * 0.29} width={w * 0.36} height={h * 0.29} rx={12} fill="#F59E0B" stroke="#92400E" strokeWidth={4} />
              <rect x={-w * 0.145} y={-h * 0.26} width={w * 0.29} height={h * 0.22} rx={8} fill="#B91C1C" stroke="#78350F" strokeWidth={3} />
              <circle cx={-w * 0.18} cy={-h * 0.29} r={Math.min(w, h) * 0.032} fill="#EA580C" />
              <circle cx={w * 0.18} cy={-h * 0.29} r={Math.min(w, h) * 0.032} fill="#EA580C" />
              <circle cx={0} cy={-h * 0.315} r={Math.min(w, h) * 0.025} fill="#FACC15" />
              <rect x={-w * 0.22} y={-h * 0.04} width={w * 0.44} height={h * 0.06} rx={6} fill="#D97706" stroke="#92400E" strokeWidth={3} />
            </g>
          </>
        )}

        {bg.preset === "sofa_night" && (
          <>
            <rect x={0} y={0} width={w} height={horizonY} fill="#1E1B3A" />
            {/* Moonlit double window */}
            <rect
              x={w * 0.08}
              y={h * 0.14}
              width={w * 0.28}
              height={h * 0.3}
              rx={10}
              fill="#0B1124"
              stroke="#4C4380"
              strokeWidth={6}
            />
            <line x1={w * 0.22} y1={h * 0.14} x2={w * 0.22} y2={h * 0.44} stroke="#4C4380" strokeWidth={4} />
            <circle cx={w * 0.29} cy={h * 0.21} r={Math.min(w, h) * 0.038} fill="#FEF3C7" />
            {/* Plush Teal Sofa */}
            <g transform={`translate(${w * 0.5}, ${horizonY + h * 0.02})`}>
              <rect x={-w * 0.42} y={-h * 0.18} width={w * 0.84} height={h * 0.19} rx={22} fill="#11998E" stroke="#341450" strokeWidth={4} />
              <rect x={-w * 0.46} y={-h * 0.11} width={w * 0.1} height={h * 0.16} rx={18} fill="#0F766E" stroke="#341450" strokeWidth={4} />
              <rect x={w * 0.36} y={-h * 0.11} width={w * 0.1} height={h * 0.16} rx={18} fill="#0F766E" stroke="#341450" strokeWidth={4} />
              <rect x={-w * 0.38} y={-h * 0.06} width={w * 0.76} height={h * 0.09} rx={12} fill="#14B8A6" stroke="#341450" strokeWidth={3} />
            </g>
          </>
        )}

        {bg.preset === "sunny_counter" && (
          <>
            <rect x={0} y={0} width={w} height={horizonY} fill="#E6CFA8" />
            {/* Hanging Teal Pendant Lamp */}
            <line x1={w * 0.5} y1={0} x2={w * 0.5} y2={h * 0.11} stroke="#341450" strokeWidth={3} />
            <path
              d={`M ${w * 0.42} ${h * 0.14} A ${w * 0.08} ${h * 0.05} 0 0 1 ${w * 0.58} ${h * 0.14} Z`}
              fill="#3A9D8F"
              stroke="#341450"
              strokeWidth={2.5}
            />
            {/* Sunny Window */}
            <rect x={w * 0.3} y={h * 0.19} width={w * 0.4} height={h * 0.28} rx={10} fill="#93C5FD" stroke="#F8FAFC" strokeWidth={8} />
            <path d={`M ${w * 0.3} ${h * 0.42} Q ${w * 0.5} ${h * 0.35} ${w * 0.7} ${h * 0.42} L ${w * 0.7} ${h * 0.47} L ${w * 0.3} ${h * 0.47} Z`} fill="#4ADE80" />
            <circle cx={w * 0.6} cy={h * 0.26} r={Math.min(w, h) * 0.04} fill="#FEF08A" />
            <line x1={w * 0.5} y1={h * 0.19} x2={w * 0.5} y2={h * 0.47} stroke="#F8FAFC" strokeWidth={6} />
            {/* Cute Mini Book Shelves */}
            {[w * 0.08, w * 0.78].map((sx, i) => (
              <g key={i} transform={`translate(${sx}, ${h * 0.28})`}>
                <rect x={0} y={0} width={w * 0.14} height={6} rx={3} fill="#92400E" />
                <rect x={w * 0.015} y={-24} width={w * 0.03} height={24} rx={3} fill="#EF4444" />
                <rect x={w * 0.052} y={-28} width={w * 0.032} height={28} rx={3} fill="#0F766E" />
                <rect x={w * 0.09} y={-22} width={w * 0.032} height={22} rx={3} fill="#F59E0B" />
              </g>
            ))}
          </>
        )}

        {bg.preset === "barn_night" && (
          <>
            {/* Rolling Moonlit Hills */}
            <path d={`M -40 ${horizonY} Q ${w * 0.25} ${horizonY - h * 0.14} ${w * 0.6} ${horizonY - h * 0.04} T ${w + 60} ${horizonY} L ${w + 60} ${h} L -40 ${h} Z`} fill="#243B55" />
            {/* Pine tree silhouette */}
            <polygon points={`${w * 0.85},${horizonY - h * 0.34} ${w * 0.76},${horizonY - h * 0.04} ${w * 0.94},${horizonY - h * 0.04}`} fill="#1B3A35" />
            {/* Warm Red Barn */}
            <g transform={`translate(${w * 0.26}, ${horizonY})`}>
              <polygon points={`${-w * 0.24},${-h * 0.22} 0,${-h * 0.36} ${w * 0.24},${-h * 0.22} ${w * 0.24},0 ${-w * 0.24},0`} fill="#8B3A2B" stroke="#341450" strokeWidth={4} />
              <rect x={-w * 0.05} y={-h * 0.26} width={w * 0.1} height={h * 0.06} rx={4} fill="#FDE047" stroke="#F8FAFC" strokeWidth={3} />
              {/* Warm glowing open doorway */}
              <rect x={-w * 0.13} y={-h * 0.16} width={w * 0.26} height={h * 0.16} fill="#FDBA74" />
              <rect x={-w * 0.13} y={-h * 0.16} width={w * 0.26} height={h * 0.16} fill="#FEF08A" opacity={0.55} />
              {/* Open barn doors */}
              <rect x={-w * 0.24} y={-h * 0.16} width={w * 0.11} height={h * 0.16} fill="#6E2B20" stroke="#F8FAFC" strokeWidth={3} />
              <rect x={w * 0.13} y={-h * 0.16} width={w * 0.11} height={h * 0.16} fill="#6E2B20" stroke="#F8FAFC" strokeWidth={3} />
              <line x1={w * 0.13} y1={-h * 0.16} x2={w * 0.24} y2={0} stroke="#F8FAFC" strokeWidth={2.5} />
              <line x1={w * 0.24} y1={-h * 0.16} x2={w * 0.13} y2={0} stroke="#F8FAFC" strokeWidth={2.5} />
            </g>
          </>
        )}

        {bg.preset === "moonlit_hill" && (
          <>
            {/* Giant Luminous Full Moon */}
            <circle cx={w * 0.62} cy={h * 0.34} r={Math.min(w, h) * 0.24} fill="#FEF9C3" opacity={0.14} />
            <circle cx={w * 0.62} cy={h * 0.34} r={Math.min(w, h) * 0.16} fill="#FEF9C3" />
            {/* Sweeping misty hill */}
            <path d={`M -40 ${horizonY + h * 0.04} Q ${w * 0.6} ${horizonY - h * 0.32} ${w + 60} ${horizonY - h * 0.18} L ${w + 60} ${h} L -40 ${h} Z`} fill="#2C4A47" />
          </>
        )}

        {(bg.preset === "forest_clearing" || bg.preset === "meadow_hills") && (
          <>
            <path
              d={`M -50 ${horizonY} Q ${w * 0.25} ${horizonY - h * 0.18} ${w * 0.55} ${horizonY} T ${w + 60} ${horizonY} L ${w + 60} ${h} L -50 ${h} Z`}
              fill={shadeHex(bg.groundColor, 14)}
            />
            {bg.preset === "forest_clearing" &&
              [0.12, 0.27, 0.76, 0.9].map((tx, idx) => (
                <g key={idx}>
                  <rect x={w * tx - 8} y={horizonY - h * 0.2} width={16} height={h * 0.2} fill="#78350F" />
                  <circle cx={w * tx} cy={horizonY - h * 0.24} r={Math.min(w, h) * 0.08} fill="#15803D" />
                </g>
              ))}
          </>
        )}
      </g>

      {/* Floor / Ground Plane */}
      <g transform={`translate(${nearShift * 0.1}, 0)`}>
        {bg.preset === "throne_room" ? (
          <>
            {/* Checkered warm palace floor */}
            <rect x={0} y={horizonY} width={w} height={h - horizonY} fill="#B45309" />
            <polygon
              points={`${w * 0.22},${horizonY} ${w * 0.78},${horizonY} ${w * 0.92},${h} ${w * 0.08},${h}`}
              fill="#B91C1C"
              stroke="#FACC15"
              strokeWidth={Math.max(4, w * 0.008)}
            />
          </>
        ) : bg.preset === "sunny_counter" ? (
          <>
            <rect x={0} y={horizonY - h * 0.06} width={w} height={h - horizonY + h * 0.06} fill="#9A6035" stroke="#5C3317" strokeWidth={5} />
            <rect x={w * 0.06} y={horizonY + h * 0.02} width={w * 0.24} height={h * 0.2} rx={8} fill="#824E2A" opacity={0.55} />
            <rect x={w * 0.38} y={horizonY + h * 0.02} width={w * 0.24} height={h * 0.2} rx={8} fill="#824E2A" opacity={0.55} />
            <rect x={w * 0.7} y={horizonY + h * 0.02} width={w * 0.24} height={h * 0.2} rx={8} fill="#824E2A" opacity={0.55} />
          </>
        ) : (
          <>
            <rect x={0} y={horizonY} width={w} height={h - horizonY} fill={`url(#${groundGradId})`} />
            <line
              x1={0}
              y1={horizonY}
              x2={w}
              y2={horizonY}
              stroke={shadeHex(bg.groundColor, -24)}
              strokeWidth={Math.max(2, h * 0.004)}
            />
          </>
        )}
      </g>
    </g>
  );
};

// ============================================================================
// 2. CAGE & STAGE PROPS + ARTICULATED CUSTOM PROPS (SVG)
// ============================================================================

export const SvgCageBack: React.FC<{ cage: CageBounds; s: number }> = ({ cage, s }) => {
  const { x, groundY, w, h } = cage;
  const left = x - w / 2;
  const top = groundY - h;
  const archH = h * 0.28;
  const ink = "#1E293B";

  return (
    <g>
      <ellipse cx={x} cy={groundY + 6 * s} rx={w * 0.54} ry={14 * s} fill="rgba(0,0,0,0.22)" />
      <path
        d={`M ${left} ${groundY} L ${left} ${top + archH} Q ${x} ${top - archH * 0.45} ${left + w} ${top + archH} L ${left + w} ${groundY} Z`}
        fill="rgba(15,23,42,0.28)"
      />
      {[1, 2, 3, 4, 5].map((i) => {
        const bx = left + (w / 6) * i;
        const tNorm = Math.abs((i / 6) * 2 - 1);
        const barTop = top + archH * tNorm * tNorm + 4 * s;
        return (
          <line
            key={i}
            x1={bx}
            y1={groundY - 4 * s}
            x2={bx}
            y2={barTop}
            stroke="#334155"
            strokeWidth={Math.max(2, 3.2 * s)}
          />
        );
      })}
      <rect
        x={left - 8 * s}
        y={groundY - 4 * s}
        width={w + 16 * s}
        height={14 * s}
        rx={6 * s}
        fill="#475569"
        stroke={ink}
        strokeWidth={Math.max(2, 2.6 * s)}
      />
    </g>
  );
};

export const SvgCageFront: React.FC<{ cage: CageBounds; s: number }> = ({ cage, s }) => {
  const { x, groundY, w, h } = cage;
  const left = x - w / 2;
  const right = x + w / 2;
  const top = groundY - h;
  const archH = h * 0.28;
  const ink = "#1E293B";

  return (
    <g>
      <circle cx={x} cy={top - 12 * s} r={12 * s} fill="none" stroke="#94A3B8" strokeWidth={Math.max(2, 4.5 * s)} />
      <path
        d={`M ${left} ${groundY} L ${left} ${top + archH} Q ${x} ${top - archH * 0.45} ${right} ${top + archH} L ${right} ${groundY}`}
        fill="none"
        stroke="#64748B"
        strokeWidth={Math.max(3, 7 * s)}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {[1, 2, 3, 4].map((i) => {
        const bx = left + (w / 5) * i;
        const tNorm = Math.abs((i / 5) * 2 - 1);
        const barTop = top + archH * tNorm * tNorm + 6 * s;
        return (
          <line
            key={i}
            x1={bx}
            y1={groundY - 2 * s}
            x2={bx}
            y2={barTop}
            stroke="#475569"
            strokeWidth={Math.max(2.5, 4.2 * s)}
          />
        );
      })}
      <rect
        x={left + 2 * s}
        y={groundY - h * 0.46}
        width={w - 4 * s}
        height={6 * s}
        rx={3 * s}
        fill="#64748B"
        stroke={ink}
        strokeWidth={1.6 * s}
      />
    </g>
  );
};

export const SvgCheeseWedge: React.FC<{ x: number; y: number; s: number }> = ({ x, y, s }) => (
  <g transform={`translate(${x}, ${y})`}>
    <polygon
      points={`${-22 * s},0 ${22 * s},0 ${18 * s},${-26 * s}`}
      fill="#FACC15"
      stroke="#0F172A"
      strokeWidth={2.2 * s}
      strokeLinejoin="round"
    />
    <circle cx={-2 * s} cy={-8 * s} r={3.5 * s} fill="#CA8A04" />
    <circle cx={9 * s} cy={-12 * s} r={2.8 * s} fill="#CA8A04" />
    <circle cx={6 * s} cy={-4 * s} r={2.4 * s} fill="#CA8A04" />
  </g>
);

export const SvgFoodPile: React.FC<{ x: number; y: number; s: number }> = ({ x, y, s }) => (
  <g transform={`translate(${x}, ${y})`}>
    <ellipse cx={0} cy={-4 * s} rx={26 * s} ry={10 * s} fill="#D97706" stroke="#0F172A" strokeWidth={2 * s} />
    <circle cx={-8 * s} cy={-12 * s} r={9 * s} fill="#EF4444" stroke="#0F172A" strokeWidth={1.8 * s} />
    <circle cx={10 * s} cy={-10 * s} r={8 * s} fill="#22C55E" stroke="#0F172A" strokeWidth={1.8 * s} />
    <ellipse cx={0} cy={-15 * s} rx={11 * s} ry={7 * s} fill="#FBBF24" stroke="#0F172A" strokeWidth={1.8 * s} />
  </g>
);

export const SvgSceneProps: React.FC<{
  props: string[];
  width: number;
  groundY: number;
  s: number;
  timeSec: number;
  skipFood?: boolean;
}> = ({ props, width, groundY, s, timeSec, skipFood = false }) => {
  const spots = [width * 0.14, width * 0.86, width * 0.24, width * 0.78, width * 0.08, width * 0.92];
  let spotIdx = 0;
  const ink = "#0F172A";
  const nodes: React.ReactNode[] = [];

  (props || []).forEach((raw, i) => {
    const p = raw.toLowerCase();
    if (/\b(cage|birdcage|prison|bars|jail|pen|trap)\b/.test(p)) return;
    const px = spots[spotIdx % spots.length];
    let matched = false;

    if (!skipFood && /\b(cheese)\b/.test(p)) {
      nodes.push(<SvgCheeseWedge key={`prop_${i}`} x={px} y={groundY} s={s * 0.95} />);
      matched = true;
    } else if (!skipFood && hasFoodProp([raw])) {
      nodes.push(<SvgFoodPile key={`prop_${i}`} x={px} y={groundY} s={s * 0.88} />);
      matched = true;
    } else if (/\b(water|bowl|drink|dish)\b/.test(p)) {
      nodes.push(
        <g key={`prop_${i}`} transform={`translate(${px}, ${groundY})`}>
          <path
            d={`M ${-20 * s} ${-14 * s} L ${20 * s} ${-14 * s} L ${15 * s} 0 L ${-15 * s} 0 Z`}
            fill="#60A5FA"
            stroke={ink}
            strokeWidth={2 * s}
          />
          <ellipse cx={0} cy={-14 * s} rx={19 * s} ry={5 * s} fill="#BAE6FD" stroke={ink} strokeWidth={1.8 * s} />
        </g>
      );
      matched = true;
    } else if (/\b(table|desk|counter|stand)\b/.test(p)) {
      nodes.push(
        <g key={`prop_${i}`} transform={`translate(${px}, ${groundY})`}>
          <rect x={-36 * s} y={-44 * s} width={8 * s} height={44 * s} fill="#78350F" stroke={ink} strokeWidth={1.8 * s} />
          <rect x={28 * s} y={-44 * s} width={8 * s} height={44 * s} fill="#78350F" stroke={ink} strokeWidth={1.8 * s} />
          <rect x={-44 * s} y={-52 * s} width={88 * s} height={11 * s} rx={4 * s} fill="#B45309" stroke={ink} strokeWidth={2 * s} />
        </g>
      );
      matched = true;
    } else if (/\b(crate|box|barrel|stool|bench)\b/.test(p)) {
      nodes.push(
        <g key={`prop_${i}`} transform={`translate(${px}, ${groundY})`}>
          <rect x={-22 * s} y={-38 * s} width={44 * s} height={38 * s} rx={4 * s} fill="#B45309" stroke={ink} strokeWidth={2 * s} />
          <line x1={-22 * s} y1={-38 * s} x2={22 * s} y2={0} stroke={ink} strokeWidth={1.6 * s} />
          <line x1={22 * s} y1={-38 * s} x2={-22 * s} y2={0} stroke={ink} strokeWidth={1.6 * s} />
        </g>
      );
      matched = true;
    } else if (/\b(book|scroll|notebook|journal|map)\b/.test(p)) {
      nodes.push(
        <g key={`prop_${i}`} transform={`translate(${px}, ${groundY})`}>
          <rect x={-20 * s} y={-12 * s} width={40 * s} height={12 * s} rx={3 * s} fill="#3B82F6" stroke={ink} strokeWidth={1.8 * s} />
          <rect x={-16 * s} y={-23 * s} width={34 * s} height={11 * s} rx={3 * s} fill="#EF4444" stroke={ink} strokeWidth={1.8 * s} />
        </g>
      );
      matched = true;
    } else if (/\b(lamp|lantern|light|candle|torch)\b/.test(p)) {
      const flicker = 0.24 + 0.08 * Math.sin(timeSec * 6);
      nodes.push(
        <g key={`prop_${i}`} transform={`translate(${px}, ${groundY})`}>
          <circle cx={0} cy={-38 * s} r={28 * s} fill="#FBBF24" opacity={flicker} />
          <rect x={-5 * s} y={-30 * s} width={10 * s} height={30 * s} fill="#334155" stroke={ink} strokeWidth={1.8 * s} />
          <polygon points={`${-16 * s},${-30 * s} ${16 * s},${-30 * s} ${10 * s},${-48 * s} ${-10 * s},${-48 * s}`} fill="#FDE68A" stroke={ink} strokeWidth={2 * s} />
        </g>
      );
      matched = true;
    } else if (/\b(treasure|chest|gold|coin|prize|gift|coin_jar)\b/.test(p)) {
      nodes.push(
        <g key={`prop_${i}`} transform={`translate(${px}, ${groundY})`}>
          <rect x={-24 * s} y={-32 * s} width={48 * s} height={32 * s} rx={5 * s} fill="#92400E" stroke={ink} strokeWidth={2 * s} />
          <rect x={-24 * s} y={-18 * s} width={48 * s} height={6 * s} fill="#FACC15" stroke={ink} strokeWidth={1.5 * s} />
          <circle cx={0} cy={-15 * s} r={5 * s} fill="#FEF08A" stroke={ink} strokeWidth={1.5 * s} />
        </g>
      );
      matched = true;
    } else if (/\b(flower|plant|bush|grass|garden|rose)\b/.test(p)) {
      const sway = Math.sin(timeSec * 2.2) * 3;
      nodes.push(
        <g key={`prop_${i}`} transform={`translate(${px}, ${groundY}) rotate(${sway})`}>
          <path d={`M 0 0 Q ${-6 * s} ${-18 * s} 0 ${-28 * s}`} fill="none" stroke="#16A34A" strokeWidth={3 * s} />
          <circle cx={0} cy={-30 * s} r={7 * s} fill="#F43F5E" stroke={ink} strokeWidth={1.6 * s} />
          <circle cx={0} cy={-30 * s} r={2.8 * s} fill="#FACC15" />
        </g>
      );
      matched = true;
    }

    if (matched) spotIdx++;
  });

  return <g>{nodes}</g>;
};

const SvgCustomShape: React.FC<{
  shape: CustomPropShape;
  s: number;
  timeSec: number;
  isTargetedBeat: boolean;
  beatAction?: BeatAction;
  beatProgress: number;
}> = ({ shape, s, timeSec, isTargetedBeat, beatAction, beatProgress }) => {
  const phase = resolveCustomPropMotionPhase(
    shape.motionType,
    shape.partRole,
    timeSec,
    isTargetedBeat,
    beatAction,
    beatProgress
  );
  const effectiveMotion =
    shape.motionType && shape.motionType !== "none"
      ? shape.motionType
      : shape.partRole === "movable_lid"
      ? "lid_open"
      : shape.partRole === "movable_wheel"
      ? "spin"
      : shape.partRole === "movable_arm"
      ? "swing"
      : shape.partRole === "fill_level"
      ? "fill_rise"
      : shape.partRole === "glow"
      ? "pulse"
      : "none";

  const px = (shape.pivotX ?? shape.x) * s;
  const py = (shape.pivotY ?? shape.y) * s;

  let animTransform = "";
  let opacity = 1;
  if (effectiveMotion === "lid_open") {
    animTransform = `rotate(${-phase * 58}, ${px}, ${py})`;
  } else if (effectiveMotion === "spin") {
    animTransform = `rotate(${(phase * 180) / Math.PI}, ${px}, ${py})`;
  } else if (effectiveMotion === "swing") {
    animTransform = `rotate(${phase * 28}, ${px}, ${py})`;
  } else if (effectiveMotion === "fill_rise") {
    const scaleY = Math.max(0.12, Math.min(1, phase));
    const anchorY = (shape.y + (shape.h ?? 24) / 2) * s;
    animTransform = `translate(0, ${anchorY}) scale(1, ${scaleY}) translate(0, ${-anchorY})`;
  } else if (effectiveMotion === "pulse") {
    opacity = 0.45 + 0.5 * phase;
  }

  const baseRot = shape.rotationDeg ? `rotate(${shape.rotationDeg}, ${px}, ${py})` : "";
  const strokeColor = shape.stroke ?? "#0F172A";
  const sw = Math.max(1.4, 2.1 * s);

  return (
    <g transform={`${animTransform} ${baseRot}`} opacity={opacity}>
      {shape.kind === "rect" && (
        <rect
          x={(shape.x - (shape.w ?? 24) / 2) * s}
          y={(shape.y - (shape.h ?? 24) / 2) * s}
          width={(shape.w ?? 24) * s}
          height={(shape.h ?? 24) * s}
          rx={Math.min((shape.radius ?? 4) * s, Math.abs(shape.w ?? 24) * s * 0.4)}
          fill={shape.fill}
          stroke={strokeColor}
          strokeWidth={sw}
        />
      )}
      {shape.kind === "circle" && (
        <circle
          cx={shape.x * s}
          cy={shape.y * s}
          r={Math.max(2, (shape.r ?? 14) * s)}
          fill={shape.fill}
          stroke={strokeColor}
          strokeWidth={sw}
        />
      )}
      {shape.kind === "ellipse" && (
        <ellipse
          cx={shape.x * s}
          cy={shape.y * s}
          rx={Math.max(2, ((shape.w ?? 28) / 2) * s)}
          ry={Math.max(2, ((shape.h ?? 18) / 2) * s)}
          fill={shape.fill}
          stroke={strokeColor}
          strokeWidth={sw}
        />
      )}
      {shape.kind === "triangle" && (
        <polygon
          points={`${shape.x * s},${(shape.y - (shape.h ?? 24) / 2) * s} ${(shape.x - (shape.w ?? 24) / 2) * s},${(shape.y + (shape.h ?? 24) / 2) * s} ${(shape.x + (shape.w ?? 24) / 2) * s},${(shape.y + (shape.h ?? 24) / 2) * s}`}
          fill={shape.fill}
          stroke={strokeColor}
          strokeWidth={sw}
          strokeLinejoin="round"
        />
      )}
      {shape.kind === "line" && (
        <line
          x1={shape.x * s}
          y1={shape.y * s}
          x2={(shape.x2 ?? shape.x + 20) * s}
          y2={(shape.y2 ?? shape.y) * s}
          stroke={shape.stroke ?? shape.fill}
          strokeWidth={Math.max(2.2, 3.2 * s)}
          strokeLinecap="round"
        />
      )}
    </g>
  );
};

export const SvgCustomStageProps: React.FC<{
  customProps?: CustomPropSpec[];
  width: number;
  groundY: number;
  baseScale: number;
  timeSec: number;
  targetPropId?: string;
  beatAction?: BeatAction;
  beatProgress?: number;
}> = ({ customProps, width, groundY, baseScale, timeSec, targetPropId, beatAction, beatProgress = 0 }) => {
  if (!customProps || customProps.length === 0) return null;

  return (
    <g>
      {customProps
        .filter((p) => p.placement !== "hand_held")
        .map((prop) => {
          const anchor = getCustomPropStageCoords(prop, width, groundY, baseScale);
          const isTargeted = matchesCustomPropId(prop, targetPropId);
          return (
            <g key={prop.id} transform={`translate(${anchor.x}, ${anchor.y})`}>
              <ellipse cx={0} cy={4 * anchor.scale} rx={26 * anchor.scale} ry={7 * anchor.scale} fill="rgba(0,0,0,0.22)" />
              {prop.shapes.map((shape, idx) => (
                <SvgCustomShape
                  key={idx}
                  shape={shape}
                  s={anchor.scale}
                  timeSec={timeSec}
                  isTargetedBeat={isTargeted}
                  beatAction={beatAction}
                  beatProgress={beatProgress}
                />
              ))}
            </g>
          );
        })}
    </g>
  );
};

export const SvgHeldProp: React.FC<{
  propName: string;
  handX: number;
  handY: number;
  s: number;
  customProps?: CustomPropSpec[];
  timeSec?: number;
  beatAction?: BeatAction;
  beatProgress?: number;
}> = ({ propName, handX, handY, s, customProps, timeSec = 0, beatAction, beatProgress = 0 }) => {
  const customMatch = customProps?.find((cp) => matchesCustomPropId(cp, propName));
  if (customMatch) {
    return (
      <g transform={`translate(${handX}, ${handY})`}>
        {customMatch.shapes.map((shape, idx) => (
          <SvgCustomShape
            key={idx}
            shape={shape}
            s={s * 0.72}
            timeSec={timeSec}
            isTargetedBeat={true}
            beatAction={beatAction}
            beatProgress={beatProgress}
          />
        ))}
      </g>
    );
  }

  const p = propName.toLowerCase();
  const ink = "#0F172A";
  const sw = Math.max(1.5, 2.2 * s);

  if (/\b(coin|jar|gold|coin_jar)\b/.test(p)) {
    return (
      <g transform={`translate(${handX}, ${handY})`}>
        <rect x={-12 * s} y={-22 * s} width={24 * s} height={24 * s} rx={5 * s} fill="rgba(186,230,253,0.78)" stroke={ink} strokeWidth={sw} />
        <circle cx={0} cy={-8 * s} r={5 * s} fill="#FACC15" stroke={ink} strokeWidth={sw * 0.8} />
      </g>
    );
  }
  if (/\b(wallet|cash|card|price_tag)\b/.test(p)) {
    return (
      <g transform={`translate(${handX}, ${handY})`}>
        <rect
          x={-13 * s}
          y={-10 * s}
          width={26 * s}
          height={18 * s}
          rx={4 * s}
          fill={/\bprice_tag\b/.test(p) ? "#FACC15" : "#92400E"}
          stroke={ink}
          strokeWidth={sw}
        />
      </g>
    );
  }
  if (/\b(phone|device|screen|tablet)\b/.test(p)) {
    return (
      <g transform={`translate(${handX}, ${handY})`}>
        <rect x={-7 * s} y={-16 * s} width={14 * s} height={22 * s} rx={3 * s} fill="#1E293B" stroke={ink} strokeWidth={sw} />
        <rect x={-4.5 * s} y={-13 * s} width={9 * s} height={15 * s} fill="#38BDF8" />
      </g>
    );
  }
  if (/\b(mug|cup|coffee|tea)\b/.test(p)) {
    return (
      <g transform={`translate(${handX}, ${handY})`}>
        <rect x={-9 * s} y={-14 * s} width={18 * s} height={18 * s} rx={4 * s} fill="#F8FAFC" stroke={ink} strokeWidth={sw} />
      </g>
    );
  }
  if (/\b(gift|package|box|parcel|present)\b/.test(p)) {
    return (
      <g transform={`translate(${handX}, ${handY})`}>
        <rect x={-12 * s} y={-16 * s} width={24 * s} height={20 * s} rx={4 * s} fill="#F59E0B" stroke={ink} strokeWidth={sw} />
        <rect x={-2.5 * s} y={-16 * s} width={5 * s} height={20 * s} fill="#EF4444" />
        <rect x={-12 * s} y={-8 * s} width={24 * s} height={4 * s} fill="#EF4444" />
      </g>
    );
  }
  if (/\b(letter|envelope|mail|ticket|receipt|bill)\b/i.test(p)) {
    return (
      <g transform={`translate(${handX}, ${handY})`}>
        <rect x={-13 * s} y={-10 * s} width={26 * s} height={18 * s} rx={3 * s} fill="#F8FAFC" stroke={ink} strokeWidth={sw} />
        <polyline points={`${-12 * s},${-9 * s} 0,${-1 * s} ${12 * s},${-9 * s}`} fill="none" stroke={ink} strokeWidth={sw * 0.85} />
      </g>
    );
  }
  if (/\b(cheese|food|bread|croissant|apple)\b/.test(p)) {
    return <SvgCheeseWedge x={handX} y={handY + 2 * s} s={s * 0.45} />;
  }
  return (
    <g transform={`translate(${handX}, ${handY})`}>
      <rect x={-11 * s} y={-16 * s} width={22 * s} height={24 * s} rx={4 * s} fill="#3B82F6" stroke={ink} strokeWidth={sw} />
      <rect x={-7 * s} y={-11 * s} width={14 * s} height={3 * s} fill="#F8FAFC" />
      <rect x={-7 * s} y={-5 * s} width={10 * s} height={3 * s} fill="#F8FAFC" />
    </g>
  );
};

// ============================================================================
// 3. EXPLAINER VISUALS, REACTION BADGES, TRANSITIONS & WORD-SYNC CAPTIONS (SVG)
// ============================================================================

export const SvgExplainerVisual: React.FC<{
  vis: ExplainerVisual;
  width: number;
  height: number;
  elapsedSec: number;
}> = ({ vis, width, height, elapsedSec }) => {
  const isPortrait = height > width;
  const { x: anchorX, y: anchorY } = getExplainerAnchorCoords(vis, width, height);
  const scale = isPortrait ? width / 560 : height / 520;
  const entryT = easeOutBack(Math.min(1, elapsedSec / 0.35));

  return (
    <g transform={`translate(${anchorX}, ${anchorY}) scale(${scale * Math.max(0.05, entryT)})`}>
      <rect
        x={-112}
        y={-76}
        width={224}
        height={146}
        rx={16}
        fill="rgba(15, 23, 42, 0.92)"
        stroke="#334155"
        strokeWidth={2.2}
      />
      {vis.title && (
        <text
          x={0}
          y={-48}
          textAnchor="middle"
          fill="#94A3B8"
          fontFamily="DM Sans, sans-serif"
          fontWeight={700}
          fontSize={13}
        >
          {vis.title.toUpperCase()}
        </text>
      )}

      {vis.type === "large_number" && (
        <>
          <text
            x={0}
            y={8}
            textAnchor="middle"
            fill="#FBBF24"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontWeight={800}
            fontSize={38}
          >
            {vis.valueLabel || "3x"}
          </text>
          {vis.secondaryLabel && (
            <text x={0} y={40} textAnchor="middle" fill="#CBD5E1" fontFamily="DM Sans, sans-serif" fontSize={13}>
              {vis.secondaryLabel}
            </text>
          )}
        </>
      )}

      {vis.type === "bar_chart" && (() => {
        const vals = vis.values && vis.values.length > 0 ? vis.values.slice(0, 5) : [25, 55, 85];
        const maxV = Math.max(1, ...vals);
        const bw = 28;
        const gap = 14;
        const totalW = vals.length * bw + (vals.length - 1) * gap;
        const prog = easeInOutCubic(Math.min(1, elapsedSec / 0.8));
        return (
          <g>
            {vals.map((v, idx) => {
              const bh = Math.max(8, (v / maxV) * 68 * prog);
              const bx = -totalW / 2 + idx * (bw + gap);
              return (
                <rect
                  key={idx}
                  x={bx}
                  y={42 - bh}
                  width={bw}
                  height={bh}
                  rx={5}
                  fill={idx === vals.length - 1 ? "#F59E0B" : "#38BDF8"}
                />
              );
            })}
          </g>
        );
      })()}

      {vis.type === "line_chart" && (() => {
        const vals = vis.values && vis.values.length >= 2 ? vis.values.slice(0, 6) : [20, 38, 52, 84];
        const maxV = Math.max(1, ...vals);
        const pts = vals
          .map((v, idx) => {
            const px = -78 + (idx / Math.max(1, vals.length - 1)) * 156;
            const py = 36 - (v / maxV) * 64;
            return `${px},${py}`;
          })
          .join(" ");
        return <polyline points={pts} fill="none" stroke="#FBBF24" strokeWidth={4} strokeLinecap="round" />;
      })()}

      {vis.type === "checklist" && (
        <g>
          {(vis.items?.slice(0, 3) || ["Step 1", "Step 2"]).map((item, idx) => (
            <g key={idx} transform={`translate(-84, ${-18 + idx * 24})`}>
              <circle cx={6} cy={-4} r={6} fill="#10B981" />
              <text x={20} y={0} fill="#F8FAFC" fontFamily="DM Sans, sans-serif" fontSize={13}>
                {item.slice(0, 22)}
              </text>
            </g>
          ))}
        </g>
      )}

      {vis.type === "before_after_split" && (
        <g>
          <rect x={-94} y={-24} width={86} height={74} rx={8} fill="#1E293B" />
          <text x={-51} y={18} textAnchor="middle" fill="#94A3B8" fontFamily="DM Sans, sans-serif" fontWeight={700} fontSize={14}>
            {vis.valueLabel || "Before"}
          </text>
          <rect x={8} y={-24} width={86} height={74} rx={8} fill="rgba(245,158,11,0.18)" stroke="#F59E0B" strokeWidth={1.6} />
          <text x={51} y={18} textAnchor="middle" fill="#FBBF24" fontFamily="DM Sans, sans-serif" fontWeight={700} fontSize={14}>
            {vis.secondaryLabel || "After"}
          </text>
        </g>
      )}

      {vis.type === "coin_jar" && (
        <g transform="translate(0, 44)">
          <rect x={-26} y={-62} width={52} height={60} rx={12} fill="rgba(186,230,253,0.35)" stroke="#94A3B8" strokeWidth={2} />
          {[0, 1, 2, 3].map((i) => (
            <ellipse key={i} cx={0} cy={-12 - i * 9} rx={18} ry={4.5} fill={i % 2 === 0 ? "#FACC15" : "#F59E0B"} />
          ))}
        </g>
      )}

      {(vis.type === "wallet" ||
        vis.type === "price_tag" ||
        vis.type === "balance_scale" ||
        vis.type === "brain" ||
        vis.type === "thought_bubble") && (
        <>
          <text x={0} y={8} textAnchor="middle" fill="#38BDF8" fontFamily="Plus Jakarta Sans, sans-serif" fontWeight={700} fontSize={22}>
            {vis.valueLabel || vis.type.replace("_", " ").toUpperCase()}
          </text>
          {vis.secondaryLabel && (
            <text x={0} y={34} textAnchor="middle" fill="#CBD5E1" fontFamily="DM Sans, sans-serif" fontSize={13}>
              {vis.secondaryLabel}
            </text>
          )}
        </>
      )}
    </g>
  );
};

export const SvgReactionBadge: React.FC<{
  emotion: CharacterEmotion;
  pose: CharacterPose;
  x: number;
  y: number;
  s: number;
  t: number;
  isPaired: boolean;
}> = ({ emotion, pose, x, y, s, t, isPaired }) => {
  const floatY = Math.sin(t * 4) * 3 * s;
  if (emotion === "surprised") {
    return (
      <g transform={`translate(${x}, ${y + floatY})`}>
        <circle cx={0} cy={0} r={14 * s} fill="#FACC15" stroke="#0F172A" strokeWidth={2 * s} />
        <text x={0} y={5 * s} textAnchor="middle" fill="#0F172A" fontFamily="Plus Jakarta Sans, sans-serif" fontWeight={800} fontSize={16 * s}>
          !
        </text>
      </g>
    );
  }
  if (emotion === "angry") {
    return (
      <g transform={`translate(${x}, ${y + floatY})`}>
        <path
          d={`M ${-8 * s} ${-4 * s} L ${-2 * s} 0 L ${-8 * s} ${4 * s} M ${8 * s} ${-4 * s} L ${2 * s} 0 L ${8 * s} ${4 * s}`}
          fill="none"
          stroke="#EF4444"
          strokeWidth={3 * s}
          strokeLinecap="round"
        />
      </g>
    );
  }
  if (pose === "thinking") {
    return (
      <g transform={`translate(${x}, ${y + floatY})`}>
        <circle cx={0} cy={0} r={13 * s} fill="#F8FAFC" stroke="#0F172A" strokeWidth={2 * s} />
        <text x={0} y={5 * s} textAnchor="middle" fill="#0F172A" fontFamily="Plus Jakarta Sans, sans-serif" fontWeight={800} fontSize={15 * s}>
          ?
        </text>
      </g>
    );
  }
  if (isPaired && emotion === "happy") {
    return (
      <g transform={`translate(${x}, ${y + floatY})`}>
        <circle cx={-8 * s} cy={0} r={3 * s} fill="#F59E0B" />
        <circle cx={0} cy={-2 * s} r={3 * s} fill="#F59E0B" />
        <circle cx={8 * s} cy={0} r={3 * s} fill="#F59E0B" />
      </g>
    );
  }
  return null;
};

export const SvgSceneTransition: React.FC<{
  transition: SceneTransition;
  localTime: number;
  dur: number;
  w: number;
  h: number;
}> = ({ transition, localTime, dur, w, h }) => {
  const inDur = transition === "iris" ? 0.35 : transition === "wipe" ? 0.25 : 0.16;
  const outDur = transition === "iris" ? 0.3 : transition === "wipe" ? 0.2 : 0.14;

  let tCover = 0;
  if (localTime < inDur) {
    tCover = 1 - Math.max(0, Math.min(1, localTime / inDur));
  } else if (localTime > dur - outDur) {
    tCover = Math.max(0, Math.min(1, (localTime - (dur - outDur)) / outDur));
  }
  if (tCover <= 0.01) return null;

  if (transition === "wipe") {
    return (
      <rect
        x={localTime < inDur ? w * (1 - tCover) : 0}
        y={0}
        width={w * tCover}
        height={h}
        fill="#0B0F17"
      />
    );
  }
  return <rect x={0} y={0} width={w} height={h} fill="#0B0F17" opacity={tCover} />;
};

// ============================================================================
// 4. STORY-LITERAL VISUAL OVERLAYS (Matching high-density @PhindOut Shorts!)
// ============================================================================

export const SvgStoryOverlay: React.FC<{
  overlay: SceneVisualOverlay;
  w: number;
  h: number;
  localTime: number;
  isPortrait: boolean;
}> = ({ overlay, w, h, localTime, isPortrait }) => {
  if (!overlay || overlay.type === "none") return null;
  const s = isPortrait ? w / 540 : h / 540;
  const ink = "#341450";
  const pop = easeOutBack(Math.min(1, localTime / 0.36));

  if (overlay.type === "prison_bars") {
    const barCount = 5;
    return (
      <g pointerEvents="none">
        {Array.from({ length: barCount }, (_, i) => {
          const bx = (w / (barCount + 1)) * (i + 1);
          const bw = 20 * s;
          return (
            <g key={i}>
              <rect x={bx - bw / 2} y={0} width={bw} height={h} fill="#3F4252" stroke="#1E1B2B" strokeWidth={4 * s} />
              <rect x={bx - bw * 0.22} y={0} width={bw * 0.28} height={h} fill="#6E748C" opacity={0.55} />
            </g>
          );
        })}
        <rect x={0} y={h * 0.14} width={w} height={18 * s} fill="#3F4252" stroke="#1E1B2B" strokeWidth={3.5 * s} />
      </g>
    );
  }

  if (overlay.type === "chat_bubbles") {
    const msgs =
      overlay.messages && overlay.messages.length > 0
        ? overlay.messages.slice(0, 2)
        : [overlay.label || "Hey. Rough day?", "I'm here for you"];
    return (
      <g>
        {/* Floating circular caller avatar */}
        <g transform={`translate(${w * 0.72}, ${h * 0.22}) scale(${Math.max(0.05, pop)})`}>
          <circle r={48 * s} fill="#FDE6C4" stroke="#EA580C" strokeWidth={6 * s} />
          <circle cy={-4 * s} r={22 * s} fill="#E8B896" stroke={ink} strokeWidth={2.8 * s} />
          <path d={`M ${-22 * s} ${-8 * s} Q 0 ${-36 * s} ${22 * s} ${-8 * s} Z`} fill="#C2410C" />
          <circle cx={-7 * s} cy={-4 * s} r={2.8 * s} fill={ink} />
          <circle cx={7 * s} cy={-4 * s} r={2.8 * s} fill={ink} />
          <path d={`M ${-7 * s} ${6 * s} Q 0 ${12 * s} ${7 * s} ${6 * s}`} fill="none" stroke={ink} strokeWidth={2.5 * s} strokeLinecap="round" />
          <circle cx={34 * s} cy={30 * s} r={10 * s} fill="#2DD4BF" stroke="#0F172A" strokeWidth={2 * s} />
        </g>
        {/* Stacked warm orange message bubbles */}
        {msgs.map((msg, idx) => {
          const bw = Math.min(w * 0.62, Math.max(170 * s, msg.length * 10.5 * s + 36 * s));
          const bh = 44 * s;
          const by = h * (0.33 + idx * 0.085);
          const bx = w * 0.56 - bw * 0.5 + idx * 24 * s;
          const mPop = easeOutBack(Math.min(1, Math.max(0, (localTime - idx * 0.22) / 0.34)));
          return (
            <g key={idx} transform={`translate(${bx + bw / 2}, ${by + bh / 2}) scale(${Math.max(0.01, mPop)})`}>
              <rect x={-bw / 2} y={-bh / 2} width={bw} height={bh} rx={22 * s} fill="#EA7B30" stroke="#7C2D12" strokeWidth={2.5 * s} />
              <text
                x={0}
                y={6 * s}
                textAnchor="middle"
                fill="#FFFFFF"
                fontFamily="Fredoka, Plus Jakarta Sans, sans-serif"
                fontWeight={600}
                fontSize={18 * s}
              >
                {msg.slice(0, 26)}
              </text>
            </g>
          );
        })}
      </g>
    );
  }

  if (overlay.type === "thought_bubble") {
    const cx = w * 0.5;
    const cy = h * (isPortrait ? 0.21 : 0.24);
    const icon = overlay.icon || "teeth";
    const floatY = Math.sin(localTime * 2.8) * 5 * s;
    return (
      <g transform={`translate(${cx}, ${cy + floatY}) scale(${Math.max(0.05, pop)})`}>
        {/* Little trailing thought puffs */}
        <circle cx={-12 * s} cy={78 * s} r={9 * s} fill="#FFFFFF" stroke={ink} strokeWidth={3.5 * s} />
        <circle cx={-2 * s} cy={62 * s} r={14 * s} fill="#FFFFFF" stroke={ink} strokeWidth={3.5 * s} />
        {/* Big fluffy cloud */}
        <path
          d={`M ${-98 * s} ${28 * s}
              C ${-132 * s} ${18 * s}, ${-128 * s} ${-34 * s}, ${-90 * s} ${-40 * s}
              C ${-82 * s} ${-76 * s}, ${-32 * s} ${-82 * s}, ${-8 * s} ${-62 * s}
              C ${18 * s} ${-84 * s}, ${76 * s} ${-74 * s}, ${86 * s} ${-42 * s}
              C ${132 * s} ${-36 * s}, ${134 * s} ${18 * s}, ${96 * s} ${30 * s}
              C ${86 * s} ${62 * s}, ${32 * s} ${64 * s}, ${2 * s} ${48 * s}
              C ${-28 * s} ${64 * s}, ${-84 * s} ${58 * s}, ${-98 * s} ${28 * s} Z`}
          fill="#FFFFFF"
          stroke={ink}
          strokeWidth={4.5 * s}
          strokeLinejoin="round"
        />
        {icon === "teeth" && (
          <g fill="#F8FAFC" stroke={ink} strokeWidth={2.2 * s}>
            {[
              [-52, -20, -18],
              [-18, 6, 22],
              [22, -18, 12],
              [52, 8, -28],
              [-8, -32, 35],
            ].map(([tx, ty, rot], i) => (
              <path
                key={i}
                transform={`translate(${tx * s}, ${ty * s}) rotate(${rot}) scale(${s * 0.9})`}
                d="M -10 -12 Q -10 -20 0 -14 Q 10 -20 10 -12 L 8 10 Q 5 18 0 6 Q -5 18 -8 10 Z"
              />
            ))}
          </g>
        )}
        {icon === "coins" && (
          <g>
            {[[-36, 4], [0, -10], [36, 6], [-18, 18], [20, 18]].map(([tx, ty], i) => (
              <circle key={i} cx={tx * s} cy={ty * s} r={16 * s} fill="#FACC15" stroke={ink} strokeWidth={3 * s} />
            ))}
          </g>
        )}
        {icon === "heart" && (
          <path
            d={`M 0 ${26 * s} C ${-52 * s} ${-4 * s}, ${-44 * s} ${-42 * s}, 0 ${-16 * s} C ${44 * s} ${-42 * s}, ${52 * s} ${-4 * s}, 0 ${26 * s} Z`}
            fill="#F43F5E"
            stroke={ink}
            strokeWidth={3.8 * s}
          />
        )}
        {icon === "bulb" && (
          <g>
            <circle cx={0} cy={-12 * s} r={24 * s} fill="#FDE047" stroke={ink} strokeWidth={3.5 * s} />
            <rect x={-10 * s} y={10 * s} width={20 * s} height={16 * s} rx={4 * s} fill="#94A3B8" stroke={ink} strokeWidth={3 * s} />
          </g>
        )}
        {icon === "crown" && (
          <polygon
            points={`${-36 * s},${16 * s} ${-44 * s},${-24 * s} ${-16 * s},${-2 * s} 0,${-32 * s} ${16 * s},${-2 * s} ${44 * s},${-24 * s} ${36 * s},${16 * s}`}
            fill="#FACC15"
            stroke={ink}
            strokeWidth={3.6 * s}
            strokeLinejoin="round"
          />
        )}
        {icon === "star" && (
          <polygon
            points={`0,${-34 * s} ${10 * s},${-10 * s} ${36 * s},${-8 * s} ${16 * s},${10 * s} ${22 * s},${34 * s} 0,${20 * s} ${-22 * s},${34 * s} ${-16 * s},${10 * s} ${-36 * s},${-8 * s} ${-10 * s},${-10 * s}`}
            fill="#FACC15"
            stroke={ink}
            strokeWidth={3.2 * s}
          />
        )}
        {(icon === "key" || icon === "clock") && (
          <text
            x={0}
            y={8 * s}
            textAnchor="middle"
            fill={ink}
            fontFamily="Fredoka, Plus Jakarta Sans, sans-serif"
            fontWeight={700}
            fontSize={26 * s}
          >
            {overlay.label || icon.toUpperCase()}
          </text>
        )}
      </g>
    );
  }

  if (overlay.type === "label_pill") {
    const label = (overlay.label || "SAVE").toUpperCase();
    const pillW = Math.max(118 * s, label.length * 16 * s + 44 * s);
    const pillH = 44 * s;
    const bg = overlay.accentColor || "#99E2D0";
    return (
      <g transform={`translate(${w * 0.5}, ${h * (isPortrait ? 0.38 : 0.25)}) scale(${Math.max(0.05, pop)})`}>
        <rect x={-pillW / 2} y={-pillH / 2} width={pillW} height={pillH} rx={22 * s} fill={bg} stroke={ink} strokeWidth={3.5 * s} />
        <text
          x={0}
          y={8 * s}
          textAnchor="middle"
          fill="#1E102E"
          fontFamily="Fredoka, Plus Jakarta Sans, sans-serif"
          fontWeight={700}
          fontSize={22 * s}
        >
          {label}
        </text>
      </g>
    );
  }

  if (overlay.type === "coin_jar") {
    const dropY = ((localTime * 110) % 72) * s;
    const label = (overlay.label || "SAVE").toUpperCase();
    return (
      <g>
        {/* Floating SAVE pill */}
        <g transform={`translate(${w * 0.5}, ${h * (isPortrait ? 0.45 : 0.28)}) scale(${Math.max(0.05, pop)})`}>
          <rect x={-58 * s} y={-20 * s} width={116 * s} height={40 * s} rx={20 * s} fill="#99E2D0" stroke={ink} strokeWidth={3 * s} />
          <text x={0} y={7 * s} textAnchor="middle" fill="#1E102E" fontFamily="Fredoka, Plus Jakarta Sans, sans-serif" fontWeight={700} fontSize={20 * s}>
            {label}
          </text>
        </g>
        {/* Sparkling Glass Jar with animated dropping gold coin */}
        <g transform={`translate(${w * 0.5}, ${h * 0.72})`}>
          <path
            d={`M ${-42 * s} ${-76 * s} L ${42 * s} ${-76 * s} L ${50 * s} ${-56 * s} L ${50 * s} ${4 * s} Q ${50 * s} ${18 * s} ${32 * s} ${18 * s} L ${-32 * s} ${18 * s} Q ${-50 * s} ${18 * s} ${-50 * s} ${4 * s} L ${-50 * s} ${-56 * s} Z`}
            fill="#E0F2FE"
            fillOpacity={0.62}
            stroke="#FFFFFF"
            strokeWidth={4 * s}
          />
          {/* Stacked gold coins */}
          <ellipse cx={-20 * s} cy={6 * s} rx={18 * s} ry={7 * s} fill="#FACC15" stroke="#92400E" strokeWidth={2.2 * s} />
          <ellipse cx={16 * s} cy={6 * s} rx={18 * s} ry={7 * s} fill="#FACC15" stroke="#92400E" strokeWidth={2.2 * s} />
          <ellipse cx={0} cy={-2 * s} rx={18 * s} ry={7 * s} fill="#FDE047" stroke="#92400E" strokeWidth={2.2 * s} />
          {/* Dropping coin */}
          <ellipse cx={-6 * s} cy={-64 * s + dropY} rx={16 * s} ry={6.5 * s} fill="#FACC15" stroke="#92400E" strokeWidth={2.2 * s} />
        </g>
      </g>
    );
  }

  if (overlay.type === "tether_metaphor") {
    const label = (overlay.label || "HOW IT FEELS").toUpperCase();
    const pillW = Math.max(150 * s, label.length * 14 * s + 40 * s);
    return (
      <g>
        <g transform={`translate(${w * 0.5}, ${h * 0.34}) scale(${Math.max(0.05, pop)})`}>
          <rect x={-pillW / 2} y={-21 * s} width={pillW} height={42 * s} rx={21 * s} fill="#F8E8DA" stroke={ink} strokeWidth={3 * s} />
          <text x={0} y={7 * s} textAnchor="middle" fill="#1E102E" fontFamily="Fredoka, Plus Jakarta Sans, sans-serif" fontWeight={700} fontSize={19 * s}>
            {label}
          </text>
        </g>
        {/* Golden curved leash connecting two wrists */}
        <path
          d={`M ${w * 0.42} ${h * 0.54} Q ${w * 0.5} ${h * 0.68} ${w * 0.62} ${h * 0.66}`}
          fill="none"
          stroke="#FACC15"
          strokeWidth={8 * s}
          strokeLinecap="round"
        />
        <circle cx={w * 0.42} cy={h * 0.54} r={14 * s} fill="none" stroke="#FACC15" strokeWidth={6 * s} />
        <circle cx={w * 0.62} cy={h * 0.66} r={13 * s} fill="none" stroke="#FACC15" strokeWidth={6 * s} />
      </g>
    );
  }

  if (overlay.type === "heart_badge") {
    const pulse = 1 + 0.08 * Math.sin(localTime * 5);
    return (
      <g transform={`translate(${w * 0.5}, ${h * 0.25}) scale(${Math.max(0.05, pop * pulse)})`}>
        <path
          d={`M 0 ${34 * s} C ${-58 * s} ${-2 * s}, ${-48 * s} ${-48 * s}, 0 ${-18 * s} C ${48 * s} ${-48 * s}, ${58 * s} ${-2 * s}, 0 ${34 * s} Z`}
          fill="#EF4444"
          stroke={ink}
          strokeWidth={4 * s}
        />
        <path d={`M ${-22 * s} ${-20 * s} Q ${-14 * s} ${-28 * s} ${-8 * s} ${-18 * s}`} fill="none" stroke="#FFFFFF" strokeWidth={4 * s} strokeLinecap="round" opacity={0.7} />
      </g>
    );
  }

  if (overlay.type === "moon_silhouette") {
    // Sleek perched wolf/fox silhouette against huge luminous full moon (matches 120410!)
    return (
      <g transform={`translate(${w * 0.62}, ${h * 0.38}) scale(${s * 1.15})`}>
        <path
          d="M -68 58 Q -34 38 -8 10 L 14 -34 L 22 -58 L 32 -36 L 44 -54 L 46 -26 L 78 -14 Q 82 -4 62 0 L 42 6 L 34 46 L 48 62 L 26 62 L 16 26 L -4 62 L -36 62 Q -56 68 -68 58 Z"
          fill="#1B1228"
        />
      </g>
    );
  }

  return null;
};

// Bold outlined word-pop captions matching viral YouTube Shorts (@PhindOut)
export const SvgCaptions: React.FC<{
  text: string;
  localTime: number;
  capStart: number;
  capEnd: number;
  w: number;
  h: number;
  isPortrait: boolean;
  wordTimestamps?: WordTimestamp[];
  highlightColor?: string;
}> = ({
  text,
  localTime,
  capStart,
  capEnd,
  w,
  h,
  isPortrait,
  wordTimestamps,
  highlightColor = "#FDE047",
}) => {
  const timedWords = resolveCaptionWordTimings(text, capStart, capEnd, wordTimestamps);
  if (timedWords.length === 0) return null;

  let activeIdx = timedWords.findIndex((tw) => localTime >= tw.startSec && localTime <= tw.endSec);
  if (activeIdx === -1) {
    activeIdx = localTime < timedWords[0].startSec ? 0 : timedWords.length - 1;
  }

  const maxPerGroup = isPortrait ? 3 : 5;
  const groupStart = Math.floor(activeIdx / maxPerGroup) * maxPerGroup;
  const group = timedWords.slice(groupStart, groupStart + maxPerGroup);
  const fontSize = Math.round(isPortrait ? w * 0.072 : h * 0.068);
  const yPos = isPortrait ? h * 0.85 : h * 0.88;
  const strokeW = Math.max(6, Math.round(fontSize * 0.22));

  return (
    <g pointerEvents="none">
      <text
        x={w / 2}
        y={yPos}
        textAnchor="middle"
        fontFamily="Fredoka, Plus Jakarta Sans, sans-serif"
        fontWeight={700}
        fontSize={fontSize}
        stroke="#1C0C2E"
        strokeWidth={strokeW}
        strokeLinejoin="round"
        style={{ paintOrder: "stroke fill" }}
      >
        {group.map((item, idx) => {
          const isCurrent = groupStart + idx === activeIdx;
          return (
            <tspan key={idx} fill={isCurrent ? highlightColor : "#FFFFFF"}>
              {idx > 0 ? " " : ""}
              {item.word}
            </tspan>
          );
        })}
      </text>
    </g>
  );
};
