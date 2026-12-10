# Socket.io server image.
#
# Build from the repository root (the workspace lockfile is required):
#   docker build -f apps/socket/Dockerfile -t khoshgolpo-socket .
#   docker run --env-file apps/socket/.env -p 4000:4000 khoshgolpo-socket
#
# The server runs through tsx because @khoshgolpo/shared ships TypeScript source.

FROM node:22-alpine AS runtime

ENV NODE_ENV=production
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH

RUN corepack enable

WORKDIR /app

# Copy manifests first so dependency installation is cached between builds.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/socket/package.json apps/socket/
COPY apps/web/package.json apps/web/

RUN pnpm install --frozen-lockfile --filter @khoshgolpo/socket...

# Application source.
COPY packages/shared packages/shared
COPY apps/socket apps/socket

EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT:-4000}/health" || exit 1

CMD ["pnpm", "--filter", "@khoshgolpo/socket", "start"]
