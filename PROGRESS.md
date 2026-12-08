# Khoshgolpo progress

Last updated: 2026-12-08

## Current phase

**Phase 1 — Foundation and auth: complete. Waiting for owner review before Phase 2.**

## Done

- pnpm-workspaces monorepo with `apps/web`, `apps/socket`, and `packages/shared`.
- TypeScript strict mode, ESLint (flat config), Prettier, Vitest, Playwright.
- Root scripts: `dev`, `build`, `lint`, `typecheck`, `test`, `test:e2e`, `format`.
- Tailwind CSS 4 + shadcn/ui-style components (button, input, label, card, alert).
- Dark mode with `next-themes` and a CSS-variable theme.
- `next-intl` with English (`en`) and Bangla (`bn`), locale prefix routing, and a language switcher.
- Shared Zod schemas for register/login and shared constants/types (including guest TTL).
- Mongoose connection singleton and `User` model with:
  - unique sparse email index,
  - guest-only unique display name index,
  - TTL index on `guestExpiresAt`,
  - hidden password and guest-token fields.
- Auth.js v5 with:
  - email/password credentials (bcrypt, 12 rounds),
  - Google OAuth (conditionally enabled when env vars exist),
  - guest sign-in using a single-use, hashed token,
  - JWT sessions carrying `id`, `isGuest`, and `displayName`.
- Protected `/chat` route via the Auth.js proxy and server-side `requireUser()`.
- Sign-in, sign-up, chat placeholder, home, not-found, error, and loading pages.
- Guest cleanup helper and `GET /api/internal/cleanup-guests` endpoint.
- In-memory rate limiting for register, sign-in, and guest actions.
- Tests:
  - shared schema tests,
  - password hashing, guest lifecycle, registration, cleanup, and rate-limit unit tests,
  - API route tests for `POST /api/auth/register`,
  - translation key parity test,
  - Socket.io health test,
  - Playwright e2e for landing/locale switch, protected redirect, register → sign out → sign in, guest sign-in, and password mismatch.
- README with setup, env docs, architecture diagram, and scripts.

## Verification

All commands passed on 2026-12-08:

```text
pnpm lint       # pass (warnings only)
pnpm typecheck  # pass
pnpm test       # 35 tests passed (shared 5, web 29, socket 1)
pnpm test:e2e   # 5 Playwright tests passed
```

## Next

Phase 2 — 1:1 chat:

- user search and start conversation,
- Socket.io auth/presence,
- messages with cursor pagination,
- images, voice notes, emoji, reactions, replies, edit/delete,
- read receipts, typing indicators, presence,
- message search and WhatsApp-style infinite scroll.

Do not start Phase 2 until the owner approves Phase 1.

## Known issues and notes

- Rate limiting is in-memory and therefore per server instance. It is sufficient for a single free-tier instance but should move to a shared store if the app scales horizontally.
- Guest TTL removes the user document. Related message/conversation cleanup is a placeholder in `cleanupExpiredGuests()` until those collections exist in Phase 2.
- Google sign-in cannot be automated end-to-end (real Google account required). The button is hidden unless `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` are set. Add your Google account as an OAuth test user while the consent screen is in testing mode.
- Cloudinary and LiveKit are documented in `.env.example` but not wired yet; they belong to Phases 2 and 4.
- Screenshots are still to be added.

## Manual test checklist for Phase 1

1. Copy both `.env.example` files and fill in `MONGODB_URI`, `AUTH_SECRET`, `AUTH_GOOGLE_ID`, and `AUTH_GOOGLE_SECRET`.
2. `pnpm dev`, then open <http://localhost:3000>.
3. Register a new email/password account; confirm redirect to `/en/chat` and that the display name appears.
4. Sign out, sign in again, and confirm the session works.
5. Sign in with Google; confirm a user appears in the Atlas `users` collection with `isGuest: false`.
6. Click **Continue as guest**; confirm a name like `Guest-4821`, the guest badge, and a `guestExpiresAt` about 7 days ahead in Atlas.
7. Visit `/en/chat` while signed out; confirm the redirect to `/en/sign-in`.
8. Toggle dark/light mode and switch between English and Bangla; refresh and confirm the theme persists and the locale stays in the URL.
9. Check the layout on a narrow mobile viewport.
10. Optional: call `curl http://localhost:3000/api/internal/cleanup-guests` in development and confirm it returns `{ "deleted": 0 }` (or more if expired guests exist).

## Commands

```bash
pnpm install
pnpm dev
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
```
