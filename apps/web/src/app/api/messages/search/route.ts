import { messageSearchSchema } from "@khoshgolpo/shared";

import { badRequest, forbidden, getApiUser, getMembership, unauthorized } from "@/lib/chat/access";
import { searchMessages } from "@/lib/chat/messages";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function GET(request: Request): Promise<Response> {
  const user = await getApiUser();
  if (!user) return unauthorized();

  const limit = rateLimit(`message-search:${user.id}`, 30, 60 * 1000);
  if (!limit.success) {
    return Response.json(
      { error: "RATE_LIMITED" },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const url = new URL(request.url);
  const parsed = messageSearchSchema.safeParse({
    q: url.searchParams.get("q") ?? "",
    conversationId: url.searchParams.get("conversationId") ?? undefined,
    limit: url.searchParams.get("limit") ?? undefined,
  });

  if (!parsed.success) return badRequest();

  if (parsed.data.conversationId) {
    const membership = await getMembership(parsed.data.conversationId, user.id);
    if (!membership) return forbidden();
  }

  const messages = await searchMessages(
    user.id,
    parsed.data.q,
    parsed.data.conversationId,
    parsed.data.limit,
  );

  return Response.json({ messages });
}
