import type { Project } from "../types";
import { renderSceneThumbnailSvgDataUrl } from "./svgRasterizer";

const THUMB_CACHE = new Map<string, string>();
const MAX_CACHE_ENTRIES = 80;

/**
 * Generates and caches a crisp synchronous vector SVG data URI for a scene inside
 * live activity drawers, batch queues, and storyboard skeletons.
 */
export function getCachedSceneThumbnail(
  project: Project,
  sceneIndex: number
): string | null {
  const scene = project.scenes[sceneIndex];
  if (!scene) return null;

  const key = `${scene.id}:${scene.contentHash}:${project.aspectRatio}`;
  const hit = THUMB_CACHE.get(key);
  if (hit) return hit;

  try {
    const dataUrl = renderSceneThumbnailSvgDataUrl(project, sceneIndex);
    if (!dataUrl) return null;
    if (THUMB_CACHE.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = THUMB_CACHE.keys().next().value;
      if (oldestKey) THUMB_CACHE.delete(oldestKey);
    }
    THUMB_CACHE.set(key, dataUrl);
    return dataUrl;
  } catch {
    return null;
  }
}
