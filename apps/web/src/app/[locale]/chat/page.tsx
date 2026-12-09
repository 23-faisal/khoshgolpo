import { setRequestLocale } from "next-intl/server";

import { ChatShell } from "@/components/chat/chat-shell";
import { requireLocale } from "@/i18n/require-locale";
import { requireUser } from "@/lib/auth/require-user";

export const dynamic = "force-dynamic";

export default async function ChatPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: rawLocale } = await params;
  const locale = requireLocale(rawLocale);
  setRequestLocale(locale);

  const { user } = await requireUser(locale);

  return (
    <ChatShell
      currentUser={{
        id: user._id.toString(),
        displayName: user.displayName,
        image: user.image ?? undefined,
        isGuest: user.isGuest,
      }}
    />
  );
}
