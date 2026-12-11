import type { CallSessionDTO, CallTokenDTO } from "@khoshgolpo/shared";

import { ChatApiError } from "@/lib/chat/api";

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: "include",
    ...init,
    headers: {
      ...(init?.body ? { "content-type": "application/json" } : {}),
      ...init?.headers,
    },
  });

  if (!response.ok) {
    let code = "INTERNAL";
    try {
      const body = (await response.json()) as { error?: string };
      if (body.error) code = body.error;
    } catch {
      // Keep the generic code when the response is not JSON.
    }
    throw new ChatApiError(code, response.status);
  }

  return (await response.json()) as T;
}

export function fetchCallToken(callId: string): Promise<CallTokenDTO> {
  return request<CallTokenDTO>(`/api/calls/${callId}/token`, { method: "POST" });
}

export function fetchCallHistory(conversationId: string): Promise<{ calls: CallSessionDTO[] }> {
  const params = new URLSearchParams({ conversationId, limit: "20" });
  return request(`/api/calls?${params.toString()}`);
}
