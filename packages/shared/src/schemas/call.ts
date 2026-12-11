import { z } from "zod";

import { objectIdSchema } from "./chat";

export const startCallSchema = z.object({
  conversationId: objectIdSchema,
  mode: z.enum(["audio", "video"]),
});

export const callActionSchema = z.object({
  callId: objectIdSchema,
});

export const removeCallParticipantSchema = z.object({
  callId: objectIdSchema,
  userId: objectIdSchema,
});

export const callHistoryQuerySchema = z.object({
  conversationId: objectIdSchema,
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export type StartCallInput = z.infer<typeof startCallSchema>;
export type CallActionInput = z.infer<typeof callActionSchema>;
export type RemoveCallParticipantInput = z.infer<typeof removeCallParticipantSchema>;
export type CallHistoryQueryInput = z.infer<typeof callHistoryQuerySchema>;
