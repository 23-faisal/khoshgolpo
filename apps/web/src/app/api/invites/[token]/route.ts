import { inviteTokenSchema } from "@khoshgolpo/shared";

import { getApiUser, unauthorized } from "@/lib/chat/access";
import { groupRateLimit } from "@/lib/groups/http";
import { joinViaInvite, previewInvite } from "@/lib/groups/invites";
import { groupResponse } from "@/lib/groups/shared";

export const runtime = "nodejs";

type Params = { params: Promise<{ token: string }> };

async function readToken(params: Params["params"]): Promise<string | null> {
  const { token } = await params;
  const parsed = inviteTokenSchema.safeParse(token);
  return parsed.success ? parsed.data : null;
}

export async function GET(_request: Request, { params }: Params): Promise<Response> {
  const user = await getApiUser();
  if (!user) return unauthorized();

  const token = await readToken(params);
  if (!token) return Response.json({ error: "INVITE_INVALID" }, { status: 404 });

  const preview = await previewInvite(token, user.id);
  return Response.json({ preview });
}

export async function POST(_request: Request, { params }: Params): Promise<Response> {
  const user = await getApiUser();
  if (!user) return unauthorized();

  const limited = groupRateLimit(`invite-join:${user.id}`, 30, 60 * 60 * 1000);
  if (limited) return limited;

  const token = await readToken(params);
  if (!token) return Response.json({ error: "INVITE_INVALID" }, { status: 404 });

  const result = await joinViaInvite(token, user);
  if (!result.ok) return groupResponse(result.error);

  return Response.json({ group: result.data });
}
