import type {
  BackgroundConfig,
  Character,
  CharacterEmotion,
  CharacterPose,
  Project,
  Scene,
  SceneTransition,
  VisemeShape,
} from "../types";
import { getActiveViseme } from "./lipsync";
import { drawAnimalRig, inferCharacterSpecies } from "./animalRigs";
import {
  drawCageBack,
  drawCageFront,
  drawCheeseWedge,
  drawFoodPile,
  drawSceneProps,
  hasCageProp,
  hasFoodProp,
  type CageBounds,
} from "./propRenderer";

export interface DrawFrameOptions {
  showCaptions?: boolean;
  showSceneLabel?: boolean;
  customDurations?: number[];
}

function shadeHex(hex: string, percent: number): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  const r = Math.min(255, Math.max(0, ((num >> 16) & 255) + Math.round(2.55 * percent)));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 255) + Math.round(2.55 * percent)));
  const b = Math.min(255, Math.max(0, (num & 255) + Math.round(2.55 * percent)));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawBackground(
  ctx: CanvasRenderingContext2D,
  bg: BackgroundConfig,
  w: number,
  h: number,
  localTime: number
) {
  const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.78);
  const topTint =
    bg.timeOfDay === "night"
      ? shadeHex(bg.skyColor, -26)
      : bg.timeOfDay === "sunset"
      ? shadeHex(bg.skyColor, 10)
      : shadeHex(bg.skyColor, -6);
  const bottomTint =
    bg.timeOfDay === "sunset"
      ? "#F59E0B"
      : bg.timeOfDay === "morning"
      ? shadeHex(bg.skyColor, 26)
      : shadeHex(bg.skyColor, 16);

  skyGrad.addColorStop(0, topTint);
  skyGrad.addColorStop(1, bottomTint);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  const horizonY = h * 0.72;

  // Celestial light / stars for exteriors
  if (bg.timeOfDay === "night" && bg.preset !== "bakery_interior" && bg.preset !== "cozy_room" && bg.preset !== "library_hall") {
    ctx.fillStyle = "rgba(255, 252, 235, 0.75)";
    for (let i = 0; i < 28; i++) {
      const sx = ((i * 197.3) % w);
      const sy = ((i * 89.7) % (horizonY * 0.72));
      const twinkle = 0.45 + 0.55 * Math.sin(localTime * 2.1 + i * 1.7);
      ctx.globalAlpha = twinkle;
      ctx.beginPath();
      ctx.arc(sx, sy, (i % 3 === 0 ? 2.4 : 1.4) * (w / 960), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Moon
    ctx.fillStyle = "#FEF3C7";
    ctx.beginPath();
    ctx.arc(w * 0.8, h * 0.2, Math.min(w, h) * 0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(254, 243, 199, 0.14)";
    ctx.beginPath();
    ctx.arc(w * 0.8, h * 0.2, Math.min(w, h) * 0.12, 0, Math.PI * 2);
    ctx.fill();
  } else if (bg.preset !== "bakery_interior" && bg.preset !== "cozy_room" && bg.preset !== "library_hall") {
    // Soft sun + drifting clouds
    ctx.fillStyle = bg.timeOfDay === "sunset" ? "rgba(254, 215, 170, 0.85)" : "rgba(255, 251, 235, 0.85)";
    ctx.beginPath();
    ctx.arc(w * 0.78, h * 0.22, Math.min(w, h) * 0.075, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
    for (let i = 0; i < 4; i++) {
      const cx = ((i * w * 0.34 + localTime * (12 + i * 3)) % (w + 220)) - 110;
      const cy = h * (0.14 + (i % 2) * 0.11);
      ctx.beginPath();
      ctx.ellipse(cx, cy, w * 0.08, h * 0.032, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + w * 0.045, cy - h * 0.015, w * 0.055, h * 0.028, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Preset-specific midground architecture / scenery
  if (bg.preset === "bakery_interior") {
    // Warm wooden wall wainscoting
    ctx.fillStyle = shadeHex(bg.skyColor, -12);
    ctx.fillRect(0, horizonY - h * 0.28, w, h * 0.28);
    // Arched bakery window showing night/day sky outside
    const winW = w * 0.34;
    const winH = h * 0.34;
    const winX = w * 0.5 - winW / 2;
    const winY = h * 0.16;
    ctx.fillStyle = bg.timeOfDay === "night" ? "#0F172A" : "#BAE6FD";
    drawRoundedRect(ctx, winX, winY, winW, winH, winW * 0.12);
    ctx.fill();
    ctx.strokeStyle = "#78350F";
    ctx.lineWidth = Math.max(4, w * 0.008);
    ctx.stroke();
    // Window mullion
    ctx.beginPath();
    ctx.moveTo(winX + winW / 2, winY);
    ctx.lineTo(winX + winW / 2, winY + winH);
    ctx.moveTo(winX, winY + winH * 0.55);
    ctx.lineTo(winX + winW, winY + winH * 0.55);
    ctx.stroke();
    // Hanging warm pendant lamps
    for (const lx of [w * 0.22, w * 0.78]) {
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = Math.max(2, w * 0.003);
      ctx.beginPath();
      ctx.moveTo(lx, 0);
      ctx.lineTo(lx, h * 0.18);
      ctx.stroke();
      ctx.fillStyle = "#F59E0B";
      ctx.beginPath();
      ctx.arc(lx, h * 0.2, Math.min(w, h) * 0.036, Math.PI, 0);
      ctx.fill();
      const glow = ctx.createRadialGradient(lx, h * 0.22, 4, lx, h * 0.22, Math.min(w, h) * 0.22);
      glow.addColorStop(0, "rgba(251, 191, 36, 0.32)");
      glow.addColorStop(1, "rgba(251, 191, 36, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(lx - w * 0.25, 0, w * 0.5, h * 0.6);
    }
    // Shelves with pastry loaves
    ctx.fillStyle = "#92400E";
    drawRoundedRect(ctx, w * 0.06, h * 0.36, w * 0.22, h * 0.018, 4);
    ctx.fill();
    drawRoundedRect(ctx, w * 0.72, h * 0.36, w * 0.22, h * 0.018, 4);
    ctx.fill();
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i % 2 === 0 ? "#D97706" : "#FDE68A";
      ctx.beginPath();
      ctx.ellipse(w * (0.1 + i * 0.065), h * 0.346, w * 0.022, h * 0.018, 0, Math.PI, 0);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(w * (0.76 + i * 0.065), h * 0.346, w * 0.022, h * 0.018, 0, Math.PI, 0);
      ctx.fill();
    }
    // Counter silhouette
    ctx.fillStyle = shadeHex(bg.groundColor, 14);
    ctx.fillRect(0, horizonY - h * 0.09, w, h * 0.09);
  } else if (bg.preset === "city_street" || bg.preset === "rooftop_skyline" || bg.preset === "rainy_alley") {
    const buildingCount = 10;
    for (let i = 0; i < buildingCount; i++) {
      const bw = w / buildingCount + 8;
      const bx = i * (w / buildingCount) - 4;
      const bh = h * (0.24 + ((i * 53) % 28) / 100);
      ctx.fillStyle = shadeHex(bg.skyColor, bg.timeOfDay === "night" ? -14 - (i % 3) * 5 : -10 - (i % 2) * 8);
      ctx.fillRect(bx, horizonY - bh, bw, bh);

      // Lit windows
      const cols = 3;
      const rows = Math.max(2, Math.floor(bh / (h * 0.075)));
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const lit = (i * 7 + r * 3 + c * 5) % 4 !== 0;
          ctx.fillStyle = lit
            ? bg.timeOfDay === "night"
              ? "rgba(253, 224, 71, 0.55)"
              : "rgba(255, 255, 255, 0.25)"
            : "rgba(15, 23, 42, 0.3)";
          const wx = bx + bw * (0.18 + c * 0.27);
          const wy = horizonY - bh + h * 0.03 + r * h * 0.06;
          ctx.fillRect(wx, wy, bw * 0.14, h * 0.028);
        }
      }
    }
    if (bg.preset === "rainy_alley") {
      ctx.strokeStyle = "rgba(186, 230, 253, 0.32)";
      ctx.lineWidth = Math.max(1, w * 0.0016);
      for (let i = 0; i < 48; i++) {
        const rx = ((i * 61.7 + localTime * 220) % (w + 100)) - 50;
        const ry = ((i * 93.3 + localTime * 680) % h);
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 9, ry + 26);
        ctx.stroke();
      }
    }
  } else if (bg.preset === "forest_clearing" || bg.preset === "meadow_hills") {
    // Layered rolling hills
    ctx.fillStyle = shadeHex(bg.groundColor, -12);
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    ctx.quadraticCurveTo(w * 0.25, horizonY - h * 0.18, w * 0.55, horizonY - h * 0.05);
    ctx.quadraticCurveTo(w * 0.82, horizonY - h * 0.22, w, horizonY - h * 0.07);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    if (bg.preset === "forest_clearing") {
      for (let i = 0; i < 7; i++) {
        const tx = w * (0.06 + i * 0.15);
        const th = h * (0.26 + (i % 3) * 0.06);
        ctx.fillStyle = "#5C4033";
        ctx.fillRect(tx - w * 0.012, horizonY - th * 0.35, w * 0.024, th * 0.42);
        ctx.fillStyle = shadeHex(bg.groundColor, i % 2 === 0 ? -18 : -6);
        ctx.beginPath();
        ctx.moveTo(tx, horizonY - th);
        ctx.lineTo(tx - w * 0.065, horizonY - th * 0.22);
        ctx.lineTo(tx + w * 0.065, horizonY - th * 0.22);
        ctx.closePath();
        ctx.fill();
      }
    }
  } else if (bg.preset === "library_hall") {
    ctx.fillStyle = shadeHex(bg.skyColor, -10);
    for (let i = 0; i < 5; i++) {
      const sx = w * (0.05 + i * 0.19);
      ctx.fillStyle = "#451A03";
      ctx.fillRect(sx, h * 0.14, w * 0.15, horizonY - h * 0.12);
      for (let r = 0; r < 4; r++) {
        const sy = h * (0.22 + r * 0.12);
        for (let b = 0; b < 5; b++) {
          ctx.fillStyle = ["#B45309", "#1D4ED8", "#047857", "#991B1B", "#6D28D9"][(i + r + b) % 5];
          ctx.fillRect(sx + w * (0.012 + b * 0.026), sy - h * 0.06, w * 0.02, h * 0.065);
        }
      }
    }
  } else {
    // cozy_room
    ctx.fillStyle = shadeHex(bg.skyColor, -8);
    ctx.fillRect(0, horizonY - h * 0.03, w, h * 0.03);
    // Framed poster
    ctx.fillStyle = "#1E293B";
    drawRoundedRect(ctx, w * 0.14, h * 0.2, w * 0.18, h * 0.24, 6);
    ctx.fill();
    ctx.fillStyle = "#F59E0B";
    ctx.beginPath();
    ctx.arc(w * 0.23, h * 0.31, Math.min(w, h) * 0.045, 0, Math.PI * 2);
    ctx.fill();
    // Side lamp
    ctx.fillStyle = "#334155";
    ctx.fillRect(w * 0.82, h * 0.36, w * 0.012, horizonY - h * 0.36);
    ctx.fillStyle = "#FDE68A";
    ctx.beginPath();
    ctx.moveTo(w * 0.785, h * 0.38);
    ctx.lineTo(w * 0.865, h * 0.38);
    ctx.lineTo(w * 0.848, h * 0.3);
    ctx.lineTo(w * 0.802, h * 0.3);
    ctx.closePath();
    ctx.fill();
  }

  // Ground plane
  const groundGrad = ctx.createLinearGradient(0, horizonY, 0, h);
  groundGrad.addColorStop(0, bg.groundColor);
  groundGrad.addColorStop(1, shadeHex(bg.groundColor, -24));
  ctx.fillStyle = groundGrad;
  ctx.fillRect(0, horizonY, w, h - horizonY);

  // Subtle ambient dust motes
  ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
  for (let i = 0; i < 12; i++) {
    const mx = (i * 113 + Math.sin(localTime * 0.6 + i) * 28) % w;
    const my = ((i * 71 + localTime * 8) % (horizonY * 0.95));
    ctx.beginPath();
    ctx.arc(mx, my, 1.8 * (w / 960), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawMouth(
  ctx: CanvasRenderingContext2D,
  viseme: VisemeShape,
  emotion: CharacterEmotion,
  scale: number
) {
  ctx.save();
  ctx.translate(0, 12 * scale);

  const ink = "#1E293B";
  const tongue = "#E11D48";
  const teeth = "#F8FAFC";

  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.6 * scale;
  ctx.lineCap = "round";

  switch (viseme) {
    case "X": {
      // Rest expression based on emotion
      ctx.beginPath();
      if (emotion === "happy") {
        ctx.arc(0, -3 * scale, 10 * scale, 0.2, Math.PI - 0.2);
      } else if (emotion === "sad") {
        ctx.arc(0, 8 * scale, 9 * scale, Math.PI + 0.3, -0.3);
      } else if (emotion === "surprised") {
        ctx.fillStyle = ink;
        ctx.ellipse(0, 2 * scale, 5 * scale, 6.5 * scale, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return;
      } else if (emotion === "angry") {
        ctx.moveTo(-9 * scale, 3 * scale);
        ctx.lineTo(9 * scale, -1 * scale);
      } else {
        ctx.moveTo(-8 * scale, 1 * scale);
        ctx.quadraticCurveTo(0, 3 * scale, 8 * scale, 1 * scale);
      }
      ctx.stroke();
      break;
    }
    case "A": {
      // Closed lips pressed (M, B, P)
      ctx.beginPath();
      ctx.moveTo(-10 * scale, 1 * scale);
      ctx.lineTo(10 * scale, 1 * scale);
      ctx.stroke();
      break;
    }
    case "B": {
      // Narrow teeth clenched (S, T, K, EE)
      ctx.fillStyle = teeth;
      drawRoundedRect(ctx, -11 * scale, -4 * scale, 22 * scale, 8 * scale, 4 * scale);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-10 * scale, 0);
      ctx.lineTo(10 * scale, 0);
      ctx.lineWidth = 1.4 * scale;
      ctx.stroke();
      break;
    }
    case "C": {
      // Medium open vowel (EH, AE)
      ctx.fillStyle = "#3F1D2E";
      drawRoundedRect(ctx, -12 * scale, -5 * scale, 24 * scale, 12 * scale, 6 * scale);
      ctx.fill();
      ctx.fillStyle = tongue;
      ctx.beginPath();
      ctx.ellipse(0, 4.5 * scale, 7 * scale, 3 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case "D": {
      // Wide open AH
      ctx.fillStyle = "#3F1D2E";
      drawRoundedRect(ctx, -13 * scale, -6 * scale, 26 * scale, 18 * scale, 8 * scale);
      ctx.fill();
      ctx.fillStyle = teeth;
      ctx.fillRect(-10 * scale, -5 * scale, 20 * scale, 4.5 * scale);
      ctx.fillStyle = tongue;
      ctx.beginPath();
      ctx.ellipse(0, 7 * scale, 8 * scale, 4 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case "E": {
      // Rounded O
      ctx.fillStyle = "#3F1D2E";
      ctx.beginPath();
      ctx.ellipse(0, 2 * scale, 9 * scale, 10 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case "F": {
      // Tight OO / W
      ctx.fillStyle = "#3F1D2E";
      ctx.beginPath();
      ctx.ellipse(0, 2 * scale, 6 * scale, 6.5 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case "G": {
      // Upper teeth touching lower lip (F, V)
      ctx.fillStyle = teeth;
      drawRoundedRect(ctx, -9 * scale, -3 * scale, 18 * scale, 5 * scale, 2 * scale);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-10 * scale, 3 * scale);
      ctx.quadraticCurveTo(0, 5 * scale, 10 * scale, 3 * scale);
      ctx.stroke();
      break;
    }
    case "H": {
      // Tongue up (L)
      ctx.fillStyle = "#3F1D2E";
      drawRoundedRect(ctx, -10 * scale, -5 * scale, 20 * scale, 13 * scale, 6 * scale);
      ctx.fill();
      ctx.fillStyle = tongue;
      ctx.beginPath();
      ctx.ellipse(0, 1 * scale, 5.5 * scale, 4 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
  }
  ctx.restore();
}

export function drawCharacterRig(
  ctx: CanvasRenderingContext2D,
  character: Character,
  x: number,
  groundY: number,
  baseScale: number,
  options: {
    facing: "left" | "right";
    pose: CharacterPose;
    emotion: CharacterEmotion;
    viseme: VisemeShape;
    timeSec: number;
    isSpeaking: boolean;
  }
) {
  const species = inferCharacterSpecies(character);
  if (species !== "human" && species !== "robot") {
    drawAnimalRig(ctx, species, character, x, groundY, baseScale, options);
    return;
  }

  const { rig } = character;
  const s = baseScale * rig.heightScale;
  const flip = options.facing === "left" ? -1 : 1;

  // Alive idle breathing + subtle speaking squash-and-stretch
  const breath = Math.sin(options.timeSec * 2.8 + x * 0.01) * 2.5 * s;
  const speakBounce = options.isSpeaking ? Math.abs(Math.sin(options.timeSec * 9.5)) * 3.8 * s : 0;
  const excitedHop = options.pose === "excited" ? Math.abs(Math.sin(options.timeSec * 7.2)) * 13 * s : 0;
  const walkSwing = options.pose === "walk" ? Math.sin(options.timeSec * 7.5) * 0.42 : 0;
  const squashY = 1 + (options.isSpeaking ? Math.sin(options.timeSec * 9.5) * 0.018 : Math.sin(options.timeSec * 2.8) * 0.009);
  const squashX = 1 / Math.sqrt(squashY);

  // Soft ground shadow
  ctx.save();
  ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
  ctx.beginPath();
  ctx.ellipse(x, groundY + 4 * s, 44 * s, 10 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(x, groundY - excitedHop - speakBounce);
  ctx.scale(flip * squashX, squashY);

  const torsoWidth =
    rig.bodyShape === "broad" ? 72 * s : rig.bodyShape === "slim" ? 48 * s : rig.bodyShape === "compact" ? 58 * s : 60 * s;
  const torsoHeight = rig.bodyShape === "compact" ? 68 * s : 84 * s;
  const legHeight = rig.bodyShape === "compact" ? 46 * s : 60 * s;

  const hipY = -legHeight;
  const shoulderY = hipY - torsoHeight + breath * 0.4;
  const headRadius = 38 * s;
  const headCenterY = shoulderY - headRadius - 10 * s + breath * 0.6;

  // Legs
  const drawLeg = (lx: number, angle: number) => {
    ctx.save();
    ctx.translate(lx, hipY);
    ctx.rotate(angle);
    ctx.strokeStyle = shadeHex(rig.outfitColor, -28);
    ctx.lineWidth = 17 * s;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, legHeight - 6 * s);
    ctx.stroke();
    // Shoe
    ctx.fillStyle = "#1E293B";
    drawRoundedRect(ctx, -10 * s, legHeight - 11 * s, 26 * s, 12 * s, 6 * s);
    ctx.fill();
    ctx.restore();
  };

  drawLeg(-torsoWidth * 0.22, walkSwing);
  drawLeg(torsoWidth * 0.22, -walkSwing);

  // Back arm
  const armAngles = getArmAngles(options.pose, options.timeSec);
  const drawArm = (ax: number, angle: number, forearmAngle: number, isFront: boolean) => {
    ctx.save();
    ctx.translate(ax, shoulderY + 14 * s);
    ctx.rotate(angle);
    ctx.strokeStyle = isFront ? rig.outfitColor : shadeHex(rig.outfitColor, -14);
    ctx.lineWidth = 14 * s;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 34 * s);
    ctx.stroke();

    ctx.translate(0, 34 * s);
    ctx.rotate(forearmAngle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 28 * s);
    ctx.stroke();

    // Hand
    ctx.fillStyle = rig.skinColor;
    ctx.beginPath();
    ctx.arc(0, 31 * s, 9 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  drawArm(-torsoWidth * 0.48, armAngles.backUpper, armAngles.backLower, false);

  // Torso
  ctx.fillStyle = rig.outfitColor;
  ctx.strokeStyle = shadeHex(rig.outfitColor, -30);
  ctx.lineWidth = 2.5 * s;
  drawRoundedRect(ctx, -torsoWidth / 2, shoulderY, torsoWidth, torsoHeight + 6 * s, 22 * s);
  ctx.fill();
  ctx.stroke();

  // Outfit details
  if (rig.outfitStyle === "apron") {
    ctx.fillStyle = rig.accentColor;
    drawRoundedRect(ctx, -torsoWidth * 0.32, shoulderY + 18 * s, torsoWidth * 0.64, torsoHeight - 10 * s, 10 * s);
    ctx.fill();
  } else if (rig.outfitStyle === "hoodie") {
    ctx.strokeStyle = rig.accentColor;
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.moveTo(-7 * s, shoulderY + 8 * s);
    ctx.lineTo(-7 * s, shoulderY + 34 * s);
    ctx.moveTo(7 * s, shoulderY + 8 * s);
    ctx.lineTo(7 * s, shoulderY + 34 * s);
    ctx.stroke();
  } else if (rig.outfitStyle === "jacket" || rig.outfitStyle === "suit") {
    ctx.fillStyle = rig.accentColor;
    ctx.fillRect(-5 * s, shoulderY + 4 * s, 10 * s, torsoHeight - 4 * s);
  } else if (rig.outfitStyle === "jumpsuit") {
    ctx.fillStyle = rig.accentColor;
    ctx.fillRect(-torsoWidth / 2 + 4 * s, shoulderY + torsoHeight * 0.52, torsoWidth - 8 * s, 8 * s);
  }

  // Accessory: scarf
  if (rig.accessory === "scarf") {
    ctx.fillStyle = rig.accentColor;
    drawRoundedRect(ctx, -torsoWidth * 0.42, shoulderY - 8 * s, torsoWidth * 0.84, 17 * s, 8 * s);
    ctx.fill();
    drawRoundedRect(ctx, torsoWidth * 0.08, shoulderY + 4 * s, 13 * s, 32 * s, 6 * s);
    ctx.fill();
  } else if (rig.accessory === "badge") {
    ctx.fillStyle = "#FBBF24";
    ctx.beginPath();
    ctx.arc(torsoWidth * 0.2, shoulderY + 26 * s, 7 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  // Neck
  ctx.fillStyle = shadeHex(rig.skinColor, -10);
  ctx.fillRect(-9 * s, shoulderY - 12 * s, 18 * s, 16 * s);

  // Head group (slight tilt with emotion/speaking)
  ctx.save();
  const headTilt =
    options.emotion === "sad"
      ? 0.09
      : options.pose === "thinking"
      ? -0.1
      : options.isSpeaking
      ? Math.sin(options.timeSec * 5.2) * 0.04
      : Math.sin(options.timeSec * 1.8) * 0.015;
  ctx.translate(0, headCenterY);
  ctx.rotate(headTilt);

  // Fox ears or robot antenna behind head
  if (rig.hairStyle === "fox_ears") {
    ctx.fillStyle = rig.hairColor;
    ctx.beginPath();
    ctx.moveTo(-26 * s, -22 * s);
    ctx.lineTo(-34 * s, -58 * s);
    ctx.lineTo(-6 * s, -34 * s);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(26 * s, -22 * s);
    ctx.lineTo(34 * s, -58 * s);
    ctx.lineTo(6 * s, -34 * s);
    ctx.closePath();
    ctx.fill();
    // Inner ear
    ctx.fillStyle = "#FEF3C7";
    ctx.beginPath();
    ctx.moveTo(-22 * s, -28 * s);
    ctx.lineTo(-27 * s, -47 * s);
    ctx.lineTo(-11 * s, -34 * s);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(22 * s, -28 * s);
    ctx.lineTo(27 * s, -47 * s);
    ctx.lineTo(11 * s, -34 * s);
    ctx.closePath();
    ctx.fill();
  } else if (rig.hairStyle === "robot_dome" || rig.accessory === "antenna") {
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 4 * s;
    ctx.beginPath();
    ctx.moveTo(0, -headRadius);
    ctx.lineTo(0, -headRadius - 22 * s);
    ctx.stroke();
    ctx.fillStyle = rig.accentColor;
    ctx.beginPath();
    ctx.arc(0, -headRadius - 24 * s, 7 * s, 0, Math.PI * 2);
    ctx.fill();
  } else if (rig.hairStyle === "ponytail") {
    ctx.fillStyle = rig.hairColor;
    ctx.beginPath();
    ctx.ellipse(-36 * s, -6 * s, 14 * s, 26 * s, 0.35, 0, Math.PI * 2);
    ctx.fill();
  }

  // Head silhouette
  ctx.fillStyle = rig.skinColor;
  ctx.strokeStyle = shadeHex(rig.skinColor, -26);
  ctx.lineWidth = 2.6 * s;
  if (rig.hairStyle === "robot_dome") {
    drawRoundedRect(ctx, -headRadius, -headRadius * 0.92, headRadius * 2, headRadius * 1.84, 18 * s);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.ellipse(0, 0, headRadius, headRadius * 0.96, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Hair cap
  ctx.fillStyle = rig.hairColor;
  if (rig.hairStyle === "short" || rig.hairStyle === "bob") {
    ctx.beginPath();
    ctx.arc(0, -6 * s, headRadius * 1.03, Math.PI * 0.95, Math.PI * 2.05);
    ctx.fill();
    if (rig.hairStyle === "bob") {
      ctx.fillRect(-headRadius * 1.02, -8 * s, 12 * s, 34 * s);
      ctx.fillRect(headRadius * 1.02 - 12 * s, -8 * s, 12 * s, 34 * s);
    }
  } else if (rig.hairStyle === "spiky") {
    ctx.beginPath();
    ctx.moveTo(-headRadius, -4 * s);
    ctx.lineTo(-28 * s, -48 * s);
    ctx.lineTo(-10 * s, -32 * s);
    ctx.lineTo(0, -54 * s);
    ctx.lineTo(14 * s, -32 * s);
    ctx.lineTo(30 * s, -46 * s);
    ctx.lineTo(headRadius, -4 * s);
    ctx.closePath();
    ctx.fill();
  } else if (rig.hairStyle === "curly") {
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.arc(i * 11 * s, -28 * s + Math.abs(i) * 4 * s, 13 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (rig.hairStyle === "cap") {
    ctx.beginPath();
    ctx.arc(0, -10 * s, headRadius * 1.02, Math.PI, 0);
    ctx.fill();
    drawRoundedRect(ctx, -headRadius * 0.2, -16 * s, headRadius * 1.4, 9 * s, 4 * s);
    ctx.fill();
  } else if (rig.hairStyle === "fox_ears") {
    // Cheek tufts
    ctx.fillStyle = rig.hairColor;
    ctx.beginPath();
    ctx.moveTo(-headRadius * 0.85, 2 * s);
    ctx.lineTo(-headRadius * 1.25, 10 * s);
    ctx.lineTo(-headRadius * 0.78, 18 * s);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(headRadius * 0.85, 2 * s);
    ctx.lineTo(headRadius * 1.25, 10 * s);
    ctx.lineTo(headRadius * 0.78, 18 * s);
    ctx.closePath();
    ctx.fill();
  }

  // Eyes (with natural periodic blink every ~3.4s)
  const blinkPhase = (options.timeSec + x * 0.017) % 3.4;
  const isBlinking = blinkPhase > 3.26;
  const eyeY = -6 * s;
  const eyeOffsetX = 13 * s;

  if (rig.eyeStyle === "visor") {
    ctx.fillStyle = "#0F172A";
    drawRoundedRect(ctx, -26 * s, eyeY - 10 * s, 52 * s, 20 * s, 8 * s);
    ctx.fill();
    ctx.fillStyle = rig.accentColor;
    const eyeH = isBlinking ? 2 * s : options.emotion === "happy" ? 6 * s : 10 * s;
    drawRoundedRect(ctx, -18 * s, eyeY - eyeH / 2, 12 * s, eyeH, 3 * s);
    ctx.fill();
    drawRoundedRect(ctx, 6 * s, eyeY - eyeH / 2, 12 * s, eyeH, 3 * s);
    ctx.fill();
  } else {
    for (const dir of [-1, 1]) {
      const ex = dir * eyeOffsetX + 2 * s;
      if (isBlinking) {
        ctx.strokeStyle = "#0F172A";
        ctx.lineWidth = 2.8 * s;
        ctx.beginPath();
        ctx.moveTo(ex - 6 * s, eyeY);
        ctx.lineTo(ex + 6 * s, eyeY);
        ctx.stroke();
      } else {
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        const ry = rig.eyeStyle === "sleepy" ? 5.5 * s : 7.5 * s;
        ctx.ellipse(ex, eyeY, 6.8 * s, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#0F172A";
        ctx.beginPath();
        ctx.arc(ex + 1.4 * s, eyeY + 0.5 * s, 3.8 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.arc(ex + 2.6 * s, eyeY - 1.2 * s, 1.4 * s, 0, Math.PI * 2);
        ctx.fill();
      }

      // Eyebrows mapped to emotion
      ctx.strokeStyle = shadeHex(rig.hairColor, -15);
      ctx.lineWidth = 2.8 * s;
      ctx.beginPath();
      const browY = eyeY - (options.emotion === "surprised" ? 15 : 11.5) * s;
      if (options.emotion === "angry") {
        ctx.moveTo(ex - 7 * s, browY + (dir === -1 ? -3 : 3) * s);
        ctx.lineTo(ex + 7 * s, browY + (dir === -1 ? 3 : -3) * s);
      } else if (options.emotion === "sad") {
        ctx.moveTo(ex - 7 * s, browY + (dir === -1 ? 3 : -2) * s);
        ctx.lineTo(ex + 7 * s, browY + (dir === -1 ? -2 : 3) * s);
      } else {
        ctx.moveTo(ex - 6.5 * s, browY);
        ctx.lineTo(ex + 6.5 * s, browY - (options.emotion === "happy" ? 1.5 * s : 0));
      }
      ctx.stroke();
    }

    if (rig.eyeStyle === "glasses" || rig.accessory === "glasses") {
      ctx.strokeStyle = "#1E293B";
      ctx.lineWidth = 2.2 * s;
      ctx.strokeRect(-22 * s, eyeY - 9 * s, 19 * s, 16 * s);
      ctx.strokeRect(5 * s, eyeY - 9 * s, 19 * s, 16 * s);
      ctx.beginPath();
      ctx.moveTo(-3 * s, eyeY - 2 * s);
      ctx.lineTo(5 * s, eyeY - 2 * s);
      ctx.stroke();
    }
  }

  if (rig.accessory === "headphones") {
    ctx.strokeStyle = rig.accentColor;
    ctx.lineWidth = 6 * s;
    ctx.beginPath();
    ctx.arc(0, -2 * s, headRadius * 1.05, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = rig.accentColor;
    drawRoundedRect(ctx, -headRadius - 6 * s, -12 * s, 12 * s, 26 * s, 5 * s);
    ctx.fill();
    drawRoundedRect(ctx, headRadius - 6 * s, -12 * s, 12 * s, 26 * s, 5 * s);
    ctx.fill();
  } else if (rig.accessory === "bow") {
    ctx.fillStyle = rig.accentColor;
    ctx.beginPath();
    ctx.ellipse(-18 * s, -32 * s, 10 * s, 6 * s, -0.35, 0, Math.PI * 2);
    ctx.ellipse(-2 * s, -34 * s, 10 * s, 6 * s, 0.35, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle nose or fox snout dot
  if (rig.hairStyle === "fox_ears") {
    ctx.fillStyle = "#1E293B";
    ctx.beginPath();
    ctx.arc(3 * s, 2 * s, 3.6 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle warm rosy cheeks when happy or excited
  if ((options.emotion === "happy" || options.pose === "excited") && rig.eyeStyle !== "visor") {
    ctx.fillStyle = "rgba(244, 114, 182, 0.28)";
    ctx.beginPath();
    ctx.ellipse(-18 * s, 6 * s, 6.5 * s, 3.8 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(20 * s, 6 * s, 6.5 * s, 3.8 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Lip-synced viseme mouth
  drawMouth(ctx, options.viseme, options.emotion, s);
  ctx.restore(); // end head

  // Front arm (drawn over torso)
  drawArm(torsoWidth * 0.46, armAngles.frontUpper, armAngles.frontLower, true);

  ctx.restore();
}

function getArmAngles(pose: CharacterPose, t: number) {
  switch (pose) {
    case "wave":
      return {
        backUpper: 0.25,
        backLower: -0.1,
        frontUpper: -2.35 + Math.sin(t * 9) * 0.28,
        frontLower: -0.35 + Math.sin(t * 9) * 0.2,
      };
    case "point":
      return {
        backUpper: 0.18,
        backLower: -0.1,
        frontUpper: -1.42,
        frontLower: -0.05,
      };
    case "excited":
      return {
        backUpper: -2.45 + Math.sin(t * 8) * 0.16,
        backLower: -0.25,
        frontUpper: -2.45 - Math.sin(t * 8) * 0.16,
        frontLower: -0.25,
      };
    case "thinking":
      return {
        backUpper: 0.35,
        backLower: -0.3,
        frontUpper: -0.95,
        frontLower: -1.75,
      };
    case "sad":
      return {
        backUpper: 0.08,
        backLower: 0.05,
        frontUpper: 0.08,
        frontLower: 0.05,
      };
    case "walk":
      return {
        backUpper: Math.sin(t * 7.5) * 0.52,
        backLower: -0.22,
        frontUpper: -Math.sin(t * 7.5) * 0.52,
        frontLower: -0.22,
      };
    default:
      return {
        backUpper: 0.14 + Math.sin(t * 2.2) * 0.04,
        backLower: -0.12,
        frontUpper: -0.12 - Math.sin(t * 2.2) * 0.04,
        frontLower: -0.15,
      };
  }
}

export function findSceneAtTime(
  project: Project,
  globalTimeSec: number,
  customDurations?: number[]
): { scene: Scene; sceneIndex: number; localTimeSec: number; sceneDurationSec: number } | null {
  if (!project.scenes || project.scenes.length === 0) return null;
  let cursor = 0;
  for (let i = 0; i < project.scenes.length; i++) {
    const s = project.scenes[i];
    const override = customDurations?.[i];
    const dur = Math.max(0.5, override && override > 0 ? override : s.durationSec);
    if (globalTimeSec < cursor + dur || i === project.scenes.length - 1) {
      return {
        scene: s,
        sceneIndex: i,
        localTimeSec: Math.max(0, Math.min(dur, globalTimeSec - cursor)),
        sceneDurationSec: dur,
      };
    }
    cursor += dur;
  }
  return null;
}

interface CaptionWord {
  text: string;
  startSec: number;
  endSec: number;
}

interface CaptionChunk {
  words: CaptionWord[];
  startSec: number;
  endSec: number;
}

function buildAnimatedCaptions(
  text: string,
  speakingStartSec: number,
  speakingEndSec: number,
  wordsPerChunk: number
): CaptionChunk[] {
  const rawWords = text
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (rawWords.length === 0) return [];

  const totalSpan = Math.max(0.6, speakingEndSec - speakingStartSec);
  const weights = rawWords.map((w) => {
    const cleanLen = w.replace(/[^a-zA-Z0-9]/g, "").length;
    const pauseBonus = /[.!?]$/.test(w) ? 3.2 : /[,;:—-]$/.test(w) ? 1.6 : 0;
    return Math.max(1.8, cleanLen + 1.2 + pauseBonus);
  });
  const totalWeight = weights.reduce((a, b) => a + b, 0);

  const timedWords: CaptionWord[] = [];
  let cursor = speakingStartSec;
  for (let i = 0; i < rawWords.length; i++) {
    const dur = (weights[i] / totalWeight) * totalSpan;
    timedWords.push({
      text: rawWords[i],
      startSec: cursor,
      endSec: cursor + dur,
    });
    cursor += dur;
  }

  const chunks: CaptionChunk[] = [];
  for (let i = 0; i < timedWords.length; i += wordsPerChunk) {
    const slice = timedWords.slice(i, i + wordsPerChunk);
    chunks.push({
      words: slice,
      startSec: slice[0].startSec,
      endSec: slice[slice.length - 1].endSec,
    });
  }
  return chunks;
}

function drawAnimatedSubtitles(
  ctx: CanvasRenderingContext2D,
  narrationText: string,
  localTimeSec: number,
  speakingDurationSec: number,
  width: number,
  height: number,
  isPortrait: boolean
) {
  const trimmed = narrationText.trim();
  if (!trimmed) return;

  const startLead = 0.08;
  const endMargin = Math.max(startLead + 0.5, speakingDurationSec - 0.14);
  const chunks = buildAnimatedCaptions(trimmed, startLead, endMargin, isPortrait ? 4 : 5);
  if (chunks.length === 0) return;

  let activeChunk = chunks[0];
  for (let i = 0; i < chunks.length; i++) {
    if (localTimeSec >= chunks[i].startSec) {
      activeChunk = chunks[i];
    }
  }
  // Hide captions gently during brief end silence
  if (localTimeSec > endMargin + 0.25) return;

  const fontSize = Math.round(isPortrait ? width * 0.056 : height * 0.048);
  ctx.save();
  ctx.font = `800 ${fontSize}px "Plus Jakarta Sans", "DM Sans", sans-serif`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";

  // Spring pop-in when a new caption chunk enters
  const chunkElapsed = Math.max(0, localTimeSec - activeChunk.startSec);
  const popT = Math.min(1, chunkElapsed / 0.16);
  // Subtle overshoot ease-out
  const easeOutBack = 1 + 2.1 * Math.pow(popT - 1, 3) + 1.1 * Math.pow(popT - 1, 2);
  const chunkScale = 0.88 + 0.12 * easeOutBack;
  const chunkOffsetY = (1 - Math.min(1, popT * 1.4)) * fontSize * 0.35;
  const chunkAlpha = Math.min(1, chunkElapsed / 0.08);

  // Measure word spacing to center the phrase cleanly (wrapping to 2 lines if needed on portrait)
  const spaceW = ctx.measureText(" ").width * 1.15;
  const maxRowW = isPortrait ? width * 0.78 : width * 0.8;
  const rows: CaptionWord[][] = [];
  let currentRow: CaptionWord[] = [];
  let currentRowW = 0;

  for (const word of activeChunk.words) {
    const ww = ctx.measureText(word.text).width;
    if (currentRow.length > 0 && currentRowW + spaceW + ww > maxRowW) {
      rows.push(currentRow);
      currentRow = [word];
      currentRowW = ww;
    } else {
      currentRowW += (currentRow.length > 0 ? spaceW : 0) + ww;
      currentRow.push(word);
    }
  }
  if (currentRow.length > 0) rows.push(currentRow);

  const lineH = fontSize * 1.28;
  const totalH = rows.length * lineH;
  // Keep 9:16 captions safely above Reels/Shorts/TikTok bottom HUD & clear of right-side icons
  const centerY = isPortrait ? height * 0.77 : height * 0.89;

  ctx.globalAlpha = chunkAlpha;
  ctx.translate(width / 2, centerY + chunkOffsetY);
  ctx.scale(chunkScale, chunkScale);

  // Soft compact dark pill behind active phrase (no full-width black banner)
  const widestRow = rows.reduce((max, row) => {
    const w =
      row.reduce((sum, item) => sum + ctx.measureText(item.text).width, 0) +
      Math.max(0, row.length - 1) * spaceW;
    return Math.max(max, w);
  }, 0);
  const padX = fontSize * 0.56;
  const padY = fontSize * 0.28;
  ctx.fillStyle = "rgba(11, 15, 23, 0.62)";
  drawRoundedRect(
    ctx,
    -(widestRow / 2 + padX),
    -(totalH / 2 + padY),
    widestRow + padX * 2,
    totalH + padY * 2,
    fontSize * 0.42
  );
  ctx.fill();

  rows.forEach((row, rowIdx) => {
    const rowWidth =
      row.reduce((sum, item) => sum + ctx.measureText(item.text).width, 0) +
      Math.max(0, row.length - 1) * spaceW;
    let x = -rowWidth / 2;
    const y = -totalH / 2 + (rowIdx + 0.5) * lineH;

    for (const word of row) {
      const ww = ctx.measureText(word.text).width;
      const isCurrent = localTimeSec >= word.startSec && localTimeSec < word.endSec;
      const isSpoken = localTimeSec >= word.endSec;
      const wordAge = isCurrent ? Math.min(1, (localTimeSec - word.startSec) / 0.1) : 0;
      const bounceY = isCurrent ? -Math.sin(wordAge * Math.PI) * fontSize * 0.12 : 0;

      ctx.save();
      ctx.translate(x + ww / 2, y + bounceY);
      if (isCurrent) {
        ctx.scale(1.1, 1.1);
      }

      // Crisp dark stroke for readability on bright cartoon skies
      ctx.lineWidth = Math.max(3, fontSize * 0.16);
      ctx.lineJoin = "round";
      ctx.strokeStyle = "rgba(15, 23, 42, 0.94)";
      ctx.strokeText(word.text, -ww / 2, 0);

      ctx.fillStyle = isCurrent
        ? "#FBBF24"
        : isSpoken
        ? "#FFFFFF"
        : "rgba(255, 255, 255, 0.66)";
      ctx.fillText(word.text, -ww / 2, 0);
      ctx.restore();

      x += ww + spaceW;
    }
  });

  ctx.restore();
}

function drawReactionIcon(
  ctx: CanvasRenderingContext2D,
  emotion: CharacterEmotion,
  pose: CharacterPose,
  x: number,
  y: number,
  scale: number,
  timeSec: number,
  isPaired: boolean
) {
  let kind: "exclaim" | "heart" | "sweat" | "sparkle" | "anger" | "thought" | null = null;
  if (emotion === "surprised") kind = "exclaim";
  else if (pose === "excited") kind = "sparkle";
  else if (emotion === "angry") kind = "anger";
  else if (pose === "thinking") kind = "thought";
  else if (emotion === "sad") kind = "sweat";
  else if (emotion === "happy" && isPaired) kind = "heart";
  if (!kind) return;

  const pop = Math.min(1, timeSec / 0.22);
  const floatY = Math.sin(timeSec * 4.2) * 4 * scale;
  const s = scale * (0.65 + 0.35 * (1 - Math.pow(1 - pop, 3)));

  ctx.save();
  ctx.translate(x, y + floatY);
  ctx.scale(s, s);
  ctx.globalAlpha = Math.min(0.95, pop * 1.15);

  if (kind === "exclaim") {
    ctx.fillStyle = "#F59E0B";
    ctx.strokeStyle = "#0F172A";
    ctx.lineWidth = 2.6;
    drawRoundedRect(ctx, -4.5, -24, 9, 20, 4.5);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 3, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (kind === "heart") {
    ctx.fillStyle = "#F43F5E";
    ctx.strokeStyle = "#0F172A";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.bezierCurveTo(-14, -4, -14, -18, 0, -9);
    ctx.bezierCurveTo(14, -18, 14, -4, 0, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (kind === "sweat") {
    ctx.fillStyle = "#38BDF8";
    ctx.strokeStyle = "#0F172A";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.bezierCurveTo(9, -2, 10, 8, 0, 9);
    ctx.bezierCurveTo(-10, 8, -9, -2, 0, -14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (kind === "sparkle") {
    ctx.fillStyle = "#FBBF24";
    ctx.strokeStyle = "#0F172A";
    ctx.lineWidth = 1.8;
    const drawStar = (ox: number, oy: number, r: number, rot: number) => {
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(rot);
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        ctx.lineTo(Math.cos(a + Math.PI / 4) * (r * 0.28), Math.sin(a + Math.PI / 4) * (r * 0.28));
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };
    drawStar(0, -8, 11, timeSec * 1.4);
    drawStar(14, -20, 6.5, -timeSec * 1.9);
  } else if (kind === "anger") {
    ctx.strokeStyle = "#EF4444";
    ctx.lineWidth = 3.2;
    ctx.lineCap = "round";
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 2 + 0.35);
      ctx.beginPath();
      ctx.arc(0, -12, 6, Math.PI * 0.2, Math.PI * 0.8);
      ctx.stroke();
      ctx.restore();
    }
  } else if (kind === "thought") {
    ctx.fillStyle = "#F8FAFC";
    ctx.strokeStyle = "#0F172A";
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const r = 3.2 + i * 1.9;
      ctx.beginPath();
      ctx.arc(i * 9 - 8, -i * 7 + 2, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  ctx.restore();
}

function resolveTransitionKind(
  scene: Scene,
  sceneIndex: number,
  totalScenes: number
): SceneTransition {
  if (scene.transition) return scene.transition;
  if (sceneIndex === 0 || sceneIndex === totalScenes - 1) return "iris";
  return sceneIndex % 2 === 0 ? "fade" : "wipe";
}

function drawSceneTransition(
  ctx: CanvasRenderingContext2D,
  kind: SceneTransition,
  localTimeSec: number,
  dur: number,
  width: number,
  height: number
) {
  const inDur = kind === "iris" ? 0.38 : kind === "wipe" ? 0.28 : 0.18;
  const outDur = kind === "iris" ? 0.32 : kind === "wipe" ? 0.22 : 0.15;

  const isEntering = localTimeSec < inDur;
  const isExiting = localTimeSec > dur - outDur;
  if (!isEntering && !isExiting) return;

  const t = isEntering
    ? Math.max(0, Math.min(1, localTimeSec / inDur))
    : Math.max(0, Math.min(1, (dur - localTimeSec) / outDur));
  const eased = 1 - Math.pow(1 - t, 3);

  ctx.save();
  if (kind === "iris") {
    const maxR = Math.hypot(width, height) * 0.62;
    const radius = Math.max(1, maxR * eased);
    ctx.fillStyle = "#0B0F17";
    ctx.beginPath();
    ctx.rect(0, 0, width, height);
    ctx.arc(width / 2, height * 0.5, radius, 0, Math.PI * 2, true);
    ctx.fill("evenodd");
  } else if (kind === "wipe") {
    ctx.fillStyle = "#0B0F17";
    if (isEntering) {
      const x = width * eased;
      ctx.fillRect(x, 0, width - x + 2, height);
    } else {
      const w = width * (1 - eased);
      ctx.fillRect(0, 0, w + 2, height);
    }
  } else {
    const alpha = Math.min(0.6, (1 - eased) * 0.6);
    ctx.fillStyle = `rgba(11, 15, 23, ${alpha})`;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.restore();
}

/**
 * Pure deterministic renderer shared between the live Studio stage, WebM preview export,
 * and the exported GitHub Actions headless Chromium frame renderer.
 */
export function drawFrame(
  ctx: CanvasRenderingContext2D,
  project: Project,
  globalTimeSec: number,
  width: number,
  height: number,
  options: DrawFrameOptions = {}
) {
  ctx.clearRect(0, 0, width, height);

  const active = findSceneAtTime(project, globalTimeSec, options.customDurations);
  if (!active) {
    ctx.fillStyle = "#111827";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#94A3B8";
    ctx.font = `500 ${Math.round(width * 0.025)}px "DM Sans", sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText("Add a scene or generate a story to preview.", width / 2, height / 2);
    return;
  }

  const { scene, sceneIndex, localTimeSec, sceneDurationSec } = active;
  const dur = Math.max(0.5, sceneDurationSec);
  const progress = Math.max(0, Math.min(1, localTimeSec / dur));

  // Camera transform interpolation
  const camZoomBase =
    scene.camera.shotType === "closeup"
      ? 1.2
      : scene.camera.shotType === "medium"
      ? 1.07
      : scene.camera.shotType === "two-shot"
      ? 1.03
      : 1.0;

  const zoom =
    camZoomBase *
    (scene.camera.zoomStart + (scene.camera.zoomEnd - scene.camera.zoomStart) * progress);

  const panX =
    scene.camera.panDirection === "left"
      ? (0.5 - progress) * width * 0.06
      : scene.camera.panDirection === "right"
      ? (progress - 0.5) * width * 0.06
      : 0;

  ctx.save();
  ctx.translate(width / 2 + panX, height * 0.58);
  ctx.scale(zoom, zoom);
  ctx.translate(-width / 2, -height * 0.58);

  drawBackground(ctx, scene.background, width, height, localTimeSec);

  const isPortrait = height > width;
  const groundY = isPortrait ? height * 0.72 : height * 0.79;
  const charBaseScale = isPortrait ? (width / 540) * 1.12 : (height / 720) * 1.22;

  const activeViseme = getActiveViseme(scene.audio.visemeTimeline, localTimeSec);

  // Detect cage/food props from scene props OR story text so legacy saved stories come alive too
  const sceneContext = `${scene.title} ${scene.narrationText} ${scene.background.props.join(" ")}`;
  const wantsCage =
    hasCageProp(scene.background.props) || /\b(cage|birdcage|prison bars)\b/i.test(sceneContext);
  const wantsFood =
    hasFoodProp(scene.background.props) ||
    /\b(food|cheese|feast|bread|apple|grain|seed|crumbs)\b/i.test(sceneContext);

  // Determine whether a small animal should sit INSIDE a layered cartoon cage
  const smallAnimals = new Set(["rat", "mouse", "bird", "rabbit"]);
  const hasHumanInScene = scene.activeCharacters.some((p) => {
    const ch = project.characters.find((c) => c.id === p.characterId);
    return ch && inferCharacterSpecies(ch) === "human";
  });

  const ordered = [...scene.activeCharacters].sort((a, b) => {
    const aSpeak = a.characterId === scene.speakerCharacterId ? 1 : 0;
    const bSpeak = b.characterId === scene.speakerCharacterId ? 1 : 0;
    return aSpeak - bSpeak;
  });

  // Compute slot positions cleanly (spread evenly if multiple characters share a slot)
  const slotXFor = (slot: "left" | "center" | "right") =>
    slot === "left"
      ? width * (isPortrait ? 0.28 : 0.27)
      : slot === "right"
      ? width * (isPortrait ? 0.72 : 0.73)
      : width * 0.5;

  let cagePlacement: { characterId: string; cage: CageBounds } | null = null;
  if (wantsCage) {
    const targetAnimal = ordered.find((p) => {
      const ch = project.characters.find((c) => c.id === p.characterId);
      return ch && smallAnimals.has(inferCharacterSpecies(ch));
    });
    if (targetAnimal) {
      const cx = slotXFor(targetAnimal.slot);
      const cw = (isPortrait ? 210 : 250) * (charBaseScale / 1.18);
      const ch = (isPortrait ? 215 : 230) * (charBaseScale / 1.18);
      cagePlacement = {
        characterId: targetAnimal.characterId,
        cage: { x: cx, groundY, w: cw, h: ch },
      };
    }
  }

  // Non-cage background props (skip duplicate outside food if food sits inside the cage!)
  drawSceneProps(
    ctx,
    scene.background.props,
    width,
    groundY,
    charBaseScale * 0.9,
    localTimeSec,
    Boolean(cagePlacement && wantsFood)
  );

  // If cage is active, draw back bars + heaped food inside BEFORE the animal
  if (cagePlacement) {
    drawCageBack(ctx, cagePlacement.cage, charBaseScale * 0.9);
    if (wantsFood) {
      drawFoodPile(
        ctx,
        cagePlacement.cage.x + cagePlacement.cage.w * 0.22,
        groundY - 2,
        charBaseScale * 0.62
      );
      drawCheeseWedge(
        ctx,
        cagePlacement.cage.x - cagePlacement.cage.w * 0.28,
        groundY - 2,
        charBaseScale * 0.68
      );
    }
  }

  // Render every character in scene with walk-in entrances, natural sizing, and reaction icons
  const isPaired = ordered.length >= 2;
  for (const placement of ordered) {
    const character = project.characters.find((c) => c.id === placement.characterId);
    if (!character) continue;

    const species = inferCharacterSpecies(character);
    const slotX = slotXFor(placement.slot);
    const isSpeaking = character.id === scene.speakerCharacterId;
    const isSmall = smallAnimals.has(species);
    const effectiveScale =
      isSmall && hasHumanInScene ? charBaseScale * 0.72 : isSmall ? charBaseScale * 1.1 : charBaseScale;
    const isCaged = Boolean(cagePlacement && cagePlacement.characterId === character.id);

    // Smooth ease-out walk-in entrance during first 0.65s (never slide caged characters out of bars)
    let walkOffsetX = 0;
    let activePose = placement.pose;
    if (!isCaged && localTimeSec < 0.65 && (placement.pose === "walk" || sceneIndex === 0)) {
      const enterT = Math.max(0, Math.min(1, localTimeSec / 0.65));
      const easedEnter = 1 - Math.pow(1 - enterT, 3);
      const fromSide = placement.slot === "right" ? 1 : -1;
      walkOffsetX = fromSide * (1 - easedEnter) * width * (placement.pose === "walk" ? 0.14 : 0.06);
      if (localTimeSec < 0.55) {
        activePose = "walk";
      }
    }

    const drawX = isCaged
      ? cagePlacement!.cage.x - (wantsFood ? cagePlacement!.cage.w * 0.08 : 0)
      : slotX + walkOffsetX;

    drawCharacterRig(ctx, character, drawX, groundY, effectiveScale, {
      facing: placement.facing,
      pose: activePose,
      emotion: placement.emotion,
      viseme: isSpeaking ? activeViseme : "X",
      timeSec: localTimeSec,
      isSpeaking,
    });

    // Subtle graphic reaction icon near speaker or strong emotions (no text clutter!)
    if (isSpeaking || placement.emotion === "surprised" || placement.emotion === "angry") {
      const headTopY =
        groundY - (isSmall ? 128 : 235) * effectiveScale * character.rig.heightScale;
      const sideSign = placement.facing === "left" ? -1 : 1;
      drawReactionIcon(
        ctx,
        placement.emotion,
        placement.pose,
        drawX + sideSign * 36 * effectiveScale,
        headTopY,
        effectiveScale * 0.9,
        localTimeSec,
        isPaired
      );
    }
  }

  // Front iron bars & gold latch drawn IN FRONT of the caged animal for real 2D depth
  if (cagePlacement) {
    drawCageFront(ctx, cagePlacement.cage, charBaseScale * 0.9);
  }

  ctx.restore();

  // Polished cartoon transition (iris intro/outro, horizontal wipe, or gentle cross-fade)
  const transitionKind = resolveTransitionKind(scene, sceneIndex, project.scenes.length);
  drawSceneTransition(ctx, transitionKind, localTimeSec, dur, width, height);

  // Animated word-by-word cartoon subtitles (NO character names stamped on screen)
  if (options.showCaptions !== false && scene.narrationText.trim()) {
    const speakDur =
      scene.audio.source === "gemini" && scene.audio.durationSec > 0.5
        ? Math.min(dur, scene.audio.durationSec)
        : dur;
    drawAnimatedSubtitles(ctx, scene.narrationText, localTimeSec, speakDur, width, height, isPortrait);
  }
}

export function drawCharacterPortrait(
  canvas: HTMLCanvasElement,
  character: Character,
  pose: CharacterPose = "idle",
  emotion: CharacterEmotion = "happy",
  viseme: VisemeShape = "X",
  timeSec = 0
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#1E293B");
  bg.addColorStop(1, "#0F172A");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  drawCharacterRig(ctx, character, w / 2, h * 0.89, Math.min(w, h) / 235, {
    facing: "right",
    pose,
    emotion,
    viseme,
    timeSec,
    isSpeaking: viseme !== "X",
  });
}
