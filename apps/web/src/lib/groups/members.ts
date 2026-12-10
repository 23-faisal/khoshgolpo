import { MAX_GROUP_MEMBERS, type GroupDTO } from "@khoshgolpo/shared";
import { User, serializeGroup } from "@khoshgolpo/shared/server";

import { connectDB } from "@/lib/db";
import {
  fail,
  isAdminRole,
  loadGroupForMember,
  loadPopulatedGroup,
  roleOf,
  roleOfLean,
  syncConversationMembers,
  type GroupResult,
} from "@/lib/groups/shared";

async function reloadFor(groupId: string, userId: string): Promise<GroupResult<GroupDTO>> {
  const populated = await loadPopulatedGroup(groupId);
  if (!populated) return fail("NOT_FOUND");

  const role = roleOfLean(populated, userId);
  if (!role) return fail("NOT_MEMBER");

  return { ok: true, data: serializeGroup(populated, role, isAdminRole(role)) };
}

export async function addGroupMember(
  groupId: string,
  actorId: string,
  targetUserId: string,
): Promise<GroupResult<GroupDTO>> {
  const membership = await loadGroupForMember(groupId, actorId);
  if (!membership.ok) return membership;
  if (!isAdminRole(membership.role)) return fail("FORBIDDEN");

  const { group } = membership;

  await connectDB();
  const target = await User.findById(targetUserId).select("displayName isGuest").lean();
  if (!target) return fail("USER_NOT_FOUND");

  if (roleOf(group, targetUserId)) return fail("ALREADY_MEMBER");
  if (group.memberships.length >= MAX_GROUP_MEMBERS) return fail("GROUP_FULL");
  if (target.isGuest && group.visibility === "private") return fail("GUEST_FORBIDDEN");

  group.memberships.push({ userId: targetUserId, role: "member" } as never);
  await group.save();
  await syncConversationMembers(group);

  return reloadFor(groupId, actorId);
}

export async function removeGroupMember(
  groupId: string,
  actorId: string,
  targetUserId: string,
): Promise<GroupResult<GroupDTO>> {
  const membership = await loadGroupForMember(groupId, actorId);
  if (!membership.ok) return membership;
  if (!isAdminRole(membership.role)) return fail("FORBIDDEN");

  const { group, role } = membership;
  const targetRole = roleOf(group, targetUserId);
  if (!targetRole) return fail("NOT_MEMBER");
  if (targetUserId === actorId) return fail("FORBIDDEN");
  if (targetRole === "owner") return fail("OWNER_MUST_TRANSFER");
  if (role === "admin" && targetRole === "admin") return fail("FORBIDDEN");

  group.memberships = group.memberships.filter(
    (entry) => entry.userId.toString() !== targetUserId,
  ) as typeof group.memberships;
  await group.save();
  await syncConversationMembers(group);

  return reloadFor(groupId, actorId);
}

export async function updateGroupMemberRole(
  groupId: string,
  actorId: string,
  targetUserId: string,
  nextRole: "admin" | "member",
): Promise<GroupResult<GroupDTO>> {
  const membership = await loadGroupForMember(groupId, actorId);
  if (!membership.ok) return membership;
  if (membership.role !== "owner") return fail("FORBIDDEN");

  const { group } = membership;
  const targetRole = roleOf(group, targetUserId);
  if (!targetRole) return fail("NOT_MEMBER");
  if (targetRole === "owner") return fail("FORBIDDEN");

  const target = group.memberships.find((entry) => entry.userId.toString() === targetUserId);
  if (!target) return fail("NOT_MEMBER");

  target.role = nextRole;
  await group.save();
  await syncConversationMembers(group);

  return reloadFor(groupId, actorId);
}

export async function transferGroupOwnership(
  groupId: string,
  actorId: string,
  targetUserId: string,
): Promise<GroupResult<GroupDTO>> {
  const membership = await loadGroupForMember(groupId, actorId);
  if (!membership.ok) return membership;
  if (membership.role !== "owner") return fail("FORBIDDEN");

  const { group } = membership;
  const targetRole = roleOf(group, targetUserId);
  if (!targetRole) return fail("NOT_MEMBER");
  if (targetUserId === actorId) return fail("VALIDATION");

  for (const entry of group.memberships) {
    if (entry.userId.toString() === actorId) entry.role = "admin";
    if (entry.userId.toString() === targetUserId) entry.role = "owner";
  }

  group.ownerId = group.memberships.find(
    (entry) => entry.userId.toString() === targetUserId,
  )!.userId;
  await group.save();
  await syncConversationMembers(group);

  return reloadFor(groupId, actorId);
}
