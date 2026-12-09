export function getSocketSecret(): string | null {
  return process.env.SOCKET_TOKEN_SECRET || process.env.AUTH_SECRET || null;
}
