import { describe, expect, it } from "vitest";

import { User } from "./user";

describe("User model indexes", () => {
  const indexes = User.schema.indexes();

  function findIndex(field: string) {
    return indexes.find(([fields]) => fields[field] === 1);
  }

  it("has a unique sparse email index", () => {
    expect(findIndex("email")?.[1]).toMatchObject({ unique: true, sparse: true });
  });

  it("indexes guest expiry without TTL so cleanup can cascade", () => {
    const guestIndex = findIndex("guestExpiresAt")?.[1];

    expect(guestIndex).toMatchObject({ name: "guest_expiry" });
    expect(guestIndex).not.toHaveProperty("expireAfterSeconds");
  });

  it("keeps guest display names unique", () => {
    expect(findIndex("displayName")?.[1]).toMatchObject({
      unique: true,
      partialFilterExpression: { isGuest: true },
    });
  });
});
