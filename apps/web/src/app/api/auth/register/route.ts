import { registerSchema } from "@khoshgolpo/shared";

import { EmailTakenError } from "@/lib/auth/errors";
import { registerUser } from "@/lib/auth/register";
import { getClientIp } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(request: Request): Promise<Response> {
  const limit = rateLimit(`register:${getClientIp(request.headers)}`, 5, 15 * 60 * 1000);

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

  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      {
        error: "VALIDATION",
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      },
      { status: 400 },
    );
  }

  try {
    const user = await registerUser(parsed.data);
    return Response.json({ user }, { status: 201 });
  } catch (error) {
    if (error instanceof EmailTakenError) {
      return Response.json({ error: "EMAIL_TAKEN" }, { status: 409 });
    }

    console.error("[register] unexpected error", error);
    return Response.json({ error: "INTERNAL" }, { status: 500 });
  }
}
