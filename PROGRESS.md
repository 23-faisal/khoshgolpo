# Khoshgolpo progress

Last updated: 2026-12-11

## Current phase

**Phase 4 — 1:1 calls: complete. Waiting for owner review before Phase 5.**

Phase 1 (foundation and auth), Phase 2 (1:1 chat), and Phase 3 (group chat) were reviewed and
approved earlier. The Render deployment fix is also included in this phase.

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

### Phase 3 — group chat

Shared package:

- `Group` model with `name`, `description`, `visibility`, `ownerId`, canonical `memberships`, `inviteLinks`, and `conversationId`.
- Indexes for group membership lookup, public discovery, unique invite tokens, and group text search.
- Group constants (`MAX_GROUP_MEMBERS = 100`, name/description limits, discovery page size).
- Group Zod schemas: create/update, member add, role update, ownership transfer, invite creation, invite token, and discovery.
- Group DTOs and serializers for group details, summaries, members, invites, invite previews, and discoverable groups.
- Conversation DTOs now include a group summary and `lastMessage.senderName`.
- `conversationPopulateOptions()` populates the group with its memberships.

Web API:

- `GET/POST /api/groups` — list the current user's groups and create a group with its conversation.
- `GET /api/groups/discover` — public group search with membership flags.
- `GET/PATCH/DELETE /api/groups/[id]` — group details, owner settings, owner deletion.
- `POST /api/groups/[id]/join` — public join, including guests.
- `POST /api/groups/[id]/leave` — member leave; owners must transfer first, and a sole owner deletes the group and its data.
- `POST/DELETE/PATCH /api/groups/[id]/members/[userId]` — add, remove, and promote/demote members.
- `POST /api/groups/[id]/transfer` — ownership transfer; the previous owner becomes an admin.
- `GET/POST /api/groups/[id]/invites` and `DELETE /api/groups/[id]/invites/[inviteId]` — create and revoke expiring invite links.
- `GET/POST /api/invites/[token]` — invite preview and join.
- Server-enforced role hierarchy, guest rules, conversation mirroring, and the 100-member limit on every join path.
- Safe `next` redirect support through sign-in/sign-up/guest/Google so invite links survive authentication.

Socket server:

- Group messages deliver through the existing membership-based per-user fan-out.
- `lastMessage.senderName` is now stored for group conversation previews.
- Group delivery, non-member rejection, and group read receipts are covered by tests.

Web client:

- Group API client, TanStack Query hooks, and cache invalidation for group details, discovery, conversations, and invites.
- Create-group dialog with public/private visibility.
- Discover-public-groups dialog with search and join.
- Group info dialog with member list, add/remove, promote/demote, ownership transfer, leave/delete, group settings, invite creation/revocation/copy, and status labels.
- Group headers, group conversation previews with sender names, and “Read by N” receipts for own group messages.
- Invite landing page (`/[locale]/join/[token]`) with preview, status handling, guest rules, and join/open actions.
- Group creation is disabled for guests; public discovery remains available.
- English and Bangla strings for all new group UI.

Housekeeping:

- Guest cleanup cascades conversations and messages.
- `apps/socket` runs on the same in-memory MongoDB during e2e.
- README, `PROGRESS.md`, and both `.env.example` files are up to date for Phase 3.
- Deployment prep: root `Dockerfile` + `render.yaml` run Next.js and Socket.io in a single container for Render, with a self-ping to `/health` every 14 minutes so the free instance stays awake. A root `netlify.toml` and `apps/socket/Dockerfile` remain for the optional split deployment.

### Phase 4 — 1:1 audio and video calls

Shared package:

- `CallLog` model in the `callLogs` collection with conversation, random room name, starter,
  mode, status, participants, timestamps, and end reason. Indexes for recent calls per
  conversation and per participant.
