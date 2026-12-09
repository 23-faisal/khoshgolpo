import { SignJWT, jwtVerify } from "jose";

import { SOCKET_TOKEN_TTL_SECONDS } from "../constants";
import type { SocketAuthTokenPayload } from "../types/chat";

const AUDIENCE = "khoshgolpo-socket";
const ISSUER = "khoshgolpo-web";

function secretKey(secret: string): Uint8Array {
  return new TextEncoder().encode(secret);
}

export async function createSocketToken(
  payload: SocketAuthTokenPayload,
  secret: string,
  ttlSeconds: number = SOCKET_TOKEN_TTL_SECONDS,
): Promise<string> {
  return new SignJWT({
    displayName: payload.displayName,
    isGuest: payload.isGuest,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${ttlSeconds}s`)
    .sign(secretKey(secret));
}

export async function verifySocketToken(
  token: string,
  secret: string,
): Promise<SocketAuthTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey(secret), {
      audience: AUDIENCE,
      issuer: ISSUER,
      algorithms: ["HS256"],
    });

    if (typeof payload.sub !== "string" || payload.sub.length === 0) return null;

    return {
      sub: payload.sub,
      displayName: typeof payload.displayName === "string" ? payload.displayName : "Unknown",
      isGuest: payload.isGuest === true,
    };
  } catch {
    return null;
  }
}
