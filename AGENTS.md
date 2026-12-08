# Project: Realtime Chat and Call Web App (portfolio project)

## Goal
Build a full-stack chat app with 1:1 and group chat, and 1:1 and group audio/video calls.
Target scale: 1,000-2,000 users, mostly in Bangladesh. Web only. Free tiers only.

## Tech stack (do not change without asking me)
- Monorepo (npm workspaces): `apps/web` (Next.js App Router) and `apps/socket` (Express + Socket.io), plus `packages/shared` (shared types and Zod schemas)
- TypeScript everywhere, strict mode
- Next.js, Tailwind CSS, shadcn/ui
- MongoDB Atlas (free tier) with Mongoose
- Auth: Auth.js (email/password and Google) plus a "Continue as guest" flow
- Realtime chat: Socket.io (separate server, deployable to a free host)
- Calls: LiveKit Cloud (free plan). Next.js API route issues LiveKit tokens
- Uploads: Cloudinary (images and voice notes)
- Validation: Zod. Client data: TanStack Query. Client state: Zustand
- i18n: next-intl, English (en) and Bangla (bn). Dark mode: next-themes
- Tests: Vitest (unit and API), Playwright (e2e)
- No Redis for v1. No end-to-end encryption. No push notifications. No call recording.

## Features
### Auth
- Email/password and Google sign-in
- "Continue as guest" creates a temporary account with a random display name (e.g. "Guest-4821"). Guests can chat in public groups and 1:1 chats and join calls. Guests cannot create groups or send voice notes. Guest accounts and their data are deleted after 7 days (TTL index or cleanup job)

### Chat
- Text, images, voice notes (recorded in browser, uploaded), emoji, reactions, replies, edit and delete (delete shows "message deleted")
- Read receipts, typing indicators, online/last-seen status
- Message search (MongoDB text index, scoped to conversations the user belongs to)
- WhatsApp-style infinite scroll: load the latest 30 messages, load older ones when scrolling up using cursor-based loading (never page-number buttons), keep scroll position when older messages load, and show a "jump to latest" button

### Groups
- Roles: owner, admin, member. Owner can do everything and transfer ownership. Admins can add/remove members and manage invite links. Members can chat
- Invite links (revocable, optional expiry); public and private groups (public groups are discoverable and joinable, private ones are invite-only)
- Max 100 members per group, enforced on the server

### Calls
- Started from inside a chat (1:1 or group), ringing other members
- Audio-only and video modes, up to 10 participants
- Screen sharing, in-call chat, mute/camera toggles, join/leave
- Use LiveKit tokens with correct room permissions. Only members of the conversation can get a token

## Engineering rules
1. Authorization on the server for every action (membership, role, ownership). Never trust the client
2. Validate every API and socket payload with Zod from `packages/shared`
3. Rate-limit message sending, auth, and token endpoints
4. Sanitize message text. Validate upload type and size (images up to 5 MB, voice notes up to 2 MB)
5. All UI strings go through next-intl (no hard-coded text). Every component works in light and dark mode
6. Secrets only in `.env`. Provide `.env.example` for both apps. Never commit secrets
7. Keep files small and organized. Add short comments only where logic is not obvious
8. Mobile-friendly responsive layout even though it is web only

## Database collections (Mongoose)
users (including isGuest, guestExpiresAt, lastSeen), conversations (type: direct|group, members, lastMessage), groups (name, visibility, ownerId, memberships with roles, inviteLinks), messages (conversationId, senderId, type, text, mediaUrl, replyTo, reactions, editedAt, deletedAt, readBy), callLogs (conversationId, startedBy, mode, participants, startedAt, endedAt).
Add indexes for: messages by (conversationId, createdAt), message text search, conversation members, invite link tokens, guest TTL.

## Workflow rules (very important)
- Work only on the `dev` branch. Never push to `main`
- Work in phases. At the end of each phase, STOP and wait for me to review before starting the next one
- Make small, focused commits using Conventional Commits (feat:, fix:, test:, chore:)
- Before every push you MUST run, and all must pass: `npm run lint`, `npm run typecheck`, `npm run test`, and `npm run test:e2e` (when e2e tests exist for the finished phase)
- If anything fails: fix it, re-run, and repeat. Never push failing code and never skip or delete tests to make them pass. If you are stuck after 3 attempts, stop and explain the problem to me
- Only after everything passes, run `git push origin dev`
- Write tests together with each feature, not at the end
- Real camera/mic calls cannot be automated: for call tests, use Chromium fake-media flags (`--use-fake-device-for-media-stream`, `--use-fake-ui-for-media-stream`) and test join/leave only
- Keep a `PROGRESS.md` file updated: what is done, what is next, any known issues, and the exact commands to run the project
- Keep a `README.md` with setup steps, env variables, architecture diagram (Mermaid), and screenshots later

## Phases
1. Foundation and auth: monorepo setup, lint/test tooling, Tailwind, shadcn/ui, dark mode, next-intl (en/bn), MongoDB connection, Auth.js (email/password, Google, guest), protected routes, guest cleanup
2. 1:1 chat: user search/start chat, Socket.io server, send/receive, images, voice notes, emoji, reactions, replies, edit/delete, read receipts, typing, presence, search, infinite scroll
3. Group chat: create group, roles, invite links, public/private, member management, group messaging with all chat features, 100-member limit
4. 1:1 calls: LiveKit token API, ringing from chat, audio/video, mute/camera, screen share, in-call chat, call logs
5. Group calls: up to 10 participants, participant grid, join/leave, screen share, role-based controls (admins can remove a participant)
6. Polish and deploy: error handling, loading/empty states, accessibility pass, README, deploy (Vercel for web, Render or Railway for socket server, Atlas, LiveKit Cloud, Cloudinary)
