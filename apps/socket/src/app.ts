import cors from "cors";
import express, { type Express } from "express";
import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";

import { env } from "./env.js";

export function createApp(): Express {
  const app = express();

  app.disable("x-powered-by");
  app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }));
  app.use(express.json({ limit: "1mb" }));

  app.get("/health", (_request, response) => {
    response.json({ status: "ok", service: "khoshgolpo-socket" });
  });

  return app;
}

export function createSocketServer(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    cors: { origin: env.CLIENT_ORIGIN, credentials: true },
  });

  io.on("connection", (socket) => {
    // Real chat events are added in Phase 2. This confirms the transport works.
    socket.emit("server:ready", { socketId: socket.id });
  });

  return io;
}
