import mongoose from "mongoose";
import type { HydratedDocument, InferSchemaType, Model } from "mongoose";

const { Schema, model, models } = mongoose;

const reactionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    emoji: { type: String, required: true },
  },
  { _id: false },
);

const messageSchema = new Schema(
  {
    conversationId: {
      type: Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
      index: true,
    },
    senderId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    type: { type: String, enum: ["text", "image", "voice"], required: true },
    text: { type: String, default: "", maxlength: 4000 },
    mediaUrl: { type: String },
    mediaPublicId: { type: String },
    mediaMimeType: { type: String },
    mediaBytes: { type: Number },
    mediaWidth: { type: Number },
    mediaHeight: { type: Number },
    mediaDurationMs: { type: Number },
    replyTo: { type: Schema.Types.ObjectId, ref: "Message" },
    reactions: { type: [reactionSchema], default: [] },
    readBy: { type: [Schema.Types.ObjectId], ref: "User", default: [] },
    clientId: { type: String },
    editedAt: { type: Date },
    deletedAt: { type: Date },
  },
  { timestamps: true },
);

messageSchema.index({ conversationId: 1, createdAt: -1, _id: -1 }, { name: "conversation_recent" });
messageSchema.index({ conversationId: 1, senderId: 1, createdAt: -1 }, { name: "sender_recent" });
messageSchema.index({ text: "text" }, { name: "message_text_search" });

export type MessageRecord = InferSchemaType<typeof messageSchema>;
export type MessageDocument = HydratedDocument<MessageRecord>;

export const Message: Model<MessageRecord> =
  (models.Message as Model<MessageRecord> | undefined) ??
  model<MessageRecord>("Message", messageSchema);
