import { registerSchema, type RegisterInput } from "@khoshgolpo/shared";

import { connectDB } from "@/lib/db";
import { User } from "@/lib/models/user";

import { EmailTakenError } from "./errors";
import { hashPassword } from "./password";

export interface RegisteredUser {
  id: string;
  displayName: string;
  email: string;
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: number }).code === 11000
  );
}

export async function registerUser(input: RegisterInput): Promise<RegisteredUser> {
  const parsed = registerSchema.parse(input);

  await connectDB();

  const existing = await User.exists({ email: parsed.email });
  if (existing) throw new EmailTakenError();

  const passwordHash = await hashPassword(parsed.password);

  try {
    const user = await User.create({
      email: parsed.email,
      displayName: parsed.name,
      passwordHash,
      isGuest: false,
      lastSeen: new Date(),
    });

    return {
      id: user._id.toString(),
      displayName: user.displayName,
      email: user.email ?? parsed.email,
    };
  } catch (error) {
    if (isDuplicateKeyError(error)) throw new EmailTakenError();
    throw error;
  }
}
