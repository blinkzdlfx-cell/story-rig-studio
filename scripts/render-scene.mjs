/**
 * StoryRig Studio — Authoritative Scene Renderer (Headless Chromium + FFmpeg)
 * Bundles src/lib/headlessRendererEntry.ts (the EXACT same Remotion SVG stage used in Studio)
 * via esbuild, renders strictly changed scenes at constant FPS along the authoritative
 * timeline, validates cached/final MP4 clips via ffprobe, and muxes mixed_final.wav.
 */
import fs from "fs";
import path from "path";
import vm from "vm";
import { MessageChannel } from "node:worker_threads";

// React Scheduler may create MessagePorts while evaluating the browser bundle in this VM.
// Node keeps referenced MessagePorts alive even after rendering and Chromium have finished.
// Unref both ports so these scheduler channels cannot pin the CLI process open.
class UnrefMessageChannel extends MessageChannel {
  constructor() {
    super();
    this.port1.unref();
    this.port2.unref();
  }
}
import { TextEncoder, TextDecoder } from "node:util";
import { execFileSync } from "child_process";
import process from "node:process";

const rawArgs = process.argv.slice(2);
const resumeFlag = rawArgs.includes("--resume");
const positionalArgs = rawArgs.filter((a) => a !== "--resume");
const [projectPath, cacheDir = ".scene-cache", outDir = "output"] = positionalArgs;
if (!projectPath) {
  console.error("Usage: node scripts/render-scene.mjs <project.json> [cacheDir] [outDir] [--resume]");
  process.exit(1);
}

fs.mkdirSync(cacheDir, { recursive: true });
fs.mkdirSync(outDir, { recursive: true });

const absProjectPath = path.resolve(projectPath);
const project = JSON.parse(fs.readFileSync(absProjectPath, "utf8"));
const projSlug = String(project.id || path.basename(absProjectPath, ".json")).replace(/[^a-z0-9_-]/gi, "_");
const checkpointPath = path.join(cacheDir, `checkpoint_${projSlug}.json`);
const priorCheckpoint =
  resumeFlag && fs.existsSync(checkpointPath)
    ? JSON.parse(fs.readFileSync(checkpointPath, "utf8"))
    : { completedHashes: [] };
const completedSet = new Set(Array.isArray(priorCheckpoint.completedHashes) ? priorCheckpoint.completedHashes : []);
const fps = project.fps === 30 ? 30 : 24;
const width = project.aspectRatio === "9:16" ? 1080 : 1920;
const height = project.aspectRatio === "9:16" ? 1920 : 1080;

// 1. Bundle the single authoritative canvas renderer (src/lib/headlessRendererEntry.ts) via esbuild
const entryPath = path.resolve("src/lib/headlessRendererEntry.ts");
const prebuiltPath = path.resolve("scripts/rig-renderer.bundle.js");
const bundlePath = path.resolve(outDir, "rig-renderer.bundle.js");

if (fs.existsSync(entryPath)) {
  let bundledOk = false;
  try {
    const esbuild = await import("esbuild");
    await esbuild.build({
      entryPoints: [entryPath],
      bundle: true,
      format: "iife",
      globalName: "StoryRigRenderer",
      platform: "browser",
      target: ["es2022"],
      outfile: bundlePath,
    });
    bundledOk = true;
  } catch {
    const localEsbuild = path.resolve("node_modules/.bin/esbuild");
    const bin = fs.existsSync(localEsbuild) ? localEsbuild : "npx";
    const args = fs.existsSync(localEsbuild) ? [] : ["esbuild"];
    args.push(
      entryPath,
      "--bundle",
      "--format=iife",
      "--global-name=StoryRigRenderer",
      "--platform=browser",
      "--target=es2022",
      `--outfile=${bundlePath}`
    );
    execFileSync(bin, args, { stdio: "inherit" });
    bundledOk = true;
  }

  if (!bundledOk || !fs.existsSync(bundlePath)) {
    throw new Error("Failed to bundle StoryRigRenderer for headless rendering.");
  }
} else if (fs.existsSync(prebuiltPath)) {
  fs.copyFileSync(prebuiltPath, bundlePath);
} else {
  throw new Error(
    `Missing renderer entry at ${entryPath} (and no prebuilt bundle at ${prebuiltPath}). Run from the full StoryRig repository root.`
  );
}

