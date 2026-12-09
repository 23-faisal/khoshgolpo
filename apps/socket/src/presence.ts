import type { ChatServer } from "./types.js";

const online = new Map<string, Set<string>>();

export function addConnection(server: ChatServer, userId: string, socketId: string): boolean {
  const sockets = online.get(userId) ?? new Set<string>();
  const wasOffline = sockets.size === 0;
  sockets.add(socketId);
  online.set(userId, sockets);

  if (wasOffline) {
    server.emit("presence:update", { userId, online: true });
  }

  return wasOffline;
}

export function removeConnection(
  server: ChatServer,
  userId: string,
  socketId: string,
  lastSeen: Date,
): boolean {
  const sockets = online.get(userId);
  if (!sockets) return false;

  sockets.delete(socketId);

  if (sockets.size > 0) return false;

  online.delete(userId);
  server.emit("presence:update", {
    userId,
    online: false,
    lastSeen: lastSeen.toISOString(),
  });
  return true;
}

export function onlineUserIds(): string[] {
  return Array.from(online.keys());
}

export function isOnline(userId: string): boolean {
  return online.has(userId);
}

export function resetPresence(): void {
  online.clear();
}