- Call constants (`MAX_CALL_PARTICIPANTS`, `CALL_RING_TIMEOUT_MS`, `LIVEKIT_TOKEN_TTL_SECONDS`).
- Call DTOs (`CallSessionDTO`, `CallTokenDTO`, `CallHistoryEntry`, participants, end reasons).
- Zod schemas for starting a call, call actions, and call-history queries.
- `serializeCall()` and typed socket events (`call:incoming`, `call:accepted`, `call:updated`,
  `call:ended`, `call:start`, `call:answer`, `call:decline`, `call:end`, `call:join`,
  `call:leave`).

Web API:

- `POST /api/calls/[id]/token` — membership-checked and rate-limited LiveKit token with
  room-scoped publish/subscribe grants. Reads `LIVEKIT_URL` at request time so the single
  container works without rebuilding, and returns a clear `LIVEKIT_NOT_CONFIGURED` error when
  credentials are missing.
- `GET /api/calls?conversationId=` — membership-checked call history, newest first.
- `liveKitConfig()` helper with credential trimming and `ws`/`wss` validation.

Socket server:

- Call handlers for start, answer, decline, end, join, and leave with Zod validation,
  membership checks, and per-user rate limits.
- Ringing is 1:1 only (group calls stay in Phase 5), with one ringing/active call per
  conversation and a 45-second ring timeout that ends the call as “No answer”.
- Stale ringing calls left behind by a restart are recovered on the next start attempt.
- Active calls end when a participant disconnects; `call:*` events fan out only to conversation
  members.

Web client:

- Zustand call store plus a socket hook for incoming, accepted, updated, and ended events.
- `CallManager` with incoming and outgoing ringing dialogs, busy handling, and short status
  banners (declined, no answer, ended, failed).
- `CallView` built directly on `livekit-client`: microphone and camera toggles, screen sharing,
  participant tiles with speaking highlights, screen-share layout, call duration, participant
  count, and automatic teardown.
- In-call chat panel using the existing message socket and cache.
- Call history dialog with outgoing/incoming/missed labels, mode icons, dates, and durations.
- Audio/video/history buttons in direct-chat headers.
- English and Bangla strings for every call string.

Tests:

- Shared schema tests for call payloads.
- `liveKitConfig` tests for missing credentials, URL validation, and runtime URL precedence.
- API tests for authentication, membership, token grants, ended/unknown calls, missing LiveKit
  configuration, history ordering, and query validation.
- Socket tests for ringing, accepting, declining, hanging up, duplicate/forbidden/group calls,
  stale-ring recovery, and disconnect cleanup.
- Playwright tests for ringing → decline → call history and accept → call view → hang up, using
  Chromium fake-media flags. The e2e server runs without LiveKit credentials, so the call view
  reports the “not configured” state instead of joining a real room.

Housekeeping:

- `.env.example`, `render.env.example`, `render.yaml`, `next.config.ts`, `PROGRESS.md`, and
  `README.md` updated for LiveKit.
- `NEXT_PUBLIC_*` is no longer required for calls in the single-container deployment.

## Verification

All commands passed on 2026-12-11:

```text
pnpm lint        # pass
pnpm typecheck   # pass
pnpm test        # 110 tests passed (shared 29, web 66, socket 15)
pnpm test:e2e    # 12 Playwright tests passed
pnpm format:check # pass
pnpm build       # Next.js production build passed
```

E2E covers landing/locale switch, protected redirect, register → sign out → sign in, guest sign-in, password mismatch, two-user realtime chat with typing, the guest voice-note restriction, group creation with an invite link, joining and chatting as an invited member, public-group discovery and joining, the guest group-creation restriction, call ringing → decline → history, and call accept → hang up.

## Next

Phase 5 — group calls (do not start until the owner approves Phase 4):

- Allow calls on group conversations with up to 10 participants.
- Participant grid, join/leave, and screen sharing for groups.
- Role-based controls so admins can remove a participant.
- Group ring notifications and call-log entries.
- LiveKit media join/leave e2e coverage once LiveKit credentials are available.

## Known issues and notes

