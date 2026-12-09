import { decodeMessageCursor, messagePageQuerySchema } from "@khoshgolpo/shared";

import { badRequest, forbidden, getApiUser, getMembership, unauthorized } from "@/lib/chat/access";
import { listMessages } from "@/lib/chat/messages";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const user = await getApiUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const limit = rateLimit(`message-list:${user.id}`, 120, 60 * 1000);
  if (!limit.success) {
    return Response.json(
      { error: "RATE_LIMITED" },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const membership = await getMembership(id, user.id);
  if (!membership) return forbidden();

  const url = new URL(request.url);
  const parsed = messagePageQuerySchema.safeParse({
    cursor: url.searchParams.get("cursor") ?? undefined,
    limit: url.searchParams.get("limit") ?? undefined,
  });

  if (!parsed.success) return badRequest();

  let cursor = null;
  if (parsed.data.cursor) {
    cursor = decodeMessageCursor(parsed.data.cursor);
    if (!cursor) return badRequest("INVALID_CURSOR");
  }

  const page = await listMessages(id, cursor, parsed.data.limit);
  return Response.json(page);
}
