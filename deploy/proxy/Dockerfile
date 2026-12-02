FROM node:26.14.0-trixie-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN npm ci
COPY apps/web apps/web
RUN npm run build --workspace @dali/web

FROM nginxinc/nginx-unprivileged:1.31.7-alpine AS web
COPY --chmod=644 deploy/proxy/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/dist /usr/share/nginx/html

FROM web AS https
COPY --chmod=644 deploy/proxy/https.conf /etc/nginx/conf.d/default.conf

FROM web AS local
