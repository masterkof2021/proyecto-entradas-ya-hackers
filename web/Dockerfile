# Construir desde la raiz: docker build -f web/Dockerfile -t entradasya-hackers/web:v1 .
FROM node:24.20.0-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY shared ./shared
COPY scripts/build-web.ts ./scripts/build-web.ts
COPY web ./web
RUN npm run build:web

FROM nginx:1.28-alpine
COPY web/nginx.docker.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/web/dist /usr/share/nginx/html
RUN mkdir -p /tmp/nginx && chown -R nginx:nginx /tmp/nginx /var/cache/nginx /var/log/nginx /etc/nginx/conf.d \
    && sed -i -e 's@^pid[[:space:]].*;@pid /tmp/nginx/nginx.pid;@' -e '/^user[[:space:]]/d' /etc/nginx/nginx.conf
USER nginx
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=4s --start-period=10s --retries=5 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/health || exit 1
CMD ["nginx", "-g", "daemon off;"]
