import { describe, expect, it } from "vitest";

import { loginSchema, registerFormSchema, registerSchema } from "./auth";

describe("auth schemas", () => {
  it("normalizes email and trims the display name", () => {
    const result = registerSchema.parse({
      name: "  Faisal  ",
      email: "  Faisal@Example.COM ",
      password: "super-secret",
    });

    expect(result.name).toBe("Faisal");
    expect(result.email).toBe("faisal@example.com");
  });

  it("rejects invalid emails and short passwords", () => {
    expect(
      registerSchema.safeParse({ name: "Faisal", email: "nope", password: "12345678" }).success,
    ).toBe(false);
    expect(
      registerSchema.safeParse({ name: "Faisal", email: "a@b.co", password: "short" }).success,
    ).toBe(false);
  });

  it("rejects names outside 2-32 characters", () => {
    expect(
      registerSchema.safeParse({ name: "F", email: "a@b.co", password: "12345678" }).success,
    ).toBe(false);
    expect(
      registerSchema.safeParse({ name: "x".repeat(33), email: "a@b.co", password: "12345678" })
        .success,
    ).toBe(false);
  });

  it("requires matching passwords on the sign-up form", () => {
    const base = {
      name: "Faisal",
      email: "a@b.co",
      password: "12345678",
    };

    expect(registerFormSchema.safeParse({ ...base, confirmPassword: "12345678" }).success).toBe(
      true,
    );
    expect(registerFormSchema.safeParse({ ...base, confirmPassword: "different" }).success).toBe(
      false,
    );
  });

  it("validates login input", () => {
    expect(loginSchema.safeParse({ email: "A@B.CO", password: "12345678" }).success).toBe(true);
    expect(loginSchema.safeParse({ email: "bad", password: "12345678" }).success).toBe(false);
  });
});
