import { randomBytes } from "node:crypto";

import {
  MAX_GROUP_MEMBERS,
  type CreateInviteInput,
  type GroupDTO,
  type GroupInviteDTO,
  type InvitePreviewDTO,
  type InviteStatus,
} from "@khoshgolpo/shared";
import { Group, serializeGroup, serializeGroupSummary } from "@khoshgolpo/shared/server";
import type { LeanGroup } from "@khoshgolpo/shared/server";

import type { ApiUser } from "@/lib/chat/access";
import {
  fail,
  isAdminRole,
  loadGroupForMember,
  loadPopulatedGroup,
  loadPopulatedGroupByInvite,
  roleOfLean,
  syncConversationMembers,
  type GroupResult,
} from "@/lib/groups/shared";

function inviteStatus(
  invite:
    | {
        expiresAt?: Date | string | null;
        revokedAt?: Date | string | null;
      }
    | undefined,
): InviteStatus {
  if (!invite) return "not_found";
  if (invite.revokedAt) return "revoked";
  if (invite.expiresAt && new Date(invite.expiresAt).getTime() <= Date.now()) {
    return "expired";
  }
  return "active";
}

export async function createInvite(
  groupId: string,
  actorId: string,
  input: CreateInviteInput,
): Promise<GroupResult<GroupInviteDTO>> {
  const membership = await loadGroupForMember(groupId, actorId);
  if (!membership.ok) return membership;
  if (!isAdminRole(membership.role)) return fail("FORBIDDEN");

  const token = randomBytes(24).toString("base64url");
  const expiresAt = input.expiresInHours
    ? new Date(Date.now() + input.expiresInHours * 60 * 60 * 1000)
    : undefined;

  membership.group.inviteLinks.push({
    token,
    createdBy: actorId,
    createdAt: new Date(),
    expiresAt,
    revokedAt: undefined,
  } as never);
  await membership.group.save();

  const populated = await loadPopulatedGroup(groupId);
  if (!populated) return fail("NOT_FOUND");

  const groupDto = serializeGroup(populated, membership.role, true);
  const invite = groupDto.inviteLinks?.find((entry) => entry.token === token);
  if (!invite) return fail("NOT_FOUND");

  return { ok: true, data: invite };
}

export async function revokeInvite(
  groupId: string,
  actorId: string,
  inviteId: string,
): Promise<GroupResult<GroupDTO>> {
  const membership = await loadGroupForMember(groupId, actorId);
  if (!membership.ok) return membership;
  if (!isAdminRole(membership.role)) return fail("FORBIDDEN");

  const invite = membership.group.inviteLinks.id(inviteId);
  if (!invite) return fail("INVITE_INVALID");

  invite.revokedAt = new Date();
  await membership.group.save();

  const populated = await loadPopulatedGroup(groupId);
  if (!populated) return fail("NOT_FOUND");

  return {
    ok: true,
    data: serializeGroup(populated, membership.role, true),
  };
}

export async function previewInvite(token: string, userId: string): Promise<InvitePreviewDTO> {
  const group = await loadPopulatedGroupByInvite(token);
  if (!group) {
    return { group: null, status: "not_found", isMember: false, guestAllowed: false };
  }

  const invite = (group.inviteLinks ?? []).find((entry) => entry.token === token);
  const status = inviteStatus(invite);

  return {
    group: serializeGroupSummary(group),
    status,
    isMember: Boolean(roleOfLean(group, userId)),
    guestAllowed: group.visibility === "public",
  };
}

export async function joinViaInvite(token: string, user: ApiUser): Promise<GroupResult<GroupDTO>> {
  const group = await Group.findOne({ "inviteLinks.token": token });
  if (!group) return fail("INVITE_INVALID");

  const existingRole = roleOfLean(group as unknown as LeanGroup, user.id);
  if (existingRole) {
    const populated = await loadPopulatedGroup(group._id.toString());
    if (!populated) return fail("NOT_FOUND");
    return { ok: true, data: serializeGroup(populated, existingRole, isAdminRole(existingRole)) };
  }

  const invite = group.inviteLinks.find((entry) => entry.token === token);
  const status = inviteStatus(invite);
  if (status === "not_found") return fail("INVITE_INVALID");
  if (status === "revoked") return fail("INVITE_REVOKED");
  if (status === "expired") return fail("INVITE_EXPIRED");

  if (user.isGuest && group.visibility === "private") return fail("GUEST_FORBIDDEN");
  if (group.memberships.length >= MAX_GROUP_MEMBERS) return fail("GROUP_FULL");

  group.memberships.push({ userId: user.id, role: "member" } as never);
  await group.save();
  await syncConversationMembers(group);

  const populated = await loadPopulatedGroup(group._id.toString());
  if (!populated) return fail("NOT_FOUND");

  return { ok: true, data: serializeGroup(populated, "member", false) };
}
