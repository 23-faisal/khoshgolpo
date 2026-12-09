import { createDirectConversationSchema } from "@khoshgolpo/shared";

import { badRequest, getApiUser, unauthorized } from "@/lib/chat/access";
import { createDirectConversation, listConversations } from "@/lib/chat/conversations";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function GET(): Promise<Response> {
  const user = await getApiUser();
  if (!user) return unauthorized();

  const conversations = await listConversations(user.id);
  return Response.json({ conversations });
}

export async function POST(request: Request): Promise<Response> {
  const user = await getApiUser();
  if (!user) return unauthorized();

  const limit = rateLimit(`conversation-create:${user.id}`, 30, 60 * 1000);
  if (!limit.success) {
    return Response.json(
      { error: "RATE_LIMITED" },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return badRequest("INVALID_JSON");
  }

  const parsed = createDirectConversationSchema.safeParse(body);
  if (!parsed.success) return badRequest();

  if (parsed.data.userId === user.id) return badRequest("INVALID_RECIPIENT");

  const conversation = await createDirectConversation(user.id, parsed.data.userId);
  if (!conversation) return Response.json({ error: "USER_NOT_FOUND" }, { status: 404 });

  return Response.json({ conversation }, { status: 201 });
}
