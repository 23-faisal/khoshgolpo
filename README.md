# Khoshgolpo

A realtime chat and audio/video calling web app for 1:1 and group conversations, built with a free-tier-friendly stack. Khoshgolpo is a portfolio project targeting 1,000–2,000 users, primarily in Bangladesh.

> **Status:** Phase 3 (group chat) is complete. Calls are coming in Phase 4.

## Tech stack

| Layer    | Choice                                                    |
| -------- | --------------------------------------------------------- |
| Monorepo | pnpm workspaces                                           |
| Web      | Next.js 16 (App Router), React 19, TypeScript (strict)    |
| Styling  | Tailwind CSS 4, shadcn/ui-style components, `next-themes` |
| i18n     | `next-intl` — English (`en`) and Bangla (`bn`)            |
| Auth     | Auth.js v5 (email/password, Google, guest)                |
| Database | MongoDB Atlas + Mongoose                                  |
| Realtime | Express + Socket.io (`apps/socket`)                       |
| Calls    | LiveKit Cloud (later phase)                               |
| Uploads  | Cloudinary (signed direct uploads)                        |
| Tests    | Vitest (unit/API), Playwright (e2e)                       |

## Repository layout

```text
.
├── apps/
│   ├── web/            # Next.js app (UI, API routes, Auth.js, Mongoose)
│   └── socket/         # Express + Socket.io server
├── packages/
│   └── shared/         # Shared types, constants, and Zod schemas
├── messages/           # en.json and bn.json live in apps/web/messages
├── AGENTS.md           # Project constraints and phase plan
├── PROGRESS.md         # Current status, known issues, next steps
└── pnpm-workspace.yaml
```

## Architecture

```mermaid
flowchart LR
  U[Browser] -->|HTTPS| W[Next.js web app]
  W -->|Mongoose| M[(MongoDB Atlas)]
  W -->|OAuth| G[Google]
  W <-->|Socket.io| S[Socket.io server]
  S --> M
  W -->|short-lived tokens| L[LiveKit Cloud]
  W -->|signed uploads| C[Cloudinary]

  style L stroke-dasharray: 5 5
```

LiveKit is planned for a later phase. Through Phase 3, the web app talks to MongoDB, Cloudinary (signed uploads), and the Socket.io server.

## Prerequisites

- Node.js **20.9+** (Node 26 is used locally)
- pnpm **12+** (`corepack enable` or `npm i -g pnpm`)
- A free MongoDB Atlas cluster
- A Google Cloud OAuth client

## Setup

```bash
git clone https://github.com/23-faisal/khoshgolpo.git
cd khoshgolpo
pnpm install

cp apps/web/.env.example apps/web/.env.local
cp apps/socket/.env.example apps/socket/.env
```

Fill in the values described below, then start both apps:

```bash
pnpm dev
```

- Web: <http://localhost:3000>
- Socket health check: <http://localhost:4000/health>

### Required environment

| App    | Variable                 | Description                                                         |
| ------ | ------------------------ | ------------------------------------------------------------------- |
| web    | `MONGODB_URI`            | MongoDB Atlas connection string with database name `khoshgolpo`     |
| web    | `AUTH_SECRET`            | Random secret: `openssl rand -base64 32`                            |
| web    | `AUTH_URL`               | `http://localhost:3000`                                             |
| web    | `AUTH_TRUST_HOST`        | `true`                                                              |
| web    | `NEXT_PUBLIC_APP_URL`    | `http://localhost:3000`                                             |
| web    | `NEXT_PUBLIC_SOCKET_URL` | `http://localhost:4000`                                             |
| web    | `SOCKET_TOKEN_SECRET`    | Signs short-lived socket tokens; match the socket server            |
| web    | `CLOUDINARY_CLOUD_NAME`  | Cloudinary cloud name                                               |
| web    | `CLOUDINARY_API_KEY`     | Cloudinary API key (used to sign browser uploads)                   |
| web    | `CLOUDINARY_API_SECRET`  | Cloudinary API secret                                               |
| socket | `PORT`                   | `4000`                                                              |
| socket | `CLIENT_ORIGIN`          | `http://localhost:3000`                                             |
| socket | `MONGODB_URI`            | Same database as the web app                                        |
| socket | `SOCKET_TOKEN_SECRET`    | Same value as the web app (falls back to `AUTH_SECRET`)             |
| socket | `CLOUDINARY_CLOUD_NAME`  | Rejects chat media URLs that do not belong to your Cloudinary cloud |

`AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` are optional; the Google button is hidden when they are absent.

Optional:

- `CRON_SECRET` — protects `GET /api/internal/cleanup-guests` in production.
- `MONGODB_URI_E2E` — reserved for an Atlas-based test database. The included e2e suite runs against an in-memory MongoDB by default.

Later phases:

- LiveKit: `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `NEXT_PUBLIC_LIVEKIT_URL`

### MongoDB Atlas

1. Create a free **M0** cluster (AWS Mumbai or Singapore is a good fit for Bangladesh).
2. Add a database user under **Database Access**.
3. Add your IP under **Network Access** (use `0.0.0.0/0` only for short-lived development).
4. Copy the driver connection string and add the database name:
   `mongodb+srv://USER:PASSWORD@CLUSTER.mongodb.net/khoshgolpo?retryWrites=true&w=majority`

### Google OAuth

1. Create a project in <https://console.cloud.google.com>.
2. Configure the **OAuth consent screen** (External).
3. Add your Google account under **Test users** while the app is in testing mode.
4. Create an **OAuth client ID** of type **Web application**.
5. Add these URLs:
   - Authorized JavaScript origin: `http://localhost:3000`
   - Authorized redirect URI: `http://localhost:3000/api/auth/callback/google`
6. Copy the client ID and secret into `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET`.

If Google credentials are absent, the app still works with email/password and guest sign-in; the Google button is hidden.

## Authentication flows

- **Email/password** — registration validates with Zod, hashes passwords with bcrypt (12 rounds), and signs the user in.
- **Google** — users are upserted by email into MongoDB on first sign-in; JWT sessions carry the Mongo user id.
- **Guest** — creates a user named like `Guest-4821` with a one-time login token and a 7-day expiry. Guests can chat in 1:1 and public groups, but cannot create groups or send voice notes.
- **Protected routes** — `/chat` is guarded by the Auth.js proxy and by a server-side `requireUser()` check that verifies the user still exists in MongoDB.
- **Guest cleanup** — `cleanupExpiredGuests()` removes guests whose `guestExpiresAt` has passed and cascades their conversations and messages. It is exposed at `/api/internal/cleanup-guests` for a scheduled call. A database TTL index is intentionally not used because MongoDB TTL deletes would orphan chat data.

## 1:1 chat

- **Start a chat** — search people by display name or email, then open a direct conversation. A pair of users always shares one conversation (`directKey`).
- **Realtime messages** — Socket.io sends new, edited, and deleted messages to every member through per-user rooms, so new conversations deliver without an explicit join.
- **Message types** — text, images (up to 5 MB), and voice notes recorded in the browser (up to 2 MB, not available to guests).
- **Rich interactions** — emoji picker, reactions, replies, edit and delete (deleted messages stay visible as “message deleted”), read receipts, and typing indicators.
- **Presence** — online and last-seen status across connected devices.
- **History** — the latest 30 messages load first; scrolling up loads older pages with an opaque `(createdAt, _id)` cursor while keeping scroll position. A “jump to latest” button appears when you scroll away.
- **Search** — MongoDB text search scoped to conversations you belong to. Selecting a result loads older pages until the message is in view.
- **Uploads** — the browser asks `/api/uploads/signature` for a signed Cloudinary upload, then uploads directly. Cloudinary enforces type and size, and the socket server re-checks the media URL and MIME type.
- **Authorization** — every REST route and socket event checks conversation membership on the server. Guest voice notes are blocked server-side too.
- **Rate limits** — sending, edits, reactions, reads, typing, uploads, and auth endpoints are rate-limited.

## Group chat

- **Create a group** — choose a name, description, and public/private visibility. The owner is added as the first member, and a group conversation is created immediately.
- **Roles** — owner, admin, and member. The owner can rename the group, change visibility, manage members and invites, transfer ownership, and delete the group. Admins can add or remove members and manage invite links. Members can chat.
- **Public groups** — discoverable from the “Discover groups” panel and joinable by any signed-in user, including guests.
- **Private groups** — invite-only. Only full accounts can join private groups; guests can join public groups.
- **Invite links** — owner/admins create revocable links with an optional expiry (1, 7, or 30 days). Invite links survive sign-in through a safe `next` redirect and can be previewed before joining.
- **Member limit** — the server enforces the 100-member limit on direct additions, public joins, and invite joins.
- **Group messaging** — all Phase 2 features work in groups: text, images, voice notes, reactions, replies, edit/delete, search, infinite scroll, typing, presence, and read receipts. Own messages show “Read by N” in groups and group previews include the sender name.
- **Consistency** — `Group.memberships` is canonical; the group conversation mirrors it for socket delivery and authorization. Removing a member stops future delivery and sending immediately.
- **Cleanup** — when the last owner leaves as the only member, the group, conversation, and messages are deleted together.

