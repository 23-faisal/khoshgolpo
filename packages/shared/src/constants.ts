export const APP_NAME = "Khoshgolpo";

export const LOCALES = ["en", "bn"] as const;
export const DEFAULT_LOCALE = "en";

export type Locale = (typeof LOCALES)[number];

export const GUEST_TTL_DAYS = 7;
export const GUEST_TTL_MS = GUEST_TTL_DAYS * 24 * 60 * 60 * 1000;

export const MAX_GROUP_MEMBERS = 100;
export const MAX_GROUP_NAME_LENGTH = 60;
export const MAX_GROUP_DESCRIPTION_LENGTH = 200;
export const GROUP_DISCOVERY_PAGE_SIZE = 20;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_VOICE_NOTE_BYTES = 2 * 1024 * 1024;

export const MESSAGE_PAGE_SIZE = 30;
export const MAX_MESSAGE_LENGTH = 4000;
export const MAX_SEARCH_RESULTS = 30;
export const MAX_REACTIONS_PER_USER = 1;
export const SOCKET_TOKEN_TTL_SECONDS = 5 * 60;

export const IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
export const VOICE_MIME_TYPES = [
  "audio/webm",
  "audio/ogg",
  "audio/mp4",
  "audio/mpeg",
  "audio/wav",
] as const;

export const QUICK_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"] as const;

export const MESSAGE_PAGE_LIMIT = Math.min(MESSAGE_PAGE_SIZE, 50);

export const MAX_CALL_PARTICIPANTS = 10;
export const CALL_RING_TIMEOUT_MS = 45_000;
export const LIVEKIT_TOKEN_TTL_SECONDS = 60 * 60;
