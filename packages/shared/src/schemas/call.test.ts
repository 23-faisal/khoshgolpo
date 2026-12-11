import { describe, expect, it } from "vitest";

import { callActionSchema, startCallSchema } from "./call";

const conversationId = "64b7f9c2a1b2c3d4e5f60718";
const callId = "64b7f9c2a1b2c3d4e5f60719";

describe("call schemas", () => {
  it("accepts audio and video calls", () => {
    expect(startCallSchema.parse({ conversationId, mode: "audio" })).toEqual({
      conversationId,
      mode: "audio",
    });
    expect(startCallSchema.parse({ conversationId, mode: "video" })).toEqual({
      conversationId,
      mode: "video",
    });
  });

  it("rejects unknown modes and invalid ids", () => {
    expect(startCallSchema.safeParse({ conversationId, mode: "screen" }).success).toBe(false);
    expect(startCallSchema.safeParse({ conversationId: "nope", mode: "audio" }).success).toBe(
      false,
    );
  });

  it("validates call actions", () => {
    expect(callActionSchema.parse({ callId })).toEqual({ callId });
    expect(callActionSchema.safeParse({ callId: "nope" }).success).toBe(false);
  });
});
