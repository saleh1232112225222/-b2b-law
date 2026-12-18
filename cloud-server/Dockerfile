FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json vitest.config.ts* ./
COPY src/ ./src/
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
RUN apk add --no-cache postgresql-client && pg_dump --version && pg_restore --version
RUN addgroup --system app && adduser --system --ingroup app app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --from=builder /app/dist ./dist
RUN mkdir -p /app/uploads /app/logs && chown -R app:app /app
USER app
EXPOSE 8080
ENV PORT=8080
ENV NODE_ENV=production
ENV NODE_OPTIONS="--max-old-space-size=384"
CMD ["node", "--max-old-space-size=384", "dist/index.js"]
