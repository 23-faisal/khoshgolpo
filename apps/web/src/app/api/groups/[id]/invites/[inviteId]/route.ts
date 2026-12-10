import { getApiUser, unauthorized } from "@/lib/chat/access";
import { groupRateLimit } from "@/lib/groups/http";
import { revokeInvite } from "@/lib/groups/invites";
import { groupResponse } from "@/lib/groups/shared";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string; inviteId: string }> };

export async function DELETE(_request: Request, { params }: Params): Promise<Response> {
  const user = await getApiUser();
  if (!user) return unauthorized();

  const limited = groupRateLimit(`group-invite-revoke:${user.id}`, 60, 60 * 60 * 1000);
  if (limited) return limited;

  const { id, inviteId } = await params;
  const result = await revokeInvite(id, user.id, inviteId);
  if (!result.ok) return groupResponse(result.error);

  return Response.json({ group: result.data });
}
