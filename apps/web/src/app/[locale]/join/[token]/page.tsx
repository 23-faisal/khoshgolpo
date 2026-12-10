import { inviteTokenSchema } from "@khoshgolpo/shared";
import type { InvitePreviewDTO } from "@khoshgolpo/shared";
import { setRequestLocale } from "next-intl/server";

import { InviteJoinCard } from "@/components/chat/invite-join-card";
import { requireLocale } from "@/i18n/require-locale";
import { requireUser } from "@/lib/auth/require-user";
import { previewInvite } from "@/lib/groups/invites";

export const dynamic = "force-dynamic";

const NOT_FOUND_PREVIEW: InvitePreviewDTO = {
  group: null,
  status: "not_found",
  isMember: false,
  guestAllowed: false,
};

export default async function JoinGroupPage({
  params,
}: {
  params: Promise<{ locale: string; token: string }>;
}) {
  const { locale: rawLocale, token } = await params;
  const locale = requireLocale(rawLocale);
  setRequestLocale(locale);

  const { user } = await requireUser(locale, `/${locale}/join/${token}`);

  const parsed = inviteTokenSchema.safeParse(token);
  const preview = parsed.success
    ? await previewInvite(parsed.data, user._id.toString())
    : NOT_FOUND_PREVIEW;

  return (
    <InviteJoinCard
      token={parsed.success ? parsed.data : token}
      preview={preview}
      isGuest={user.isGuest}
    />
  );
}
