import { createSocketToken } from "@khoshgolpo/shared/server";

import { getApiUser, unauthorized } from "@/lib/chat/access";
import { rateLimit } from "@/lib/rate-limit";
import { getSocketSecret } from "@/lib/socket-token";

export const runtime = "nodejs";

export async function GET(): Promise<Response> {
  const user = await getApiUser();
  if (!user) return unauthorized();

  const limit = rateLimit(`socket-token:${user.id}`, 30, 60 * 1000);
  if (!limit.success) {
    return Response.json(
      { error: "RATE_LIMITED" },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const secret = getSocketSecret();
  if (!secret) {
    return Response.json({ error: "SOCKET_NOT_CONFIGURED" }, { status: 503 });
  }

  const token = await createSocketToken(
    {
      sub: user.id,
      displayName: user.displayName,
      isGuest: user.isGuest,
    },
    secret,
  );

  return Response.json({ token });
}
