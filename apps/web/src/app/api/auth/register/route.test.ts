import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { POST } from "@/app/api/auth/register/route";
import { resetRateLimit } from "@/lib/rate-limit";
import { clearTestDB, startTestDB, stopTestDB } from "@/test/mongo";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(async () => {
  resetRateLimit();
  await clearTestDB();
});

function request(body: unknown, ip = "203.0.113.10"): Request {
  return new Request("http://localhost/api/auth/register", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });
}

const validBody = {
  name: "Faisal",
  email: "route-test@example.com",
  password: "super-secret-password",
};

describe("POST /api/auth/register", () => {
  it("creates a user", async () => {
    const response = await POST(request(validBody));
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body.user.email).toBe("route-test@example.com");
    expect(body.user.passwordHash).toBeUndefined();
  });

  it("rejects invalid payloads", async () => {
    const response = await POST(request({ ...validBody, email: "nope" }));
    expect(response.status).toBe(400);
  });

  it("rejects duplicate emails", async () => {
    await POST(request(validBody));
    const response = await POST(request(validBody, "203.0.113.11"));

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toMatchObject({ error: "EMAIL_TAKEN" });
  });

  it("rate limits repeated attempts", async () => {
    for (let index = 0; index < 5; index += 1) {
      const response = await POST(request({ ...validBody, email: "bad" }));
      expect(response.status).toBe(400);
    }

    const blocked = await POST(request({ ...validBody, email: "bad" }));
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toBeTruthy();
  });
});
