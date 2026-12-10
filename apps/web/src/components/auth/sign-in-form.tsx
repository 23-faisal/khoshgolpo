"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { Link } from "@/i18n/navigation";

import { guestAction, loginAction } from "@/app/actions/auth";
import { AuthError } from "@/components/auth/auth-error";
import { GoogleButton } from "@/components/auth/google-button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function SignInForm({
  registered,
  googleEnabled,
  oauthError,
  next,
}: {
  registered: boolean;
  googleEnabled: boolean;
  oauthError: boolean;
  next?: string;
}) {
  const t = useTranslations("auth");
  const [state, formAction, pending] = useActionState(loginAction, {});
  const [guestState, guestFormAction, guestPending] = useActionState(guestAction, {});

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="space-y-5">
          {registered ? (
            <Alert>
              <AlertDescription>{t("registered")}</AlertDescription>
            </Alert>
          ) : null}

          {oauthError ? (
            <Alert variant="destructive">
              <AlertDescription>{t("oauthError")}</AlertDescription>
            </Alert>
          ) : null}

          <form action={formAction} className="space-y-4">
            {next ? <input type="hidden" name="next" value={next} /> : null}
            <div className="space-y-2">
              <Label htmlFor="email">{t("email")}</Label>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder={t("emailPlaceholder")}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">{t("password")}</Label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                placeholder={t("passwordPlaceholder")}
                required
                minLength={8}
              />
            </div>

            <AuthError code={state.error} />

            <Button type="submit" className="w-full" disabled={pending}>
              {pending ? t("signingIn") : t("signIn")}
            </Button>
          </form>

          {googleEnabled ? (
            <>
              <Divider label={t("or")} />
              <GoogleButton next={next} />
            </>
          ) : null}

          <Divider label={t("or")} />

          <form action={guestFormAction} className="space-y-2">
            {next ? <input type="hidden" name="next" value={next} /> : null}
            <Button type="submit" variant="secondary" className="w-full" disabled={guestPending}>
              {guestPending ? t("creatingGuest") : t("continueAsGuest")}
            </Button>
            <p className="text-muted-foreground text-xs leading-relaxed">{t("guestHint")}</p>
            <AuthError code={guestState.error} />
          </form>
        </CardContent>
      </Card>

      <p className="text-muted-foreground text-center text-sm">
        {t("noAccount")}{" "}
        <Link
          href={next ? `/sign-up?next=${encodeURIComponent(next)}` : "/sign-up"}
          className="text-primary font-medium underline-offset-4 hover:underline"
        >
          {t("createOne")}
        </Link>
      </p>
    </div>
  );
}

function Divider({ label }: { label: string }) {
  return (
    <div className="relative">
      <div className="absolute inset-0 flex items-center">
        <span className="w-full border-t" />
      </div>
      <div className="relative flex justify-center text-xs uppercase">
        <span className="bg-card text-muted-foreground px-2">{label}</span>
      </div>
    </div>
  );
}
