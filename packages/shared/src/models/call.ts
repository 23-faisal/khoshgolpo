import mongoose from "mongoose";
import type { HydratedDocument, InferSchemaType, Model } from "mongoose";

const { Schema, model, models } = mongoose;

const callParticipantSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    displayName: { type: String, required: true, maxlength: 64 },
    joinedAt: { type: Date },
    leftAt: { type: Date },
  },
  { _id: false },
);

const callLogSchema = new Schema(
  {
    conversationId: {
      type: Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
    },
    conversationType: {
      type: String,
      enum: ["direct", "group"],
      required: true,
      default: "direct",
    },
    // Group name for group calls, so incoming dialogs work before lists load.
    conversationName: { type: String, default: "", maxlength: 100 },
    // Unguessable LiveKit room name. Never reuse a room between calls.
    roomName: { type: String, required: true, unique: true },
    startedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    startedByName: { type: String, required: true, maxlength: 64 },
    mode: { type: String, enum: ["audio", "video"], required: true },
    status: {
      type: String,
      enum: ["ringing", "active", "ended"],
      required: true,
      default: "ringing",
    },
    participants: { type: [callParticipantSchema], default: [] },
    // Members removed by an owner/admin cannot request a new room token.
    removedUserIds: { type: [Schema.Types.ObjectId], ref: "User", default: [] },
    startedAt: { type: Date, required: true, default: Date.now },
    answeredAt: { type: Date },
    endedAt: { type: Date },
    endedBy: { type: Schema.Types.ObjectId, ref: "User" },
    endReason: {
      type: String,
      enum: ["ended", "declined", "timeout", "missed", "failed"],
    },
  },
  { timestamps: true },
);

callLogSchema.index({ conversationId: 1, startedAt: -1 }, { name: "call_conversation_recent" });
callLogSchema.index(
  { "participants.userId": 1, startedAt: -1 },
  { name: "call_participant_recent" },
);

export type CallLogRecord = InferSchemaType<typeof callLogSchema>;
export type CallLogDocument = HydratedDocument<CallLogRecord>;

export const CallLog: Model<CallLogRecord> =
  (models.CallLog as Model<CallLogRecord> | undefined) ??
  model<CallLogRecord>("CallLog", callLogSchema, "callLogs");
