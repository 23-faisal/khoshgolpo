# Khoshgolpo

A realtime chat and audio/video calling web app for 1:1 and group conversations, built with a free-tier-friendly stack. Khoshgolpo is a portfolio project targeting 1,000–2,000 users, primarily in Bangladesh.

> **Status:** Phase 6 (polish and deployment) is complete. The app is ready to deploy and verify with real credentials.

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
| Calls    | LiveKit Cloud (`livekit-client`, `livekit-server-sdk`)    |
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
  W -->|room tokens| L[LiveKit Cloud]
  W -->|signed uploads| C[Cloudinary]
  U <-->|WebRTC media| L
```

Socket.io carries call signalling (ringing, accept, decline, end), while the browser joins the LiveKit room with a short-lived token issued by the Next.js API. Call logs are stored in MongoDB.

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
| web    | `CLOUDINARY_CLOUD_NAME`  | Cloudinary cloud name (the part after `@` in your `CLOUDINARY_URL`) |
| web    | `CLOUDINARY_API_KEY`     | Cloudinary API key (used to sign browser uploads)                   |
| web    | `CLOUDINARY_API_SECRET`  | Cloudinary API secret                                               |
| web    | `LIVEKIT_API_KEY`        | LiveKit Cloud API key (Project settings → Keys)                     |
| web    | `LIVEKIT_API_SECRET`     | LiveKit Cloud API secret                                            |
| web    | `LIVEKIT_URL`            | `wss://<project>.livekit.cloud`, returned to the browser at runtime |
| socket | `PORT`                   | `4000`                                                              |
| socket | `CLIENT_ORIGIN`          | `http://localhost:3000`                                             |
| socket | `MONGODB_URI`            | Same database as the web app                                        |
| socket | `SOCKET_TOKEN_SECRET`    | Same value as the web app (falls back to `AUTH_SECRET`)             |
| socket | `CLOUDINARY_CLOUD_NAME`  | Rejects chat media URLs that do not belong to your Cloudinary cloud |

`AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` are optional; the Google button is hidden when they are absent.

Optional:

- `CRON_SECRET` — protects `GET /api/internal/cleanup-guests` in production.
- `MONGODB_URI_E2E` — reserved for an Atlas-based test database. The included e2e suite runs against an in-memory MongoDB by default.

Calls need a free LiveKit Cloud project. Copy its key, secret, and WebSocket URL into
`LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, and `LIVEKIT_URL`. `NEXT_PUBLIC_LIVEKIT_URL`
is only used by the split deployment, where the URL must be known at build time; the
single-container deployment reads `LIVEKIT_URL` at request time.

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

## Audio and video calls

- **Start a call** — 1:1 and group chats have audio and video buttons in the header. The other users get a full-screen ringing dialog anywhere in the app.
- **Group calls** — up to 10 participants, with the starter entering the room immediately. A group call becomes active once two people have joined, and the 45-second ring timeout only ends it as “No answer” when nobody else joined.
- **Ringing** — direct calls ring for 45 seconds and end for both sides on decline, hang-up, or disconnect. Declining a group invite leaves the call running for everyone else.
- **Leaving** — direct calls end for both sides. Group calls are left per participant, and the call ends when the last active participant leaves.
- **In-call controls** — mute/unmute, camera on/off (video calls), screen sharing, in-call chat, participant grid, count, and the call timer.
- **Moderation** — group owners and admins can remove a participant from a running call. The removed user is disconnected, cannot request a new token, and cannot rejoin that call.
- **Authorization** — the socket server checks conversation membership on every call event, and `POST /api/calls/[id]/token` issues a LiveKit token only to members of the conversation that owns the call. Room names are random and never reused.
- **Call logs** — every call is stored in the `callLogs` collection with its mode, timing, participants, and end reason. The chat header opens a call-history dialog with outgoing, incoming, missed, and group labels.
- **One call at a time** — a conversation can only have one ringing or active call, and a stale ringing call (for example after a restart) is recovered automatically.
- **Devices** — the browser asks for microphone/camera permission when a call starts. If access fails, the call continues with a clear notice instead of crashing.

## Accessibility and resilience

- **Keyboard dialogs** — dialogs trap focus, close on Escape where safe, restore focus to the button that opened them, and lock background scrolling. Incoming calls intentionally ignore Escape so they cannot be declined by accident.
- **Skip link and landmarks** — a translated “Skip to content” link is the first tab stop and jumps to the `main` landmark.
- **Live updates** — connection banners, typing indicators, errors, and call notices are announced through `role="status"`/`role="alert"` live regions.
- **Retry states** — failed conversations, messages, search, group info, group discovery, and call history show a translated retry action instead of an empty screen.
- **Security headers** — responses send `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, and a `Permissions-Policy` that allows camera/microphone for calls. `X-Powered-By` is disabled.

