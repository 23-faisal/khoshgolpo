export type BrowserLocation = { origin: string; hostname: string };

/**
 * In the single-container deployment Socket.io shares the Next.js origin.
 * Local development keeps the dedicated socket server on port 4000.
 */
export function resolveSocketUrl(
  configured: string | undefined,
  location?: BrowserLocation,
): string {
  if (configured) return configured;

  if (location && location.hostname !== "localhost" && location.hostname !== "127.0.0.1") {
    return location.origin;
  }

  return "http://localhost:4000";
}
