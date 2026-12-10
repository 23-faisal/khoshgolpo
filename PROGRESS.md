# Khoshgolpo progress

Last updated: 2026-12-10

## Current phase

**Phase 3 — group chat: complete. Waiting for owner review before Phase 4.**

Phase 1 (foundation and auth) and Phase 2 (1:1 chat) were reviewed and approved earlier.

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

## Verification

All commands passed on 2026-12-10:

```text
pnpm lint        # pass
pnpm typecheck   # pass
pnpm test        # 92 tests passed (shared 26, web 56, socket 10)
pnpm test:e2e    # 10 Playwright tests passed
pnpm format:check # pass
pnpm build       # Next.js production build passed
```

E2E covers landing/locale switch, protected redirect, register → sign out → sign in, guest sign-in, password mismatch, two-user realtime chat with typing, the guest voice-note restriction, group creation with an invite link, joining and chatting as an invited member, public-group discovery and joining, and the guest group-creation restriction.

## Next

Phase 4 — 1:1 calls:

- LiveKit token API with conversation-scoped room permissions,
- ringing from direct chats and incoming-call UI,
- audio/video modes, mute/camera toggles, screen sharing, join/leave,
- in-call chat and call logs,
- fake-media Playwright coverage for join/leave only.

Do not start Phase 4 until the owner approves Phase 3.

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
- Google sign-in, Cloudinary, and Atlas still need manual verification with real credentials.
- The single-container build uses a custom Next.js server (`apps/web/server.ts`) so Socket.io and Next share one port. The split deployment still uses `next start`.
- The custom server binds to `0.0.0.0` on `PORT` (Render uses `10000`) and logs each boot step, so a 502 can be traced from the Render logs.
- The Render keep-alive pings `/health` every 14 minutes to stay under the free tier's 15-minute idle limit. If the service is stopped manually, only an external cron can start it again.
- Screenshots are still to be added.

## Manual test checklist for Phase 3

1. Copy both `.env.example` files and fill in `MONGODB_URI`, `AUTH_SECRET`, `SOCKET_TOKEN_SECRET` (same value in both), and the three Cloudinary variables. Optionally add Google OAuth.
2. `pnpm dev`, then open <http://localhost:3000>.
3. Register two full accounts and one guest in separate browser profiles.
4. As a full account, create a private group with a name and description. Confirm the group conversation opens and the header shows the member count.
5. Open group info, add the second full account by searching for them, promote them to admin, and confirm both members see the updated list.
6. Create an invite link with each expiry option, copy it, open it in the second account, preview the group, join, and send a group message. Confirm both windows see it and the sender name appears in the preview.
7. Sign in as the guest, open Discover groups, join a public group, and send a message. Confirm the guest cannot create a group and cannot join a private invite.
8. In group info, revoke an invite link and confirm the invite page reports it as revoked. Create a one-day invite and confirm its expiry label.
9. As the owner, transfer ownership; confirm the old owner becomes an admin and the new owner can change settings. Try leaving as the owner with other members and confirm the transfer warning.
10. As the last owner, leave the group and confirm the group and its messages are deleted. Confirm a full-account member can leave normally.
11. Verify reactions, replies, edit/delete, image/voice messages, typing, presence, search, read receipts, and infinite scroll inside the group.
12. Repeat on a narrow mobile viewport, in dark mode, and in Bangla.

## Commands

```bash
pnpm install
pnpm dev
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
```
