import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";

import { connectDatabase } from "@khoshgolpo/shared/server";
import next from "next";

import { KEEP_ALIVE_INTERVAL_MS, keepAliveTarget } from "./src/server/keep-alive.js";
import { createSocketServer } from "../socket/src/app.js";

// Single-container deployment: Next.js and Socket.io share one HTTP server and port.
// Run it from apps/web (see the `start:server` script) or set NEXT_APP_DIR.

const port = Number(process.env.PORT ?? 3000);
// Render (and most container hosts) require binding to 0.0.0.0. Never reuse the
// ambient HOSTNAME variable: Docker sets it to the container id, which is not a
// public interface and makes the port invisible to Render's proxy.
const hostname = process.env.SERVER_HOST ?? "0.0.0.0";

type RequestHandler = (request: IncomingMessage, response: ServerResponse) => Promise<void>;

let ready = false;
let handle: RequestHandler | null = null;

const httpServer = createServer((request, response) => {
  if (isHealthCheck(request.url)) {
    response.writeHead(ready ? 200 : 503, { "content-type": "application/json" });
    response.end(JSON.stringify({ status: ready ? "ok" : "starting" }));
    return;
  }

  if (!ready || !handle) {
    response.writeHead(503, { "content-type": "text/plain" });
    response.end("Starting up");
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

// Render's edge proxy keeps HTTP/1.1 connections alive for up to 75 seconds.
// Node's 5 s default closes them first and produces intermittent 502 errors.
httpServer.keepAliveTimeout = 120_000;
httpServer.headersTimeout = 125_000;
httpServer.requestTimeout = 0;

async function main(): Promise<void> {
  const mongoUri = process.env.MONGODB_URI;
  if (!mongoUri) {
    console.error("[server] MONGODB_URI is required.");
    process.exit(1);
  }

  // Bind immediately so Render detects the open port while the app is booting.
  await new Promise<void>((resolve, reject) => {
    httpServer.once("error", reject);
    httpServer.listen(port, hostname, () => {
      httpServer.off("error", reject);
      console.log(`[server] listening on http://${hostname}:${port}`);
      resolve();
    });
  });

  console.log("[server] connecting to MongoDB");
  await connectDatabase(mongoUri);
  console.log("[server] MongoDB connected");

  const nextApp = next({ dev: false, dir: process.env.NEXT_APP_DIR ?? process.cwd() });
  handle = nextApp.getRequestHandler();
  await nextApp.prepare();
  console.log("[server] Next.js ready");

  createSocketServer(httpServer);

  ready = true;
  console.log("[server] ready");
  startKeepAlive();
}

function isHealthCheck(url: string | undefined): boolean {
  return url === "/health" || Boolean(url?.startsWith("/health?"));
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

const shutdown = (signal: string) => {
  console.log(`[server] ${signal} received, shutting down`);
  httpServer.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 10_000).unref();
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

void main().catch((error: unknown) => {
  console.error("[server] failed to start", error);
  httpServer.close();
  process.exit(1);
});
