import type { PopulateOptions } from "mongoose";

export const USER_POPULATE_FIELDS = "displayName image isGuest lastSeen";
export const GROUP_POPULATE_FIELDS = "name description visibility ownerId memberships";

export function conversationPopulateOptions(): PopulateOptions[] {
  return [
    { path: "members.userId", select: USER_POPULATE_FIELDS },
    { path: "groupId", select: GROUP_POPULATE_FIELDS },
  ];
}

export function messagePopulateOptions(): PopulateOptions[] {
  return [
    { path: "senderId", select: USER_POPULATE_FIELDS },
    {
      path: "replyTo",
      select: "senderId type text deletedAt createdAt",
      populate: { path: "senderId", select: "displayName" },
    },
  ];
}
