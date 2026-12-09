"use client";

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { InfiniteData, QueryKey } from "@tanstack/react-query";
import type { MessagePage } from "@khoshgolpo/shared";

import {
  fetchConversations,
  fetchMessages,
  searchMessages,
  searchUsers,
  startConversation,
} from "@/lib/chat/api";
import { chatKeys, type ConversationsData } from "@/lib/chat/cache";

export function useConversationsQuery() {
  return useQuery({
    queryKey: chatKeys.conversations,
    queryFn: fetchConversations,
  });
}

export function useMessagesQuery(conversationId: string | null) {
  return useInfiniteQuery<
    MessagePage,
    Error,
    InfiniteData<MessagePage, string | null>,
    QueryKey,
    string | null
  >({
    queryKey: chatKeys.messages(conversationId ?? "none"),
    queryFn: ({ pageParam }) => fetchMessages(conversationId as string, pageParam),
    initialPageParam: null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    enabled: Boolean(conversationId),
  });
}

export function useStartConversationMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: startConversation,
    onSuccess: ({ conversation }) => {
      queryClient.setQueryData<ConversationsData>(chatKeys.conversations, (data) => {
        if (!data) return data;
        const exists = data.conversations.some((item) => item.id === conversation.id);
        return {
          conversations: exists ? data.conversations : [conversation, ...data.conversations],
        };
      });
      void queryClient.invalidateQueries({ queryKey: chatKeys.conversations });
    },
  });
}

export function useUserSearchQuery(query: string) {
  return useQuery({
    queryKey: chatKeys.userSearch(query),
    queryFn: () => searchUsers(query),
    enabled: query.trim().length >= 1,
    staleTime: 10_000,
  });
}

export function useMessageSearchQuery(conversationId: string | null, query: string) {
  return useQuery({
    queryKey: chatKeys.messageSearch(conversationId ?? "none", query),
    queryFn: () => searchMessages(query, conversationId ?? undefined),
    enabled: query.trim().length >= 2,
    staleTime: 10_000,
  });
}
