# StoryRig Studio

StoryRig Studio turns a written idea into a directed 2D animated story: script, cast, scene plan, character performance, narration and final video.

## Production workflow

1. **Story** — develop the premise, hook and narration.
2. **Cast** — define recurring characters and their visual identities.
3. **Acting** — plan word-locked beats, body language, prop interactions and camera framing.
4. **Voice** — generate narration and align speech timing with the scene timeline.
5. **Export** — render the project through the Remotion/FFmpeg pipeline.

## Animation architecture

- `src/remotion/StoryComposition.tsx` is the authoritative scene composition used by preview and render.
- `src/remotion/svgCharacters.tsx` draws articulated character rigs.
- `src/lib/ikKinematics.ts` solves two-bone arm and leg movement.
- `src/lib/actingMotion.ts` supplies deterministic gait, anticipation, weight shifts, recoil and follow-through curves.
- `src/lib/timeline.ts` resolves scene and beat timing.
- `server.ts` contains the Express API only.
- `local-server.ts` mounts Vite for local development.
- `src/worker.ts` adapts the API to Cloudflare Workers and serves the Vite build through Workers Static Assets.

The SVG/Remotion renderer remains the single source of truth for preview and export. This avoids having a browser-only animation engine that looks different from the final rendered video.

## Local development

Requires Bun and Node.js 22 or newer.

```bash
bun install
bun run dev
```

Quality checks:

```bash
bun run lint
bun run test:acting
bun run build
```

## Cloudflare deployment

The GitHub repository is connected to Cloudflare Workers Builds. The production branch is `main`; successful pushes build the app, run type-checks and animation regression tests, and deploy `storyrig-studio-worker`.

Required runtime secret:

- `GEMINI_API_KEY` — Google Gemini API key used for story, scene and narration generation.

Set it as a **Worker secret** on `storyrig-studio-worker`; do not commit it to GitHub or place it in frontend environment variables. The website can load without this secret, but AI generation endpoints will return a configuration error until it is set.

The Worker exposes `/api/health` for runtime diagnostics. Its response reports whether the Gemini secret is configured without revealing the secret.
