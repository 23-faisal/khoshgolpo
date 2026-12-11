import cors from "cors";
import express, { type Express } from "express";
import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import { verifySocketToken } from "@khoshgolpo/shared/server";
import { User } from "@khoshgolpo/shared/server";

import { registerChatHandlers } from "./chat-handlers.js";
import { endCallsForUser, registerCallHandlers } from "./call-handlers.js";
import { env, socketSecret } from "./env.js";
import { addConnection, onlineUserIds, removeConnection } from "./presence.js";
import type { ChatServer } from "./types.js";

export function createApp(): Express {
  const app = express();

  app.disable("x-powered-by");
  app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }));
  app.use(express.json({ limit: "1mb" }));

  app.get("/health", (_request, response) => {
    response.json({
      status: "ok",
      service: "khoshgolpo-socket",
      online: onlineUserIds().length,
    });
  });

  return app;
}

export function createSocketServer(httpServer: HttpServer): ChatServer {
  const io: ChatServer = new Server(httpServer, {
    cors: { origin: env.CLIENT_ORIGIN, credentials: true },
    maxHttpBufferSize: 1e6,
  });

  io.use(async (socket, next) => {
    try {
      const secret = socketSecret();
      if (!secret) {
        next(new Error("SOCKET_NOT_CONFIGURED"));
        return;
      }

      const token = socket.handshake.auth?.token;
      if (typeof token !== "string" || token.length === 0) {
        next(new Error("UNAUTHORIZED"));
        return;
      }

      const payload = await verifySocketToken(token, secret);
      if (!payload) {
        next(new Error("UNAUTHORIZED"));
        return;
      }

      const user = await User.findById(payload.sub).select("displayName isGuest").lean();
      if (!user) {
        next(new Error("UNAUTHORIZED"));
        return;
      }

      socket.data.user = {
        id: user._id.toString(),
        displayName: user.displayName,
        isGuest: user.isGuest,
      };

      next();
    } catch (error) {
      console.error("[socket] authentication failed", error);
      next(new Error("UNAUTHORIZED"));
    }
  });

  io.on("connection", (socket) => {
    const user = socket.data.user;

    void socket.join(`user:${user.id}`);
    addConnection(io, user.id, socket.id);

    socket.emit("server:ready", { socketId: socket.id });
    socket.emit("presence:snapshot", { userIds: onlineUserIds() });

    registerChatHandlers(io, socket);
    registerCallHandlers(io, socket);

    socket.on("disconnect", () => {
      void (async () => {
        const lastSeen = new Date();
        const wentOffline = removeConnection(io, user.id, socket.id, lastSeen);

        if (wentOffline) {
          await endCallsForUser(io, user.id);

          try {
            await User.updateOne({ _id: user.id }, { $set: { lastSeen } });
          } catch (error) {
            console.error("[socket] could not update lastSeen", error);
          }
        }
      })();
    });
  });

  return io;
}
