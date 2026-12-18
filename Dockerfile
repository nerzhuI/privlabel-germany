# Produktions-Image (läuft mit compose.yaml auf dem Server: Postgres + Caddy davor).
# Lokal wird SQLite benutzt; beim Bauen wird das Schema auf PostgreSQL umgestellt.

FROM node:22-bookworm AS base
# Uhrzeiten im Admin, in Mails und im Log in deutscher Zeit (inkl. Sommerzeit), nicht in UTC.
# Gespeichert wird weiterhin in UTC; das betrifft nur die Anzeige.
ENV TZ=Europe/Berlin
RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

FROM base AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM base AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
ENV DATABASE_URL="postgresql://build:build@localhost:5432/build?schema=public"
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Produktion = PostgreSQL. Die Migrationen im Repo sind SQLite-spezifisch; das Schema wird per
# "prisma db push" (Dienst "migrate" in compose.yaml) auf die Datenbank übertragen.
RUN sed -i 's/provider = "sqlite"/provider = "postgresql"/' prisma/schema.prisma \
    && rm -rf prisma/migrations \
    && npx prisma generate
RUN npm run build

# Einmal-Dienst vor dem Start: Datenbankschema angleichen (bricht ab, statt Daten zu löschen)
FROM builder AS migrate
CMD ["npx", "prisma", "db", "push", "--skip-generate"]

FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
RUN groupadd --system --gid 1001 nodejs \
    && useradd --system --uid 1001 --gid nodejs nextjs \
    && mkdir -p /app/storage/labels /app/storage/batches \
    && chown -R nextjs:nodejs /app/storage
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]