## Scripts

| Command             | What it does                                                    |
| ------------------- | --------------------------------------------------------------- |
| `pnpm dev`          | Run web and socket servers in parallel                          |
| `pnpm dev:web`      | Run only the Next.js app                                        |
| `pnpm dev:socket`   | Run only the Socket.io server                                   |
| `pnpm build`        | Build all workspaces                                            |
| `pnpm lint`         | ESLint across the monorepo                                      |
| `pnpm typecheck`    | TypeScript `--noEmit` in every workspace                        |
| `pnpm test`         | Vitest unit/API tests                                           |
| `pnpm test:e2e`     | Playwright e2e (builds the app and starts an in-memory MongoDB) |
| `pnpm format`       | Prettier write                                                  |
| `pnpm format:check` | Prettier check                                                  |

## Testing

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
```

- Unit/API tests use `mongodb-memory-server`, so they do not touch your Atlas data.
- Socket tests start a real Socket.io server against an in-memory MongoDB.
- The e2e suite builds the app, starts Next and the socket server against one in-memory MongoDB, and runs Chromium against `http://127.0.0.1:3100`.
- First-time Playwright setup: `pnpm --filter @khoshgolpo/web exec playwright install chromium`

## Data model

`users`:

| Field                                              | Notes                                      |
| -------------------------------------------------- | ------------------------------------------ |
| `email`                                            | Unique and sparse; absent for guests       |
| `displayName`                                      | Required; unique among guests only         |
| `passwordHash`                                     | Hidden by default (`select: false`)        |
| `isGuest`                                          | Boolean                                    |
| `guestExpiresAt`                                   | Cleanup marker; removed by the cleanup job |
| `guestLoginTokenHash` / `guestLoginTokenExpiresAt` | Single-use guest sign-in                   |
| `lastSeen`                                         | Updated when the user disconnects          |

`conversations`:

| Field         | Notes                                                      |
| ------------- | ---------------------------------------------------------- |
| `type`        | `direct` or `group`                                        |
| `members`     | `{ userId, role, joinedAt }`                               |
| `directKey`   | Sorted user-id pair with a unique sparse index             |
| `lastMessage` | Denormalized preview: message id, sender, type, text, time |
| `groupId`     | Group reference for `type: group`                          |

Indexes: unique `directKey`, `(members.userId, updatedAt)`.

`groups`:

| Field            | Notes                                                   |
| ---------------- | ------------------------------------------------------- |
| `name`           | Required, max 60 characters                             |
| `description`    | Optional, max 200 characters                            |
| `visibility`     | `public` or `private`                                   |
| `ownerId`        | Owner user reference                                    |
| `memberships`    | `{ userId, role, joinedAt }` — canonical role source    |
| `inviteLinks`    | `{ token, createdBy, createdAt, expiresAt, revokedAt }` |
| `conversationId` | The group conversation used for delivery                |

Indexes: `memberships.userId`, `(visibility, updatedAt)`, unique sparse invite token, and a text index on name/description.

`messages`:

| Field                               | Notes                                                  |
| ----------------------------------- | ------------------------------------------------------ |
| `conversationId` / `senderId`       | ObjectId refs                                          |
| `type`                              | `text`, `image`, or `voice`                            |
| `text`                              | Sanitized, max 4000 characters                         |
| `media*`                            | Cloudinary URL, public id, MIME type, size, dimensions |
| `replyTo`                           | Message id                                             |
| `reactions` / `readBy`              | Reaction list and reader ids                           |
| `clientId`, `editedAt`, `deletedAt` | Optimistic-send dedupe and edit/delete state           |

Indexes: `(conversationId, createdAt, _id)`, `(conversationId, senderId, createdAt)`, and a text index on `text`.

## Roadmap

1. **Foundation and auth** — done
2. **1:1 chat** — done
3. **Group chat** — done
4. 1:1 calls — next
5. Group calls
6. Polish and deployment

## Screenshots

Screenshots will be added after the UI is complete.

## License

Portfolio project. No license has been chosen yet.
