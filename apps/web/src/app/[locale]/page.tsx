import { MessageCircle, Video, Globe } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { ReactNode } from "react";

import { auth } from "@/auth";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { requireLocale } from "@/i18n/require-locale";

export const dynamic = "force-dynamic";

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: rawLocale } = await params;
  const locale = requireLocale(rawLocale);
  setRequestLocale(locale);

  const t = await getTranslations("home");
  const tc = await getTranslations("common");
  const session = await auth();

  return (
    <section className="from-accent/50 via-background to-background flex flex-1 items-center bg-gradient-to-b">
      <div className="mx-auto grid w-full max-w-6xl gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:px-8">
        <div>
          <span className="bg-primary/10 text-primary inline-flex rounded-full px-3 py-1 text-xs font-medium">
            {tc("tagline")}
          </span>
          <h1 className="mt-5 text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
            {t("title")}
          </h1>
          <p className="text-muted-foreground mt-4 max-w-xl text-lg leading-relaxed">
            {t("description")}
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            {session?.user ? (
              <Button asChild size="lg">
                <Link href="/chat">{t("openChat")}</Link>
              </Button>
            ) : (
              <>
                <Button asChild size="lg">
                  <Link href="/sign-up">{tc("signUp")}</Link>
                </Button>
                <Button asChild size="lg" variant="outline">
                  <Link href="/sign-in">{tc("signIn")}</Link>
                </Button>
              </>
            )}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FeatureCard
            icon={<MessageCircle />}
            title={t("featureChatTitle")}
            description={t("featureChatDescription")}
          />
          <FeatureCard
            icon={<Video />}
            title={t("featureCallsTitle")}
            description={t("featureCallsDescription")}
          />
          <FeatureCard
            className="sm:col-span-2"
            icon={<Globe />}
            title={t("featureAccessTitle")}
            description={t("featureAccessDescription")}
          />
        </div>
      </div>
    </section>
  );
}

function FeatureCard({
  icon,
  title,
  description,
  className,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  className?: string;
}) {
  return (
    <Card className={className}>
      <CardHeader>
        <div className="bg-primary/10 text-primary mb-2 grid size-10 place-items-center rounded-lg">
          {icon}
        </div>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
    </Card>
  );
}
