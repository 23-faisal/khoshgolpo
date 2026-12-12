import { v2 as cloudinary } from "cloudinary";

import {
  IMAGE_MIME_TYPES,
  MAX_IMAGE_BYTES,
  MAX_VOICE_NOTE_BYTES,
  VOICE_MIME_TYPES,
} from "@khoshgolpo/shared";

export interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

export interface UploadSignature {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  folder: string;
  signature: string;
  maxFileSize: number;
  allowedFormats: string;
  uploadUrl: string;
}

const IMAGE_FORMATS = ["jpg", "jpeg", "png", "webp", "gif"];
const VOICE_FORMATS = ["webm", "ogg", "mp4", "m4a", "mpeg", "mp3", "wav"];

export function getCloudinaryConfig(): CloudinaryConfig | null {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  if (!cloudName || !apiKey || !apiSecret) return null;
  return { cloudName, apiKey, apiSecret };
}

export function allowedMimeTypes(kind: "image" | "voice"): readonly string[] {
  return kind === "image" ? IMAGE_MIME_TYPES : VOICE_MIME_TYPES;
}

export function maxBytesFor(kind: "image" | "voice"): number {
  return kind === "image" ? MAX_IMAGE_BYTES : MAX_VOICE_NOTE_BYTES;
}

/**
 * Signs a direct browser upload. Cloudinary signs only the parameters it knows
 * (`timestamp`, `folder`, `allowed_formats`); including anything else in the
 * signature makes the upload fail with "Invalid Signature". File size is
 * therefore enforced by us: before signing, after the upload, and again when the
 * message is saved.
 */
export function createUploadSignature(
  kind: "image" | "voice",
  userId: string,
  config: CloudinaryConfig,
): UploadSignature {
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = `khoshgolpo/${userId}`;
  const maxFileSize = maxBytesFor(kind);
  const allowedFormats = (kind === "image" ? IMAGE_FORMATS : VOICE_FORMATS).join(",");

  const signature = cloudinary.utils.api_sign_request(
    {
      timestamp,
      folder,
      allowed_formats: allowedFormats,
    },
    config.apiSecret,
  );

  const resource = kind === "image" ? "image" : "video";

  return {
    cloudName: config.cloudName,
    apiKey: config.apiKey,
    timestamp,
    folder,
    signature,
    maxFileSize,
    allowedFormats,
    uploadUrl: `https://api.cloudinary.com/v1_1/${config.cloudName}/${resource}/upload`,
  };
}
