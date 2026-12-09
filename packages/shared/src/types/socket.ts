import type { MessageDTO, PresenceSnapshot, SocketAck } from "./chat";

export interface PresenceUpdate {
  userId: string;
  online: boolean;
  lastSeen?: string;
}

export interface TypingUpdate {
  conversationId: string;
  userId: string;
  displayName: string;
  isTyping: boolean;
}

export interface ReadUpdate {
  conversationId: string;
  userId: string;
  messageId: string;
  readAt: string;
}

export interface MessageDeletedUpdate {
  conversationId: string;
  messageId: string;
}

export interface ServerToClientEvents {
  "server:ready": (payload: { socketId: string }) => void;
  "presence:snapshot": (payload: PresenceSnapshot) => void;
  "presence:update": (payload: PresenceUpdate) => void;
  "message:new": (payload: { message: MessageDTO }) => void;
  "message:updated": (payload: { message: MessageDTO }) => void;
  "message:deleted": (payload: MessageDeletedUpdate) => void;
  "message:read": (payload: ReadUpdate) => void;
  "typing:update": (payload: TypingUpdate) => void;
}

export interface ClientToServerEvents {
  "conversation:join": (
    payload: { conversationId: string },
    ack?: (result: SocketAck<{ conversationId: string }>) => void,
  ) => void;
  "conversation:leave": (payload: { conversationId: string }) => void;
  "message:send": (
    payload: unknown,
    ack?: (result: SocketAck<{ message: MessageDTO }>) => void,
  ) => void;
  "message:edit": (
    payload: unknown,
    ack?: (result: SocketAck<{ message: MessageDTO }>) => void,
  ) => void;
  "message:delete": (
    payload: unknown,
    ack?: (result: SocketAck<{ messageId: string }>) => void,
  ) => void;
  "message:react": (
    payload: unknown,
    ack?: (result: SocketAck<{ message: MessageDTO }>) => void,
  ) => void;
  "message:read": (payload: unknown, ack?: (result: SocketAck<{ readAt: string }>) => void) => void;
  "typing:start": (payload: unknown) => void;
  "typing:stop": (payload: unknown) => void;
}
