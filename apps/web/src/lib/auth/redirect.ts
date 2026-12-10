/**
 * Only allow local absolute paths so an invite link can survive sign-in
 * without becoming an open redirect.
 */
export function safeNextPath(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  if (!value.startsWith("/") || value.startsWith("//")) return fallback;
  if (value.includes("\\") || value.includes("\n") || value.includes("\r")) return fallback;
  return value;
}

export function signInPath(locale: string, nextPath?: string): string {
  if (!nextPath) return `/${locale}/sign-in`;
  return `/${locale}/sign-in?next=${encodeURIComponent(nextPath)}`;
}
