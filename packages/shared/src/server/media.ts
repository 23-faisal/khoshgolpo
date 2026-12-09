import { IMAGE_MIME_TYPES, VOICE_MIME_TYPES } from "../constants";

export function isAllowedMediaUrl(url: string, cloudName: string | undefined): boolean {
  if (!cloudName) return false;

  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "https:" &&
      parsed.hostname === "res.cloudinary.com" &&
      parsed.pathname.startsWith(`/${cloudName}/`)
    );
  } catch {
    return false;
  }
}

export function isAllowedMediaMime(type: "image" | "voice", mimeType: string): boolean {
  return type === "image"
    ? (IMAGE_MIME_TYPES as readonly string[]).includes(mimeType)
    : (VOICE_MIME_TYPES as readonly string[]).includes(mimeType);
}
