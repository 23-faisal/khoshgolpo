import { MAX_MESSAGE_LENGTH } from "./constants";

const CONTROL_CHARS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;
const BIDI_OVERRIDES = /[\u202a-\u202e\u2066-\u2069]/g;
const ZERO_WIDTH = /[\u200b-\u200d\ufeff]/g;

/**
 * Messages are stored as plain text and always rendered as text. This strips
 * control/invisible characters that could be used to disguise content.
 */
export function sanitizeMessageText(input: string): string {
  return input
    .replace(CONTROL_CHARS, "")
    .replace(BIDI_OVERRIDES, "")
    .replace(ZERO_WIDTH, "")
    .replace(/\r\n?/g, "\n")
    .trim()
    .slice(0, MAX_MESSAGE_LENGTH);
}

export function hasVisibleText(input: string): boolean {
  return input.replace(/\s/g, "").length > 0;
}

export function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const graphemeSegmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

export function isSingleEmoji(input: string): boolean {
  const trimmed = input.trim();
  if (trimmed.length === 0 || trimmed.length > 16) return false;

  const graphemes = Array.from(graphemeSegmenter.segment(trimmed), (part) => part.segment);
  if (graphemes.length !== 1) return false;

  return !/^[a-zA-Z0-9\s]$/.test(trimmed);
}

export interface MessageCursor {
  createdAt: Date;
  id: string;
}

export function encodeMessageCursor(createdAt: Date, id: string): string {
  return `${createdAt.toISOString()}_${id}`;
}

export function decodeMessageCursor(cursor: string): MessageCursor | null {
  const separator = cursor.lastIndexOf("_");
  if (separator < 0) return null;

  const datePart = cursor.slice(0, separator);
  const id = cursor.slice(separator + 1);

  if (!/^[a-f\d]{24}$/i.test(id)) return null;

  const createdAt = new Date(datePart);
  if (Number.isNaN(createdAt.getTime())) return null;

  return { createdAt, id };
}
