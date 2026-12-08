import { cleanupExpiredGuests } from "@/lib/auth/guest-cleanup";

export const runtime = "nodejs";

export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;

  if (secret) {
    if (request.headers.get("authorization") !== `Bearer ${secret}`) {
      return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
    }
  } else if (process.env.NODE_ENV === "production") {
    return Response.json({ error: "CRON_SECRET_NOT_CONFIGURED" }, { status: 503 });
  }

  const deleted = await cleanupExpiredGuests();
  return Response.json({ deleted });
}
