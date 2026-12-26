import type { Project } from "../types";
import { drawFrame } from "./svgRasterizer";
import { buildProjectTimeline } from "./timeline";

/**
 * Generates a sharp YouTube (1280x720) or Shorts (720x1280) thumbnail PNG directly
 * from a chosen hero scene with an optional bold cartoon headline banner.
 */
export async function downloadEpisodeThumbnailPng(
  project: Project,
  options?: { sceneIndex?: number; headline?: string }
): Promise<void> {
  const isPortrait = project.aspectRatio === "9:16";
  const width = isPortrait ? 720 : 1280;
  const height = isPortrait ? 1280 : 720;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not create thumbnail canvas.");

  const timeline = buildProjectTimeline(project);
  const idx = Math.max(
    0,
    Math.min(
      Math.max(0, project.scenes.length - 1),
      options?.sceneIndex ?? project.postKit?.thumbnailSceneIndex ?? 0
    )
  );
  const entry = timeline.scenes[idx];
  const heroTime = entry
    ? entry.startSec + Math.min(entry.durationSec * 0.65, Math.max(0.5, entry.durationSec * 0.42))
    : 0;

  // Render clean hero frame without bottom subtitles
  await drawFrame(ctx, project, heroTime, width, height, { showCaptions: false, timeline });

  // Slight dramatic top/bottom contrast vignette so thumbnail headline pops on feeds
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, "rgba(11, 15, 23, 0.55)");
  grad.addColorStop(0.32, "rgba(11, 15, 23, 0)");
  grad.addColorStop(0.75, "rgba(11, 15, 23, 0)");
  grad.addColorStop(1, "rgba(11, 15, 23, 0.52)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  const headline = (options?.headline ?? project.postKit?.thumbnailHeadline ?? project.title)
    .trim()
    .slice(0, 44);

  if (headline) {
    const fontSize = Math.round(isPortrait ? width * 0.088 : height * 0.115);
    ctx.save();
    ctx.font = `800 ${fontSize}px "Plus Jakarta Sans", "DM Sans", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.lineJoin = "round";

    const words = headline.toUpperCase().split(/\s+/);
    const lines: string[] = [];
    let current = "";
    const maxW = width * 0.88;
    for (const w of words) {
      const test = current ? `${current} ${w}` : w;
      if (ctx.measureText(test).width > maxW && current) {
        lines.push(current);
        current = w;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
    const displayLines = lines.slice(0, 2);

    const startY = isPortrait ? height * 0.08 : height * 0.07;
    const lineH = fontSize * 1.08;
    displayLines.forEach((line, i) => {
      const y = startY + i * lineH;
      ctx.lineWidth = Math.max(8, fontSize * 0.18);
      ctx.strokeStyle = "#0B0F17";
      ctx.strokeText(line, width / 2, y);
      ctx.fillStyle = i === 0 ? "#FFFFFF" : "#FBBF24";
      ctx.fillText(line, width / 2, y);
    });
    ctx.restore();
  }

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Thumbnail export failed.");

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const slug =
    project.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "storyrig";
  a.href = url;
  a.download = `${slug}-thumbnail-${project.aspectRatio.replace(":", "x")}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2500);
}
