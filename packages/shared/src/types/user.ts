export interface PublicUser {
  id: string;
  email?: string;
  displayName: string;
  image?: string;
  isGuest: boolean;
  createdAt?: string;
}

export type ConversationType = "direct" | "group";
export type GroupRole = "owner" | "admin" | "member";
export type MessageType = "text" | "image" | "voice";
export type CallMode = "audio" | "video";
