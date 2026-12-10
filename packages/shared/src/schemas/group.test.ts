import { describe, expect, it } from "vitest";

import {
  createGroupSchema,
  createInviteSchema,
  groupDiscoverySchema,
  groupRoleUpdateSchema,
  inviteTokenSchema,
  updateGroupSchema,
} from "./group";

describe("group schemas", () => {
  it("applies group defaults and trims text", () => {
    const parsed = createGroupSchema.parse({ name: "  Weekend football  " });

    expect(parsed.name).toBe("Weekend football");
    expect(parsed.description).toBe("");
    expect(parsed.visibility).toBe("private");
  });

  it("rejects empty and oversized group names", () => {
    expect(createGroupSchema.safeParse({ name: "   " }).success).toBe(false);
    expect(createGroupSchema.safeParse({ name: "a".repeat(61) }).success).toBe(false);
    expect(createGroupSchema.safeParse({ name: "ok", description: "d".repeat(201) }).success).toBe(
      false,
    );
  });

  it("requires at least one change when updating a group", () => {
    expect(updateGroupSchema.safeParse({}).success).toBe(false);
    expect(updateGroupSchema.safeParse({ visibility: "public" }).success).toBe(true);
  });

  it("validates invite expiry and tokens", () => {
    expect(createInviteSchema.parse({})).toEqual({ expiresInHours: null });
    expect(createInviteSchema.safeParse({ expiresInHours: 0 }).success).toBe(false);
    expect(createInviteSchema.safeParse({ expiresInHours: 24 * 31 }).success).toBe(false);

    expect(inviteTokenSchema.safeParse("a".repeat(16)).success).toBe(true);
    expect(inviteTokenSchema.safeParse("short").success).toBe(false);
    expect(inviteTokenSchema.safeParse("a".repeat(15)).success).toBe(false);
    expect(inviteTokenSchema.safeParse(`${"a".repeat(15)}!`).success).toBe(false);
  });

  it("only allows admin or member as assignable roles", () => {
    expect(groupRoleUpdateSchema.safeParse({ role: "admin" }).success).toBe(true);
    expect(groupRoleUpdateSchema.safeParse({ role: "member" }).success).toBe(true);
    expect(groupRoleUpdateSchema.safeParse({ role: "owner" }).success).toBe(false);
  });

  it("coerces discovery pagination", () => {
    expect(groupDiscoverySchema.parse({})).toEqual({ q: "", limit: 20 });
    expect(groupDiscoverySchema.parse({ limit: "5" }).limit).toBe(5);
    expect(groupDiscoverySchema.safeParse({ limit: "100" }).success).toBe(false);
  });
});
