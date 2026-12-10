import mongoose from "mongoose";
import type { HydratedDocument, InferSchemaType, Model } from "mongoose";

const { Schema, model, models } = mongoose;

const membershipSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    role: {
      type: String,
      enum: ["owner", "admin", "member"],
      required: true,
      default: "member",
    },
    joinedAt: { type: Date, required: true, default: Date.now },
  },
  { _id: false },
);

const inviteLinkSchema = new Schema(
  {
    token: { type: String, required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    createdAt: { type: Date, required: true, default: Date.now },
    expiresAt: { type: Date },
    revokedAt: { type: Date },
  },
  { _id: true },
);

const groupSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    description: { type: String, trim: true, maxlength: 200, default: "" },
    visibility: { type: String, enum: ["public", "private"], required: true, default: "private" },
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    memberships: { type: [membershipSchema], required: true, default: [] },
    inviteLinks: { type: [inviteLinkSchema], default: [] },
    // Set right after the group conversation is created.
    conversationId: { type: Schema.Types.ObjectId, ref: "Conversation" },
  },
  { timestamps: true },
);

groupSchema.index({ "memberships.userId": 1 }, { name: "group_member" });
groupSchema.index({ visibility: 1, updatedAt: -1 }, { name: "group_discover" });
groupSchema.index(
  { "inviteLinks.token": 1 },
  { unique: true, sparse: true, name: "invite_token_unique" },
);
groupSchema.index({ name: "text", description: "text" }, { name: "group_text_search" });

export type GroupRecord = InferSchemaType<typeof groupSchema>;
export type GroupDocument = HydratedDocument<GroupRecord>;

export const Group: Model<GroupRecord> =
  (models.Group as Model<GroupRecord> | undefined) ?? model<GroupRecord>("Group", groupSchema);
