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

  it("has a TTL index for guest expiry", () => {
    expect(findIndex("guestExpiresAt")?.[1]).toMatchObject({ expireAfterSeconds: 0 });
  });

  it("keeps guest display names unique", () => {
    expect(findIndex("displayName")?.[1]).toMatchObject({
      unique: true,
      partialFilterExpression: { isGuest: true },
    });
  });
});
