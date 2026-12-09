import { Conversation, Message } from "@khoshgolpo/shared/server";

import { connectDB } from "@/lib/db";
import { User } from "@/lib/models/user";

export async function cleanupExpiredGuests(now: Date = new Date()): Promise<number> {
  await connectDB();

  const expired = await User.find({ isGuest: true, guestExpiresAt: { $lte: now } })
    .select("_id")
    .lean();

  if (expired.length === 0) return 0;

  const ids = expired.map((user) => user._id);

  // A guest's direct conversations and messages are removed with the account.
  const conversations = await Conversation.find({ "members.userId": { $in: ids } })
    .select("_id")
    .lean();
  const conversationIds = conversations.map((conversation) => conversation._id);

  await Message.deleteMany({
    $or: [{ conversationId: { $in: conversationIds } }, { senderId: { $in: ids } }],
  });
  await Conversation.deleteMany({ _id: { $in: conversationIds } });

  const result = await User.deleteMany({ _id: { $in: ids } });

  return result.deletedCount ?? 0;
}
