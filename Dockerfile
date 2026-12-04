# syntax=docker/dockerfile:1
# Web image (Next.js standalone server). Build context is this repository's root:
#   docker build -t meal-web .                 runtime image
#   docker build --target test .               CI checks: lint, typecheck, tests (ci/test.sh)
FROM node:22-bookworm-slim AS base
ENV PNPM_HOME=/pnpm
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@9.15.9 --activate
WORKDIR /app

FROM base AS source
COPY package.json pnpm-lock.yaml ./
RUN --mount=type=cache,id=meal-pnpm,target=/pnpm/store pnpm install --frozen-lockfile
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1

# Every check of the repository.
FROM source AS test
RUN pnpm lint && pnpm typecheck && pnpm test

FROM source AS build
# Self-contained server traced from this repository's root (see next.config.ts).
ENV NEXT_OUTPUT=standalone
RUN pnpm build

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
ENV TZ=Asia/Ho_Chi_Minh
WORKDIR /app
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
USER node
EXPOSE 3000
CMD ["node", "server.js"]
