import { z } from "zod";

import {
  IMAGE_MIME_TYPES,
  MAX_MESSAGE_LENGTH,
  MAX_SEARCH_RESULTS,
  MESSAGE_PAGE_SIZE,
  VOICE_MIME_TYPES,
} from "../constants";

export const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, "invalid_object_id");

export const cursorSchema = z
  .string()
  .max(120)
  .regex(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z_[a-f\d]{24}$/i, "invalid_cursor");

export const messageTextSchema = z.string().min(1).max(MAX_MESSAGE_LENGTH);

export const mediaAttachmentSchema = z.object({
  url: z.url().max(2048),
  publicId: z.string().min(1).max(300),
  mimeType: z.string().min(1).max(100),
  bytes: z.number().int().positive().optional(),
  width: z.number().int().positive().max(20000).optional(),
  height: z.number().int().positive().max(20000).optional(),
  durationMs: z
    .number()
    .int()
    .nonnegative()
    .max(10 * 60 * 1000)
    .optional(),
});

export const createDirectConversationSchema = z.object({
  userId: objectIdSchema,
});

export const sendMessageSchema = z
  .object({
    conversationId: objectIdSchema,
    clientId: z.string().trim().min(1).max(64),
    type: z.enum(["text", "image", "voice"]),
    text: z.string().max(MAX_MESSAGE_LENGTH).optional(),
    media: mediaAttachmentSchema.optional(),
    replyToId: objectIdSchema.optional(),
  })
  .superRefine((value, context) => {
    if (value.type === "text") {
      const text = value.text?.trim() ?? "";
      if (text.length === 0) {
        context.addIssue({ code: "custom", path: ["text"], message: "text_required" });
      }
      if (value.media) {
        context.addIssue({ code: "custom", path: ["media"], message: "media_not_allowed" });
      }
    } else {
      if (!value.media) {
        context.addIssue({ code: "custom", path: ["media"], message: "media_required" });
      }
      if (value.text && value.text.trim().length > 500) {
        context.addIssue({ code: "custom", path: ["text"], message: "caption_too_long" });
      }
    }
  });

export const editMessageSchema = z.object({
  messageId: objectIdSchema,
  text: messageTextSchema,
});

export const deleteMessageSchema = z.object({
  messageId: objectIdSchema,
});

export const reactionSchema = z.object({
  messageId: objectIdSchema,
  emoji: z.string().min(1).max(16),
});

export const readMessagesSchema = z.object({
  conversationId: objectIdSchema,
  messageId: objectIdSchema.optional(),
});

export const typingSchema = z.object({
  conversationId: objectIdSchema,
});

export const messageSearchSchema = z.object({
  q: z.string().trim().min(1).max(100),
  conversationId: objectIdSchema.optional(),
  limit: z.coerce.number().int().min(1).max(MAX_SEARCH_RESULTS).default(20),
});

export const messagePageQuerySchema = z.object({
  cursor: cursorSchema.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(MESSAGE_PAGE_SIZE),
});

export const userSearchSchema = z.object({
  q: z.string().trim().min(1).max(64),
  limit: z.coerce.number().int().min(1).max(20).default(10),
});

export const uploadKindSchema = z.enum(["image", "voice"]);

export const uploadMimeSchema = z.object({
  kind: uploadKindSchema,
  mimeType: z.string().min(1).max(100),
});

export const uploadRequestSchema = z.object({
  kind: uploadKindSchema,
  mimeType: z.string().min(1).max(100),
  bytes: z.number().int().positive(),
});

export function isAllowedUploadMime(kind: "image" | "voice", mimeType: string): boolean {
  return kind === "image"
    ? (IMAGE_MIME_TYPES as readonly string[]).includes(mimeType)
    : (VOICE_MIME_TYPES as readonly string[]).includes(mimeType);
}

export type CreateDirectConversationInput = z.infer<typeof createDirectConversationSchema>;
export type SendMessageInput = z.infer<typeof sendMessageSchema>;
export type EditMessageInput = z.infer<typeof editMessageSchema>;
export type DeleteMessageInput = z.infer<typeof deleteMessageSchema>;
export type ReactionInput = z.infer<typeof reactionSchema>;
export type ReadMessagesInput = z.infer<typeof readMessagesSchema>;
export type TypingInput = z.infer<typeof typingSchema>;
export type MessageSearchInput = z.infer<typeof messageSearchSchema>;
export type MediaAttachment = z.infer<typeof mediaAttachmentSchema>;
