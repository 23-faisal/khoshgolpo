import { connectDB } from "@/lib/db";
import { User } from "@/lib/models/user";

export async function cleanupExpiredGuests(now: Date = new Date()): Promise<number> {
  await connectDB();

  const expired = await User.find({ isGuest: true, guestExpiresAt: { $lte: now } })
    .select("_id")
    .lean();

  if (expired.length === 0) return 0;

  const ids = expired.map((user) => user._id);

  // Phase 2+ will cascade-delete this guest's messages and conversations here.
  const result = await User.deleteMany({ _id: { $in: ids } });

  return result.deletedCount ?? 0;
}
