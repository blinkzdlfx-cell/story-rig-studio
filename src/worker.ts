import { httpServerHandler } from "cloudflare:node";
import { env as bindings } from "cloudflare:workers";

interface WorkerEnv {
  ASSETS: {
    fetch(request: Request): Promise<Response>;
  };
  GEMINI_API_KEY?: string;
}

const runtimeEnv = bindings as unknown as WorkerEnv;

// Load the Worker secret before importing server.ts because its Gemini clients
// are initialized at module scope.
process.env.CLOUDFLARE_WORKER = "true";
process.env.NODE_ENV = "production";
process.env.GEMINI_API_KEY = runtimeEnv.GEMINI_API_KEY ?? "";

const { app } = await import("../server");
app.listen(3000);

const expressHandler = httpServerHandler({ port: 3000 });

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      return Response.json({
        ok: true,
        service: "storyrig-studio",
        runtime: "cloudflare-workers",
        geminiConfigured: Boolean(env.GEMINI_API_KEY),
      });
    }

    if (url.pathname.startsWith("/api/")) {
      return expressHandler.fetch(request, env);
    }

    return env.ASSETS.fetch(request);
  },
};
