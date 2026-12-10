import { describe, expect, it } from "vitest";

import { KEEP_ALIVE_INTERVAL_MS, keepAliveTarget } from "./keep-alive";

describe("keepAliveTarget", () => {
  it("uses the Render public URL by default", () => {
    expect(keepAliveTarget({ RENDER_EXTERNAL_URL: "https://khoshgolpo.onrender.com" })).toBe(
      "https://khoshgolpo.onrender.com/health",
    );
  });

  it("prefers SELF_PING_URL and strips trailing slashes", () => {
    expect(
      keepAliveTarget({
        SELF_PING_URL: "https://example.com///",
        RENDER_EXTERNAL_URL: "https://khoshgolpo.onrender.com",
      }),
    ).toBe("https://example.com/health");
  });

  it("can be disabled explicitly", () => {
    expect(
      keepAliveTarget({
        KEEP_ALIVE: "false",
        RENDER_EXTERNAL_URL: "https://khoshgolpo.onrender.com",
      }),
    ).toBeNull();
  });

  it("does nothing when no public URL is configured", () => {
    expect(keepAliveTarget({})).toBeNull();
  });

  it("pings every 14 minutes", () => {
    expect(KEEP_ALIVE_INTERVAL_MS).toBe(14 * 60 * 1000);
  });
});
