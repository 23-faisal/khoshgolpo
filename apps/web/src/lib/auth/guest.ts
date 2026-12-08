import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

import { GUEST_TTL_MS } from "@khoshgolpo/shared";
import { isValidObjectId } from "mongoose";

import { connectDB } from "@/lib/db";
import { User } from "@/lib/models/user";

const GUEST_LOGIN_TOKEN_TTL_MS = 2 * 60 * 1000;

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: number }).code === 11000
  );
}

export function generateGuestName(
  random: (min: number, max: number) => number = (min, max) => randomInt(min, max),
): string {
  return `Guest-${random(1000, 10000)}`;
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export interface CreatedGuest {
  user: { id: string; displayName: string };
  token: string;
}

export async function createGuestUser(): Promise<CreatedGuest> {
  await connectDB();

  const token = randomBytes(32).toString("hex");
  const tokenHash = hashToken(token);
  const guestExpiresAt = new Date(Date.now() + GUEST_TTL_MS);
  const tokenExpiresAt = new Date(Date.now() + GUEST_LOGIN_TOKEN_TTL_MS);

  for (let attempt = 0; attempt < 10; attempt += 1) {
    try {
      const user = await User.create({
        displayName: generateGuestName(),
        isGuest: true,
        guestExpiresAt,
        guestLoginTokenHash: tokenHash,
        guestLoginTokenExpiresAt: tokenExpiresAt,
        lastSeen: new Date(),
      });

      return {
        user: { id: user._id.toString(), displayName: user.displayName },
        token,
      };
    } catch (error) {
      if (isDuplicateKeyError(error)) continue;
      throw error;
    }
  }

  throw new Error("Could not allocate a unique guest name.");
}

export interface VerifiedGuest {
  id: string;
  displayName: string;
}

export async function verifyGuestLogin(
  userId: string,
  token: string,
): Promise<VerifiedGuest | null> {
  if (!isValidObjectId(userId) || token.length === 0) return null;

  await connectDB();

  const user = await User.findById(userId).select("+guestLoginTokenHash +guestLoginTokenExpiresAt");

  if (!user || !user.isGuest) return null;
  if (!user.guestLoginTokenHash || !user.guestLoginTokenExpiresAt) return null;
  if (user.guestLoginTokenExpiresAt.getTime() < Date.now()) return null;

  const expected = Buffer.from(user.guestLoginTokenHash, "hex");
  const actual = Buffer.from(hashToken(token), "hex");

  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;

  // Guest login tokens are single use.
  await User.updateOne(
    { _id: user._id },
    {
      $unset: { guestLoginTokenHash: 1, guestLoginTokenExpiresAt: 1 },
      $set: { lastSeen: new Date() },
    },
  );

  return { id: user._id.toString(), displayName: user.displayName };
}
