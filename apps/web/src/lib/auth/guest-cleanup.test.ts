import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Conversation, Message } from "@khoshgolpo/shared/server";

import { cleanupExpiredGuests } from "./guest-cleanup";

import { User } from "@/lib/models/user";
import { clearTestDB, startTestDB, stopTestDB } from "@/test/mongo";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

describe("cleanupExpiredGuests", () => {
  it("deletes expired guests but keeps active guests and normal users", async () => {
    const now = new Date();

    const expired = await User.create({
      displayName: "Guest-1001",
      isGuest: true,
      guestExpiresAt: new Date(now.getTime() + 60 * 60 * 1000),
    });
    const active = await User.create({
      displayName: "Guest-1002",
      isGuest: true,
      guestExpiresAt: new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000),
    });
    const normal = await User.create({
      displayName: "Normal User",
      email: "normal@example.com",
      isGuest: false,
    });

    const deleted = await cleanupExpiredGuests(new Date(now.getTime() + 2 * 60 * 60 * 1000));

    expect(deleted).toBe(1);
    await expect(User.findById(expired._id)).resolves.toBeNull();
    await expect(User.findById(active._id)).resolves.not.toBeNull();
    await expect(User.findById(normal._id)).resolves.not.toBeNull();
  });

  it("returns zero when nothing is expired", async () => {
    await User.create({
      displayName: "Guest-1003",
      isGuest: true,
      guestExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });

    await expect(cleanupExpiredGuests()).resolves.toBe(0);
  });

  it("cascades the guest's conversations and messages", async () => {
    const now = new Date();
    const guest = await User.create({
      displayName: "Guest-1004",
      isGuest: true,
      guestExpiresAt: new Date(now.getTime() + 60 * 60 * 1000),
    });
    const other = await User.create({
      displayName: "Other User",
      email: "other@example.com",
      isGuest: false,
    });

    const conversation = await Conversation.create({
      type: "direct",
      directKey: [guest._id.toString(), other._id.toString()].sort().join(":"),
      members: [{ userId: guest._id }, { userId: other._id }],
    });

    await Message.create({
      conversationId: conversation._id,
      senderId: guest._id,
      type: "text",
      text: "hello",
    });

    const deleted = await cleanupExpiredGuests(new Date(now.getTime() + 2 * 60 * 60 * 1000));

    expect(deleted).toBe(1);
    await expect(Conversation.findById(conversation._id)).resolves.toBeNull();
    await expect(Message.countDocuments({ conversationId: conversation._id })).resolves.toBe(0);
    await expect(User.findById(other._id)).resolves.not.toBeNull();
  });
});
