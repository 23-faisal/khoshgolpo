import { beforeEach, describe, expect, it } from "vitest";

import { clearRateLimit, rateLimit, resetRateLimit } from "./rate-limit";

describe("rateLimit", () => {
  beforeEach(() => resetRateLimit());

  it("allows requests up to the limit and then blocks", () => {
    const now = 1_000_000;

    expect(rateLimit("key", 2, 10_000, now).success).toBe(true);
    expect(rateLimit("key", 2, 10_000, now).success).toBe(true);

    const blocked = rateLimit("key", 2, 10_000, now);
    expect(blocked.success).toBe(false);
    expect(blocked.retryAfterSeconds).toBe(10);
  });

  it("resets after the window", () => {
    expect(rateLimit("key", 1, 10_000, 0).success).toBe(true);
    expect(rateLimit("key", 1, 10_000, 5_000).success).toBe(false);
    expect(rateLimit("key", 1, 10_000, 10_001).success).toBe(true);
  });

  it("can clear a key after a successful login", () => {
    expect(rateLimit("key", 1, 10_000, 0).success).toBe(true);
    expect(rateLimit("key", 1, 10_000, 1).success).toBe(false);

    clearRateLimit("key");

    expect(rateLimit("key", 1, 10_000, 2).success).toBe(true);
  });

  it("counts keys independently", () => {
    expect(rateLimit("a", 1, 10_000, 0).success).toBe(true);
    expect(rateLimit("b", 1, 10_000, 0).success).toBe(true);
  });
});
