import JSZip from "jszip";
import type { PipelineSettings, Project } from "../types";
import { buildProjectTimeline } from "./timeline";
import { refreshProjectHashes } from "./lipsync";
import renderWorkflowRaw from "../../.github/workflows/render-video.yml?raw";
import cleanupWorkflowRaw from "../../.github/workflows/cleanup-storage.yml?raw";
import ttsScriptRaw from "../../scripts/generate-tts-and-lipsync.py?raw";
import renderScriptRaw from "../../scripts/render-scene.mjs?raw";
import rigCanvasTemplateRaw from "../../scripts/rig-canvas-template.html?raw";
import licensesRaw from "../../ASSETS_LICENSES.md?raw";

export interface GeneratedPipelineFile {
  path: string;
  label: string;
  language: "json" | "yaml" | "javascript" | "python" | "toml" | "html" | "markdown";
  description: string;
  content: string;
}

export function buildPortableProjectPayload(
  project: Project,
  settings?: PipelineSettings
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
        retentionDays: settings?.retentionDays ?? normalized.storage.retentionDays,
      },
    },
    null,
    2
  );
}

export function downloadProjectJsonFile(project: Project, settings?: PipelineSettings): number {
  const slug = project.id.replace(/[^a-z0-9_-]/gi, "_").toLowerCase();
  const payload = buildPortableProjectPayload(project, settings);
  const blob = new Blob([payload], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${slug}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2500);
  return blob.size;
}

function customizeRenderWorkflow(
  project: Project,
  settings: PipelineSettings,
  slug: string
): string {
  return renderWorkflowRaw
    .replaceAll("projects/sample-story.json", `projects/${slug}.json`)
    .replace('default: "kokoro"', `default: "${settings.defaultTtsEngine}"`)
    .replace("retention-days: 3", `retention-days: ${settings.retentionDays}`)
    .replace(
      "name: Render 2D Animation",
      `name: Render 2D Animation (${project.title.replace(/[\r\n:]/g, " ").trim()})`
    );
}

