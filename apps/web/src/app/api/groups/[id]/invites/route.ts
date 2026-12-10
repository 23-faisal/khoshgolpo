import { createInviteSchema } from "@khoshgolpo/shared";

import { badRequest, getApiUser, unauthorized } from "@/lib/chat/access";
import { groupRateLimit, invalidJson, readJson } from "@/lib/groups/http";
import { createInvite } from "@/lib/groups/invites";
import { groupResponse } from "@/lib/groups/shared";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params): Promise<Response> {
  const user = await getApiUser();
  if (!user) return unauthorized();

  const limited = groupRateLimit(`group-invite-create:${user.id}`, 30, 60 * 60 * 1000);
  if (limited) return limited;

  const { id } = await params;
  const body = await readJson(request);
  if (body === null) return invalidJson();

  const parsed = createInviteSchema.safeParse(body);
  if (!parsed.success) return badRequest();

  const result = await createInvite(id, user.id, parsed.data);
  if (!result.ok) return groupResponse(result.error);

  return Response.json({ invite: result.data }, { status: 201 });
}
