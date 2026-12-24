/**
 * Semantic 2D cartoon prop renderer for StoryRig Studio.
 * Draws rich outlined props directly from scene.background.props (e.g. cage, cheese,
 * food pile, bowl, table, lamp, bed, tree, books, coins, box, crate, etc.) with
 * proper back/front depth layering so characters can stand INSIDE cages or behind tables.
 */

export interface CageBounds {
  x: number;
  groundY: number;
  w: number;
  h: number;
}

export function hasCageProp(props: string[]): boolean {
  return props.some((p) => /\b(cage|birdcage|prison|bars|jail|pen|trap)\b/i.test(p));
}

export function hasFoodProp(props: string[]): boolean {
  return props.some((p) =>
    /\b(food|cheese|bread|apple|fruit|cake|feast|pile|grain|seed|crumb|snack|meat|pie|pastry|donut|cookie|pizza|carrot|fish|bone)\b/i.test(
      p
    )
  );
}

/** Back layer of a cartoon iron cage (drawn BEHIND the animal inside it). */
export function drawCageBack(ctx: CanvasRenderingContext2D, cage: CageBounds, s: number) {
  const { x, groundY, w, h } = cage;
  const left = x - w / 2;
  const top = groundY - h;
  const archH = h * 0.28;
  const ink = "#1E293B";

  ctx.save();
  // Soft shadow on floor
  ctx.fillStyle = "rgba(0, 0, 0, 0.22)";
  ctx.beginPath();
  ctx.ellipse(x, groundY + 6 * s, w * 0.54, 14 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle dark interior tint for depth
  ctx.fillStyle = "rgba(15, 23, 42, 0.28)";
  ctx.beginPath();
  ctx.moveTo(left, groundY);
  ctx.lineTo(left, top + archH);
  ctx.quadraticCurveTo(x, top - archH * 0.45, left + w, top + archH);
  ctx.lineTo(left + w, groundY);
  ctx.closePath();
  ctx.fill();

  // Back bars (faded slightly darker for real depth separation)
  ctx.strokeStyle = "#334155";
  ctx.lineWidth = Math.max(2, 3.2 * s);
  const backCount = 6;
  for (let i = 1; i < backCount; i++) {
    const bx = left + (w / backCount) * i;
    const tNorm = Math.abs((i / backCount) * 2 - 1);
    const barTop = top + archH * tNorm * tNorm + 4 * s;
    ctx.beginPath();
    ctx.moveTo(bx, groundY - 4 * s);
    ctx.lineTo(bx, barTop);
    ctx.stroke();
  }

  // Bottom metal tray
  ctx.fillStyle = "#475569";
  ctx.strokeStyle = ink;
  ctx.lineWidth = Math.max(2, 2.6 * s);
  ctx.beginPath();
  ctx.roundRect(left - 8 * s, groundY - 4 * s, w + 16 * s, 14 * s, 6 * s);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

/** Front glossy iron bars, horizontal crossbars, hanging ring, and latch (drawn IN FRONT of the animal). */
export function drawCageFront(ctx: CanvasRenderingContext2D, cage: CageBounds, s: number) {
  const { x, groundY, w, h } = cage;
  const left = x - w / 2;
  const right = x + w / 2;
  const top = groundY - h;
  const archH = h * 0.28;
  const ink = "#1E293B";

  ctx.save();
  // Top hanging ring
  ctx.strokeStyle = "#94A3B8";
  ctx.lineWidth = Math.max(2, 4.5 * s);
  ctx.beginPath();
  ctx.arc(x, top - 12 * s, 12 * s, 0, Math.PI * 2);
  ctx.stroke();

  // Outer arch frame
  ctx.strokeStyle = "#64748B";
  ctx.lineWidth = Math.max(3, 7 * s);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(left, groundY);
  ctx.lineTo(left, top + archH);
  ctx.quadraticCurveTo(x, top - archH * 0.45, right, top + archH);
  ctx.lineTo(right, groundY);
  ctx.stroke();

  ctx.strokeStyle = ink;
  ctx.lineWidth = Math.max(1.5, 2.2 * s);
  ctx.beginPath();
  ctx.moveTo(left, groundY);
  ctx.lineTo(left, top + archH);
  ctx.quadraticCurveTo(x, top - archH * 0.45, right, top + archH);
  ctx.lineTo(right, groundY);
  ctx.stroke();

  // Crisp glossy front vertical bars (widely spaced so animal face & expressions shine clearly!)
  const barCount = 5;
  for (let i = 1; i < barCount; i++) {
    const bx = left + (w / barCount) * i;
    const tNorm = Math.abs((i / barCount) * 2 - 1);
    const barTop = top + archH * tNorm * tNorm + 4 * s;
    ctx.strokeStyle = "rgba(203, 213, 225, 0.72)";
    ctx.lineWidth = Math.max(2, 4.6 * s);
    ctx.beginPath();
    ctx.moveTo(bx, groundY - 2 * s);
    ctx.lineTo(bx, barTop);
    ctx.stroke();
    // Specular edge
    ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
    ctx.lineWidth = Math.max(1, 1.4 * s);
    ctx.beginPath();
    ctx.moveTo(bx - 1.2 * s, groundY - 6 * s);
    ctx.lineTo(bx - 1.2 * s, barTop + 8 * s);
    ctx.stroke();
  }

  // Horizontal mid-crossbar + gold padlock latch
  const crossY = groundY - h * 0.42;
  ctx.fillStyle = "#64748B";
  ctx.strokeStyle = ink;
  ctx.lineWidth = Math.max(1.5, 2.2 * s);
  ctx.beginPath();
  ctx.roundRect(left - 2 * s, crossY - 4 * s, w + 4 * s, 8 * s, 4 * s);
  ctx.fill();
  ctx.stroke();

  // Brass latch lock
  ctx.fillStyle = "#F59E0B";
  ctx.beginPath();
  ctx.roundRect(right - 16 * s, crossY - 2 * s, 16 * s, 18 * s, 4 * s);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#1E293B";
  ctx.beginPath();
  ctx.arc(right - 8 * s, crossY + 7 * s, 2.5 * s, 0, Math.PI * 2);
  ctx.fill();

  // Front tray rim
  ctx.fillStyle = "#64748B";
  ctx.strokeStyle = ink;
  ctx.beginPath();
  ctx.roundRect(left - 10 * s, groundY - 2 * s, w + 20 * s, 11 * s, 5 * s);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

export function drawCheeseWedge(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = "#1E293B";
  ctx.lineWidth = Math.max(1.5, 2.2 * s);
  ctx.lineJoin = "round";

  ctx.fillStyle = "#FACC15";
  ctx.beginPath();
  ctx.moveTo(-26 * s, 0);
  ctx.lineTo(26 * s, 0);
  ctx.lineTo(26 * s, -22 * s);
  ctx.lineTo(-10 * s, -30 * s);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#EAB308";
  ctx.beginPath();
  ctx.moveTo(-26 * s, 0);
  ctx.lineTo(26 * s, 0);
  ctx.lineTo(26 * s, -12 * s);
  ctx.lineTo(-26 * s, -12 * s);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cartoon Swiss holes
  ctx.fillStyle = "#CA8A04";
  for (const [hx, hy, hr] of [
    [-10, -5, 4],
    [8, -6, 3.2],
    [14, -17, 3.8],
    [2, -20, 2.6],
  ]) {
    ctx.beginPath();
    ctx.arc(hx * s, hy * s, hr * s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawFoodPile(ctx: CanvasRenderingContext2D, x: number, groundY: number, s: number) {
  ctx.save();
  ctx.strokeStyle = "#1E293B";
  ctx.lineWidth = Math.max(1.4, 2.1 * s);

  // Shiny bowl heaped with grain/pellets
  ctx.fillStyle = "#FDE68A";
  ctx.beginPath();
  ctx.ellipse(x, groundY - 22 * s, 32 * s, 18 * s, 0, Math.PI, 0);
  ctx.fill();
  ctx.stroke();

  // Golden pellets texture dots
  ctx.fillStyle = "#D97706";
  for (const [dx, dy] of [
    [-14, -24],
    [-4, -30],
    [8, -28],
    [16, -22],
    [2, -22],
    [-8, -20],
  ]) {
    ctx.beginPath();
    ctx.arc(x + dx * s, groundY + dy * s, 3.5 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  // Red ceramic bowl
  ctx.fillStyle = "#EF4444";
  ctx.beginPath();
  ctx.moveTo(x - 36 * s, groundY - 20 * s);
  ctx.lineTo(x + 36 * s, groundY - 20 * s);
  ctx.lineTo(x + 26 * s, groundY);
  ctx.lineTo(x - 26 * s, groundY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Side glossy apple
  ctx.fillStyle = "#DC2626";
  ctx.beginPath();
  ctx.arc(x + 42 * s, groundY - 11 * s, 11 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#22C55E";
  ctx.beginPath();
  ctx.ellipse(x + 46 * s, groundY - 23 * s, 6 * s, 3 * s, -0.5, 0, Math.PI * 2);
  ctx.fill();

  // Mini loaf of bread beside bowl
  ctx.fillStyle = "#D97706";
  ctx.beginPath();
  ctx.roundRect(x - 68 * s, groundY - 18 * s, 30 * s, 18 * s, 9 * s);
  ctx.fill();
  ctx.stroke();

  // Cheese wedge stacked nearby
  drawCheeseWedge(ctx, x - 34 * s, groundY, s * 0.72);
  ctx.restore();
}

function drawWoodenTable(ctx: CanvasRenderingContext2D, x: number, groundY: number, s: number) {
  ctx.save();
  ctx.strokeStyle = "#1E293B";
  ctx.lineWidth = Math.max(1.8, 2.5 * s);
  const w = 156 * s;
  const h = 68 * s;

  // Legs
  ctx.fillStyle = "#78350F";
  ctx.fillRect(x - w * 0.44, groundY - h + 12 * s, 12 * s, h - 12 * s);
  ctx.strokeRect(x - w * 0.44, groundY - h + 12 * s, 12 * s, h - 12 * s);
  ctx.fillRect(x + w * 0.44 - 12 * s, groundY - h + 12 * s, 12 * s, h - 12 * s);
  ctx.strokeRect(x + w * 0.44 - 12 * s, groundY - h + 12 * s, 12 * s, h - 12 * s);

  // Top plank
  ctx.fillStyle = "#B45309";
  ctx.beginPath();
  ctx.roundRect(x - w / 2, groundY - h, w, 16 * s, 5 * s);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawCrate(ctx: CanvasRenderingContext2D, x: number, groundY: number, s: number) {
  ctx.save();
  const sz = 54 * s;
  ctx.fillStyle = "#A16207";
  ctx.strokeStyle = "#1E293B";
  ctx.lineWidth = Math.max(1.6, 2.3 * s);
  ctx.beginPath();
  ctx.roundRect(x - sz / 2, groundY - sz, sz, sz, 4 * s);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - sz / 2, groundY - sz);
  ctx.lineTo(x + sz / 2, groundY);
  ctx.moveTo(x + sz / 2, groundY - sz);
  ctx.lineTo(x - sz / 2, groundY);
  ctx.stroke();
  ctx.restore();
}

function drawBookStack(ctx: CanvasRenderingContext2D, x: number, groundY: number, s: number) {
  ctx.save();
  ctx.strokeStyle = "#1E293B";
  ctx.lineWidth = Math.max(1.4, 2 * s);
  const colors = ["#2563EB", "#DC2626", "#059669"];
  for (let i = 0; i < 3; i++) {
    const bw = (48 - i * 5) * s;
    const bh = 12 * s;
    ctx.fillStyle = colors[i];
    ctx.beginPath();
    ctx.roundRect(x - bw / 2 + i * 2 * s, groundY - (i + 1) * bh, bw, bh, 3 * s);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawLanternOrLamp(
  ctx: CanvasRenderingContext2D,
  x: number,
  groundY: number,
  s: number,
  timeSec: number
) {
  ctx.save();
  const flicker = 0.85 + Math.sin(timeSec * 6.5) * 0.1;
  const glow = ctx.createRadialGradient(x, groundY - 40 * s, 4 * s, x, groundY - 40 * s, 72 * s * flicker);
  glow.addColorStop(0, "rgba(251, 191, 36, 0.36)");
  glow.addColorStop(1, "rgba(251, 191, 36, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, groundY - 40 * s, 72 * s * flicker, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#334155";
  ctx.strokeStyle = "#1E293B";
  ctx.lineWidth = 2 * s;
  ctx.beginPath();
  ctx.roundRect(x - 5 * s, groundY - 58 * s, 10 * s, 58 * s, 4 * s);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#FEF08A";
  ctx.beginPath();
  ctx.roundRect(x - 14 * s, groundY - 78 * s, 28 * s, 24 * s, 6 * s);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawWaterBowl(ctx: CanvasRenderingContext2D, x: number, groundY: number, s: number) {
  ctx.save();
  ctx.strokeStyle = "#1E293B";
  ctx.lineWidth = Math.max(1.4, 2 * s);
  ctx.fillStyle = "#38BDF8";
  ctx.beginPath();
  ctx.ellipse(x, groundY - 12 * s, 24 * s, 6 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#1D4ED8";
  ctx.beginPath();
  ctx.moveTo(x - 24 * s, groundY - 12 * s);
  ctx.lineTo(x + 24 * s, groundY - 12 * s);
  ctx.lineTo(x + 18 * s, groundY);
  ctx.lineTo(x - 18 * s, groundY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawFlowerClump(ctx: CanvasRenderingContext2D, x: number, groundY: number, s: number, timeSec: number) {
  ctx.save();
  const sway = Math.sin(timeSec * 2.2 + x * 0.03) * 4 * s;
  for (const [dx, col, h] of [
    [-12, "#F472B6", 26],
    [0, "#FACC15", 34],
    [13, "#FB7185", 24],
  ] as const) {
    ctx.strokeStyle = "#15803D";
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.moveTo(x + dx * s, groundY);
    ctx.quadraticCurveTo(x + dx * s + sway * 0.5, groundY - h * 0.5 * s, x + dx * s + sway, groundY - h * s);
    ctx.stroke();
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(x + dx * s + sway, groundY - h * s, 6 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawTreasureChest(ctx: CanvasRenderingContext2D, x: number, groundY: number, s: number) {
  ctx.save();
  ctx.strokeStyle = "#1E293B";
  ctx.lineWidth = Math.max(1.8, 2.4 * s);
  ctx.fillStyle = "#92400E";
  ctx.beginPath();
  ctx.roundRect(x - 34 * s, groundY - 40 * s, 68 * s, 40 * s, 6 * s);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#F59E0B";
  ctx.fillRect(x - 34 * s, groundY - 24 * s, 68 * s, 6 * s);
  ctx.beginPath();
  ctx.roundRect(x - 8 * s, groundY - 28 * s, 16 * s, 16 * s, 3 * s);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawBall(ctx: CanvasRenderingContext2D, x: number, groundY: number, s: number, timeSec: number) {
  const hop = Math.abs(Math.sin(timeSec * 3.8)) * 18 * s;
  ctx.save();
  ctx.fillStyle = "#F8FAFC";
  ctx.strokeStyle = "#1E293B";
  ctx.lineWidth = 2.4 * s;
  ctx.beginPath();
  ctx.arc(x, groundY - 16 * s - hop, 16 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#1E293B";
  ctx.beginPath();
  ctx.arc(x - 4 * s, groundY - 19 * s - hop, 5 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Draws non-cage story props neatly placed on the ground around characters. */
export function drawSceneProps(
  ctx: CanvasRenderingContext2D,
  props: string[],
  width: number,
  groundY: number,
  s: number,
  timeSec: number,
  skipFood = false
) {
  if (!props || props.length === 0) return;

  const spots = [width * 0.14, width * 0.86, width * 0.24, width * 0.78, width * 0.08, width * 0.92];
  let spotIdx = 0;

  for (const raw of props) {
    const p = raw.toLowerCase();
    // Cage is handled separately by drawCageBack / drawCageFront
    if (/\b(cage|birdcage|prison|bars|jail|pen|trap)\b/.test(p)) continue;

    const px = spots[spotIdx % spots.length];
    let drew = false;

    if (!skipFood && /\b(cheese)\b/.test(p)) {
      drawCheeseWedge(ctx, px, groundY, s * 0.95);
      drew = true;
    } else if (
      !skipFood &&
      /\b(food|pile|feast|bread|apple|fruit|cake|grain|seed|snack|pie|pastry|cookie|pizza|carrot)\b/.test(p)
    ) {
      drawFoodPile(ctx, px, groundY, s * 0.86);
      drew = true;
    } else if (/\b(water|bowl|drink|dish)\b/.test(p)) {
      drawWaterBowl(ctx, px, groundY, s * 0.9);
      drew = true;
    } else if (/\b(table|desk|counter|stand)\b/.test(p)) {
      drawWoodenTable(ctx, px, groundY, s * 0.85);
      drew = true;
    } else if (/\b(crate|box|barrel|stool|bench)\b/.test(p)) {
      drawCrate(ctx, px, groundY, s * 0.9);
      drew = true;
    } else if (/\b(book|scroll|notebook|journal|map)\b/.test(p)) {
      drawBookStack(ctx, px, groundY, s);
      drew = true;
    } else if (/\b(lamp|lantern|light|candle|torch)\b/.test(p)) {
      drawLanternOrLamp(ctx, px, groundY, s * 0.9, timeSec);
      drew = true;
    } else if (/\b(flower|plant|bush|grass|garden|rose)\b/.test(p)) {
      drawFlowerClump(ctx, px, groundY, s, timeSec);
      drew = true;
    } else if (/\b(treasure|chest|gold|coin|prize|gift)\b/.test(p)) {
      drawTreasureChest(ctx, px, groundY, s * 0.9);
      drew = true;
    } else if (/\b(ball|soccer|toy)\b/.test(p)) {
      drawBall(ctx, px, groundY, s * 0.95, timeSec);
      drew = true;
    }

    if (drew) spotIdx++;
  }
}
