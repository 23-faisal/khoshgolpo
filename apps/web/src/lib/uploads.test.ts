import { v2 as cloudinary } from "cloudinary";
import { describe, expect, it } from "vitest";

import { createUploadSignature, type CloudinaryConfig } from "@/lib/uploads";

const config: CloudinaryConfig = {
  cloudName: "khoshgolpo-test",
  apiKey: "test-key",
  apiSecret: "test-secret",
};

describe("createUploadSignature", () => {
  it("signs only the parameters Cloudinary itself includes in the signature", () => {
    const signature = createUploadSignature("image", "user-1", config);

    // Cloudinary drops unrecognized parameters (such as max_file_size) from the
    // string to sign, so signing them produces an "Invalid Signature" 401.
    const expected = cloudinary.utils.api_sign_request(
      {
        timestamp: signature.timestamp,
        folder: signature.folder,
        allowed_formats: signature.allowedFormats,
      },
      config.apiSecret,
    );

    expect(signature.signature).toBe(expected);
  });

  it("still returns the size limit for the client to enforce after upload", () => {
    expect(createUploadSignature("image", "user-1", config).maxFileSize).toBe(5 * 1024 * 1024);
    expect(createUploadSignature("voice", "user-1", config).maxFileSize).toBe(2 * 1024 * 1024);
  });

  it("uses the video endpoint for voice notes and the image endpoint for images", () => {
    expect(createUploadSignature("image", "user-1", config).uploadUrl).toContain("/image/upload");
    expect(createUploadSignature("voice", "user-1", config).uploadUrl).toContain("/video/upload");
  });
});
