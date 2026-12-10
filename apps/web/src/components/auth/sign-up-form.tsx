"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { registerAction } from "@/app/actions/auth";
import { AuthError } from "@/components/auth/auth-error";
import { GoogleButton } from "@/components/auth/google-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link } from "@/i18n/navigation";

export function SignUpForm({ googleEnabled, next }: { googleEnabled: boolean; next?: string }) {
  const t = useTranslations("auth");
  const [state, formAction, pending] = useActionState(registerAction, {});

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="space-y-5">
          <form action={formAction} className="space-y-4">
            {next ? <input type="hidden" name="next" value={next} /> : null}
            <div className="space-y-2">
              <Label htmlFor="name">{t("name")}</Label>
              <Input
                id="name"
                name="name"
                autoComplete="name"
                placeholder={t("namePlaceholder")}
                required
                minLength={2}
                maxLength={32}
              />
            </div>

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
                autoComplete="new-password"
                placeholder={t("passwordPlaceholder")}
                required
                minLength={8}
                maxLength={72}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirmPassword">{t("confirmPassword")}</Label>
              <Input
                id="confirmPassword"
                name="confirmPassword"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                maxLength={72}
              />
            </div>

            <AuthError code={state.error} />

            <Button type="submit" className="w-full" disabled={pending}>
              {pending ? t("signingUp") : t("signUp")}
            </Button>
          </form>

          {googleEnabled ? (
            <>
              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <span className="w-full border-t" />
                </div>
                <div className="relative flex justify-center text-xs uppercase">
                  <span className="bg-card text-muted-foreground px-2">{t("or")}</span>
                </div>
              </div>
              <GoogleButton next={next} />
            </>
          ) : null}
        </CardContent>
      </Card>

      <p className="text-muted-foreground text-center text-sm">
        {t("haveAccount")}{" "}
        <Link
          href={next ? `/sign-in?next=${encodeURIComponent(next)}` : "/sign-in"}
          className="text-primary font-medium underline-offset-4 hover:underline"
        >
          {t("signInInstead")}
        </Link>
      </p>
    </div>
  );
}