// Evaluate bundle in a tiny VM sandbox so Node computes the exact same timeline & render hashes
const bundleCode = fs.readFileSync(bundlePath, "utf8");
const windowStub = {
  addEventListener() {},
  removeEventListener() {},
  dispatchEvent() { return true; },
};
const sandbox = { window: windowStub, globalThis: {}, console, MessageChannel: UnrefMessageChannel, TextEncoder, TextDecoder };
sandbox.globalThis = sandbox;
vm.runInNewContext(bundleCode, sandbox);
const RendererLib = sandbox.StoryRigRenderer;
if (!RendererLib || typeof RendererLib.buildProjectTimeline !== "function") {
  throw new Error("Bundled StoryRigRenderer does not export buildProjectTimeline.");
}

// Load authoritative timeline produced by generate-tts-and-lipsync.py (or build identically)
const timelineJsonPath = path.join(cacheDir, "timeline.json");
const timeline = fs.existsSync(timelineJsonPath)
  ? JSON.parse(fs.readFileSync(timelineJsonPath, "utf8"))
  : RendererLib.buildProjectTimeline(project);

if (!timeline.scenes || timeline.scenes.length === 0) {
  throw new Error("Project timeline has 0 scenes; cannot render empty video.");
}

function ffprobeJson(filePath) {
  const out = execFileSync(
    "ffprobe",
    ["-v", "error", "-show_format", "-show_streams", "-count_frames", "-of", "json", filePath],
    { encoding: "utf8" }
  );
  return JSON.parse(out);
}

function validateClipMatch(clipPath, expectedWidth, expectedHeight, expectedFps, expectedFrames) {
  if (!fs.existsSync(clipPath)) return false;
  try {
    const info = ffprobeJson(clipPath);
    const vStream = (info.streams || []).find((s) => s.codec_type === "video");
    if (!vStream) return false;
    const nbFrames = Number(vStream.nb_read_frames || vStream.nb_frames || 0);
    if (Number(vStream.width) !== expectedWidth || Number(vStream.height) !== expectedHeight) {
      return false;
    }
    if (nbFrames !== expectedFrames) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

const concatLines = [];
let browser = null;
let page = null;

try {
  for (let i = 0; i < project.scenes.length; i++) {
    const scene = project.scenes[i];
    const entry = timeline.scenes[i];
    const renderHash = RendererLib.computeSceneHash(
      scene,
      project.characters,
      project.aspectRatio,
      {
        fps,
        sceneIndex: i,
        totalScenes: project.scenes.length,
        ttsEngine: project.ttsEngine || "kokoro",
        geminiTtsModel: project.geminiTtsModel || "",
        showCaptions: true,
      }
    );
    const clipMp4 = path.join(cacheDir, `clip_${renderHash}.mp4`);

    if (
      (resumeFlag && completedSet.has(renderHash) && validateClipMatch(clipMp4, width, height, fps, entry.frameCount)) ||
      validateClipMatch(clipMp4, width, height, fps, entry.frameCount)
    ) {
      console.log(`[CACHE HIT] Reusing verified MP4 for ${scene.id} (${renderHash}, ${entry.frameCount}f)`);
      completedSet.add(renderHash);
      concatLines.push(`file '${path.resolve(clipMp4)}'`);
      continue;
    }

    if (!browser) {
      let chromium;
      try {
        ({ chromium } = await import("playwright"));
      } catch (err) {
        throw new Error(
          `Playwright is not installed (${err instanceof Error ? err.message : String(err)}). Run: npm install --no-save playwright && npx playwright install --with-deps chromium`
        );
      }
      browser = await chromium.launch({ headless: true });
      page = await browser.newPage({ viewport: { width, height } });
      page.setDefaultTimeout(120_000);
      const htmlPath = path.resolve("scripts/rig-canvas-template.html");
      await page.goto(`file://${htmlPath}`);
      await page.addScriptTag({ path: bundlePath });
    }

    console.log(
      `[RENDER] Scene ${i + 1}/${project.scenes.length} (${scene.id}, hash=${renderHash}) -> ${entry.frameCount} frames @ ${width}x${height} ${fps}fps`
    );

    const framesDir = path.join(cacheDir, `frames_${renderHash}`);
    fs.rmSync(framesDir, { recursive: true, force: true });
    fs.mkdirSync(framesDir, { recursive: true });

    const stageHandle = await page.$("#stage");
    if (!stageHandle) {
      throw new Error("Missing #stage canvas in rig-canvas-template.html");
    }

    for (let f = 0; f < entry.frameCount; f++) {
      const globalTimeSec = (entry.startFrame + f) / fps;
      await page.evaluate(
        async ({ proj, tl, gTime, w, h }) => {
          await window.renderStoryRigProjectFrame(proj, tl, gTime, w, h, { showCaptions: true });
        },
        { proj: project, tl: timeline, gTime: globalTimeSec, w: width, h: height }
      );
      const frameFile = path.join(framesDir, `frame_${String(f).padStart(5, "0")}.png`);
      await stageHandle.screenshot({ path: frameFile, omitBackground: false });
      if ((f + 1) % 24 === 0 || f + 1 === entry.frameCount) {
        console.log(`[RENDER PROGRESS] ${scene.id}: ${f + 1}/${entry.frameCount} frames`);
      }
    }

    execFileSync(
      "ffmpeg",
      [
        "-y",
        "-framerate",
        String(fps),
        "-i",
        path.join(framesDir, "frame_%05d.png"),
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-r",
        String(fps),
        "-vsync",
        "cfr",
        "-preset",
        "fast",
        "-crf",
        "22",
        "-an",
        clipMp4,
      ],
      { stdio: "inherit" }
    );
    fs.rmSync(framesDir, { recursive: true, force: true });

    if (!validateClipMatch(clipMp4, width, height, fps, entry.frameCount)) {
      throw new Error(`Rendered clip ${clipMp4} failed ffprobe frame count/dimension check.`);
    }
    completedSet.add(renderHash);
    fs.writeFileSync(
      checkpointPath,
      JSON.stringify({ projectId: project.id, completedHashes: Array.from(completedSet), updatedAt: new Date().toISOString() }, null, 2),
      "utf8"
    );
    concatLines.push(`file '${path.resolve(clipMp4)}'`);
  }
} finally {
  if (browser) {
    await browser.close().catch(() => undefined);
  }
}

const concatList = path.join(outDir, "concat.txt");
fs.writeFileSync(concatList, concatLines.join("\n") + "\n", "utf8");

const finalMp4 = path.join(outDir, "final.mp4");
const videoOnlyMp4 = path.join(outDir, "video_only.mp4");
const mixedWav = path.join(cacheDir, "mixed_final.wav");

execFileSync(
  "ffmpeg",
  ["-y", "-f", "concat", "-safe", "0", "-i", concatList, "-c:v", "copy", "-an", videoOnlyMp4],
  { stdio: "inherit" }
);

if (fs.existsSync(mixedWav)) {
  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-i",
      videoOnlyMp4,
      "-i",
      mixedWav,
      "-c:v",
      "copy",
      "-c:a",
      "aac",
      "-b:a",
      "160k",
      "-movflags",
      "+faststart",
      finalMp4,
    ],
    { stdio: "inherit" }
  );
  fs.rmSync(videoOnlyMp4, { force: true });
} else {
  fs.renameSync(videoOnlyMp4, finalMp4);
}

