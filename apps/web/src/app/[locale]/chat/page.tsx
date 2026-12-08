import { getTranslations, setRequestLocale } from "next-intl/server";

import { logoutAction } from "@/app/actions/auth";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireLocale } from "@/i18n/require-locale";
import { requireUser } from "@/lib/auth/require-user";

export const dynamic = "force-dynamic";

export default async function ChatPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: rawLocale } = await params;
  const locale = requireLocale(rawLocale);
  setRequestLocale(locale);

  const t = await getTranslations("chat");
  const tc = await getTranslations("common");
  const { user } = await requireUser(locale);

  return (
    <div className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
            {user.isGuest ? (
              <span className="bg-secondary text-secondary-foreground rounded-full px-2.5 py-1 text-xs font-medium">
                {t("guestBadge")}
              </span>
            ) : null}
          </div>
          <p className="text-muted-foreground mt-1 text-sm">
            {t("signedInAs", { name: user.displayName })}
          </p>
        </div>

        <form action={logoutAction}>
          <Button type="submit" variant="outline">
            {tc("signOut")}
          </Button>
        </form>
      </div>

      {user.isGuest ? (
        <Alert className="mb-6">
          <AlertDescription>{t("guestNotice")}</AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>{t("comingSoonTitle")}</CardTitle>
          <CardDescription>{t("comingSoonDescription")}</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground text-sm">
            {t("welcome", { name: user.displayName })}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
