import JSZip from "jszip";
import type { PipelineDefaults, Project } from "../types";
import { buildProjectTimeline } from "./timeline";
import { refreshProjectHashes } from "./studioStore";
import renderWorkflowRaw from "../../.github/workflows/render-video.yml?raw";
import ttsScriptRaw from "../../scripts/generate-tts-and-lipsync.py?raw";
import renderScriptRaw from "../../scripts/render-scene.mjs?raw";
import rigCanvasTemplateRaw from "../../scripts/rig-canvas-template.html?raw";

export interface GeneratedPipelineFile {
  path: string;
  label: string;
  language: "json" | "yaml" | "javascript" | "python" | "html" | "markdown";
  description: string;
  content: string;
}

export function buildPortableProjectPayload(
  project: Project,
  defaults: PipelineDefaults
): string {
  const slug = project.id.replace(/[^a-z0-9_-]/gi, "_").toLowerCase();
  const normalized = refreshProjectHashes(project);
  const timeline = buildProjectTimeline(normalized);
  const dimensions =
    normalized.aspectRatio === "9:16" ? { w: 1080, h: 1920 } : { w: 1920, h: 1080 };

  return JSON.stringify(
    {
      ...normalized,
      renderSpec: {
        width: dimensions.w,
        height: dimensions.h,
        fps: timeline.fps,
        totalFrames: timeline.totalFrames,
        totalDurationSec: timeline.totalDurationSec,
        artifactName: `storyrig-${slug}`,
        ttsEngine: defaults.ttsEngine,
        whisperModel: defaults.whisperModel,
        ffmpegCrf: defaults.ffmpegCrf,
        retentionDays: defaults.retentionDays,
      },
    },
    null,
    2
  );
}

function customizeRenderWorkflow(
  project: Project,
  defaults: PipelineDefaults,
  slug: string
): string {
  return renderWorkflowRaw
    .replaceAll("projects/sample-story.json", `projects/${slug}.json`)
    .replaceAll('default: "edge"', `default: "${defaults.ttsEngine}"`)
    .replaceAll('default: "base"', `default: "${defaults.whisperModel}"`)
    .replaceAll('default: "21"', `default: "${defaults.ffmpegCrf}"`)
    .replaceAll("retention-days: 7", `retention-days: ${defaults.retentionDays}`)
    .replace(
      "name: Render 2D Explainer",
      `name: Render 2D Explainer (${project.title.replace(/[\r\n:]/g, " ").trim()})`
    );
}

export function generatePipelineFiles(
  project: Project,
  defaults: PipelineDefaults
): GeneratedPipelineFile[] {
  const slug = project.id.replace(/[^a-z0-9_-]/gi, "_").toLowerCase();
  const projectJson = buildPortableProjectPayload(project, defaults);
  const renderWorkflow = customizeRenderWorkflow(project, defaults, slug);

  const readme = `# StoryRig Studio — Automated MP4 Render Pipeline

Uses the exact same GSAP + Remotion 2D rig renderer from the studio, paired with:
- **Edge TTS** (default, free) or **Gemini TTS** (optional API fallback)
- **OpenAI Whisper** (\`word_timestamps=True\`) for frame-accurate caption & cue alignment
- **FFmpeg** for constant-FPS H.264 (\`CRF ${defaults.ffmpegCrf}\`) MP4 encoding and \`ffprobe\` validation

## Quick Setup
1. Push your repository (including \`src/lib/\` and \`src/remotion/\`) to \`${defaults.githubRepo}\`.
2. Place \`projects/${slug}.json\` in the repo.
3. Run **Actions → Render 2D Explainer** to produce \`output/final.mp4\`.
`;

  return [
    {
      path: `projects/${slug}.json`,
      label: `${slug}.json`,
      language: "json",
      description: "Portable story project with rigs, acting beats, props, and render spec.",
      content: projectJson,
    },
    {
      path: ".github/workflows/render-video.yml",
      label: "render-video.yml",
      language: "yaml",
      description: "GitHub Actions workflow for Edge TTS, Whisper, Chromium, and FFmpeg.",
      content: renderWorkflow,
    },
    {
      path: "scripts/generate-tts-and-lipsync.py",
      label: "generate-tts-and-lipsync.py",
      language: "python",
      description: "Edge/Gemini TTS synthesis, Whisper word timing, and ducked audio mix.",
      content: ttsScriptRaw,
    },
    {
      path: "scripts/render-scene.mjs",
      label: "render-scene.mjs",
      language: "javascript",
      description: "Bundles headless StoryStage renderer and encodes verified H.264 MP4 scenes.",
      content: renderScriptRaw,
    },
    {
      path: "scripts/rig-canvas-template.html",
      label: "rig-canvas-template.html",
      language: "html",
      description: "Thin HTML stage wrapper invoking StoryRigRenderer.drawFrame.",
      content: rigCanvasTemplateRaw,
    },
    {
      path: "README.md",
      label: "README.md",
      language: "markdown",
      description: "Quick setup notes for automated MP4 rendering.",
      content: readme,
    },
  ];
}

export async function downloadPipelineZip(
  project: Project,
  defaults: PipelineDefaults
): Promise<number> {
  const zip = new JSZip();
  const files = generatePipelineFiles(project, defaults);
  for (const f of files) {
    zip.file(f.path, f.content);
  }
  const blob = await zip.generateAsync({ type: "blob" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const slug =
    project.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "storyrig-explainer";
  a.href = url;
  a.download = `${slug}-ci-pipeline.zip`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2500);
  return blob.size;
}
