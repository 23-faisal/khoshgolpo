import mongoose from "mongoose";
import type { HydratedDocument, InferSchemaType, Model } from "mongoose";

const { Schema, model, models } = mongoose;

const memberSchema = new Schema(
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

const lastMessageSchema = new Schema(
  {
    messageId: { type: Schema.Types.ObjectId, ref: "Message" },
    senderId: { type: Schema.Types.ObjectId, ref: "User" },
    senderName: { type: String, default: "" },
    type: { type: String, enum: ["text", "image", "voice"] },
    text: { type: String, default: "" },
    createdAt: { type: Date },
  },
  { _id: false },
);

const conversationSchema = new Schema(
  {
    type: { type: String, enum: ["direct", "group"], required: true },
    members: { type: [memberSchema], required: true },
    // Sorted pair of user ids for direct conversations, so a pair can only exist once.
    directKey: { type: String },
    lastMessage: { type: lastMessageSchema },
    groupId: { type: Schema.Types.ObjectId, ref: "Group" },
  },
  { timestamps: true },
);

conversationSchema.index(
  { directKey: 1 },
  { unique: true, sparse: true, name: "direct_key_unique" },
);
conversationSchema.index({ "members.userId": 1, updatedAt: -1 }, { name: "member_recent" });

export type ConversationRecord = InferSchemaType<typeof conversationSchema>;
export type ConversationDocument = HydratedDocument<ConversationRecord>;

export const Conversation: Model<ConversationRecord> =
  (models.Conversation as Model<ConversationRecord> | undefined) ??
  model<ConversationRecord>("Conversation", conversationSchema);

export function directKeyFor(userIdA: string, userIdB: string): string {
  return [userIdA, userIdB].sort().join(":");
}
