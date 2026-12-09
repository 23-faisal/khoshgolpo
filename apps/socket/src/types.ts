import type { Server, Socket } from "socket.io";
import type { DefaultEventsMap } from "socket.io";
import type { ClientToServerEvents, ServerToClientEvents } from "@khoshgolpo/shared";

export interface SocketUser {
  id: string;
  displayName: string;
  isGuest: boolean;
}

export interface SocketData {
  user: SocketUser;
}

export type ChatServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  DefaultEventsMap,
  SocketData
>;

export type ChatSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  DefaultEventsMap,
  SocketData
>;
