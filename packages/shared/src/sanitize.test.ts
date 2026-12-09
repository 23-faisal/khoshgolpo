import { describe, expect, it } from "vitest";

import {
  decodeMessageCursor,
  encodeMessageCursor,
  hasVisibleText,
  isSingleEmoji,
  sanitizeMessageText,
} from "./sanitize";

describe("message sanitisation", () => {
  it("removes control and invisible characters but keeps newlines", () => {
    expect(sanitizeMessageText("  hello\u0000\u200b\nworld  ")).toBe("hello\nworld");
  });

  it("normalizes Windows line endings", () => {
    expect(sanitizeMessageText("a\r\nb\rc")).toBe("a\nb\nc");
  });

  it("caps text at the maximum length", () => {
    expect(sanitizeMessageText("x".repeat(5000))).toHaveLength(4000);
  });

  it("detects text that only contains whitespace", () => {
    expect(hasVisibleText(" \n\t ")).toBe(false);
    expect(hasVisibleText(" hi ")).toBe(true);
  });
});

describe("emoji validation", () => {
  it("accepts a single emoji including joined sequences", () => {
    expect(isSingleEmoji("👍")).toBe(true);
    expect(isSingleEmoji("❤️")).toBe(true);
    expect(isSingleEmoji("👨‍👩‍👧")).toBe(true);
  });

  it("rejects letters, multiple emojis and empty values", () => {
    expect(isSingleEmoji("a")).toBe(false);
    expect(isSingleEmoji("👍👍")).toBe(false);
    expect(isSingleEmoji("  ")).toBe(false);
  });
});

describe("message cursor", () => {
  it("round-trips a timestamp and id", () => {
    const createdAt = new Date("2026-01-02T03:04:05.678Z");
    const id = "0123456789abcdef01234567";
    const encoded = encodeMessageCursor(createdAt, id);
    const decoded = decodeMessageCursor(encoded);

    expect(decoded?.id).toBe(id);
    expect(decoded?.createdAt.toISOString()).toBe(createdAt.toISOString());
  });

  it("rejects malformed cursors", () => {
    expect(decodeMessageCursor("nope")).toBeNull();
    expect(decodeMessageCursor("2026-01-02T03:04:05.678Z_not-an-id")).toBeNull();
    expect(decodeMessageCursor("not-a-date_0123456789abcdef01234567")).toBeNull();
  });
});
