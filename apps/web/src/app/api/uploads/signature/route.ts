import { uploadRequestSchema } from "@khoshgolpo/shared";

import { forbidden, getApiUser, unauthorized } from "@/lib/chat/access";
import { rateLimit } from "@/lib/rate-limit";
import {
  allowedMimeTypes,
  createUploadSignature,
  getCloudinaryConfig,
  maxBytesFor,
} from "@/lib/uploads";

export const runtime = "nodejs";

export async function POST(request: Request): Promise<Response> {
  const user = await getApiUser();
  if (!user) return unauthorized();

  const limit = rateLimit(`upload-signature:${user.id}`, 20, 10 * 60 * 1000);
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
    return Response.json({ error: "INVALID_JSON" }, { status: 400 });
  }

  const parsed = uploadRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "VALIDATION" }, { status: 400 });
  }

  const { kind, mimeType, bytes } = parsed.data;

  if (kind === "voice" && user.isGuest) return forbidden();

  if (!allowedMimeTypes(kind).includes(mimeType)) {
    return Response.json({ error: "UNSUPPORTED_TYPE" }, { status: 400 });
  }

  if (bytes > maxBytesFor(kind)) {
    return Response.json({ error: "FILE_TOO_LARGE" }, { status: 413 });
  }

  const config = getCloudinaryConfig();
  if (!config) {
    return Response.json({ error: "UPLOADS_NOT_CONFIGURED" }, { status: 503 });
  }

  return Response.json({ signature: createUploadSignature(kind, user.id, config) });
}
