# Dockerfile
# Multi-stage build for a small, production-leaning image.

FROM node:20-alpine AS base
WORKDIR /usr/src/app

# Install dependencies first (better layer caching)
COPY package*.json ./
RUN npm install --omit=dev --no-audit --no-fund

# Copy application source
COPY src ./src
COPY .env.example ./.env.example

ENV NODE_ENV=production
EXPOSE 8080

# Run migrations then start the server. The migration script itself
# waits/retries until the database is accepting connections, so this is
# safe to run even if Postgres isn't fully ready the instant this
# container starts (handled additionally by the depends_on healthcheck
# in docker-compose.yml).
CMD ["sh", "-c", "node src/db/migrate.js && node src/app.js"]