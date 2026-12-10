"use server";

import { loginSchema, registerFormSchema } from "@khoshgolpo/shared";
import { AuthError } from "next-auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";

import { signIn, signOut } from "@/auth";
import { EmailTakenError } from "@/lib/auth/errors";
import { createGuestUser } from "@/lib/auth/guest";
import { registerUser } from "@/lib/auth/register";
import { safeNextPath } from "@/lib/auth/redirect";
import { getClientIp } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import type { AuthActionState } from "@/types/auth-actions";

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

async function requestIp(): Promise<string> {
  const headerList = await headers();
  return getClientIp(headerList);
}

export async function loginAction(
  _state: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const locale = await getLocale();
  const limit = rateLimit(`action:login:${await requestIp()}`, 10, 5 * 60 * 1000);
  if (!limit.success) return { error: "rateLimited" };

  const parsed = loginSchema.safeParse({
    email: formString(formData, "email"),
    password: formString(formData, "password"),
  });

  if (!parsed.success) return { error: "validation" };

  try {
    await signIn("credentials", {
      email: parsed.data.email,
      password: parsed.data.password,
      redirectTo: safeNextPath(formString(formData, "next"), `/${locale}/chat`),
    });

    return {};
  } catch (error) {
    if (error instanceof AuthError) {
      return { error: error.type === "CredentialsSignin" ? "invalid" : "generic" };
    }
    throw error;
  }
}

export async function registerAction(
  _state: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const locale = await getLocale();
  const limit = rateLimit(`action:register:${await requestIp()}`, 5, 15 * 60 * 1000);
  if (!limit.success) return { error: "rateLimited" };

  const parsed = registerFormSchema.safeParse({
    name: formString(formData, "name"),
    email: formString(formData, "email"),
    password: formString(formData, "password"),
    confirmPassword: formString(formData, "confirmPassword"),
  });

  if (!parsed.success) {
    const passwordsDoNotMatch = parsed.error.issues.some(
      (issue) => issue.message === "passwords_do_not_match",
    );
    return { error: passwordsDoNotMatch ? "passwordsDoNotMatch" : "validation" };
  }

  try {
    await registerUser({
      name: parsed.data.name,
      email: parsed.data.email,
      password: parsed.data.password,
    });
  } catch (error) {
    if (error instanceof EmailTakenError) return { error: "emailTaken" };
    console.error("[registerAction] unexpected error", error);
    return { error: "generic" };
  }

  try {
    await signIn("credentials", {
      email: parsed.data.email,
      password: parsed.data.password,
      redirectTo: safeNextPath(formString(formData, "next"), `/${locale}/chat`),
    });

    return {};
  } catch (error) {
    if (error instanceof AuthError) return { error: "generic" };
    throw error;
  }
}

export async function guestAction(
  _state: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const locale = await getLocale();
  const limit = rateLimit(`action:guest:${await requestIp()}`, 10, 10 * 60 * 1000);
  if (!limit.success) return { error: "rateLimited" };

  try {
    const guest = await createGuestUser();

    await signIn("guest", {
      userId: guest.user.id,
      token: guest.token,
      redirectTo: safeNextPath(formString(formData, "next"), `/${locale}/chat`),
    });

    return {};
  } catch (error) {
    if (error instanceof AuthError) return { error: "generic" };
    throw error;
  }
}

export async function googleAction(formData: FormData): Promise<void> {
  const locale = await getLocale();
  const redirectTo = safeNextPath(formString(formData, "next"), `/${locale}/chat`);

  try {
    await signIn("google", { redirectTo });
  } catch (error) {
    if (error instanceof AuthError) {
      redirect(`/${locale}/sign-in?error=oauth`);
    }
    throw error;
  }
}

export async function logoutAction(): Promise<void> {
  const locale = await getLocale();
  await signOut({ redirectTo: `/${locale}` });
}
