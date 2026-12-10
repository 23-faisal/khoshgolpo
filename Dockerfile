# Single-container deployment for Render (or any Docker host).
# Runs Next.js and the Socket.io server together behind one port.
#
# Build from the repository root:
#   docker build -t khoshgolpo .
#   docker run --env-file apps/web/.env.local -p 3000:3000 khoshgolpo
#
# Render reads render.yaml and passes the environment variables at runtime.

FROM node:22-alpine

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH

RUN corepack enable && apk add --no-cache libc6-compat

WORKDIR /app

# Manifests first, so dependency installation is cached between builds.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/web/package.json apps/web/
COPY apps/socket/package.json apps/socket/

RUN pnpm install --frozen-lockfile

COPY . .

RUN NODE_OPTIONS=--max-old-space-size=4096 pnpm --filter @khoshgolpo/web build

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT:-3000}/health" || exit 1

CMD ["pnpm", "--filter", "@khoshgolpo/web", "start:server"]
