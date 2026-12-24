import type {
  Character,
  CharacterEmotion,
  CharacterPose,
  CharacterSpecies,
  VisemeShape,
} from "../types";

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

function shade(hex: string, percent: number): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  const r = Math.min(255, Math.max(0, ((num >> 16) & 255) + Math.round(2.55 * percent)));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 255) + Math.round(2.55 * percent)));
  const b = Math.min(255, Math.max(0, (num & 255) + Math.round(2.55 * percent)));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

function pickAnimalBaseColor(species: CharacterSpecies, rig: Character["rig"]): string {
  const c = rig.skinColor.toLowerCase();
  const looksHumanSkin =
    c === "#f1c7a3" ||
    c === "#f5d0b5" ||
    c === "#e0ac69" ||
    c === "#c68642" ||
    c === "#8d5524" ||
    c === "#f8d5c2";
  if (!looksHumanSkin && /^#[0-9a-f]{6}$/i.test(rig.skinColor)) return rig.skinColor;
  switch (species) {
    case "rat":
      return "#7A7370";
    case "mouse":
      return "#A8A29E";
    case "cat":
      return "#E68A3E";
    case "dog":
      return "#C68642";
    case "bird":
      return "#38BDF8";
    case "rabbit":
      return "#E7E5E4";
    case "fox":
      return "#EA580C";
    case "bear":
      return "#78350F";
    default:
      return rig.skinColor;
  }
}

function drawCartoonEyes(
  ctx: CanvasRenderingContext2D,
  eyeX: number,
  eyeY: number,
  spacing: number,
  radius: number,
  emotion: CharacterEmotion,
  blink: boolean,
  scale: number
) {
  for (const dir of [-1, 1]) {
    const ex = eyeX + dir * spacing;
    if (blink) {
      ctx.strokeStyle = "#1E293B";
      ctx.lineWidth = 2.6 * scale;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(ex - radius * 0.9, eyeY);
      ctx.lineTo(ex + radius * 0.9, eyeY);
      ctx.stroke();
    } else {
      ctx.fillStyle = "#FFFFFF";
      ctx.strokeStyle = "#1E293B";
      ctx.lineWidth = 2.1 * scale;
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, radius, radius * (emotion === "surprised" ? 1.18 : 1.04), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#0F172A";
      const pr = radius * (emotion === "surprised" ? 0.42 : 0.56);
      ctx.beginPath();
      ctx.arc(ex + radius * 0.22, eyeY + radius * 0.08, pr, 0, Math.PI * 2);
      ctx.fill();

      // Glossy catchlight
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.arc(ex + radius * 0.36, eyeY - radius * 0.22, Math.max(1.2, pr * 0.38), 0, Math.PI * 2);
      ctx.fill();
    }

    // Expressive eyebrow
    ctx.strokeStyle = "#1E293B";
    ctx.lineWidth = 2.5 * scale;
    ctx.lineCap = "round";
    ctx.beginPath();
    const by = eyeY - radius * (emotion === "surprised" ? 1.75 : 1.35);
    if (emotion === "angry") {
      ctx.moveTo(ex - radius, by + (dir === -1 ? -3 : 3.5) * scale);
      ctx.lineTo(ex + radius, by + (dir === -1 ? 3.5 : -3) * scale);
    } else if (emotion === "sad") {
      ctx.moveTo(ex - radius, by + (dir === -1 ? 3.5 : -2.5) * scale);
      ctx.lineTo(ex + radius, by + (dir === -1 ? -2.5 : 3.5) * scale);
    } else if (emotion === "happy") {
      ctx.moveTo(ex - radius * 0.9, by);
      ctx.quadraticCurveTo(ex, by - 4.5 * scale, ex + radius * 0.9, by);
    } else {
      ctx.moveTo(ex - radius * 0.8, by);
      ctx.lineTo(ex + radius * 0.8, by - 1 * scale);
    }
    ctx.stroke();
  }
}

function drawAnimalMouth(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  viseme: VisemeShape,
  emotion: CharacterEmotion,
  scale: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = "#1E293B";
  ctx.lineWidth = 2.2 * scale;
  ctx.lineCap = "round";

  if (viseme === "X") {
    ctx.beginPath();
    if (emotion === "happy") {
      ctx.arc(0, -1.5 * scale, 6.5 * scale, 0.15, Math.PI - 0.15);
    } else if (emotion === "sad") {
      ctx.arc(0, 6 * scale, 6 * scale, Math.PI + 0.25, -0.25);
    } else if (emotion === "surprised") {
      ctx.fillStyle = "#3F1D2E";
      ctx.ellipse(0, 2 * scale, 3.8 * scale, 5 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.moveTo(-5.5 * scale, 1.5 * scale);
      ctx.quadraticCurveTo(0, 3.5 * scale, 5.5 * scale, 1.5 * scale);
    }
    ctx.stroke();
  } else if (viseme === "A") {
    ctx.beginPath();
    ctx.moveTo(-6 * scale, 1.5 * scale);
    ctx.lineTo(6 * scale, 1.5 * scale);
    ctx.stroke();
  } else if (viseme === "D" || viseme === "C" || viseme === "H") {
    ctx.fillStyle = "#3F1D2E";
    ctx.beginPath();
    ctx.ellipse(0, 2.5 * scale, 7.5 * scale, (viseme === "D" ? 7 : 5) * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#FB7185";
    ctx.beginPath();
    ctx.ellipse(0, 5.5 * scale, 4 * scale, 2.5 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (viseme === "E" || viseme === "F") {
    ctx.fillStyle = "#3F1D2E";
    ctx.beginPath();
    ctx.ellipse(0, 2.5 * scale, 4.8 * scale, 5.4 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.ellipse(0, 2 * scale, 6.2 * scale, 3.5 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

export function drawAnimalRig(
  ctx: CanvasRenderingContext2D,
  species: Exclude<CharacterSpecies, "human" | "robot">,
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
  const s = baseScale * character.rig.heightScale;
  const fur = pickAnimalBaseColor(species, character.rig);
  const furDark = shade(fur, -26);
  const furLight = shade(fur, 24);
  const belly = species === "bear" ? "#D6A77A" : species === "fox" ? "#FEF3C7" : shade(fur, 34);
  const flip = options.facing === "left" ? -1 : 1;
  const t = options.timeSec;

  const blink = (t + x * 0.013) % 3.2 > 3.06;
  const breath = Math.sin(t * 3.6 + x * 0.02) * 2.2 * s;
  const bounce =
    options.pose === "excited"
      ? Math.abs(Math.sin(t * 8.2)) * 14 * s
      : options.pose === "walk"
      ? Math.abs(Math.sin(t * 8.5)) * 7 * s
      : options.isSpeaking
      ? Math.abs(Math.sin(t * 9.5)) * 3.5 * s
      : 0;
  const squashY = 1 + (options.isSpeaking ? Math.sin(t * 10) * 0.022 : 0) + Math.sin(t * 3.4) * 0.012;
  const squashX = 1 / Math.sqrt(squashY);

  // Soft ground shadow
  ctx.save();
  ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
  ctx.beginPath();
  const shadowW = species === "rat" || species === "mouse" ? 42 * s : species === "bird" ? 30 * s : 50 * s;
  ctx.ellipse(x, groundY + 4 * s, shadowW, 10 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(x, groundY - bounce);
  ctx.scale(flip * squashX, squashY);

  const ink = "#1E293B";
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  if (species === "rat" || species === "mouse") {
    const isMouse = species === "mouse";
    const scaleBody = isMouse ? 0.92 : 1.08;
    ctx.scale(scaleBody, scaleBody);

    // Long animated pink tail curving behind
    ctx.save();
    const tailWag = Math.sin(t * 4.5) * 14 * s;
    ctx.strokeStyle = "#E5A5A5";
    ctx.lineWidth = 6.5 * s;
    ctx.beginPath();
    ctx.moveTo(-36 * s, -22 * s);
    ctx.bezierCurveTo(-68 * s, -12 * s + tailWag, -84 * s, -54 * s - tailWag * 0.6, -64 * s, -66 * s + tailWag * 0.4);
    ctx.stroke();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.0 * s;
    ctx.beginPath();
    ctx.moveTo(-36 * s, -22 * s);
    ctx.bezierCurveTo(-68 * s, -12 * s + tailWag, -84 * s, -54 * s - tailWag * 0.6, -64 * s, -66 * s + tailWag * 0.4);
    ctx.stroke();
    ctx.restore();

    // Hind paw
    ctx.fillStyle = "#E8B4B8";
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.4 * s;
    ctx.beginPath();
    ctx.ellipse(-18 * s, -6 * s, 14 * s, 7 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Plump teardrop cartoon body
    ctx.fillStyle = fur;
    ctx.beginPath();
    ctx.ellipse(-4 * s, -38 * s + breath * 0.5, 42 * s, 32 * s, -0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Soft belly highlight
    ctx.fillStyle = belly;
    ctx.beginPath();
    ctx.ellipse(6 * s, -30 * s + breath * 0.5, 24 * s, 18 * s, -0.1, 0, Math.PI * 2);
    ctx.fill();

    // Head (with lively tilt when speaking or nibbling)
    ctx.save();
    const headTilt =
      options.isSpeaking
        ? Math.sin(t * 7.2) * 0.06
        : options.emotion === "sad"
        ? 0.14
        : Math.sin(t * 2.1) * 0.03;
    ctx.translate(22 * s, -64 * s + breath * 0.7);
    ctx.rotate(headTilt);

    // Back round ear
    ctx.fillStyle = furDark;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.6 * s;
    ctx.beginPath();
    ctx.arc(-14 * s, -22 * s, isMouse ? 19 * s : 16 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#F4ACB7";
    ctx.beginPath();
    ctx.arc(-13 * s, -21 * s, isMouse ? 12 * s : 10 * s, 0, Math.PI * 2);
    ctx.fill();

    // Tapered cartoon snout + rounded head
    ctx.fillStyle = fur;
    ctx.beginPath();
    ctx.ellipse(6 * s, 0, 32 * s, 24 * s, 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = furLight;
    ctx.beginPath();
    ctx.moveTo(22 * s, -12 * s);
    ctx.quadraticCurveTo(50 * s, -2 * s, 48 * s, 6 * s);
    ctx.quadraticCurveTo(44 * s, 16 * s, 18 * s, 14 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Front round ear
    ctx.fillStyle = fur;
    ctx.beginPath();
    ctx.arc(-22 * s, -16 * s, isMouse ? 18 * s : 15 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#F4ACB7";
    ctx.beginPath();
    ctx.arc(-21 * s, -15 * s, isMouse ? 11 * s : 9 * s, 0, Math.PI * 2);
    ctx.fill();

    // Twitching whiskers
    const whiskerTwitch = Math.sin(t * 7.5) * 2.5 * s;
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1.6 * s;
    for (const wy of [-2, 4, 10]) {
      ctx.beginPath();
      ctx.moveTo(32 * s, (wy + 2) * s);
      ctx.lineTo(58 * s, (wy - 3) * s + whiskerTwitch);
      ctx.stroke();
    }

    // Shiny pink twitching nose
    ctx.fillStyle = "#FB7185";
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2 * s;
    ctx.beginPath();
    ctx.ellipse(47 * s, 4 * s, 6.5 * s, 5.2 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.65)";
    ctx.beginPath();
    ctx.arc(48.5 * s, 2.2 * s, 1.8 * s, 0, Math.PI * 2);
    ctx.fill();

    // Eyes + lip-synced mouth
    drawCartoonEyes(ctx, 10 * s, -7 * s, 10 * s, 7.2 * s, options.emotion, blink, s);
    drawAnimalMouth(ctx, 26 * s, 11 * s, options.viseme, options.emotion, s);
    ctx.restore();

    // Cute front paws (waving / nibbling!)
    const pawLift =
      options.pose === "wave" || options.pose === "excited"
        ? -26 * s + Math.sin(t * 9) * 8 * s
        : options.isSpeaking
        ? -10 * s + Math.sin(t * 8) * 4 * s
        : 0;
    ctx.fillStyle = "#E8B4B8";
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.3 * s;
    ctx.beginPath();
    ctx.ellipse(22 * s, -8 * s, 12 * s, 6.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(28 * s, -22 * s + pawLift, 9 * s, 6 * s, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (species === "bird") {
    // Thin hopping legs
    const hopStep = options.pose === "walk" ? Math.sin(t * 9) * 8 * s : 0;
    ctx.strokeStyle = "#F59E0B";
    ctx.lineWidth = 4 * s;
    ctx.beginPath();
    ctx.moveTo(-6 * s, -26 * s);
    ctx.lineTo(-10 * s + hopStep, -2 * s);
    ctx.moveTo(8 * s, -26 * s);
    ctx.lineTo(10 * s - hopStep, -2 * s);
    ctx.stroke();

    // Tail feathers
    ctx.fillStyle = furDark;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.4 * s;
    ctx.beginPath();
    ctx.moveTo(-30 * s, -48 * s);
    ctx.lineTo(-68 * s, -68 * s + Math.sin(t * 4) * 5 * s);
    ctx.lineTo(-54 * s, -36 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Plump oval bird body
    ctx.fillStyle = fur;
    ctx.beginPath();
    ctx.ellipse(0, -56 * s + breath * 0.5, 34 * s, 32 * s, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Belly patch
    ctx.fillStyle = "#FEF9C3";
    ctx.beginPath();
    ctx.ellipse(10 * s, -48 * s + breath * 0.5, 20 * s, 21 * s, -0.1, 0, Math.PI * 2);
    ctx.fill();

    // Flapping cartoon wing
    ctx.save();
    ctx.translate(-8 * s, -58 * s + breath * 0.4);
    const flap =
      options.pose === "excited" || options.pose === "wave"
        ? -0.9 + Math.sin(t * 14) * 0.55
        : Math.sin(t * 2.8) * 0.12;
    ctx.rotate(flap);
    ctx.fillStyle = furDark;
    ctx.beginPath();
    ctx.ellipse(-8 * s, 4 * s, 22 * s, 12 * s, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Head + crest
    ctx.fillStyle = fur;
    ctx.beginPath();
    ctx.arc(10 * s, -86 * s + breath * 0.6, 23 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Crest tuft
    ctx.fillStyle = character.rig.accentColor || "#F59E0B";
    ctx.beginPath();
    ctx.moveTo(4 * s, -108 * s);
    ctx.lineTo(-4 * s, -124 * s);
    ctx.lineTo(14 * s, -108 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Animated beak mapped to viseme
    const beakOpen =
      options.viseme === "X" || options.viseme === "A"
        ? 0.05
        : options.viseme === "D"
        ? 0.48
        : options.viseme === "C" || options.viseme === "E"
        ? 0.34
        : 0.2;
    ctx.fillStyle = "#F59E0B";
    ctx.beginPath();
    ctx.moveTo(28 * s, -88 * s);
    ctx.lineTo(54 * s, -88 * s - beakOpen * 16 * s);
    ctx.lineTo(28 * s, -80 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#D97706";
    ctx.beginPath();
    ctx.moveTo(28 * s, -81 * s);
    ctx.lineTo(50 * s, -80 * s + beakOpen * 18 * s);
    ctx.lineTo(28 * s, -73 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    drawCartoonEyes(ctx, 14 * s, -90 * s, 6 * s, 6.2 * s, options.emotion, blink, s);
  } else {
    // Stylized bipedal cartoon animal (cat, dog, rabbit, fox, bear)
    const isRabbit = species === "rabbit";
    const isCat = species === "cat";
    const isDog = species === "dog";
    const isFox = species === "fox";
    const isBear = species === "bear";

    // Animated expressive tail behind torso
    ctx.save();
    const wag = Math.sin(t * (isDog ? 9.5 : 3.8)) * (isDog ? 0.35 : 0.18);
    ctx.translate(-22 * s, -46 * s);
    ctx.rotate(wag);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.6 * s;
    if (isRabbit) {
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.arc(-10 * s, -6 * s, 14 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (isFox) {
      ctx.fillStyle = fur;
      ctx.beginPath();
      ctx.ellipse(-28 * s, -10 * s, 30 * s, 13 * s, 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#FFF7ED";
      ctx.beginPath();
      ctx.ellipse(-48 * s, -16 * s, 12 * s, 9 * s, 0.32, 0, Math.PI * 2);
      ctx.fill();
    } else if (isCat || isDog) {
      ctx.strokeStyle = fur;
      ctx.lineWidth = 11 * s;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-34 * s, -14 * s, -28 * s, isCat ? -52 * s : -36 * s);
      ctx.stroke();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.4 * s;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-34 * s, -14 * s, -28 * s, isCat ? -52 * s : -36 * s);
      ctx.stroke();
    }
    ctx.restore();

    const walk = options.pose === "walk" ? Math.sin(t * 8) * 0.45 : 0;

    // Legs
    for (const [lx, ang] of [
      [-14 * s, walk],
      [14 * s, -walk],
    ] as const) {
      ctx.save();
      ctx.translate(lx, -34 * s);
      ctx.rotate(ang);
      ctx.fillStyle = furDark;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.6 * s;
      ctx.beginPath();
      ctx.roundRect(-10 * s, 0, 20 * s, 30 * s, 9 * s);
      ctx.fill();
      ctx.stroke();
      // Paw foot
      ctx.fillStyle = isRabbit ? "#FFFFFF" : fur;
      ctx.beginPath();
      ctx.ellipse(4 * s, 30 * s, isRabbit ? 16 * s : 12 * s, 7 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Back arm
    ctx.save();
    ctx.translate(-22 * s, -78 * s + breath * 0.4);
    ctx.rotate(options.pose === "excited" ? -2.3 : 0.25);
    ctx.fillStyle = furDark;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.5 * s;
    ctx.beginPath();
    ctx.roundRect(-7 * s, 0, 14 * s, 36 * s, 7 * s);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Rounded cartoon torso
    const tw = isBear ? 36 * s : 28 * s;
    ctx.fillStyle = fur;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.6 * s;
    ctx.beginPath();
    ctx.ellipse(0, -64 * s + breath * 0.4, tw, 36 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Belly patch
    ctx.fillStyle = belly;
    ctx.beginPath();
    ctx.ellipse(4 * s, -60 * s + breath * 0.4, tw * 0.62, 24 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cute collar for cat / dog
    if (isCat || isDog) {
      ctx.fillStyle = character.rig.accentColor || "#EF4444";
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.2 * s;
      ctx.beginPath();
      ctx.roundRect(-24 * s, -96 * s + breath * 0.5, 48 * s, 10 * s, 5 * s);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#FBBF24";
      ctx.beginPath();
      ctx.arc(10 * s, -84 * s + breath * 0.5, 6 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Head group
    ctx.save();
    ctx.translate(0, -124 * s + breath * 0.6);
    ctx.rotate(
      options.emotion === "sad" ? 0.1 : options.isSpeaking ? Math.sin(t * 6) * 0.045 : 0
    );

    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.6 * s;

    // Ears by species
    if (isRabbit) {
      for (const dir of [-1, 1]) {
        ctx.fillStyle = fur;
        ctx.beginPath();
        ctx.ellipse(dir * 16 * s, -54 * s, 10 * s, 32 * s, dir * 0.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#F9A8D4";
        ctx.beginPath();
        ctx.ellipse(dir * 16 * s, -52 * s, 5 * s, 21 * s, dir * 0.15, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (isCat || isFox) {
      for (const dir of [-1, 1]) {
        ctx.fillStyle = fur;
        ctx.beginPath();
        ctx.moveTo(dir * 12 * s, -24 * s);
        ctx.lineTo(dir * (isFox ? 34 : 28) * s, isFox ? -58 * s : -50 * s);
        ctx.lineTo(dir * 32 * s, -12 * s);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = isFox ? "#FEF3C7" : "#FBCFE8";
        ctx.beginPath();
        ctx.moveTo(dir * 16 * s, -24 * s);
        ctx.lineTo(dir * 27 * s, -42 * s);
        ctx.lineTo(dir * 27 * s, -17 * s);
        ctx.closePath();
        ctx.fill();
      }
    } else if (isDog) {
      for (const dir of [-1, 1]) {
        ctx.fillStyle = furDark;
        ctx.beginPath();
        ctx.ellipse(dir * 32 * s, -4 * s, 11 * s, 26 * s, dir * -0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    } else if (isBear) {
      for (const dir of [-1, 1]) {
        ctx.fillStyle = fur;
        ctx.beginPath();
        ctx.arc(dir * 28 * s, -26 * s, 14 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = belly;
        ctx.beginPath();
        ctx.arc(dir * 28 * s, -26 * s, 7 * s, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Round cartoon head
    ctx.fillStyle = fur;
    ctx.beginPath();
    ctx.ellipse(0, 0, isBear ? 38 * s : 34 * s, 30 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Snout pad
    ctx.fillStyle = belly;
    ctx.beginPath();
    ctx.ellipse(8 * s, 11 * s, 18 * s, 12 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Whiskers for cat / rabbit
    if (isCat || isRabbit) {
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 1.6 * s;
      for (const wy of [4, 10]) {
        ctx.beginPath();
        ctx.moveTo(22 * s, wy * s);
        ctx.lineTo(42 * s, (wy - 3) * s);
        ctx.moveTo(-14 * s, wy * s);
        ctx.lineTo(-34 * s, (wy - 3) * s);
        ctx.stroke();
      }
    }

    // Eyes, nose, lip-synced mouth
    drawCartoonEyes(ctx, 4 * s, -6 * s, 12 * s, 7 * s, options.emotion, blink, s);
    ctx.fillStyle = isRabbit ? "#FB7185" : "#1E293B";
    ctx.beginPath();
    ctx.ellipse(10 * s, 4 * s, isDog || isBear ? 6.5 * s : 4.8 * s, 4.2 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    drawAnimalMouth(ctx, 10 * s, 11 * s, options.viseme, options.emotion, s);
    ctx.restore();

    // Front waving/acting arm
    ctx.save();
    ctx.translate(22 * s, -78 * s + breath * 0.4);
    const armRot =
      options.pose === "wave"
        ? -2.2 + Math.sin(t * 9) * 0.3
        : options.pose === "point"
        ? -1.45
        : options.pose === "excited"
        ? -2.35 + Math.sin(t * 8) * 0.2
        : -0.15;
    ctx.rotate(armRot);
    ctx.fillStyle = fur;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.5 * s;
    ctx.beginPath();
    ctx.roundRect(-7 * s, 0, 14 * s, 36 * s, 7 * s);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}
