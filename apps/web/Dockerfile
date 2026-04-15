FROM node:20-alpine AS base

# Install pnpm
RUN npm install -g pnpm@10.33.0

WORKDIR /app

# Copy workspace manifests
COPY package.json pnpm-workspace.yaml turbo.json tsconfig.base.json ./
COPY apps/web/package.json ./apps/web/
COPY packages/algorithms/package.json ./packages/algorithms/
COPY packages/db/package.json ./packages/db/
COPY packages/trpc/package.json ./packages/trpc/

# Install dependencies
RUN pnpm install --frozen-lockfile --filter @whoop-ru/web...

# Copy source
COPY apps/web ./apps/web
COPY packages/algorithms ./packages/algorithms
COPY packages/db ./packages/db
COPY packages/trpc ./packages/trpc

# Generate Prisma client
RUN pnpm --filter @whoop-ru/db prisma generate

# Build
RUN pnpm --filter @whoop-ru/algorithms build
RUN pnpm --filter @whoop-ru/web build

FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

COPY --from=base --chown=nextjs:nodejs /app/apps/web/.next/standalone ./
COPY --from=base --chown=nextjs:nodejs /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=base --chown=nextjs:nodejs /app/apps/web/public ./apps/web/public

USER nextjs

EXPOSE 3000
ENV PORT 3000
ENV HOSTNAME "0.0.0.0"

CMD ["node", "apps/web/server.js"]
