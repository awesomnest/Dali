FROM node:26.14.0-trixie-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN npm ci
COPY apps/api apps/api
RUN npm run build --workspace @dali/api

FROM node:26.14.0-trixie-slim AS api
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/package.json ./package.json
COPY --from=build --chown=node:node /app/apps/api ./apps/api
COPY --chown=node:node deploy/postgres/grant-runtime.mjs ./deploy/postgres/grant-runtime.mjs
USER node
CMD ["node", "apps/api/dist/main.js"]

FROM build AS web-build
COPY apps/web apps/web
RUN npm run build --workspace @dali/web

FROM api AS truenas
COPY --from=web-build --chown=node:node /app/apps/web/dist ./apps/web/dist
ENV DALI_SERVE_WEB=true COOKIE_SECURE=false

FROM api AS local
