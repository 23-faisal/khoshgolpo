"use client";

import type { ClientToServerEvents, ServerToClientEvents } from "@khoshgolpo/shared";
import { io, type Socket } from "socket.io-client";

export type ChatSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let socket: ChatSocket | null = null;

async function fetchToken(): Promise<string | null> {
  try {
    const response = await fetch("/api/socket-token", { credentials: "include" });
    if (!response.ok) return null;
    const body = (await response.json()) as { token?: string };
    return body.token ?? null;
  } catch {
    return null;
  }
}

export function getChatSocket(): ChatSocket {
  if (socket) return socket;

  const url = process.env.NEXT_PUBLIC_SOCKET_URL ?? "http://localhost:4000";

  socket = io(url, {
    autoConnect: false,
    transports: ["websocket", "polling"],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelayMax: 10_000,
    auth: (callback) => {
      void fetchToken().then((token) => callback({ token: token ?? "" }));
    },
  });

  return socket;
}
