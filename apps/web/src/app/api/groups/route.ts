import { createGroupSchema } from "@khoshgolpo/shared";

import { badRequest, getApiUser, unauthorized } from "@/lib/chat/access";
import { createGroup, listUserGroups } from "@/lib/groups/groups";
import { groupRateLimit, invalidJson, readJson } from "@/lib/groups/http";
import { groupResponse } from "@/lib/groups/shared";

export const runtime = "nodejs";

export async function GET(): Promise<Response> {
  const user = await getApiUser();
  if (!user) return unauthorized();

  const groups = await listUserGroups(user.id);
  return Response.json({ groups });
}

export async function POST(request: Request): Promise<Response> {
  const user = await getApiUser();
  if (!user) return unauthorized();

  const limited = groupRateLimit(`group-create:${user.id}`, 10, 60 * 60 * 1000);
  if (limited) return limited;

  const body = await readJson(request);
  if (body === null) return invalidJson();

  const parsed = createGroupSchema.safeParse(body);
  if (!parsed.success) return badRequest();

  const result = await createGroup(user, parsed.data);
  if (!result.ok) return groupResponse(result.error);

  return Response.json({ group: result.data }, { status: 201 });
}
