import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { User } from "@/lib/models/user";
import { clearTestDB, startTestDB, stopTestDB } from "@/test/mongo";

import { EmailTakenError } from "./errors";
import { verifyPassword } from "./password";
import { registerUser } from "./register";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const input = {
  name: "Faisal",
  email: "faisal@example.com",
  password: "super-secret-password",
};

describe("registerUser", () => {
  it("creates a user with a hashed password", async () => {
    const created = await registerUser(input);

    expect(created.displayName).toBe("Faisal");
    expect(created.email).toBe("faisal@example.com");

    const stored = await User.findOne({ email: "faisal@example.com" }).select("+passwordHash");
    expect(stored?.passwordHash).toBeTruthy();
    expect(stored?.passwordHash).not.toBe(input.password);
    await expect(verifyPassword(input.password, stored?.passwordHash ?? "")).resolves.toBe(true);
    expect(stored?.isGuest).toBe(false);
  });

  it("normalizes the email", async () => {
    const created = await registerUser({ ...input, email: "  Faisal@Example.COM " });
    expect(created.email).toBe("faisal@example.com");
  });

  it("rejects duplicate emails", async () => {
    await registerUser(input);
    await expect(registerUser({ ...input, name: "Another Faisal" })).rejects.toBeInstanceOf(
      EmailTakenError,
    );
  });

  it("rejects invalid input", async () => {
    await expect(registerUser({ ...input, password: "short" })).rejects.toThrow();
  });
});
