FROM node:22-slim AS web
WORKDIR /app
RUN npm install -g bun@1.3.14
COPY frontend/package.json frontend/bun.lock ./
RUN bun install --frozen-lockfile
COPY frontend ./
ENV NEXT_PUBLIC_API_URL=""
ENV API_INTERNAL_URL="http://127.0.0.1:4000"
RUN bun run build

FROM node:22-slim AS api-deps
WORKDIR /app
RUN npm install -g bun@1.3.14
COPY backend/package.json backend/bun.lock ./
RUN bun install --frozen-lockfile --production

FROM node:22-slim
RUN apt-get update \
  && apt-get install -y --no-install-recommends redis-server \
  && rm -rf /var/lib/apt/lists/* \
  && npm install -g bun@1.3.14
ENV NODE_ENV=production
ENV REDIS_URL=redis://127.0.0.1:6379
ENV RUN_WORKER=true
ENV PORT=4000
WORKDIR /app/backend
COPY --from=api-deps /app/node_modules ./node_modules
COPY backend/package.json ./
COPY backend/src ./src
COPY backend/data ./data
COPY backend/samples ./samples
ENV BUN_RUNTIME_TRANSPILER_CACHE_PATH=/app/bun-cache
RUN bun -e "const pdf = await import('./src/services/pdf'); for (const name of ['01-clean', '02-scan-no-number']) { await pdf.readPdf(Buffer.from(await Bun.file('samples/' + name + '.pdf').arrayBuffer())); } process.exit(0);"
WORKDIR /app/web
COPY --from=web /app/.next/standalone ./
COPY --from=web /app/.next/static ./.next/static
COPY --from=web /app/public ./public
COPY deploy/start.sh /app/start.sh
RUN chmod +x /app/start.sh
EXPOSE 3000
CMD ["/app/start.sh"]
