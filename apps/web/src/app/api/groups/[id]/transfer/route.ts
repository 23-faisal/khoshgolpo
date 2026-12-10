import { transferOwnershipSchema } from "@khoshgolpo/shared";

import { badRequest, getApiUser, unauthorized } from "@/lib/chat/access";
import { groupRateLimit, invalidJson, readJson } from "@/lib/groups/http";
import { transferGroupOwnership } from "@/lib/groups/members";
import { groupResponse } from "@/lib/groups/shared";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params): Promise<Response> {
  const user = await getApiUser();
  if (!user) return unauthorized();

  const limited = groupRateLimit(`group-transfer:${user.id}`, 20, 60 * 60 * 1000);
  if (limited) return limited;

  const { id } = await params;
  const body = await readJson(request);
  if (body === null) return invalidJson();

  const parsed = transferOwnershipSchema.safeParse(body);
  if (!parsed.success) return badRequest();

  const result = await transferGroupOwnership(id, user.id, parsed.data.userId);
  if (!result.ok) return groupResponse(result.error);

  return Response.json({ group: result.data });
}
