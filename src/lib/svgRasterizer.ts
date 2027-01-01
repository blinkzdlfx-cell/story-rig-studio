import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { Project } from "../types";
import { StoryStageSvg } from "../remotion/StoryStage";
import { buildProjectTimeline, type ProjectTimeline } from "./timeline";

export interface DrawFrameOptions {
  showCaptions?: boolean;
  timeline?: ProjectTimeline;
}

export function renderSceneThumbnailDataUrl(project: Project, sceneIndex: number): string | null {
  const scene = project.scenes[sceneIndex];
  if (!scene) return null;
  const isVertical = project.aspectRatio === "9:16";
  const w = isVertical ? 270 : 480;
  const h = isVertical ? 480 : 270;
  const timeline = buildProjectTimeline(project);
  const entry = timeline.scenes[sceneIndex];
  const sampleTimeSec = entry
    ? entry.startSec + Math.min(entry.durationSec * 0.45, 1.5)
    : 0.4;

  const svgMarkup = renderToStaticMarkup(
    React.createElement(StoryStageSvg, {
      project,
      timeline,
      globalTimeSec: sampleTimeSec,
      width: w,
      height: h,
      showCaptions: false,
    })
  );
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
}

export async function drawFrame(
  ctx: CanvasRenderingContext2D,
  project: Project,
  globalTimeSec: number,
  width: number,
  height: number,
  options?: DrawFrameOptions
): Promise<void> {
  const timeline = options?.timeline ?? buildProjectTimeline(project);
  const svgMarkup = renderToStaticMarkup(
    React.createElement(StoryStageSvg, {
      project,
      timeline,
      globalTimeSec,
      width,
      height,
      showCaptions: options?.showCaptions !== false,
    })
  );
  const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
  await new Promise<void>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      resolve();
    };
    img.onerror = () => reject(new Error("Could not rasterize animation frame."));
    img.src = dataUrl;
  });
}
