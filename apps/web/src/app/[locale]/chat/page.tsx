import { setRequestLocale } from "next-intl/server";

import { ChatShell } from "@/components/chat/chat-shell";
import { requireLocale } from "@/i18n/require-locale";
import { requireUser } from "@/lib/auth/require-user";

export const dynamic = "force-dynamic";

export default async function ChatPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale: rawLocale } = await params;
  const locale = requireLocale(rawLocale);
  setRequestLocale(locale);

  const { user } = await requireUser(locale);
  const query = await searchParams;
  const conversationId = typeof query.conversation === "string" ? query.conversation : undefined;

  return (
    <ChatShell
      currentUser={{
        id: user._id.toString(),
        displayName: user.displayName,
        image: user.image ?? undefined,
        isGuest: user.isGuest,
      }}
      initialConversationId={conversationId}
    />
  );
}
