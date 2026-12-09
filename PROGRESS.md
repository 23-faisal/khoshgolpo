# Khoshgolpo progress

Last updated: 2026-12-09

## Current phase

**Phase 2 — 1:1 chat: complete. Waiting for owner review before Phase 3.**

Phase 1 (foundation and auth) was reviewed and approved earlier.

## Done

### Phase 1 — foundation and auth

- pnpm-workspaces monorepo with `apps/web`, `apps/socket`, and `packages/shared`.
- TypeScript strict mode, ESLint (flat config), Prettier, Vitest, Playwright.
- Root scripts: `dev`, `build`, `lint`, `typecheck`, `test`, `test:e2e`, `format`.
- Tailwind CSS 4 + shadcn/ui-style components, dark mode with `next-themes`.
- `next-intl` with English (`en`) and Bangla (`bn`), locale prefix routing.
- Auth.js v5: email/password, conditional Google OAuth, and guest sign-in.
- Protected `/chat` route, guest expiry tracking, cleanup endpoint, rate limiting.

### Phase 2 — 1:1 chat

Shared package:

- `Conversation` and `Message` Mongoose models with the indexes listed in `README.md`.
- Shared chat schemas: direct conversation, send/edit/delete/read/react/typing, message and user search, cursor and upload schemas.
- Shared DTOs and typed Socket.io event maps (`ClientToServerEvents`, `ServerToClientEvents`, `SocketAck`).
- Sanitizers (control/bidi/zero-width removal, CRLF normalization, 4000-char cap), cursor encode/decode, single-emoji validation.
- Serializers and populate helpers shared by the web API and the socket server.
- Cloudinary media URL/MIME validation helpers.
- Short-lived HS256 socket token helpers (`jose`), built on a shared secret.

Web API:

- `GET /api/users/search` — excludes the current user.
- `GET/POST /api/conversations` — list with unread counts and last-message preview; idempotent direct-conversation creation via `directKey`.
- `GET /api/conversations/[id]/messages` — membership-checked, 30-message cursor pages.
- `GET /api/messages/search` — MongoDB text search scoped to the user's conversations.
- `GET /api/socket-token` — 5-minute token for the socket server.
- `POST /api/uploads/signature` — signed direct-to-Cloudinary upload with type, size, guest, and rate-limit checks. Avoids the serverless body-size limit for 5 MB images.

Socket server:

- Token authentication on connect, DB existence check, and per-user rooms (`user:<id>`).
- Presence tracking with multi-tab support, `presence:snapshot`, and `lastSeen` writes.
- Events: `message:send`, `message:edit`, `message:delete`, `message:react`, `message:read`, `typing:start`, `typing:stop`.
- Server-side membership, ownership, validation, media URL/MIME, and rate-limit checks on every event.
- Denormalized `lastMessage` updates on send, edit, and delete.

Web client:

- TanStack Query provider, typed API client, typed socket singleton with a fresh token on every reconnect.
- Zustand store for presence, typing, active conversation, and connection state.
- Cache updaters for new/edited/deleted messages, read receipts, unread counts, and list previews.
- `ChatShell`, `ConversationList` (people search, recent chats, unread badges, sign-out), `ChatWindow`, `MessageList` (cursor infinite scroll, scroll restoration, jump-to-latest, search jump), `MessageBubble` (reactions, replies, edit/delete, seen), `MessageComposer` (text, images, voice, emoji, typing).
- Voice recorder hook with MIME detection, 2 MB guard, and guest restriction.
- Responsive two-pane layout with a mobile back button.
- English and Bangla strings for all new UI.

Housekeeping:

- Guest cleanup now cascades conversations and messages.
- `apps/socket` runs on the same in-memory MongoDB during e2e.
- README, `PROGRESS.md`, and both `.env.example` files updated for Phase 2.

## Verification

All commands passed on 2026-12-09:

```text
pnpm lint       # pass
pnpm typecheck  # pass
pnpm test       # 68 tests passed (shared 20, web 39, socket 9)
pnpm test:e2e   # 7 Playwright tests passed
```

E2E covers landing/locale switch, protected redirect, register → sign out → sign in, guest sign-in, password mismatch, two-user realtime chat with typing, and the guest voice-note restriction.

## Next

Phase 3 — group chat:

- create group, owner/admin/member roles, ownership transfer,
- invite links (revocable, optional expiry), public/private visibility,
- member management and the 100-member server-side limit,
- group conversations with all Phase 2 chat features,
- role-based socket authorization and tests.

Do not start Phase 3 until the owner approves Phase 2.

## Known issues and notes

- Rate limits and presence are in-memory, so they are per socket instance. This is fine for one free-tier instance; a shared store would be needed to scale horizontally.
- Socket tokens live for 5 minutes and are only checked on connect/reconnect. An already-connected socket stays authenticated until it disconnects.
- Message search uses the MongoDB text index, which stems mainly English words. Bangla search works for exact-ish terms but is not stemmed.
- Search-result jump loads older pages (up to 15 extra pages) until the message is in view; very old results may not be reachable without more scrolling.
- Sends are optimistic. A failed send is removed and shows an error banner; there is no offline queue or automatic retry.
- Guests can chat and send images but cannot send voice notes (blocked in both the signature route and the socket handler).
- Guests and their data are removed only when `GET /api/internal/cleanup-guests` runs. Wire a daily Vercel cron (or similar) before deployment; a TTL index was removed because database TTL deletes would orphan conversations and messages.
- Deleted messages keep their sender and timestamp and render as “message deleted”.
- Read receipts are stored as `readBy` arrays. That is fine at this scale; group chat may need a different shape.
- Google sign-in, Cloudinary, and Atlas still need manual verification with real credentials.
- Screenshots are still to be added.

## Manual test checklist for Phase 2

1. Copy both `.env.example` files and fill in `MONGODB_URI`, `AUTH_SECRET`, `SOCKET_TOKEN_SECRET` (same value in both), and the three Cloudinary variables. Optionally add Google OAuth.
2. `pnpm dev`, then open <http://localhost:3000>.
3. Register two users in two browser profiles, then search for each other by name and by email.
4. Start a chat and verify: text send/receive in both windows, typing indicator, online presence, and unread badge on the inactive window.
5. Send an image (under 5 MB) and a voice note (under 2 MB, non-guest); verify upload, playback, and duration.
6. Add an emoji reaction, reply to a message, edit a text message, and delete a message. Confirm “message deleted” appears on both sides and the list preview updates.
7. Confirm read receipts appear on the sender's last message when the other user opens the chat.
8. Send more than 30 messages, scroll up, and confirm older pages load without jumping; use “jump to latest”.
9. Search inside the chat, click a result, and confirm the message is highlighted in view.
10. Sign in as a guest and confirm chat and image upload work while the voice button is disabled.
11. Repeat on a narrow mobile viewport, in dark mode, and in Bangla.
12. Optional: temporarily set `guestExpiresAt` in Atlas to the past and call `GET /api/internal/cleanup-guests`; confirm the guest's conversations and messages are removed.

## Commands

```bash
pnpm install
pnpm dev
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
```
