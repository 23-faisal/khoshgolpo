import { callHistoryQuerySchema } from "@khoshgolpo/shared";
import { CallLog, serializeCall, type LeanCall } from "@khoshgolpo/shared/server";

import { badRequest, getApiUser, unauthorized } from "@/lib/chat/access";
import { getMembership } from "@/lib/chat/access";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function GET(request: Request): Promise<Response> {
  const user = await getApiUser();
  if (!user) return unauthorized();

  const limit = rateLimit(`call-history:${user.id}`, 60, 60 * 1000);
  if (!limit.success) {
    return Response.json(
      { error: "RATE_LIMITED" },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const url = new URL(request.url);
  const parsed = callHistoryQuerySchema.safeParse({
    conversationId: url.searchParams.get("conversationId"),
    limit: url.searchParams.get("limit") ?? undefined,
  });
  if (!parsed.success) return badRequest();

  const membership = await getMembership(parsed.data.conversationId, user.id);
  if (!membership) return Response.json({ error: "FORBIDDEN" }, { status: 403 });

  const calls = await CallLog.find({ conversationId: parsed.data.conversationId })
    .sort({ startedAt: -1, _id: -1 })
    .limit(parsed.data.limit)
    .lean();

  return Response.json({
    calls: calls.map((call) => serializeCall(call as unknown as LeanCall)),
  });
}
