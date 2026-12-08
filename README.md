# Khoshgolpo

A realtime chat and audio/video calling web app for 1:1 and group conversations, built with a free-tier-friendly stack. Khoshgolpo is a portfolio project targeting 1,000–2,000 users, primarily in Bangladesh.

> **Status:** Phase 1 (foundation and auth) is complete. Chat, groups, and calls are coming in later phases.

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
| Uploads  | Cloudinary (later phase)                                  |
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
  style C stroke-dasharray: 5 5
```

LiveKit and Cloudinary are planned for later phases. In Phase 1, the web app talks only to MongoDB and Google.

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

### Required for Phase 1

| App    | Variable                 | Description                                                     |
| ------ | ------------------------ | --------------------------------------------------------------- |
| web    | `MONGODB_URI`            | MongoDB Atlas connection string with database name `khoshgolpo` |
| web    | `AUTH_SECRET`            | Random secret: `openssl rand -base64 32`                        |
| web    | `AUTH_URL`               | `http://localhost:3000`                                         |
| web    | `AUTH_TRUST_HOST`        | `true`                                                          |
| web    | `AUTH_GOOGLE_ID`         | Google OAuth client ID                                          |
| web    | `AUTH_GOOGLE_SECRET`     | Google OAuth client secret                                      |
| web    | `NEXT_PUBLIC_APP_URL`    | `http://localhost:3000`                                         |
| web    | `NEXT_PUBLIC_SOCKET_URL` | `http://localhost:4000`                                         |
| socket | `PORT`                   | `4000`                                                          |
| socket | `CLIENT_ORIGIN`          | `http://localhost:3000`                                         |
| socket | `MONGODB_URI`            | Same database (used from Phase 2)                               |
| socket | `AUTH_SECRET`            | Same value as web (used from Phase 2)                           |

Optional in Phase 1:

- `CRON_SECRET` — protects `GET /api/internal/cleanup-guests` in production.
- `MONGODB_URI_E2E` — reserved for an Atlas-based test database. The included e2e suite runs against an in-memory MongoDB by default.

Later phases:

- Cloudinary: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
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
- **Guest** — creates a user named like `Guest-4821` with a one-time login token and a 7-day expiry. Guests can chat but cannot create groups or send voice notes in later phases.
- **Protected routes** — `/chat` is guarded by the Auth.js proxy and by a server-side `requireUser()` check that verifies the user still exists in MongoDB.
- **Guest cleanup** — a TTL index on `guestExpiresAt` removes expired guest documents. `cleanupExpiredGuests()` is also exposed at `/api/internal/cleanup-guests` for a cron job and will cascade related data in later phases.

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
- The e2e suite builds the app, starts an in-memory MongoDB, and runs Chromium against `http://127.0.0.1:3100`.
- First-time Playwright setup: `pnpm --filter @khoshgolpo/web exec playwright install chromium`

## Data model (Phase 1)

`users`:

| Field                                              | Notes                                |
| -------------------------------------------------- | ------------------------------------ |
| `email`                                            | Unique and sparse; absent for guests |
| `displayName`                                      | Required; unique among guests only   |
| `passwordHash`                                     | Hidden by default (`select: false`)  |
| `isGuest`                                          | Boolean                              |
| `guestExpiresAt`                                   | TTL index (7 days)                   |
| `guestLoginTokenHash` / `guestLoginTokenExpiresAt` | Single-use guest sign-in             |
| `lastSeen`                                         | Updated on sign-in                   |

## Roadmap

1. **Foundation and auth** — done
2. 1:1 chat — next
3. Group chat
4. 1:1 calls
5. Group calls
6. Polish and deployment

## Screenshots

Screenshots will be added after the UI is complete.

## License

Portfolio project. No license has been chosen yet.
