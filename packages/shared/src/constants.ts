export const APP_NAME = "Khoshgolpo";

export const LOCALES = ["en", "bn"] as const;
export const DEFAULT_LOCALE = "en";

export type Locale = (typeof LOCALES)[number];

export const GUEST_TTL_DAYS = 7;
export const GUEST_TTL_MS = GUEST_TTL_DAYS * 24 * 60 * 60 * 1000;

export const MAX_GROUP_MEMBERS = 100;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_VOICE_NOTE_BYTES = 2 * 1024 * 1024;
