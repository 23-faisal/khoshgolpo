import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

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
});
