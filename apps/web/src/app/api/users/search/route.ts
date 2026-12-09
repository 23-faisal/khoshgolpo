import { escapeRegex, userSearchSchema } from "@khoshgolpo/shared";
import { User } from "@khoshgolpo/shared/server";

import { getApiUser, unauthorized } from "@/lib/chat/access";
import { connectDB } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function GET(request: Request): Promise<Response> {
  const user = await getApiUser();
  if (!user) return unauthorized();

  const limit = rateLimit(`user-search:${user.id}`, 60, 60 * 1000);
  if (!limit.success) {
    return Response.json(
      { error: "RATE_LIMITED" },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const url = new URL(request.url);
  const parsed = userSearchSchema.safeParse({
    q: url.searchParams.get("q") ?? "",
    limit: url.searchParams.get("limit") ?? undefined,
  });

  if (!parsed.success) {
    return Response.json({ error: "VALIDATION" }, { status: 400 });
  }

  await connectDB();
  const pattern = new RegExp(escapeRegex(parsed.data.q), "i");

  const users = await User.find({
    _id: { $ne: user.id },
    $or: [{ displayName: pattern }, { email: pattern }],
  })
    .select("displayName image isGuest lastSeen")
    .sort({ displayName: 1 })
    .limit(parsed.data.limit)
    .lean();

  return Response.json({
    users: users.map((entry) => ({
      id: entry._id.toString(),
      displayName: entry.displayName,
      image: entry.image ?? undefined,
      isGuest: entry.isGuest,
      lastSeen: entry.lastSeen?.toISOString(),
    })),
  });
}
