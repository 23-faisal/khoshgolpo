import { LIVEKIT_TOKEN_TTL_SECONDS, objectIdSchema } from "@khoshgolpo/shared";
import { CallLog } from "@khoshgolpo/shared/server";
import { AccessToken } from "livekit-server-sdk";

import { forbidden, getApiUser, notFound, unauthorized } from "@/lib/chat/access";
import { getMembership } from "@/lib/chat/access";
import { liveKitConfig } from "@/lib/calls/livekit";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

export async function POST(_request: Request, { params }: Params): Promise<Response> {
  const user = await getApiUser();
  if (!user) return unauthorized();

  const { id } = await params;
  if (!objectIdSchema.safeParse(id).success) return notFound();

  const limit = rateLimit(`call-token:${user.id}`, 60, 60 * 1000);
  if (!limit.success) {
    return Response.json(
      { error: "RATE_LIMITED" },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  const call = await CallLog.findById(id).lean();
  if (!call) return notFound();
  if (call.status === "ended") {
    return Response.json({ error: "CALL_ENDED" }, { status: 409 });
  }

  const membership = await getMembership(call.conversationId.toString(), user.id);
  if (!membership) return forbidden();

  const config = liveKitConfig();
  if (!config) {
    return Response.json({ error: "LIVEKIT_NOT_CONFIGURED" }, { status: 503 });
  }

  const accessToken = new AccessToken(config.apiKey, config.apiSecret, {
    identity: user.id,
    name: user.displayName,
    ttl: LIVEKIT_TOKEN_TTL_SECONDS,
    metadata: JSON.stringify({ callId: call._id.toString() }),
  });

  accessToken.addGrant({
    roomJoin: true,
    room: call.roomName,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
  });

  const token = await accessToken.toJwt();

  return Response.json({
    token,
    url: config.url,
    roomName: call.roomName,
  });
}
