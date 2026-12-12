import { sendMessageSchema } from "@khoshgolpo/shared";
import { describe, expect, it } from "vitest";

import { mediaFromUpload } from "@/lib/chat/api";

const conversationId = "652f1a0c0b1c2d3e4f5a6b7c";

describe("mediaFromUpload", () => {
  it("drops the zero width and height Cloudinary reports for audio", () => {
    const media = mediaFromUpload("audio/webm", {
      secure_url: "https://res.cloudinary.com/do5a4s8gf/video/upload/voice.webm",
      public_id: "khoshgolpo/user/voice",
      bytes: 12_345,
      width: 0,
      height: 0,
      duration: 1.5,
    });

    expect(media).not.toBeNull();
    expect(media?.width).toBeUndefined();
    expect(media?.height).toBeUndefined();
    expect(media?.durationMs).toBe(1_500);

    // A voice note with zero dimensions must survive message validation, or the
    // socket drops it after a successful upload.
    const parsed = sendMessageSchema.safeParse({
      conversationId,
      clientId: "client-1",
      type: "voice",
      media,
    });
    expect(parsed.success).toBe(true);
  });

  it("keeps positive image dimensions", () => {
    const media = mediaFromUpload("image/png", {
      secure_url: "https://res.cloudinary.com/do5a4s8gf/image/upload/photo.png",
      public_id: "khoshgolpo/user/photo",
      bytes: 2048,
      width: 640,
      height: 480,
    });

    expect(media).toMatchObject({
      width: 640,
      height: 480,
      mimeType: "image/png",
      durationMs: undefined,
    });
  });

  it("returns null when Cloudinary omits the delivery URL or public id", () => {
    expect(mediaFromUpload("image/png", { bytes: 10 })).toBeNull();
    expect(
      mediaFromUpload("image/png", { secure_url: "https://res.cloudinary.com/x", bytes: 10 }),
    ).toBeNull();
  });
});
