# ============================================================
# Stage 1: Install dependencies
# ============================================================
FROM node:22-alpine AS deps

WORKDIR /app

# Install OS-level build tools needed by native modules (e.g. @node-rs/argon2)
RUN apk add --no-cache libc6-compat python3 make g++

COPY package.json package-lock.json ./

# Install ALL deps (including devDeps) needed for prisma generate & build
RUN npm ci --no-audit --no-fund

# ============================================================
# Stage 2: Build the Next.js application
# ============================================================
FROM node:22-alpine AS builder

WORKDIR /app

# Re-install OS tools for native modules in builder stage
RUN apk add --no-cache libc6-compat python3 make g++

# Copy node_modules from deps stage
COPY --from=deps /app/node_modules ./node_modules

# Copy source
COPY . .

# Generate Prisma client (must run before next build)
RUN npx prisma generate

# Build the Next.js app
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production

# DATABASE_URL is not needed at build time for Next.js (no DB calls during build)
# but prisma generate needs the schema, which is already in the repo
RUN npm run build

# ============================================================
# Stage 3: Production runner (lean image)
# ============================================================
FROM node:22-alpine AS runner

WORKDIR /app

# Add curl for healthchecks
RUN apk add --no-cache libc6-compat curl

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000

# Create a non-root user for security
RUN addgroup --system --gid 1001 nodejs && \
    adduser  --system --uid 1001 nextjs

# Copy only what we need to run the app
COPY --from=builder /app/public          ./public
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static    ./.next/static

# Copy Prisma schema & generated client so migrations can run at startup
COPY --from=builder /app/prisma          ./prisma
COPY --from=builder /app/node_modules/.prisma           ./node_modules/.prisma
COPY --from=builder /app/node_modules/@prisma           ./node_modules/@prisma
COPY --from=builder /app/node_modules/prisma            ./node_modules/prisma

# Copy the entrypoint script
COPY docker-entrypoint.sh /docker-entrypoint.sh
RUN chmod +x /docker-entrypoint.sh

# Fix ownership
RUN chown -R nextjs:nodejs /app /docker-entrypoint.sh

USER nextjs

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD curl -f http://localhost:3000/api/health || exit 1

ENTRYPOINT ["/docker-entrypoint.sh"]
