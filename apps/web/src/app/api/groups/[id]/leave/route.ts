import { getApiUser, unauthorized } from "@/lib/chat/access";
import { leaveGroup } from "@/lib/groups/groups";
import { groupRateLimit } from "@/lib/groups/http";
import { groupResponse } from "@/lib/groups/shared";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

export async function POST(_request: Request, { params }: Params): Promise<Response> {
  const user = await getApiUser();
  if (!user) return unauthorized();

  const limited = groupRateLimit(`group-leave:${user.id}`, 30, 60 * 60 * 1000);
  if (limited) return limited;

  const { id } = await params;
  const result = await leaveGroup(id, user.id);
  if (!result.ok) return groupResponse(result.error);

  return Response.json(result.data);
}
