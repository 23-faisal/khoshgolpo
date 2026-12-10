import { updateGroupSchema } from "@khoshgolpo/shared";

import { badRequest, getApiUser, unauthorized } from "@/lib/chat/access";
import { deleteGroup, getGroup, updateGroup } from "@/lib/groups/groups";
import { groupRateLimit, invalidJson, readJson } from "@/lib/groups/http";
import { groupResponse } from "@/lib/groups/shared";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params): Promise<Response> {
  const user = await getApiUser();
  if (!user) return unauthorized();

  const { id } = await params;
  const result = await getGroup(id, user.id);
  if (!result.ok) return groupResponse(result.error);

  return Response.json({ group: result.data });
}

export async function PATCH(request: Request, { params }: Params): Promise<Response> {
  const user = await getApiUser();
  if (!user) return unauthorized();

  const limited = groupRateLimit(`group-update:${user.id}`, 30, 60 * 60 * 1000);
  if (limited) return limited;

  const { id } = await params;
  const body = await readJson(request);
  if (body === null) return invalidJson();

  const parsed = updateGroupSchema.safeParse(body);
  if (!parsed.success) return badRequest();

  const result = await updateGroup(id, user.id, parsed.data);
  if (!result.ok) return groupResponse(result.error);

  return Response.json({ group: result.data });
}

export async function DELETE(_request: Request, { params }: Params): Promise<Response> {
  const user = await getApiUser();
  if (!user) return unauthorized();

  const limited = groupRateLimit(`group-delete:${user.id}`, 10, 60 * 60 * 1000);
  if (limited) return limited;

  const { id } = await params;
  const result = await deleteGroup(id, user.id);
  if (!result.ok) return groupResponse(result.error);

  return Response.json({ deleted: true });
}
