import type { CallEndReason, CallSessionDTO } from "../types/call";
import type {
  ChatUserSummary,
  ConversationDTO,
  ConversationLastMessage,
  MessageDTO,
  MessageReaction,
  MessageReplyPreview,
} from "../types/chat";
import type { GroupDTO, GroupInviteDTO, GroupMemberDTO, GroupSummary } from "../types/group";
import type { CallMode, GroupRole } from "../types/user";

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

export interface LeanGroupMembership {
  userId: ObjectIdLike | LeanUser;
  role?: GroupRole;
  joinedAt?: Date | string | null;
}

export interface LeanGroupInvite {
  _id?: ObjectIdLike;
  token?: string;
  createdBy?: ObjectIdLike | LeanUser;
  createdAt?: Date | string | null;
  expiresAt?: Date | string | null;
  revokedAt?: Date | string | null;
}

export interface LeanGroup {
  _id: ObjectIdLike;
  name?: string | null;
  description?: string | null;
  visibility?: "public" | "private" | null;
  ownerId?: ObjectIdLike | LeanUser | null;
  memberships?: LeanGroupMembership[] | null;
  inviteLinks?: LeanGroupInvite[] | null;
  conversationId?: ObjectIdLike | null;
  updatedAt?: Date | string | null;
  createdAt?: Date | string | null;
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
    senderName?: string | null;
    type?: "text" | "image" | "voice" | null;
    text?: string | null;
    createdAt?: Date | null;
  } | null;
  groupId?: ObjectIdLike | LeanGroup | null;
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
    senderName: last.senderName || undefined,
    type: last.type ?? "text",
    text: last.text ?? "",
    createdAt: (last.createdAt instanceof Date
      ? last.createdAt
      : new Date(last.createdAt)
    ).toISOString(),
  };
}

export function isLeanGroup(value: ObjectIdLike | LeanGroup): value is LeanGroup {
  return typeof (value as LeanGroup)._id !== "undefined" && "memberships" in (value as LeanGroup);
}

export function serializeGroupSummary(group: LeanGroup): GroupSummary {
  const memberships = group.memberships ?? [];

  return {
    id: group._id.toString(),
    name: group.name ?? "",
    description: group.description ?? "",
    visibility: group.visibility ?? "private",
    memberCount: memberships.length,
    ownerId: group.ownerId ? idOf(group.ownerId) : "",
    conversationId: group.conversationId ? group.conversationId.toString() : "",
    updatedAt: iso(group.updatedAt ?? group.createdAt) ?? new Date(0).toISOString(),
  };
}

export function serializeGroup(
  group: LeanGroup,
  myRole: GroupRole,
  includeInvites: boolean,
): GroupDTO {
  const members = (group.memberships ?? [])
    .map((membership): GroupMemberDTO | undefined => {
      if (!isLeanUser(membership.userId)) return undefined;

      return {
        ...serializeChatUser(membership.userId),
        role: membership.role ?? "member",
        joinedAt: iso(membership.joinedAt) ?? new Date(0).toISOString(),
      };
    })
    .filter((member): member is GroupMemberDTO => Boolean(member));

  const now = Date.now();
  const inviteLinks: GroupInviteDTO[] | undefined = includeInvites
    ? (group.inviteLinks ?? []).flatMap((invite) => {
        if (!invite._id || !invite.token) return [];

        const expiresAt = iso(invite.expiresAt);
        const revokedAt = iso(invite.revokedAt);
        const active = !revokedAt && (!expiresAt || new Date(expiresAt).getTime() > now);

        return [
          {
            id: invite._id.toString(),
            token: invite.token,
            createdBy: invite.createdBy ? idOf(invite.createdBy) : "",
            createdAt: iso(invite.createdAt) ?? new Date(0).toISOString(),
            expiresAt,
            revokedAt,
            active,
          },
        ];
      })
    : undefined;

  return {
    ...serializeGroupSummary(group),
    members,
    myRole,
    inviteLinks,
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

  const group =
    conversation.groupId && isLeanGroup(conversation.groupId)
      ? {
          id: conversation.groupId._id.toString(),
          name: conversation.groupId.name ?? "",
          description: conversation.groupId.description ?? "",
          visibility: conversation.groupId.visibility ?? ("private" as const),
          memberCount: conversation.groupId.memberships?.length ?? 0,
          myRole:
            (conversation.members.find((member) => idOf(member.userId) === currentUserId)?.role as
              GroupRole | undefined) ?? "member",
        }
      : undefined;

  return {
    id: conversation._id.toString(),
    type: conversation.type,
    members,
    otherUser:
      conversation.type === "direct"
        ? members.find((member) => member.id !== currentUserId)
        : undefined,
    group,
    lastMessage: serializeLastMessage(conversation),
    unreadCount,
    updatedAt: (conversation.updatedAt ?? conversation.createdAt ?? new Date()).toISOString(),
  };
}

export interface LeanCallParticipant {
  userId: ObjectIdLike;
  displayName?: string | null;
  joinedAt?: Date | string | null;
  leftAt?: Date | string | null;
}

export interface LeanCall {
  _id: ObjectIdLike;
  conversationId: ObjectIdLike;
  conversationType?: "direct" | "group" | null;
  conversationName?: string | null;
  roomName?: string | null;
  startedBy: ObjectIdLike;
  startedByName?: string | null;
  mode?: CallMode | null;
  status?: "ringing" | "active" | "ended" | null;
  participants?: LeanCallParticipant[] | null;
  startedAt?: Date | string | null;
  answeredAt?: Date | string | null;
  endedAt?: Date | string | null;
  endedBy?: ObjectIdLike | null;
  endReason?: CallEndReason | null;
}

export function serializeCall(call: LeanCall): CallSessionDTO {
  return {
    id: call._id.toString(),
    conversationId: call.conversationId.toString(),
    conversationType: call.conversationType === "group" ? "group" : "direct",
    conversationName: call.conversationName ?? "",
    roomName: call.roomName ?? "",
    mode: call.mode === "video" ? "video" : "audio",
    status: call.status ?? "ringing",
    startedBy: call.startedBy.toString(),
    startedByName: call.startedByName ?? "Unknown",
    participants: (call.participants ?? []).map((participant) => ({
      userId: participant.userId.toString(),
      displayName: participant.displayName ?? "Unknown",
      joinedAt: iso(participant.joinedAt),
      leftAt: iso(participant.leftAt),
    })),
    startedAt: iso(call.startedAt) ?? new Date().toISOString(),
    answeredAt: iso(call.answeredAt),
    endedAt: iso(call.endedAt),
    endedBy: call.endedBy ? call.endedBy.toString() : undefined,
    endReason: call.endReason ?? undefined,
  };
}