export function generatePipelineFiles(
  project: Project,
  settings: PipelineSettings
): GeneratedPipelineFile[] {
  const slug = project.id.replace(/[^a-z0-9_-]/gi, "_").toLowerCase();
  const projectJson = buildPortableProjectPayload(project, settings);
  const renderWorkflow = customizeRenderWorkflow(project, settings, slug);

  const workerJs = `/**
 * StoryRig Studio — Cloudflare Worker (Static Assets + GitHub Storage Proxy)
 * Deploy with: npx wrangler deploy -c cloudflare/wrangler.toml
 * Required Worker secrets (set via \`npx wrangler secret put <NAME>\`):
 *   - GITHUB_TOKEN (fine-grained PAT with Actions Read/Write & Contents Read/Write)
 *   - STUDIO_ACCESS_PIN (passphrase guarding dispatch/delete routes)
 */
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const repo = env.GITHUB_REPO || "${settings.githubRepo}";

    if (!url.pathname.startsWith("/gh/")) {
      return env.ASSETS.fetch(request);
    }

    if (env.STUDIO_ACCESS_PIN) {
      const provided = request.headers.get("X-Studio-Pin") || "";
      if (provided !== env.STUDIO_ACCESS_PIN) {
        return json({ error: "Invalid studio PIN." }, 401);
      }
    }

    const ghHeaders = {
      Authorization: \`Bearer \${env.GITHUB_TOKEN}\`,
      Accept: "application/vnd.github+json",
      "User-Agent": "storyrig-cloudflare-worker",
      "X-GitHub-Api-Version": "2022-11-28",
    };

    if (url.pathname === "/gh/dispatch" && request.method === "POST") {
      const body = await request.json();
      const resp = await fetch(
        \`https://api.github.com/repos/\${repo}/actions/workflows/render-video.yml/dispatches\`,
        {
          method: "POST",
          headers: { ...ghHeaders, "Content-Type": "application/json" },
          body: JSON.stringify({
            ref: body.ref || "main",
            inputs: {
              project_path: body.projectPath || "projects/${slug}.json",
              tts_engine: body.ttsEngine || "${settings.defaultTtsEngine}",
              publish_release: Boolean(body.publishRelease),
            },
          }),
        }
      );
      if (!resp.ok) {
        return json({ error: await resp.text() }, resp.status);
      }
      return json({ ok: true, dispatched: true });
    }

    if (url.pathname === "/gh/storage" && request.method === "GET") {
      const resp = await fetch(
        \`https://api.github.com/repos/\${repo}/actions/artifacts?per_page=100\`,
        { headers: ghHeaders }
      );
      if (!resp.ok) {
        return json({ error: await resp.text() }, resp.status);
      }
      const data = await resp.json();
      const active = (data.artifacts || []).filter((a) => !a.expired);
      const usedBytes = active.reduce((sum, a) => sum + (a.size_in_bytes || 0), 0);
      return json({
        limitBytes: 500 * 1024 * 1024,
        usedBytes,
        freeBytes: Math.max(0, 500 * 1024 * 1024 - usedBytes),
        artifacts: active.map((a) => ({
          id: a.id,
          name: a.name,
          sizeBytes: a.size_in_bytes,
          createdAt: a.created_at,
          expiresAt: a.expires_at,
        })),
      });
    }

    const artMatch = url.pathname.match(/^\\/gh\\/artifact\\/(\\d+)$/);
    if (artMatch && request.method === "DELETE") {
      const resp = await fetch(
        \`https://api.github.com/repos/\${repo}/actions/artifacts/\${artMatch[1]}\`,
        { method: "DELETE", headers: ghHeaders }
      );
      if (!resp.ok) {
        return json({ error: await resp.text() }, resp.status);
      }
      return json({ ok: true, deletedArtifactId: artMatch[1] });
    }

    const relMatch = url.pathname.match(/^\\/gh\\/release\\/(\\d+)$/);
    if (relMatch && request.method === "DELETE") {
      const resp = await fetch(
        \`https://api.github.com/repos/\${repo}/releases/\${relMatch[1]}\`,
        { method: "DELETE", headers: ghHeaders }
      );
      if (!resp.ok) {
        return json({ error: await resp.text() }, resp.status);
      }
      return json({ ok: true, deletedReleaseId: relMatch[1] });
    }

    return json({ error: "Not found" }, 404);
  },
};

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
`;

  const wranglerToml = `name = "${settings.workerName}"
main = "cloudflare/worker.js"
compatibility_date = "2025-12-01"

[assets]
directory = "./dist"
binding = "ASSETS"
not_found_handling = "single-page-application"

[vars]
GITHUB_REPO = "${settings.githubRepo}"
`;

  const readme = `# StoryRig Studio — Reproducible GitHub Actions + Cloudflare Pipeline

All scripts and workflows in this bundle match the maintained repository files directly so there is **one Remotion SVG rendering implementation** (\`src/remotion/StoryComposition.tsx\` + \`src/lib/svgRasterizer.ts\`) and **one authoritative timeline** (\`src/lib/timeline.ts\`).

## Quick Setup
1. Push the full StoryRig Studio repository (including \`src/lib/\`) to \`${settings.githubRepo}\`, or update \`projects/${slug}.json\` in your existing repo.
2. Run **Actions → Render 2D Animation** (\`projects/${slug}.json\`, engine \`${settings.defaultTtsEngine}\`).
3. \`scripts/generate-tts-and-lipsync.py\` generates missing voiceovers, builds the exact frame-quantized \`timeline.json\`, and mixes \`mixed_final.wav\`.
4. \`scripts/render-scene.mjs\` bundles \`src/lib/headlessRendererEntry.ts\` via \`esbuild\`, renders only invalidated scenes in headless Chromium, encodes constant-FPS H.264 clips, muxes audio, and verifies \`output/final.mp4\` with \`ffprobe\`.
5. Optional Cloudflare Workers deploy:
   \`\`\`bash
   npm run build
   npx wrangler secret put GITHUB_TOKEN
   npx wrangler secret put STUDIO_ACCESS_PIN
   npx wrangler deploy -c cloudflare/wrangler.toml
   \`\`\`
`;

  return [
    {
      path: `projects/${slug}.json`,
      label: `${slug}.json`,
      language: "json",
      description: "Portable project JSON with locked cast rigs, scenes, audio/render hashes, and timeline spec.",
      content: projectJson,
    },
    {
      path: ".github/workflows/render-video.yml",
      label: "render-video.yml",
      language: "yaml",
      description: "Maintained workflow running TTS, authoritative timeline sync, bundled Chromium render, and ffprobe validation.",
      content: renderWorkflow,
    },
    {
      path: ".github/workflows/cleanup-storage.yml",
      label: "cleanup-storage.yml",
      language: "yaml",
      description: "Scheduled/manual 500 MB artifact quota guard.",
      content: cleanupWorkflowRaw,
    },
    {
      path: "scripts/generate-tts-and-lipsync.py",
      label: "generate-tts-and-lipsync.py",
      language: "python",
      description: "Generates missing voiceovers, viseme cues, timeline.json, and exact-length mixed_final.wav.",
      content: ttsScriptRaw,
    },
    {
      path: "scripts/render-scene.mjs",
      label: "render-scene.mjs",
      language: "javascript",
      description: "Bundles src/lib/headlessRendererEntry.ts via esbuild and renders constant-FPS MP4 scenes via Chromium + FFmpeg.",
      content: renderScriptRaw,
    },
    {
      path: "scripts/rig-canvas-template.html",
      label: "rig-canvas-template.html",
      language: "html",
      description: "Thin HTML stage calling the bundled real StoryRigRenderer.drawFrame.",
      content: rigCanvasTemplateRaw,
    },
    {
      path: "ASSETS_LICENSES.md",
      label: "ASSETS_LICENSES.md",
      language: "markdown",
      description: "Inventory and licenses for fonts, procedural artwork, audio, and export tools.",
      content: licensesRaw,
    },
    {
      path: "cloudflare/worker.js",
      label: "worker.js",
      language: "javascript",
      description: "Cloudflare Worker serving static assets + authenticated GitHub dispatch/cleanup proxy.",
      content: workerJs,
    },
    {
      path: "cloudflare/wrangler.toml",
      label: "wrangler.toml",
      language: "toml",
      description: "Wrangler configuration for Cloudflare Workers Static Assets.",
      content: wranglerToml,
    },
    {
      path: "README.md",
      label: "README.md",
      language: "markdown",
      description: "Setup and workflow instructions.",
      content: readme,
    },
  ];
}

export async function downloadPipelineZip(
  project: Project,
  settings: PipelineSettings
): Promise<number> {
  const zip = new JSZip();
  const files = generatePipelineFiles(project, settings);
  for (const f of files) {
    zip.file(f.path, f.content);
  }
  const blob = await zip.generateAsync({ type: "blob" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const slug = project.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "storyrig-episode";
  a.href = url;
  a.download = `${slug}-pipeline-bundle.zip`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2500);
  return blob.size;
}
