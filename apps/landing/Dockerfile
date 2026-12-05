FROM node:24-bookworm-slim AS build
WORKDIR /repo/apps/landing
ENV NODE_ENV=development
RUN corepack enable && corepack prepare pnpm@10.11.0 --activate
COPY apps/landing/package.json apps/landing/pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY apps/landing ./
ARG VEGYFRESH_WHATSAPP_URL
ENV NODE_ENV=production VEGYFRESH_WHATSAPP_URL=${VEGYFRESH_WHATSAPP_URL}
RUN pnpm run build

FROM nginxinc/nginx-unprivileged:stable-alpine AS runtime
COPY --from=build /repo/apps/landing/dist /usr/share/nginx/html
EXPOSE 8080
