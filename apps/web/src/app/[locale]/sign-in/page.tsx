import { getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { AuthShell } from "@/components/auth/auth-shell";
import { SignInForm } from "@/components/auth/sign-in-form";
import { requireLocale } from "@/i18n/require-locale";
import { safeNextPath } from "@/lib/auth/redirect";

export const dynamic = "force-dynamic";

export default async function SignInPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale: rawLocale } = await params;
  const locale = requireLocale(rawLocale);
  setRequestLocale(locale);

  const query = await searchParams;
  const next = safeNextPath(query.next, "");

  const session = await auth();
  if (session?.user) redirect(next || `/${locale}/chat`);

  const t = await getTranslations("auth");
  const googleEnabled = Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);

  return (
    <AuthShell title={t("signInTitle")} description={t("signInDescription")}>
      <SignInForm
        registered={query.registered === "1"}
        googleEnabled={googleEnabled}
        oauthError={query.error === "oauth"}
        next={next || undefined}
      />
    </AuthShell>
  );
}
