"use client";

import { AlertCircle } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Shared retry state for failed React Query reads. */
export function QueryError({ onRetry, className }: { onRetry: () => void; className?: string }) {
  const t = useTranslations("errors");
  const tc = useTranslations("common");

  return (
    <div
      role="alert"
      className={cn(
        "text-muted-foreground flex flex-col items-center gap-3 px-4 py-10 text-center",
        className,
      )}
    >
      <AlertCircle className="size-6" aria-hidden />
      <p className="text-sm">{t("loadFailed")}</p>
      <Button type="button" variant="outline" size="sm" onClick={onRetry}>
        {tc("retry")}
      </Button>
    </div>
  );
}