// Strict final output validation via ffprobe
const finalProbe = ffprobeJson(finalMp4);
const vStream = (finalProbe.streams || []).find((s) => s.codec_type === "video");
const aStream = (finalProbe.streams || []).find((s) => s.codec_type === "audio");

if (!vStream) {
  throw new Error(`Validation failed: ${finalMp4} has no video stream.`);
}
const actualW = Number(vStream.width);
const actualH = Number(vStream.height);
const actualFrames = Number(vStream.nb_read_frames || vStream.nb_frames || 0);
const videoDur = Number(vStream.duration || finalProbe.format?.duration || 0);

if (actualW !== width || actualH !== height) {
  throw new Error(`Validation failed: expected ${width}x${height}, got ${actualW}x${actualH}.`);
}
if (Math.abs(actualFrames - timeline.totalFrames) > 1) {
  throw new Error(
    `Validation failed: expected ${timeline.totalFrames} frames, got ${actualFrames}.`
  );
}
if (fs.existsSync(mixedWav)) {
  if (!aStream) {
    throw new Error(`Validation failed: expected AAC audio stream in ${finalMp4}.`);
  }
  const audioDur = Number(aStream.duration || finalProbe.format?.duration || 0);
  if (Math.abs(videoDur - audioDur) > 0.12) {
    throw new Error(
      `Validation failed: video (${videoDur.toFixed(3)}s) and audio (${audioDur.toFixed(3)}s) drifted apart.`
    );
  }
}

console.log(
  `[VALIDATED] ${finalMp4}: ${actualW}x${actualH} @ ${fps}fps, ${actualFrames} frames, duration ${videoDur.toFixed(3)}s`
);

// All rendering, browser cleanup, FFmpeg muxing, and ffprobe validation are complete.
// Some browser/React runtime handles can remain referenced after successful output.
// Report them for diagnosis, flush the success log, then terminate this one-shot CLI
// so GitHub Actions can proceed to the artifact-upload step.
const remainingResources = process.getActiveResourcesInfo?.() ?? [];
console.log(`[RENDERER EXIT] Validated output is ready; remaining Node resources: ${JSON.stringify(remainingResources)}`);
await new Promise((resolve) => process.stdout.write("", resolve));
process.exit(0);
