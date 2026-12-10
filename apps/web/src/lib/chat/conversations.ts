import { Conversation, Message, User } from "@khoshgolpo/shared/server";
import type { ConversationDTO } from "@khoshgolpo/shared";
import mongoose from "mongoose";
import type { Types as MongooseTypes } from "mongoose";
import {
  conversationPopulateOptions,
  directKeyFor,
  type LeanConversation,
} from "@khoshgolpo/shared/server";
import { serializeConversation } from "@khoshgolpo/shared/server";

import { connectDB } from "@/lib/db";

const { Types } = mongoose;

const MEMBER_FIELDS = "displayName image isGuest lastSeen";

export async function createDirectConversation(
  currentUserId: string,
  otherUserId: string,
): Promise<ConversationDTO | null> {
  await connectDB();

  if (currentUserId === otherUserId) return null;

  const otherUser = await User.findById(otherUserId).select(MEMBER_FIELDS).lean();
  if (!otherUser) return null;

  const directKey = directKeyFor(currentUserId, otherUserId);

  let conversation = await Conversation.findOne({ directKey });
  if (!conversation) {
    try {
      conversation = await Conversation.create({
        type: "direct",
        directKey,
        members: [
          { userId: currentUserId, role: "member" },
          { userId: otherUserId, role: "member" },
        ],
      });
    } catch (error) {
      const isDuplicate =
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        (error as { code?: number }).code === 11000;
      if (!isDuplicate) throw error;
      conversation = await Conversation.findOne({ directKey });
    }
  }

  if (!conversation) return null;

  const populated = await Conversation.findById(conversation._id)
    .populate(conversationPopulateOptions())
    .lean();

  if (!populated) return null;

  return serializeConversation(
    populated as unknown as LeanConversation,
    new Map(),
    0,
    currentUserId,
  );
}

export async function listConversations(userId: string): Promise<ConversationDTO[]> {
  await connectDB();

  const conversations = await Conversation.find({ "members.userId": userId })
    .sort({ updatedAt: -1 })
    .limit(50)
    .populate(conversationPopulateOptions())
    .lean();

  if (conversations.length === 0) return [];

  const unread = await Message.aggregate<{ _id: MongooseTypes.ObjectId; count: number }>([
    {
      $match: {
        conversationId: { $in: conversations.map((conversation) => conversation._id) },
        senderId: { $ne: new Types.ObjectId(userId) },
        readBy: { $ne: new Types.ObjectId(userId) },
        deletedAt: null,
      },
    },
    { $group: { _id: "$conversationId", count: { $sum: 1 } } },
  ]);

  const unreadByConversation = new Map(unread.map((entry) => [entry._id.toString(), entry.count]));

  return conversations.map((conversation) =>
    serializeConversation(
      conversation as unknown as LeanConversation,
      new Map(),
      unreadByConversation.get(conversation._id.toString()) ?? 0,
      userId,
    ),
  );
}

export async function getConversationForUser(
  conversationId: string,
  userId: string,
): Promise<ConversationDTO | null> {
  await connectDB();

  const conversation = await Conversation.findOne({
    _id: conversationId,
    "members.userId": userId,
  })
    .populate(conversationPopulateOptions())
    .lean();

  if (!conversation) return null;

  return serializeConversation(conversation as unknown as LeanConversation, new Map(), 0, userId);
}
