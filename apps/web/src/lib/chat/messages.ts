import { Conversation, Message } from "@khoshgolpo/shared/server";
import type { MessageDTO, MessagePage } from "@khoshgolpo/shared";
import { encodeMessageCursor, type MessageCursor } from "@khoshgolpo/shared";
import {
  messagePopulateOptions,
  serializeMessage,
  type LeanMessage,
} from "@khoshgolpo/shared/server";
import mongoose from "mongoose";
import type { Types as MongooseTypes } from "mongoose";

import { connectDB } from "@/lib/db";

const { Types } = mongoose;

interface MessageFilter {
  conversationId: MongooseTypes.ObjectId;
  $or?: (
    { createdAt: { $lt: Date } } | { createdAt: Date; _id: { $lt: MongooseTypes.ObjectId } }
  )[];
}

export async function listMessages(
  conversationId: string,
  cursor: MessageCursor | null,
  limit: number,
): Promise<MessagePage> {
  await connectDB();

  const filter: MessageFilter = {
    conversationId: new Types.ObjectId(conversationId),
  };

  if (cursor) {
    filter.$or = [
      { createdAt: { $lt: cursor.createdAt } },
      { createdAt: cursor.createdAt, _id: { $lt: new Types.ObjectId(cursor.id) } },
    ];
  }

  const documents = await Message.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .populate(messagePopulateOptions())
    .lean();

  const hasMore = documents.length > limit;
  const page = hasMore ? documents.slice(0, limit) : documents;
  page.reverse();

  const messages = page.map((document) => serializeMessage(document as unknown as LeanMessage));

  const oldest = messages[0];
  const nextCursor =
    hasMore && oldest ? encodeMessageCursor(new Date(oldest.createdAt), oldest.id) : null;

  return { messages, nextCursor, hasMore };
}

export async function searchMessages(
  userId: string,
  query: string,
  conversationId: string | undefined,
  limit: number,
): Promise<MessageDTO[]> {
  await connectDB();

  let conversationIds: MongooseTypes.ObjectId[];

  if (conversationId) {
    conversationIds = [new Types.ObjectId(conversationId)];
  } else {
    conversationIds = (await Conversation.distinct("_id", {
      "members.userId": userId,
    })) as MongooseTypes.ObjectId[];
  }

  if (conversationIds.length === 0) return [];

  const documents = await Message.find({
    $text: { $search: query },
    conversationId: { $in: conversationIds },
    deletedAt: null,
  })
    .sort({ createdAt: -1 })
    .limit(limit)
    .populate(messagePopulateOptions())
    .lean();

  return documents.map((document) => serializeMessage(document as unknown as LeanMessage));
}
