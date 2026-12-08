import type { NextAuthConfig } from "next-auth";

import { routing } from "@/i18n/routing";

const PROTECTED_PREFIXES = ["/chat"];

function stripLocale(pathname: string): string {
  const locale = routing.locales.find(
    (value) => pathname === `/${value}` || pathname.startsWith(`/${value}/`),
  );

  if (!locale) return pathname;
  return pathname.slice(locale.length + 1) || "/";
}

export const authConfig = {
  trustHost: true,
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 7 },
  pages: { signIn: "/sign-in" },
  providers: [],
  callbacks: {
    authorized({ auth, request }) {
      const pathname = stripLocale(request.nextUrl.pathname);
      const isProtected = PROTECTED_PREFIXES.some(
        (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
      );

      if (!isProtected) return true;
      return Boolean(auth?.user);
    },
  },
} satisfies NextAuthConfig;
