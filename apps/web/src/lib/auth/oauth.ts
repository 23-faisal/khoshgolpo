import { connectDB } from "@/lib/db";
import { User } from "@/lib/models/user";

export interface GoogleProfile {
  email?: string | null;
  name?: string | null;
  image?: string | null;
}

export interface OAuthUser {
  id: string;
  displayName: string;
  image?: string;
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: number }).code === 11000
  );
}

export async function upsertGoogleUser(profile: GoogleProfile): Promise<OAuthUser> {
  if (!profile.email) {
    throw new Error("Google account did not return an email address.");
  }

  await connectDB();

  const email = profile.email.trim().toLowerCase();
  const fallbackName = email.split("@")[0] ?? "Khoshgolpo user";
  const displayName = (profile.name?.trim() || fallbackName).slice(0, 32);
  const image = profile.image ?? undefined;

  try {
    const user = await User.findOneAndUpdate(
      { email },
      {
        $set: { lastSeen: new Date(), ...(image ? { image } : {}) },
        $setOnInsert: { email, displayName, isGuest: false },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );

    return {
      id: user._id.toString(),
      displayName: user.displayName,
      image: user.image ?? undefined,
    };
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;

    const user = await User.findOne({ email });
    if (!user) throw error;

    return {
      id: user._id.toString(),
      displayName: user.displayName,
      image: user.image ?? undefined,
    };
  }
}
