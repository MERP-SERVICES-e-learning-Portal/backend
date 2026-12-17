# Multi-stage, multi-target Dockerfile for NestJS Core API & Workers
FROM node:22-alpine AS base
RUN apk add --no-cache postgresql-client openssl
WORKDIR /app
COPY package*.json ./
RUN npm ci

# --- Development Target (Hot Reload) ---
FROM base AS development
ENV NODE_ENV=development
COPY prisma ./prisma
RUN npx prisma generate
COPY tsconfig*.json ./
COPY src ./src
EXPOSE 3000
CMD ["npm", "run", "start:dev"]

# --- Builder Stage ---
FROM base AS builder
COPY prisma ./prisma
RUN npx prisma generate
COPY tsconfig*.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

# --- Production Target (Hardened Non-Root) ---
FROM node:22-alpine AS production
RUN apk add --no-cache postgresql-client openssl
WORKDIR /app
ENV NODE_ENV=production

RUN addgroup -g 1001 -S nodejs && adduser -S nestjs -u 1001

COPY --from=builder --chown=nestjs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nestjs:nodejs /app/dist ./dist
COPY --from=builder --chown=nestjs:nodejs /app/prisma ./prisma
COPY --from=builder --chown=nestjs:nodejs /app/package.json ./package.json

USER nestjs
EXPOSE 3000

CMD ["node", "dist/main.js"]
