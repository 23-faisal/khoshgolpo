import { describe, expect, it } from "vitest";

import { liveKitConfig } from "./livekit";

describe("liveKitConfig", () => {
  it("returns null when any credential is missing", () => {
    expect(liveKitConfig({})).toBeNull();
    expect(liveKitConfig({ LIVEKIT_API_KEY: "key", LIVEKIT_API_SECRET: "secret" })).toBeNull();
    expect(
      liveKitConfig({
        LIVEKIT_API_KEY: "key",
        LIVEKIT_API_SECRET: "secret",
        LIVEKIT_URL: "wss://project.livekit.cloud",
      }),
    ).not.toBeNull();
  });

  it("prefers the runtime URL and falls back to the public URL", () => {
    const runtime = liveKitConfig({
      LIVEKIT_API_KEY: "key",
      LIVEKIT_API_SECRET: "secret",
      LIVEKIT_URL: "wss://runtime.livekit.cloud",
      NEXT_PUBLIC_LIVEKIT_URL: "wss://public.livekit.cloud",
    });
    expect(runtime?.url).toBe("wss://runtime.livekit.cloud");

    const buildTime = liveKitConfig({
      LIVEKIT_API_KEY: "key",
      LIVEKIT_API_SECRET: "secret",
      NEXT_PUBLIC_LIVEKIT_URL: "wss://public.livekit.cloud",
    });
    expect(buildTime?.url).toBe("wss://public.livekit.cloud");
  });

  it("rejects URLs that the browser cannot connect to", () => {
    expect(
      liveKitConfig({
        LIVEKIT_API_KEY: "key",
        LIVEKIT_API_SECRET: "secret",
        LIVEKIT_URL: "https://project.livekit.cloud",
      }),
    ).toBeNull();
  });

  it("trims credentials and derives the HTTP API URL", () => {
    expect(
      liveKitConfig({
        LIVEKIT_API_KEY: " key ",
        LIVEKIT_API_SECRET: " secret ",
        LIVEKIT_URL: " wss://project.livekit.cloud ",
      }),
    ).toEqual({
      apiKey: "key",
      apiSecret: "secret",
      url: "wss://project.livekit.cloud",
      apiUrl: "https://project.livekit.cloud",
    });

    expect(
      liveKitConfig({
        LIVEKIT_API_KEY: "key",
        LIVEKIT_API_SECRET: "secret",
        LIVEKIT_URL: "ws://localhost:7880",
      })?.apiUrl,
    ).toBe("http://localhost:7880");
  });
});
