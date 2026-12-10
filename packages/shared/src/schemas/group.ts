import { z } from "zod";

import {
  GROUP_DISCOVERY_PAGE_SIZE,
  MAX_GROUP_DESCRIPTION_LENGTH,
  MAX_GROUP_NAME_LENGTH,
} from "../constants";
import { objectIdSchema } from "./chat";

export const groupVisibilitySchema = z.enum(["public", "private"]);
export const groupRoleSchema = z.enum(["owner", "admin", "member"]);
export const assignableGroupRoleSchema = z.enum(["admin", "member"]);

export const groupNameSchema = z.string().trim().min(1).max(MAX_GROUP_NAME_LENGTH);
export const groupDescriptionSchema = z
  .string()
  .trim()
  .max(MAX_GROUP_DESCRIPTION_LENGTH)
  .optional()
  .default("");

export const createGroupSchema = z.object({
  name: groupNameSchema,
  description: groupDescriptionSchema,
  visibility: groupVisibilitySchema.default("private"),
});

export const updateGroupSchema = z
  .object({
    name: groupNameSchema.optional(),
    description: z.string().trim().max(MAX_GROUP_DESCRIPTION_LENGTH).optional(),
    visibility: groupVisibilitySchema.optional(),
  })
  .refine(
    (value) =>
      value.name !== undefined || value.description !== undefined || value.visibility !== undefined,
    { message: "no_changes" },
  );

export const groupMemberSchema = z.object({
  userId: objectIdSchema,
});

export const groupRoleUpdateSchema = z.object({
  role: assignableGroupRoleSchema,
});

export const transferOwnershipSchema = z.object({
  userId: objectIdSchema,
});

export const createInviteSchema = z.object({
  // null means the link never expires.
  expiresInHours: z
    .number()
    .int()
    .min(1)
    .max(24 * 30)
    .nullable()
    .optional()
    .default(null),
});

export const inviteTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{16,64}$/, "invalid_invite_token");

export const groupDiscoverySchema = z.object({
  q: z.string().trim().max(60).optional().default(""),
  limit: z.coerce.number().int().min(1).max(50).default(GROUP_DISCOVERY_PAGE_SIZE),
});

export type CreateGroupInput = z.infer<typeof createGroupSchema>;
export type UpdateGroupInput = z.infer<typeof updateGroupSchema>;
export type GroupRoleUpdateInput = z.infer<typeof groupRoleUpdateSchema>;
export type CreateInviteInput = z.infer<typeof createInviteSchema>;
export type GroupDiscoveryInput = z.infer<typeof groupDiscoverySchema>;
