import { describe, expect, it } from "vitest";

import { getClientIp } from "./http";

function headers(values: Record<string, string>): { get(name: string): string | null } {
  return { get: (name) => values[name.toLowerCase()] ?? null };
}

describe("getClientIp", () => {
  it("uses the first forwarded address", () => {
    expect(getClientIp(headers({ "x-forwarded-for": "1.1.1.1, 2.2.2.2" }))).toBe("1.1.1.1");
  });

  it("falls back to x-real-ip", () => {
    expect(getClientIp(headers({ "x-real-ip": "3.3.3.3" }))).toBe("3.3.3.3");
  });

  it("returns a stable fallback", () => {
    expect(getClientIp(headers({}))).toBe("unknown");
  });
});
