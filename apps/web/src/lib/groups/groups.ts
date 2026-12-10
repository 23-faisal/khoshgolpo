import {
  MAX_GROUP_MEMBERS,
  escapeRegex,
  type CreateGroupInput,
  type DiscoverableGroupDTO,
  type GroupDTO,
  type GroupDiscoveryInput,
  type UpdateGroupInput,
} from "@khoshgolpo/shared";
import { Group, serializeGroup, serializeGroupSummary } from "@khoshgolpo/shared/server";
import type { LeanGroup } from "@khoshgolpo/shared/server";

import type { ApiUser } from "@/lib/chat/access";
import { connectDB } from "@/lib/db";
import {
  canManageSettings,
  createGroupConversation,
  deleteGroupCascade,
  fail,
  isAdminRole,
  loadGroup,
  loadGroupForMember,
  loadPopulatedGroup,
  roleOf,
  roleOfLean,
  syncConversationMembers,
  type GroupResult,
} from "@/lib/groups/shared";

export async function createGroup(
  user: ApiUser,
  input: CreateGroupInput,
): Promise<GroupResult<GroupDTO>> {
  if (user.isGuest) return fail("GUEST_FORBIDDEN");

  await connectDB();

  const group = await Group.create({
    name: input.name,
    description: input.description,
    visibility: input.visibility,
    ownerId: user.id,
    memberships: [{ userId: user.id, role: "owner" }],
  });

  try {
    await createGroupConversation(group);
  } catch (error) {
    await Group.deleteOne({ _id: group._id });
    throw error;
  }

  const populated = await loadPopulatedGroup(group._id.toString());
  if (!populated) return fail("NOT_FOUND");

  return { ok: true, data: serializeGroup(populated, "owner", false) };
}

export async function getGroup(groupId: string, userId: string): Promise<GroupResult<GroupDTO>> {
  const membership = await loadGroupForMember(groupId, userId);
  if (!membership.ok) return membership;

  const populated = await loadPopulatedGroup(groupId);
  if (!populated) return fail("NOT_FOUND");

  return {
    ok: true,
    data: serializeGroup(populated, membership.role, isAdminRole(membership.role)),
  };
}

export async function listUserGroups(userId: string): Promise<GroupDTO[]> {
  await connectDB();

  const groups = await Group.find({ "memberships.userId": userId })
    .sort({ updatedAt: -1 })
    .limit(100)
    .populate({ path: "memberships.userId", select: "displayName image isGuest lastSeen" })
    .lean();

  return groups.flatMap((group) => {
    const role = roleOfLean(group as unknown as LeanGroup, userId);
    if (!role) return [];
    return [serializeGroup(group as unknown as LeanGroup, role, isAdminRole(role))];
  });
}

export async function updateGroup(
  groupId: string,
  userId: string,
  input: UpdateGroupInput,
): Promise<GroupResult<GroupDTO>> {
  const membership = await loadGroupForMember(groupId, userId);
  if (!membership.ok) return membership;
  if (!canManageSettings(membership.role)) return fail("FORBIDDEN");

  const { group } = membership;
  if (input.name !== undefined) group.name = input.name;
  if (input.description !== undefined) group.description = input.description;
  if (input.visibility !== undefined) group.visibility = input.visibility;
  await group.save();

  const populated = await loadPopulatedGroup(groupId);
  if (!populated) return fail("NOT_FOUND");

  return { ok: true, data: serializeGroup(populated, membership.role, true) };
}

export async function discoverGroups(
  userId: string,
  input: GroupDiscoveryInput,
): Promise<DiscoverableGroupDTO[]> {
  await connectDB();

  const filter: Record<string, unknown> = { visibility: "public" };
  if (input.q) {
    const pattern = new RegExp(escapeRegex(input.q), "i");
    filter.$or = [{ name: pattern }, { description: pattern }];
  }

  const groups = (await Group.find(filter)
    .sort({ updatedAt: -1 })
    .limit(input.limit)
    .lean()) as unknown as LeanGroup[];

  return groups.map((group) => ({
    ...serializeGroupSummary(group),
    isMember: (group.memberships ?? []).some(
      (membership) => membership.userId.toString() === userId,
    ),
  }));
}

export async function joinPublicGroup(
  groupId: string,
  user: ApiUser,
): Promise<GroupResult<GroupDTO>> {
  const group = await loadGroup(groupId);
  if (!group) return fail("NOT_FOUND");
  if (group.visibility !== "public") return fail("NOT_PUBLIC");

  const existingRole = roleOf(group, user.id);
  if (existingRole) {
    const populated = await loadPopulatedGroup(groupId);
    if (!populated) return fail("NOT_FOUND");
    return { ok: true, data: serializeGroup(populated, existingRole, isAdminRole(existingRole)) };
  }

  if (group.memberships.length >= MAX_GROUP_MEMBERS) return fail("GROUP_FULL");
  group.memberships.push({ userId: user.id, role: "member" } as never);
  await group.save();
  await syncConversationMembers(group);

  const populated = await loadPopulatedGroup(groupId);
  if (!populated) return fail("NOT_FOUND");

  return { ok: true, data: serializeGroup(populated, "member", false) };
}

export async function leaveGroup(
  groupId: string,
  userId: string,
): Promise<GroupResult<{ deleted: boolean; group?: GroupDTO }>> {
  const membership = await loadGroupForMember(groupId, userId);
  if (!membership.ok) return membership;

  const { group, role } = membership;

  if (role === "owner" && group.memberships.length > 1) return fail("OWNER_MUST_TRANSFER");

  if (role === "owner" && group.memberships.length === 1) {
    await deleteGroupCascade(group);
    return { ok: true, data: { deleted: true } };
  }

  group.memberships = group.memberships.filter(
    (entry) => entry.userId.toString() !== userId,
  ) as typeof group.memberships;
  await group.save();
  await syncConversationMembers(group);

  return { ok: true, data: { deleted: false } };
}

export async function deleteGroup(groupId: string, userId: string): Promise<GroupResult<true>> {
  const membership = await loadGroupForMember(groupId, userId);
  if (!membership.ok) return membership;
  if (membership.role !== "owner") return fail("FORBIDDEN");

  await deleteGroupCascade(membership.group);
  return { ok: true, data: true };
}
