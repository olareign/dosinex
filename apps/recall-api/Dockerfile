# Recall's API image. Built from the repository root: docker build -f apps/recall-api/Dockerfile .
# It is separate from the Dosinex API image, so neither release can break the other.
FROM node:24-bookworm-slim AS build
RUN corepack enable && corepack prepare pnpm@10.33.0 --activate
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/recall-api/package.json apps/recall-api/package.json
COPY packages/recall/package.json packages/recall/package.json
RUN pnpm install --frozen-lockfile --filter "@dosinex/recall-api..."
COPY packages/recall packages/recall
COPY apps/recall-api apps/recall-api
RUN pnpm --filter @dosinex/recall build && pnpm --filter @dosinex/recall-api build \
  && pnpm --filter @dosinex/recall-api deploy --prod --legacy /out

FROM node:24-bookworm-slim AS api
ARG GIT_REVISION=unknown
LABEL org.opencontainers.image.revision=$GIT_REVISION
WORKDIR /app
COPY --from=build /out ./
ENV NODE_ENV=production
USER node
EXPOSE 3017
# Migrations first, then the server. A database lock makes two copies starting together take turns.
CMD ["sh", "-c", "node dist/database/migrate-cli.js && exec node dist/main.js"]
