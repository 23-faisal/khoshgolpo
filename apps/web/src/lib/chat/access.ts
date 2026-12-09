import { auth } from "@/auth";
import { connectDB } from "@/lib/db";
import { Conversation, User } from "@khoshgolpo/shared/server";

export interface ApiUser {
  id: string;
  displayName: string;
  isGuest: boolean;
}

export async function getApiUser(): Promise<ApiUser | null> {
  const session = await auth();
  if (!session?.user?.id) return null;

  await connectDB();
  const exists = await User.exists({ _id: session.user.id });
  if (!exists) return null;

  return {
    id: session.user.id,
    displayName: session.user.displayName || session.user.name || "Unknown",
    isGuest: session.user.isGuest === true,
  };
}

export interface Membership {
  conversationId: string;
  memberIds: string[];
}

export async function getMembership(
  conversationId: string,
  userId: string,
): Promise<Membership | null> {
  await connectDB();
  const conversation = await Conversation.findById(conversationId).lean();
  if (!conversation) return null;

  const memberIds = conversation.members.map((member) => member.userId.toString());
  if (!memberIds.includes(userId)) return null;

  return { conversationId: conversation._id.toString(), memberIds };
}

export function unauthorized(): Response {
  return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
}

export function forbidden(): Response {
  return Response.json({ error: "FORBIDDEN" }, { status: 403 });
}

export function notFound(): Response {
  return Response.json({ error: "NOT_FOUND" }, { status: 404 });
}

export function badRequest(error = "VALIDATION", issues?: unknown): Response {
  return Response.json({ error, issues }, { status: 400 });
}
