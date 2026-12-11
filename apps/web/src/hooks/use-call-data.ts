"use client";

import { useQuery } from "@tanstack/react-query";

import { fetchCallHistory } from "@/lib/calls/api";

export const callKeys = {
  history: (conversationId: string) => ["call-history", conversationId] as const,
};

export function useCallHistoryQuery(conversationId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: callKeys.history(conversationId ?? "none"),
    queryFn: () => fetchCallHistory(conversationId as string),
    enabled: Boolean(conversationId) && enabled,
    staleTime: 0,
  });
}
