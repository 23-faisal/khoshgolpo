import type { CallSessionDTO } from "./call";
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
  "call:incoming": (payload: { call: CallSessionDTO }) => void;
  "call:accepted": (payload: { call: CallSessionDTO }) => void;
  "call:updated": (payload: { call: CallSessionDTO }) => void;
  "call:ended": (payload: { callId: string; conversationId: string; reason: string }) => void;
  "call:removed": (payload: { callId: string; conversationId: string; userId: string }) => void;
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
  "call:start": (
    payload: unknown,
    ack?: (result: SocketAck<{ call: CallSessionDTO }>) => void,
  ) => void;
  "call:answer": (
    payload: unknown,
    ack?: (result: SocketAck<{ call: CallSessionDTO }>) => void,
  ) => void;
  "call:decline": (payload: unknown, ack?: (result: SocketAck<{ callId: string }>) => void) => void;
  "call:end": (payload: unknown, ack?: (result: SocketAck<{ callId: string }>) => void) => void;
  "call:join": (payload: unknown, ack?: (result: SocketAck<{ callId: string }>) => void) => void;
  "call:leave": (payload: unknown, ack?: (result: SocketAck<{ callId: string }>) => void) => void;
  "call:remove": (
    payload: unknown,
    ack?: (result: SocketAck<{ callId: string; userId: string }>) => void,
  ) => void;
}
