"use client";

import type { ClientToServerEvents, ServerToClientEvents } from "@khoshgolpo/shared";
import { io, type Socket } from "socket.io-client";

import { resolveSocketUrl } from "@/lib/chat/socket-url";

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

  const url = resolveSocketUrl(
    process.env.NEXT_PUBLIC_SOCKET_URL,
    typeof window === "undefined"
      ? undefined
      : { origin: window.location.origin, hostname: window.location.hostname },
  );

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