## Scripts

| Command                                      | What it does                                                             |
| -------------------------------------------- | ------------------------------------------------------------------------ |
| `pnpm dev`                                   | Run web and socket servers in parallel                                   |
| `pnpm dev:web`                               | Run only the Next.js app                                                 |
| `pnpm dev:socket`                            | Run only the Socket.io server                                            |
| `pnpm build`                                 | Build all workspaces                                                     |
| `pnpm lint`                                  | ESLint across the monorepo                                               |
| `pnpm typecheck`                             | TypeScript `--noEmit` in every workspace                                 |
| `pnpm test`                                  | Vitest unit/API tests                                                    |
| `pnpm test:e2e`                              | Playwright e2e (builds the app and starts an in-memory MongoDB)          |
| `pnpm --filter @khoshgolpo/web start:server` | Run the single-container Next.js + Socket.io server (after `pnpm build`) |
| `pnpm format`                                | Prettier write                                                           |
| `pnpm format:check`                          | Prettier check                                                           |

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

## Deployment

### Single container on Render (recommended)

The repository ships a root `Dockerfile` and `render.yaml` that run **Next.js and Socket.io in one container behind one URL**. Realtime chat works on the same origin, so `NEXT_PUBLIC_SOCKET_URL` is not required.

**1. Database**

