"use client";

import { useTranslations } from "next-intl";

import { Alert, AlertDescription } from "@/components/ui/alert";
import type { AuthActionState } from "@/types/auth-actions";

export function AuthError({ code }: { code?: AuthActionState["error"] }) {
  const t = useTranslations("auth");

  if (!code) return null;

  let message = t("genericError");

  switch (code) {
    case "invalid":
      message = t("invalidCredentials");
      break;
    case "validation":
      message = t("invalidInput");
      break;
    case "rateLimited":
      message = t("rateLimited");
      break;
    case "emailTaken":
      message = t("emailTaken");
      break;
    case "passwordsDoNotMatch":
      message = t("passwordsDoNotMatch");
      break;
    default:
      message = t("genericError");
  }

  return (
    <Alert variant="destructive">
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}
