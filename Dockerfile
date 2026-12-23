# The Dosinex API image (Render). The web app is deployed by Vercel and is not built here.
FROM node:24-bookworm-slim AS build
RUN corepack enable && corepack prepare pnpm@10.33.0 --activate
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/shared/package.json packages/shared/package.json
# The web app lists it, so pnpm must be able to find it; none of its code goes into this image.
COPY packages/recall/package.json packages/recall/package.json
# Only the API and what it depends on.
RUN pnpm install --frozen-lockfile --filter "@dosinex/api..."
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN pnpm --filter @dosinex/shared build && pnpm --filter @dosinex/api build \
  && pnpm --filter @dosinex/api deploy --prod --legacy /out

FROM node:24-bookworm-slim AS api
ARG GIT_REVISION=unknown
LABEL org.opencontainers.image.revision=$GIT_REVISION
WORKDIR /app
COPY --from=build /out ./
ENV NODE_ENV=production
USER node
EXPOSE 3007
# Forward-only SQL migrations first, then the server (free Render plans have no pre-deploy step).
CMD ["sh", "-c", "node dist/database/migrate-cli.js && node dist/main.js"]