- In MongoDB Atlas, add `0.0.0.0/0` under **Network Access** (or Render's egress IPs).
- Keep the `khoshgolpo` database name in `MONGODB_URI`.

**2. Create the Render service**

1. Push the repository to GitHub.
2. In Render: **New → Blueprint**, connect the repository, and select the `dev` branch. Render reads `render.yaml` and creates a free Docker web service.
3. Alternatively: **New → Web Service**, Runtime **Docker**, Dockerfile path `./Dockerfile`, health check `/health`.
4. Set the variables that the blueprint marks `sync: false`:

   | Variable                | Value                                                               |
   | ----------------------- | ------------------------------------------------------------------- |
   | `MONGODB_URI`           | Atlas connection string                                             |
   | `AUTH_URL`              | `https://<your-service>.onrender.com` (set after the first deploy)  |
   | `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name (the part after `@` in your `CLOUDINARY_URL`) |
   | `CLOUDINARY_API_KEY`    | Cloudinary API key                                                  |
   | `CLOUDINARY_API_SECRET` | Cloudinary API secret                                               |
   | `AUTH_GOOGLE_ID`        | Optional — Google OAuth client ID                                   |
   | `AUTH_GOOGLE_SECRET`    | Optional — Google OAuth client secret                               |
   | `LIVEKIT_API_KEY`       | LiveKit API key                                                     |
   | `LIVEKIT_API_SECRET`    | LiveKit API secret                                                  |
   | `LIVEKIT_URL`           | `wss://<project>.livekit.cloud`                                     |

   `AUTH_SECRET`, `SOCKET_TOKEN_SECRET`, and `CRON_SECRET` are generated by the blueprint. `AUTH_TRUST_HOST=true` is already set.

5. Deploy. Copy the public URL, set `AUTH_URL` to it, and redeploy.
6. Add `https://<your-service>.onrender.com/api/auth/callback/google` to the Google OAuth redirect URIs if you use Google sign-in.

**Local Docker check:**

```bash
docker build -t khoshgolpo .
docker run --env-file apps/web/.env.local -p 3000:3000 khoshgolpo
```

Open <http://localhost:3000>. The container serves Next.js, the API routes, and Socket.io on port 3000.

**Troubleshooting: 502 Bad Gateway on Render**

The server now logs every boot step. Open **Render → Logs** and compare against this sequence:

```text
[server] listening on http://0.0.0.0:10000
[server] connecting to MongoDB
[server] MongoDB connected
[server] Next.js ready
[server] ready
```

- **No logs at all / build failed:** the service is probably connected to `main`. The deployment files live on `dev`, so set **Settings → Build & Deploy → Branch** to `dev`.
- **`MONGODB_URI is required`:** add the variable under **Environment**.
- **Stops after `connecting to MongoDB`:** Atlas is blocking Render. Add `0.0.0.0/0` in Atlas → **Network Access**. Also check the password and database name in the URI.
- **Stops while loading Next.js:** the free build instance ran out of memory. Re-run the deploy; if it repeats, reduce the Next.js build workers or use a larger build instance.
- **No `listening` line:** leave Render's **Docker Command** field empty so the Dockerfile `CMD` runs, and make sure the service type is **Web Service**, not Background Worker.
- **502 only after a period of inactivity:** the free instance was asleep before the first request. The 14-minute self-ping normally prevents this; confirm `KEEP_ALIVE` is not `false` and `RENDER_EXTERNAL_URL` is present automatically.

**3. Keep-alive (14-minute ping)**

Render's free tier stops a service after 15 minutes without inbound traffic. The container automatically sends a request to its own `/health` endpoint every **14 minutes**:

- Render provides `RENDER_EXTERNAL_URL`, so the ping works without configuration.
- `SELF_PING_URL` overrides the URL on other hosts.
- `KEEP_ALIVE=false` disables the ping (used by tests).
- If the service still sleeps (for example after a manual stop), point an external cron at `https://<your-service>.onrender.com/health` every 14 minutes.
- One always-on free service uses about 730 of the 750 free instance hours per month.

**4. Guest cleanup**

Schedule a daily call to the cleanup endpoint with any free cron service:

```text
URL:    https://<your-service>.onrender.com/api/internal/cleanup-guests
Method: GET
Header: Authorization: Bearer <CRON_SECRET>
```

### Alternative: split deployment (Netlify + socket host)

The app has two deployable pieces:

| Piece         | What it is                              | Where to host                                             |
| ------------- | --------------------------------------- | --------------------------------------------------------- |
| `apps/web`    | Next.js app, API routes, auth           | **Netlify**                                               |
| `apps/socket` | Long-running Express + Socket.io server | **Render / Railway / Fly.io** (anything that runs Docker) |

Netlify's platform is serverless, so it cannot keep a Socket.io server alive. The web app still works without it for browsing, but realtime chat needs the socket server running somewhere with a persistent process.

### 1. Database

Before deploying either piece:

1. In MongoDB Atlas, add `0.0.0.0/0` under **Network Access** (or the egress IPs of your hosts).
2. Keep the database user's read/write permissions.
3. Use the same `MONGODB_URI` (with `/khoshgolpo`) in both services.

### 2. Deploy the socket server first

The socket server must exist before the web app is built, because its public URL is compiled into the browser bundle through `NEXT_PUBLIC_SOCKET_URL`.

**Render (Docker):**

1. **New → Web Service**, connect this repository.
2. Runtime: **Docker**.
3. Dockerfile path: `apps/socket/Dockerfile`.
4. Docker build context: `.` (repository root).
5. Health check path: `/health`.
6. Add environment variables:

   ```env
   MONGODB_URI=mongodb+srv://...
   SOCKET_TOKEN_SECRET=<same value as the web app>
   AUTH_SECRET=<same value as the web app>
   CLIENT_ORIGIN=https://<your-site>.netlify.app
   CLOUDINARY_CLOUD_NAME=<your cloud name>
   ```

7. Deploy, then copy the public URL, for example `https://khoshgolpo-socket.onrender.com`.

**Railway / Fly.io** work the same way: point them at `apps/socket/Dockerfile` with the repository root as build context and set the same variables. The app reads `PORT` from the platform automatically.

**Local Docker check:**

```bash
docker build -f apps/socket/Dockerfile -t khoshgolpo-socket .
docker run --env-file apps/socket/.env -p 4000:4000 khoshgolpo-socket
```

> Free instances on some hosts sleep after inactivity. The first socket connection after a sleep can take a few seconds; the client reconnects automatically.

### 3. Deploy the web app to Netlify

1. Push the repository to GitHub.
2. In Netlify: **Add new project → Import an existing project** and pick the repo.
3. Netlify reads `netlify.toml` from the repository root:
   - **Base directory:** leave empty (repository root)
   - **Package directory:** `apps/web` (Netlify usually sets this automatically; verify under **Project configuration → Build & deploy → Build settings**)
   - **Build command:** `pnpm --filter @khoshgolpo/web build`
   - **Publish directory:** `apps/web/.next`
4. Add these environment variables under **Project configuration → Environment variables**:

   | Variable                 | Value                                                      |
   | ------------------------ | ---------------------------------------------------------- |
   | `MONGODB_URI`            | Same Atlas string as the socket server                     |
   | `AUTH_SECRET`            | `openssl rand -base64 32`                                  |
   | `AUTH_URL`               | `https://<your-site>.netlify.app`                          |
   | `AUTH_TRUST_HOST`        | `true`                                                     |
   | `NEXT_PUBLIC_APP_URL`    | `https://<your-site>.netlify.app`                          |
   | `NEXT_PUBLIC_SOCKET_URL` | `https://<your-socket-host>` (https, no trailing slash)    |
   | `SOCKET_TOKEN_SECRET`    | Same value as the socket server                            |
   | `CLOUDINARY_CLOUD_NAME`  | Cloudinary cloud name (part after `@` in `CLOUDINARY_URL`) |
   | `CLOUDINARY_API_KEY`     | Cloudinary API key                                         |
   | `CLOUDINARY_API_SECRET`  | Cloudinary API secret                                      |
   | `CRON_SECRET`            | Random string for the guest cleanup endpoint               |
   | `AUTH_GOOGLE_ID`         | Optional — Google OAuth client ID                          |
   | `AUTH_GOOGLE_SECRET`     | Optional — Google OAuth client secret                      |
   | `LIVEKIT_API_KEY`        | LiveKit API key                                            |
   | `LIVEKIT_API_SECRET`     | LiveKit API secret                                         |
   | `LIVEKIT_URL`            | `wss://<project>.livekit.cloud`                            |

   `NEXT_PUBLIC_*` values are baked in at build time; change them and redeploy.

5. Deploy. Then update:
   - `CLIENT_ORIGIN` on the socket host to the final `https://<your-site>.netlify.app` URL, and redeploy it.
   - Google OAuth **Authorized JavaScript origins** to `https://<your-site>.netlify.app`.
   - Google OAuth **Authorized redirect URIs** to `https://<your-site>.netlify.app/api/auth/callback/google`.

6. Custom domain: add it in Netlify, then update `AUTH_URL`, `NEXT_PUBLIC_APP_URL`, the socket's `CLIENT_ORIGIN`, and the Google redirect URLs to the custom domain.

### 4. Guest cleanup (production)

The guest cleanup endpoint is `GET /api/internal/cleanup-guests` and requires `Authorization: Bearer <CRON_SECRET>`. Schedule a daily call with any free cron service (for example cron-job.org):

```text
URL:    https://<your-site>.netlify.app/api/internal/cleanup-guests
Method: GET
Header: Authorization: Bearer <CRON_SECRET>
```

### Deployment notes

- The web app uses the signed direct-to-Cloudinary upload flow, so Netlify's serverless body-size limit does not affect image or voice uploads.
- Rate limiting and presence are in memory. They are per socket instance, not shared across instances — run **one** socket instance on the free tier.
- Netlify deploy previews have different URLs from production. The socket server's `CLIENT_ORIGIN` allows only one origin, so realtime features work on the main site URL, not on preview URLs.
- On Netlify, keep the repository root as the base directory. Setting the base to `apps/web` breaks pnpm workspace installs because the lockfile lives at the root.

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
4. 1:1 calls — done
5. Group calls — done
6. Polish and deployment — done

## Screenshots

Add screenshots from the deployed instance here before publishing the portfolio (landing page in light and dark mode, a direct chat, a group chat, and a group call).

## Brand assets

The app icon and header logo use a photo by Volodymyr Hryshchenko on
[Unsplash](https://unsplash.com/photos/V5vqWC9gyEU), cropped and optimized locally. Unsplash photos are
free to use under the [Unsplash License](https://unsplash.com/license).

## License

Portfolio project. No license has been chosen yet.
