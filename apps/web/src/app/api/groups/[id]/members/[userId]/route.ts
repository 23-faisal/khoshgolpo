import { groupRoleUpdateSchema } from "@khoshgolpo/shared";

import { badRequest, getApiUser, unauthorized } from "@/lib/chat/access";
import { groupRateLimit, invalidJson, readJson } from "@/lib/groups/http";
import { removeGroupMember, updateGroupMemberRole } from "@/lib/groups/members";
import { groupResponse } from "@/lib/groups/shared";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string; userId: string }> };

export async function DELETE(_request: Request, { params }: Params): Promise<Response> {
  const user = await getApiUser();
  if (!user) return unauthorized();

  const limited = groupRateLimit(`group-member-remove:${user.id}`, 60, 60 * 60 * 1000);
  if (limited) return limited;

  const { id, userId } = await params;
  const result = await removeGroupMember(id, user.id, userId);
  if (!result.ok) return groupResponse(result.error);

  return Response.json({ group: result.data });
}

export async function PATCH(request: Request, { params }: Params): Promise<Response> {
  const user = await getApiUser();
  if (!user) return unauthorized();

  const limited = groupRateLimit(`group-member-role:${user.id}`, 60, 60 * 60 * 1000);
  if (limited) return limited;

  const { id, userId } = await params;
  const body = await readJson(request);
  if (body === null) return invalidJson();

  const parsed = groupRoleUpdateSchema.safeParse(body);
  if (!parsed.success) return badRequest();

  const result = await updateGroupMemberRole(id, user.id, userId, parsed.data.role);
  if (!result.ok) return groupResponse(result.error);

  return Response.json({ group: result.data });
}
