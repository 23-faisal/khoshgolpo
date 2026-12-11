import type { GroupRole } from "./user";

export interface ChatUserSummary {
  id: string;
  displayName: string;
  image?: string;
  isGuest: boolean;
  lastSeen?: string;
}

export interface MessageReplyPreview {
  id: string;
  senderId: string;
  senderName: string;
  type: "text" | "image" | "voice";
  text: string;
  deleted: boolean;
}

export interface MessageReaction {
  emoji: string;
  userIds: string[];
}

export interface MessageDTO {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  type: "text" | "image" | "voice";
  text: string;
  mediaUrl?: string;
  mediaWidth?: number;
  mediaHeight?: number;
  mediaDurationMs?: number;
  replyTo?: MessageReplyPreview;
  reactions: MessageReaction[];
  readBy: string[];
  clientId?: string;
  editedAt?: string;
  deletedAt?: string;
  createdAt: string;
}

export interface ConversationLastMessage {
  id: string;
  senderId: string;
  senderName?: string;
  type: "text" | "image" | "voice";
  text: string;
  createdAt: string;
}

export interface ConversationGroupSummary {
  id: string;
  name: string;
  description: string;
  visibility: "public" | "private";
  memberCount: number;
  /** Role of the requesting user, used for in-call moderation. */
  myRole?: GroupRole;
}

export interface ConversationDTO {
  id: string;
  type: "direct" | "group";
  members: ChatUserSummary[];
  otherUser?: ChatUserSummary;
  group?: ConversationGroupSummary;
  lastMessage?: ConversationLastMessage;
  unreadCount: number;
  updatedAt: string;
}

export interface MessagePage {
  messages: MessageDTO[];
  nextCursor: string | null;
  hasMore: boolean;
}

export interface PresenceSnapshot {
  userIds: string[];
}

export interface SocketAuthTokenPayload {
  sub: string;
  displayName: string;
  isGuest: boolean;
}

export type SocketAck<T> = { ok: true; data: T } | { ok: false; error: string };

export interface SocketErrorMessages {
  UNAUTHORIZED: string;
  FORBIDDEN: string;
  NOT_FOUND: string;
  VALIDATION: string;
  RATE_LIMITED: string;
  INTERNAL: string;
}
