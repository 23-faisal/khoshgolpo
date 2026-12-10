import { badRequest } from "@/lib/chat/access";
import { rateLimit } from "@/lib/rate-limit";

export function groupRateLimit(key: string, limit: number, windowMs: number): Response | null {
  const result = rateLimit(key, limit, windowMs);
  if (result.success) return null;

  return Response.json(
    { error: "RATE_LIMITED" },
    { status: 429, headers: { "Retry-After": String(result.retryAfterSeconds) } },
  );
}

export async function readJson(request: Request): Promise<unknown | null> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export function invalidJson(): Response {
  return badRequest("INVALID_JSON");
}
