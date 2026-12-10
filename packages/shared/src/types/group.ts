import type { ChatUserSummary, ConversationGroupSummary } from "./chat";
import type { GroupRole } from "./user";

export type GroupVisibility = "public" | "private";

export interface GroupMemberDTO extends ChatUserSummary {
  role: GroupRole;
  joinedAt: string;
}

export interface GroupSummary extends ConversationGroupSummary {
  ownerId: string;
  conversationId: string;
  updatedAt: string;
}

export interface GroupInviteDTO {
  id: string;
  token: string;
  createdBy: string;
  createdAt: string;
  expiresAt?: string;
  revokedAt?: string;
  active: boolean;
}

export interface GroupDTO extends GroupSummary {
  members: GroupMemberDTO[];
  myRole: GroupRole;
  inviteLinks?: GroupInviteDTO[];
}

export interface DiscoverableGroupDTO extends GroupSummary {
  isMember: boolean;
}

export type InviteStatus = "active" | "expired" | "revoked" | "not_found";

export interface InvitePreviewDTO {
  group: GroupSummary | null;
  status: InviteStatus;
  isMember: boolean;
  guestAllowed: boolean;
}
