import { groupDiscoverySchema } from "@khoshgolpo/shared";

import { badRequest, getApiUser, unauthorized } from "@/lib/chat/access";
import { discoverGroups } from "@/lib/groups/groups";
import { groupRateLimit } from "@/lib/groups/http";

export const runtime = "nodejs";

export async function GET(request: Request): Promise<Response> {
  const user = await getApiUser();
  if (!user) return unauthorized();

  const limited = groupRateLimit(`group-discover:${user.id}`, 60, 60 * 1000);
  if (limited) return limited;

  const url = new URL(request.url);
  const parsed = groupDiscoverySchema.safeParse({
    q: url.searchParams.get("q") ?? undefined,
    limit: url.searchParams.get("limit") ?? undefined,
  });
  if (!parsed.success) return badRequest();

  const groups = await discoverGroups(user.id, parsed.data);
  return Response.json({ groups });
}