- Rate limits and presence are in-memory, so they are per socket instance. This is fine for one free-tier instance; a shared store would be needed to scale horizontally.
- Socket tokens live for 5 minutes and are only checked on connect/reconnect. An already-connected socket stays authenticated until it disconnects.
- Message search uses the MongoDB text index, which stems mainly English words. Bangla search works for exact-ish terms but is not stemmed.
- Search-result jump loads older pages (up to 15 extra pages) until the message is in view; very old results may not be reachable without more scrolling.
- Sends are optimistic. A failed send is removed and shows an error banner; there is no offline queue or automatic retry.
- Guests can chat in 1:1 and public groups and send images, but cannot create groups, join private groups, or send voice notes (blocked server-side).
- Guests and their data are removed only when `GET /api/internal/cleanup-guests` runs. Wire a daily Vercel cron (or similar) before deployment; a TTL index was removed because database TTL deletes would orphan conversations and messages.
- Deleted messages keep their sender and timestamp and render as “message deleted”.
- Group read receipts use the existing `readBy` arrays and render a “Read by N” count. This is fine at the 100-member limit but is not optimized for very large groups.
- Group membership changes update the mirrored conversation immediately. A removed user’s already-open client is not pushed a removal event; their next send is rejected and a reload removes the conversation.
- Invite links are stored per group with a unique token and optional expiry. Revoked and expired links remain visible to admins with a status label.
- Google sign-in, Cloudinary, LiveKit, and Atlas still need manual verification with real credentials.
- Calls are 1:1 only in this phase; the socket rejects group calls until Phase 5.
- Call signalling state and ring timers live in the socket process, so run one socket instance.
  A ringing call left behind by a restart is ended automatically on the next start attempt.
- The e2e suite does not join a real LiveKit room because it has no credentials. Chromium
  fake-media flags are configured, so a join/leave spec can be added once credentials exist.
- Call history shows the latest 20 calls per conversation and has no global “all calls” page.
- Guests can start and join calls, as required. Screen sharing is unavailable on most mobile
  browsers and shows the device-error notice.
- If both users try to start a call at the same time, the second one sees “already a call in
  this chat”.
- The single-container build uses a custom Next.js server (`apps/web/server.ts`) so Socket.io and Next share one port. The split deployment still uses `next start`.
- The custom server binds to `0.0.0.0` on `PORT` (Render uses `10000`) and logs each boot step, so a 502 can be traced from the Render logs.
- The Render keep-alive pings `/health` every 14 minutes to stay under the free tier's 15-minute idle limit. If the service is stopped manually, only an external cron can start it again.
- Screenshots are still to be added.

## Manual test checklist for Phase 4

1. Copy both `.env.example` files and fill in `MONGODB_URI`, `AUTH_SECRET`,
   `SOCKET_TOKEN_SECRET` (same value in both), the three Cloudinary variables, and
   `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `LIVEKIT_URL` from your LiveKit Cloud project.
2. `pnpm dev`, then open <http://localhost:3000> in two browser profiles (use headphones to
   avoid echo).
3. Register two accounts, open a direct chat, and click the audio-call button. Confirm the other
   profile shows an incoming audio call with the caller’s name.
4. Accept and confirm both sides connect, the timer runs, mute/unmute works, and the other side
   hears the change. End the call from one side and confirm it closes on both.
5. Start a video call, accept, and confirm both cameras show. Toggle the camera, share a screen,
   and confirm the shared screen replaces the grid layout.
6. Open the in-call chat, send a message, and confirm it appears both in the call and in the chat
   history afterwards.
7. Decline a call and confirm the caller sees “Call declined”. Let a call ring for 45 seconds and
   confirm both sides see “No answer”.
8. Disconnect one side (close the tab) during an active call and confirm the other side is told
   the call ended.
9. Open call history on both accounts and confirm outgoing/incoming/missed labels, mode icons,
   dates, and durations.
10. Try calling while the other user is already in a call and confirm the busy decline. Confirm a
    third user cannot get a token for the call.
11. Repeat on a narrow mobile viewport, in dark mode, and in Bangla.

## Commands

```bash
pnpm install
pnpm dev
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
```
