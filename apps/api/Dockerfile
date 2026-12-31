# Build from the repository root:  docker build -f apps/api/Dockerfile .
FROM node:20-alpine AS build
RUN corepack enable
WORKDIR /repo
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml* ./
COPY packages/optimizer/package.json packages/optimizer/
COPY apps/api/package.json apps/api/
RUN pnpm install --frozen-lockfile=false
COPY packages/optimizer packages/optimizer
COPY apps/api apps/api
RUN pnpm --filter @sawline/optimizer build \
 && cd apps/api && pnpm prisma generate && pnpm build \
 && pnpm deploy --filter @sawline/api --prod /out

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /out ./
COPY --from=build /repo/apps/api/dist ./dist
COPY --from=build /repo/apps/api/prisma ./prisma
RUN npx --yes prisma@5 generate
USER node
EXPOSE 3000
CMD ["sh", "-c", "npx --yes prisma@5 migrate deploy && node dist/main"]
