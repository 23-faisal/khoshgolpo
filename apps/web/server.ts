import { createServer } from "node:http";

import { connectDatabase } from "@khoshgolpo/shared/server";
import next from "next";

import { KEEP_ALIVE_INTERVAL_MS, keepAliveTarget } from "./src/server/keep-alive.js";
import { createSocketServer } from "../socket/src/app.js";

// Single-container deployment: Next.js and Socket.io share one HTTP server and port.
// Run it from apps/web (see the `start:server` script) or set NEXT_APP_DIR.

const port = Number(process.env.PORT ?? 3000);
const hostname = process.env.HOSTNAME ?? "0.0.0.0";

async function main(): Promise<void> {
  const mongoUri = process.env.MONGODB_URI;
  if (!mongoUri) {
    console.error("[server] MONGODB_URI is required.");
    process.exit(1);
  }

  await connectDatabase(mongoUri);

  const nextApp = next({ dev: false, dir: process.env.NEXT_APP_DIR ?? process.cwd() });
  const handle = nextApp.getRequestHandler();
  await nextApp.prepare();

  const httpServer = createServer((request, response) => {
    if (request.url === "/health" || request.url?.startsWith("/health?")) {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ status: "ok" }));
      return;
    }

    void handle(request, response).catch((error: unknown) => {
      console.error("[server] request failed", error);
      if (!response.headersSent) {
        response.statusCode = 500;
        response.end("Internal Server Error");
      }
    });
  });

  createSocketServer(httpServer);

  httpServer.listen(port, hostname, () => {
    console.log(`[server] listening on http://${hostname}:${port}`);
    startKeepAlive();
  });

  const shutdown = (signal: string) => {
    console.log(`[server] ${signal} received, shutting down`);
    httpServer.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

function startKeepAlive(): void {
  const target = keepAliveTarget();
  if (!target) {
    console.log("[server] keep-alive disabled");
    return;
  }

  const timer = setInterval(() => {
    void fetch(target).catch((error: unknown) => {
      console.warn(`[server] keep-alive ping failed: ${target}`, error);
    });
  }, KEEP_ALIVE_INTERVAL_MS);
  timer.unref();

  console.log(`[server] keep-alive pinging ${target} every 14 minutes`);
}

void main().catch((error: unknown) => {
  console.error("[server] failed to start", error);
  process.exit(1);
});
