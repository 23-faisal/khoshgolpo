import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { GUEST_TTL_MS } from "@khoshgolpo/shared";

import { User } from "@/lib/models/user";
import { clearTestDB, startTestDB, stopTestDB } from "@/test/mongo";

import { createGuestUser, generateGuestName, hashToken, verifyGuestLogin } from "./guest";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

describe("guest accounts", () => {
  it("generates names like Guest-4821", () => {
    expect(generateGuestName(() => 4821)).toBe("Guest-4821");
    expect(generateGuestName()).toMatch(/^Guest-\d{4}$/);
  });

  it("hashes tokens deterministically", () => {
    expect(hashToken("abc")).toBe(hashToken("abc"));
    expect(hashToken("abc")).not.toBe(hashToken("abd"));
  });

  it("creates a guest with a 7 day expiry", async () => {
    const guest = await createGuestUser();
    const user = await User.findById(guest.user.id);

    expect(user).not.toBeNull();
    expect(user?.isGuest).toBe(true);
    expect(user?.email).toBeUndefined();
    expect(user?.guestExpiresAt).toBeInstanceOf(Date);

    const remaining = (user?.guestExpiresAt?.getTime() ?? 0) - Date.now();
    expect(remaining).toBeGreaterThan(GUEST_TTL_MS - 60_000);
    expect(remaining).toBeLessThanOrEqual(GUEST_TTL_MS);
  });

  it("accepts a guest login token once", async () => {
    const guest = await createGuestUser();

    await expect(verifyGuestLogin(guest.user.id, guest.token)).resolves.toEqual({
      id: guest.user.id,
      displayName: guest.user.displayName,
    });

    await expect(verifyGuestLogin(guest.user.id, guest.token)).resolves.toBeNull();
  });

  it("rejects invalid, expired, and non-guest tokens", async () => {
    const guest = await createGuestUser();

    await expect(verifyGuestLogin(guest.user.id, "wrong-token")).resolves.toBeNull();
    await expect(verifyGuestLogin("not-an-object-id", guest.token)).resolves.toBeNull();

    await User.updateOne(
      { _id: guest.user.id },
      { $set: { guestLoginTokenExpiresAt: new Date(Date.now() - 1_000) } },
    );
    await expect(verifyGuestLogin(guest.user.id, guest.token)).resolves.toBeNull();
  });
});
