import { getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { AuthShell } from "@/components/auth/auth-shell";
import { SignUpForm } from "@/components/auth/sign-up-form";
import { requireLocale } from "@/i18n/require-locale";

export const dynamic = "force-dynamic";

export default async function SignUpPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: rawLocale } = await params;
  const locale = requireLocale(rawLocale);
  setRequestLocale(locale);

  const session = await auth();
  if (session?.user) redirect(`/${locale}/chat`);

  const t = await getTranslations("auth");
  const googleEnabled = Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);

  return (
    <AuthShell title={t("signUpTitle")} description={t("signUpDescription")}>
      <SignUpForm googleEnabled={googleEnabled} />
    </AuthShell>
  );
}
