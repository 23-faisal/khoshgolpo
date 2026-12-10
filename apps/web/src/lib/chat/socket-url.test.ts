import { describe, expect, it } from "vitest";

import { resolveSocketUrl } from "./socket-url";

describe("resolveSocketUrl", () => {
  it("prefers an explicit socket URL", () => {
    expect(
      resolveSocketUrl("https://socket.example.com", {
        origin: "https://app.example.com",
        hostname: "app.example.com",
      }),
    ).toBe("https://socket.example.com");
  });

  it("uses the current origin outside local development", () => {
    expect(
      resolveSocketUrl(undefined, {
        origin: "https://khoshgolpo.onrender.com",
        hostname: "khoshgolpo.onrender.com",
      }),
    ).toBe("https://khoshgolpo.onrender.com");
  });

  it("falls back to the local socket server on localhost", () => {
    expect(
      resolveSocketUrl(undefined, { origin: "http://localhost:3000", hostname: "localhost" }),
    ).toBe("http://localhost:4000");
    expect(
      resolveSocketUrl(undefined, { origin: "http://127.0.0.1:3000", hostname: "127.0.0.1" }),
    ).toBe("http://localhost:4000");
  });

  it("works during server rendering without a location", () => {
    expect(resolveSocketUrl(undefined)).toBe("http://localhost:4000");
  });
});
