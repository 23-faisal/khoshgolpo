import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { connectDB } from "@/lib/db";
import { signInPath } from "@/lib/auth/redirect";
import { User } from "@/lib/models/user";

export async function requireUser(locale: string, nextPath?: string) {
  const session = await auth();

  if (!session?.user?.id) {
    redirect(signInPath(locale, nextPath));
  }

  await connectDB();
  const user = await User.findById(session.user.id).lean();

  if (!user) {
    // The account may have expired (guests) or been deleted.
    redirect(signInPath(locale, nextPath));
  }

  return { session, user };
}
