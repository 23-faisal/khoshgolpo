export const KEEP_ALIVE_INTERVAL_MS = 14 * 60 * 1000;

/**
 * Render stops free web services after 15 minutes without inbound traffic.
 * The container pings its own public /health endpoint every 14 minutes so the
 * service stays awake. Render provides RENDER_EXTERNAL_URL automatically;
 * SELF_PING_URL overrides it and KEEP_ALIVE=false disables the ping.
 */
export function keepAliveTarget(
  env: Record<string, string | undefined> = process.env,
): string | null {
  if (env.KEEP_ALIVE === "false" || env.KEEP_ALIVE === "0") return null;

  const base = env.SELF_PING_URL ?? env.RENDER_EXTERNAL_URL;
  if (!base) return null;

  return `${base.replace(/\/+$/, "")}/health`;
}
