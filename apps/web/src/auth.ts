import NextAuth, { type NextAuthConfig } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { loginSchema } from "@khoshgolpo/shared";

import { authConfig } from "@/auth.config";
import { verifyGuestLogin } from "@/lib/auth/guest";
import { upsertGoogleUser } from "@/lib/auth/oauth";
import { verifyPassword } from "@/lib/auth/password";
import { connectDB } from "@/lib/db";
import { User } from "@/lib/models/user";
import { clearRateLimit, rateLimit } from "@/lib/rate-limit";

const providers: NextAuthConfig["providers"] = [
  Credentials({
    id: "credentials",
    name: "Email and password",
    credentials: {
      email: { label: "Email", type: "email" },
      password: { label: "Password", type: "password" },
    },
    async authorize(raw) {
      const parsed = loginSchema.safeParse(raw);
      if (!parsed.success) return null;

      const { email, password } = parsed.data;
      const attemptKey = `login:${email}`;

      if (!rateLimit(attemptKey, 10, 15 * 60 * 1000).success) return null;

      await connectDB();
      const user = await User.findOne({ email, isGuest: false }).select("+passwordHash");

      if (!user?.passwordHash) return null;

      const valid = await verifyPassword(password, user.passwordHash);
      if (!valid) return null;

      clearRateLimit(attemptKey);
      await User.updateOne({ _id: user._id }, { $set: { lastSeen: new Date() } });

      return {
        id: user._id.toString(),
        name: user.displayName,
        email: user.email ?? null,
        image: user.image ?? null,
        isGuest: false,
        displayName: user.displayName,
      };
    },
  }),
  Credentials({
    id: "guest",
    name: "Guest",
    credentials: {
      userId: { label: "User ID", type: "text" },
      token: { label: "Token", type: "text" },
    },
    async authorize(raw) {
      if (typeof raw?.userId !== "string" || typeof raw.token !== "string") return null;

      const guest = await verifyGuestLogin(raw.userId, raw.token);
      if (!guest) return null;

      return {
        id: guest.id,
        name: guest.displayName,
        email: null,
        image: null,
        isGuest: true,
        displayName: guest.displayName,
      };
    },
  }),
];

if (process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET) {
  providers.push(Google({}));
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers,
  callbacks: {
    async jwt({ token, user, account }) {
      if (user) {
        if (account?.provider === "google") {
          const dbUser = await upsertGoogleUser({
            email: user.email,
            name: user.name,
            image: user.image,
          });

          token.id = dbUser.id;
          token.isGuest = false;
          token.displayName = dbUser.displayName;
          token.picture = dbUser.image ?? null;
        } else {
          token.id = user.id;
          token.isGuest = user.isGuest ?? false;
          token.displayName = user.displayName ?? user.name ?? "";
        }
      }

      return token;
    },
    session({ session, token }) {
      const tokenId = typeof token.id === "string" ? token.id : (token.sub ?? "");
      const tokenIsGuest = typeof token.isGuest === "boolean" ? token.isGuest : false;
      const tokenDisplayName =
        typeof token.displayName === "string" ? token.displayName : (session.user.name ?? "");

      session.user.id = tokenId;
      session.user.isGuest = tokenIsGuest;
      session.user.displayName = tokenDisplayName;
      return session;
    },
  },
});
