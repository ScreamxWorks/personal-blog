# Stage 1: Build static Astro output (Node is discarded after build)
FROM node:24-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
ARG SITE_URL=https://ninjatv.stream
ENV SITE_URL=$SITE_URL
RUN npm run build

# Stage 2: Lightweight, non-root-friendly static server (~15 MB RAM)
FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=builder /app/dist /srv
EXPOSE 8080
