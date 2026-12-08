import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { connectDB } from "@/lib/db";
import { User } from "@/lib/models/user";

export async function requireUser(locale: string) {
  const session = await auth();

  if (!session?.user?.id) {
    redirect(`/${locale}/sign-in`);
  }

  await connectDB();
  const user = await User.findById(session.user.id).lean();

  if (!user) {
    // The account may have expired (guests) or been deleted.
    redirect(`/${locale}/sign-in`);
  }

  return { session, user };
}
