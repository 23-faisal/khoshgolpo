import { describe, expect, it } from "vitest";

import {
  createDirectConversationSchema,
  editMessageSchema,
  messageSearchSchema,
  reactionSchema,
  sendMessageSchema,
} from "./chat";

const conversationId = "0123456789abcdef01234567";
const media = {
  url: "https://res.cloudinary.com/demo/image/upload/v1/photo.jpg",
  publicId: "khoshgolpo/photo",
  mimeType: "image/jpeg",
  bytes: 1024,
  width: 800,
  height: 600,
};

describe("sendMessageSchema", () => {
  it("accepts a text message", () => {
    const result = sendMessageSchema.safeParse({
      conversationId,
      clientId: "client-1",
      type: "text",
      text: "hello",
    });

    expect(result.success).toBe(true);
  });

  it("requires text for text messages", () => {
    expect(
      sendMessageSchema.safeParse({
        conversationId,
        clientId: "client-1",
        type: "text",
        text: "   ",
      }).success,
    ).toBe(false);
  });

  it("requires media for image and voice messages", () => {
    expect(
      sendMessageSchema.safeParse({
        conversationId,
        clientId: "client-1",
        type: "image",
      }).success,
    ).toBe(false);
    expect(
      sendMessageSchema.safeParse({
        conversationId,
        clientId: "client-1",
        type: "image",
        media,
      }).success,
    ).toBe(true);
  });

  it("rejects media on text messages and invalid conversation ids", () => {
    expect(
      sendMessageSchema.safeParse({
        conversationId,
        clientId: "client-1",
        type: "text",
        text: "hello",
        media,
      }).success,
    ).toBe(false);
    expect(
      sendMessageSchema.safeParse({
        conversationId: "bad",
        clientId: "client-1",
        type: "text",
        text: "hello",
      }).success,
    ).toBe(false);
  });
});

describe("other chat schemas", () => {
  it("validates conversation creation", () => {
    expect(createDirectConversationSchema.safeParse({ userId: conversationId }).success).toBe(true);
    expect(createDirectConversationSchema.safeParse({ userId: "nope" }).success).toBe(false);
  });

  it("validates edits and reactions", () => {
    expect(
      editMessageSchema.safeParse({ messageId: conversationId, text: "updated" }).success,
    ).toBe(true);
    expect(editMessageSchema.safeParse({ messageId: conversationId, text: "" }).success).toBe(
      false,
    );
    expect(reactionSchema.safeParse({ messageId: conversationId, emoji: "👍" }).success).toBe(true);
  });

  it("coerces search limits and requires a query", () => {
    const result = messageSearchSchema.parse({ q: "hello", limit: "5" });
    expect(result.limit).toBe(5);
    expect(messageSearchSchema.safeParse({ q: "" }).success).toBe(false);
  });
});
