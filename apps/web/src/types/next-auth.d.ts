import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      isGuest: boolean;
      displayName: string;
    } & DefaultSession["user"];
  }

  interface User {
    isGuest?: boolean;
    displayName?: string;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
    isGuest?: boolean;
    displayName?: string;
  }
}
