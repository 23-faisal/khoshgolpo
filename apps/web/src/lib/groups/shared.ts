import mongoose from "mongoose";
import type { Types } from "mongoose";
import type { GroupRole } from "@khoshgolpo/shared";
import { Conversation, Group, Message, USER_POPULATE_FIELDS } from "@khoshgolpo/shared/server";
import type { GroupDocument, LeanGroup } from "@khoshgolpo/shared/server";

import { connectDB } from "@/lib/db";

const { Types: MongooseTypes } = mongoose;

export type GroupErrorCode =
  | "FORBIDDEN"
  | "GUEST_FORBIDDEN"
  | "NOT_FOUND"
  | "NOT_MEMBER"
  | "NOT_PUBLIC"
  | "ALREADY_MEMBER"
  | "GROUP_FULL"
  | "OWNER_MUST_TRANSFER"
  | "USER_NOT_FOUND"
  | "INVITE_INVALID"
  | "INVITE_EXPIRED"
  | "INVITE_REVOKED"
  | "VALIDATION";

export type GroupResult<T> = { ok: true; data: T } | { ok: false; error: GroupErrorCode };

export const GROUP_ERROR_STATUS: Record<GroupErrorCode, number> = {
  FORBIDDEN: 403,
  GUEST_FORBIDDEN: 403,
  NOT_FOUND: 404,
  NOT_MEMBER: 403,
  NOT_PUBLIC: 403,
  ALREADY_MEMBER: 409,
  GROUP_FULL: 409,
  OWNER_MUST_TRANSFER: 409,
  USER_NOT_FOUND: 404,
  INVITE_EXPIRED: 410,
  INVITE_INVALID: 404,
  INVITE_REVOKED: 410,
  VALIDATION: 400,
};

export function groupResponse(error: GroupErrorCode): Response {
  return Response.json({ error }, { status: GROUP_ERROR_STATUS[error] });
}

export function fail(error: GroupErrorCode): { ok: false; error: GroupErrorCode } {
  return { ok: false, error };
}

export function roleOfLean(group: LeanGroup, userId: string): GroupRole | null {
  const membership = (group.memberships ?? []).find((entry) => {
    const memberId =
      typeof entry.userId === "object" && entry.userId !== null && "_id" in entry.userId
        ? entry.userId._id.toString()
        : entry.userId.toString();
    return memberId === userId;
  });
  return (membership?.role as GroupRole | undefined) ?? null;
}

export function roleOf(group: GroupDocument, userId: string): GroupRole | null {
  return roleOfLean(group as unknown as LeanGroup, userId);
}

export function isAdminRole(role: GroupRole | null): boolean {
  return role === "owner" || role === "admin";
}

export function canManageSettings(role: GroupRole | null): boolean {
  return role === "owner";
}

export async function loadGroup(groupId: string): Promise<GroupDocument | null> {
  if (!MongooseTypes.ObjectId.isValid(groupId)) return null;

  await connectDB();
  return Group.findById(groupId);
}

export async function loadGroupForMember(
  groupId: string,
  userId: string,
): Promise<
  { ok: true; group: GroupDocument; role: GroupRole } | { ok: false; error: GroupErrorCode }
> {
  const group = await loadGroup(groupId);
  if (!group) return fail("NOT_FOUND");

  const role = roleOf(group, userId);
  if (!role) return fail("NOT_MEMBER");

  return { ok: true, group, role };
}

export async function loadPopulatedGroup(groupId: string): Promise<LeanGroup | null> {
  await connectDB();

  return Group.findById(groupId)
    .populate({ path: "memberships.userId", select: USER_POPULATE_FIELDS })
    .lean() as unknown as LeanGroup | null;
}

export async function loadPopulatedGroupByInvite(token: string): Promise<LeanGroup | null> {
  await connectDB();

  return Group.findOne({ "inviteLinks.token": token })
    .populate({ path: "memberships.userId", select: USER_POPULATE_FIELDS })
    .lean() as unknown as LeanGroup | null;
}

/**
 * Mirrors Group.memberships into the delivery conversation so socket fan-out
 * and message authorization keep using a single source of truth.
 */
export async function syncConversationMembers(group: GroupDocument): Promise<void> {
  if (!group.conversationId) return;

  await Conversation.updateOne(
    { _id: group.conversationId },
    {
      $set: {
        members: group.memberships.map((membership) => ({
          userId: membership.userId,
          role: membership.role,
          joinedAt: membership.joinedAt,
        })),
      },
    },
  );
}

export async function createGroupConversation(group: GroupDocument): Promise<void> {
  const conversation = await Conversation.create({
    type: "group",
    groupId: group._id,
    members: group.memberships.map((membership) => ({
      userId: membership.userId,
      role: membership.role,
      joinedAt: membership.joinedAt,
    })),
  });

  group.conversationId = conversation._id;
  await group.save();
}

export async function deleteGroupCascade(group: GroupDocument): Promise<void> {
  if (group.conversationId) {
    await Message.deleteMany({ conversationId: group.conversationId });
    await Conversation.deleteOne({ _id: group.conversationId });
  }

  await Group.deleteOne({ _id: group._id });
}

export function objectId(value: string): Types.ObjectId {
  return new MongooseTypes.ObjectId(value);
}
