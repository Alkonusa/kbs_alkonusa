# syntax=docker/dockerfile:1
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
# postinstall menjalankan `prisma generate` — schema harus sudah ada sebelum npm ci.
COPY prisma ./prisma
RUN npm ci || npm install

FROM node:24-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# DATABASE_URL hanya untuk generate client saat build; koneksi nyata diatur compose saat runtime.
ENV DATABASE_URL="postgresql://kbs:kbs_dev_password@db:5433/kbs?schema=public"
RUN npx prisma generate && npm run build

FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/prisma ./prisma
EXPOSE 3000
CMD ["npm", "run", "start"]
