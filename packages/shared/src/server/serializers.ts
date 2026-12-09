import type {
  ChatUserSummary,
  ConversationDTO,
  ConversationLastMessage,
  MessageDTO,
  MessageReaction,
  MessageReplyPreview,
} from "../types/chat";

interface ObjectIdLike {
  toString(): string;
}

export interface LeanUser {
  _id: ObjectIdLike;
  displayName?: string;
  image?: string | null;
  isGuest?: boolean;
  lastSeen?: Date | string | null;
}

export interface LeanMessage {
  _id: ObjectIdLike;
  conversationId: ObjectIdLike;
  senderId: ObjectIdLike | LeanUser;
  type: "text" | "image" | "voice";
  text?: string | null;
  mediaUrl?: string | null;
  mediaWidth?: number | null;
  mediaHeight?: number | null;
  mediaDurationMs?: number | null;
  replyTo?: ObjectIdLike | LeanMessage | null;
  reactions?: { userId: ObjectIdLike | LeanUser; emoji: string }[] | null;
  readBy?: (ObjectIdLike | LeanUser)[] | null;
  clientId?: string | null;
  editedAt?: Date | null;
  deletedAt?: Date | null;
  createdAt: Date;
}

export interface LeanConversation {
  _id: ObjectIdLike;
  type: "direct" | "group";
  members: { userId: ObjectIdLike | LeanUser; role?: string }[];
  lastMessage?: {
    messageId?: ObjectIdLike | null;
    senderId?: ObjectIdLike | null;
    type?: "text" | "image" | "voice" | null;
    text?: string | null;
    createdAt?: Date | null;
  } | null;
  updatedAt?: Date;
  createdAt?: Date;
}

function idOf(value: ObjectIdLike | LeanUser | string): string {
  if (typeof value === "string") return value;
  return "_id" in value ? value._id.toString() : value.toString();
}

function iso(value?: Date | string | null): string | undefined {
  if (!value) return undefined;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

export function serializeChatUser(user: LeanUser): ChatUserSummary {
  return {
    id: user._id.toString(),
    displayName: user.displayName ?? "Unknown",
    image: user.image ?? undefined,
    isGuest: user.isGuest ?? false,
    lastSeen: iso(user.lastSeen),
  };
}

function isLeanUser(value: ObjectIdLike | LeanUser): value is LeanUser {
  return typeof (value as LeanUser)._id !== "undefined" && "displayName" in value;
}

export function serializeMessage(message: LeanMessage): MessageDTO {
  const sender = isLeanUser(message.senderId) ? message.senderId : null;
  const senderId = idOf(message.senderId);

  const reactions = new Map<string, string[]>();
  for (const reaction of message.reactions ?? []) {
    const userId = idOf(reaction.userId);
    const existing = reactions.get(reaction.emoji) ?? [];
    if (!existing.includes(userId)) existing.push(userId);
    reactions.set(reaction.emoji, existing);
  }

  const reactionList: MessageReaction[] = Array.from(reactions, ([emoji, userIds]) => ({
    emoji,
    userIds,
  }));

  let replyTo: MessageReplyPreview | undefined;
  if (message.replyTo) {
    const reply = message.replyTo as LeanMessage;
    if (reply.type && reply._id) {
      const replySender = isLeanUser(reply.senderId) ? reply.senderId : null;
      replyTo = {
        id: reply._id.toString(),
        senderId: idOf(reply.senderId),
        senderName: replySender?.displayName ?? "Unknown",
        type: reply.type,
        text: reply.deletedAt ? "" : (reply.text ?? ""),
        deleted: Boolean(reply.deletedAt),
      };
    } else if ("toString" in message.replyTo) {
      replyTo = {
        id: message.replyTo.toString(),
        senderId: "",
        senderName: "",
        type: "text",
        text: "",
        deleted: false,
      };
    }
  }

  return {
    id: message._id.toString(),
    conversationId: message.conversationId.toString(),
    senderId,
    senderName: sender?.displayName ?? "",
    type: message.type,
    text: message.deletedAt ? "" : (message.text ?? ""),
    mediaUrl: message.deletedAt ? undefined : (message.mediaUrl ?? undefined),
    mediaWidth: message.deletedAt ? undefined : (message.mediaWidth ?? undefined),
    mediaHeight: message.deletedAt ? undefined : (message.mediaHeight ?? undefined),
    mediaDurationMs: message.deletedAt ? undefined : (message.mediaDurationMs ?? undefined),
    replyTo,
    reactions: message.deletedAt ? [] : reactionList,
    readBy: (message.readBy ?? []).map((reader) => idOf(reader)),
    clientId: message.clientId ?? undefined,
    editedAt: iso(message.editedAt),
    deletedAt: iso(message.deletedAt),
    createdAt: (message.createdAt ?? new Date()).toISOString(),
  };
}

export function serializeLastMessage(
  conversation: LeanConversation,
): ConversationLastMessage | undefined {
  const last = conversation.lastMessage;
  if (!last?.messageId || !last.createdAt) return undefined;

  return {
    id: last.messageId.toString(),
    senderId: last.senderId?.toString() ?? "",
    type: last.type ?? "text",
    text: last.text ?? "",
    createdAt: (last.createdAt instanceof Date
      ? last.createdAt
      : new Date(last.createdAt)
    ).toISOString(),
  };
}

export function serializeConversation(
  conversation: LeanConversation,
  users: Map<string, LeanUser>,
  unreadCount: number,
  currentUserId: string,
): ConversationDTO {
  const members = conversation.members
    .map((member) => {
      const id = idOf(member.userId);
      const user = isLeanUser(member.userId) ? member.userId : users.get(id);
      return user ? serializeChatUser(user) : undefined;
    })
    .filter((member): member is ChatUserSummary => Boolean(member));

  return {
    id: conversation._id.toString(),
    type: conversation.type,
    members,
    otherUser:
      conversation.type === "direct"
        ? members.find((member) => member.id !== currentUserId)
        : undefined,
    lastMessage: serializeLastMessage(conversation),
    unreadCount,
    updatedAt: (conversation.updatedAt ?? conversation.createdAt ?? new Date()).toISOString(),
  };
}
