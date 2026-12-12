import type {
  ChatUserSummary,
  ConversationDTO,
  MediaAttachment,
  MessageDTO,
  MessagePage,
} from "@khoshgolpo/shared";

export class ChatApiError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
  ) {
    super(code);
    this.name = "ChatApiError";
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: "include",
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { "content-type": "application/json" }),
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

export function fetchConversations(): Promise<{ conversations: ConversationDTO[] }> {
  return request("/api/conversations");
}

export function startConversation(userId: string): Promise<{ conversation: ConversationDTO }> {
  return request("/api/conversations", {
    method: "POST",
    body: JSON.stringify({ userId }),
  });
}

export function fetchMessages(conversationId: string, cursor: string | null): Promise<MessagePage> {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);
  return request(`/api/conversations/${conversationId}/messages?${params.toString()}`);
}

export function searchMessages(
  query: string,
  conversationId?: string,
): Promise<{ messages: MessageDTO[] }> {
  const params = new URLSearchParams({ q: query, limit: "20" });
  if (conversationId) params.set("conversationId", conversationId);
  return request(`/api/messages/search?${params.toString()}`);
}

export function searchUsers(query: string): Promise<{ users: ChatUserSummary[] }> {
  const params = new URLSearchParams({ q: query, limit: "10" });
  return request(`/api/users/search?${params.toString()}`);
}

interface CloudinaryUpload {
  secure_url?: string;
  public_id?: string;
  bytes?: number;
  width?: number;
  height?: number;
  duration?: number;
}

function positiveDimension(value: number | undefined): number | undefined {
  // Audio uploads report width/height as 0; the message schema only accepts
  // positive dimensions, so zeroes must be dropped instead of sent.
  return typeof value === "number" && value > 0 ? value : undefined;
}

export function mediaFromUpload(
  mimeType: string,
  uploaded: CloudinaryUpload,
): MediaAttachment | null {
  if (!uploaded.secure_url || !uploaded.public_id) return null;

  return {
    url: uploaded.secure_url,
    publicId: uploaded.public_id,
    mimeType,
    bytes: uploaded.bytes,
    width: positiveDimension(uploaded.width),
    height: positiveDimension(uploaded.height),
    durationMs: uploaded.duration ? Math.round(uploaded.duration * 1000) : undefined,
  };
}

export function uploadMedia(
  kind: "image" | "voice",
  file: File,
): Promise<{ media: MediaAttachment }> {
  return request<{ signature: UploadSignatureResponse }>("/api/uploads/signature", {
    method: "POST",
    body: JSON.stringify({ kind, mimeType: file.type, bytes: file.size }),
  }).then(async ({ signature }) => {
    if (file.size > signature.maxFileSize) {
      throw new ChatApiError("FILE_TOO_LARGE", 413);
    }

    const formData = new FormData();
    formData.set("file", file);
    formData.set("api_key", signature.apiKey);
    formData.set("timestamp", String(signature.timestamp));
    formData.set("signature", signature.signature);
    formData.set("folder", signature.folder);
    formData.set("allowed_formats", signature.allowedFormats);

    const response = await fetch(signature.uploadUrl, { method: "POST", body: formData });
    if (!response.ok) throw new ChatApiError("UPLOAD_FAILED", response.status);

    const uploaded = (await response.json()) as CloudinaryUpload;
    const media = mediaFromUpload(file.type, uploaded);
    if (!media) throw new ChatApiError("UPLOAD_FAILED", 502);

    // Cloudinary does not enforce a signed size limit, so check the real size.
    if (uploaded.bytes && uploaded.bytes > signature.maxFileSize) {
      throw new ChatApiError("FILE_TOO_LARGE", 413);
    }

    return { media };
  });
}

interface UploadSignatureResponse {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  folder: string;
  signature: string;
  maxFileSize: number;
  allowedFormats: string;
  uploadUrl: string;
}
