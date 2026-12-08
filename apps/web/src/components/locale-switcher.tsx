"use client";

import { Languages } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { usePathname, useRouter } from "@/i18n/navigation";

export function LocaleSwitcher() {
  const locale = useLocale();
  const t = useTranslations("common");
  const pathname = usePathname();
  const router = useRouter();

  const nextLocale = locale === "en" ? "bn" : "en";

  return (
    <Button
      variant="ghost"
      size="sm"
      className="gap-2"
      aria-label={t("switchLanguage")}
      onClick={() => router.replace(pathname, { locale: nextLocale })}
    >
      <Languages />
      <span>{nextLocale === "en" ? t("english") : t("bangla")}</span>
    </Button>
  );
}
