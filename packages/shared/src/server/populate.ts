import type { PopulateOptions } from "mongoose";

export const USER_POPULATE_FIELDS = "displayName image isGuest lastSeen";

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
