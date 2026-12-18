# syntax=docker/dockerfile:1
FROM node:24.20.0-alpine3.23@sha256:0388af2af070cd4736a1567cfed02469ba117848845b4165d87a333edb53d2ca AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --include=dev
COPY tsconfig.json ./
COPY shared ./shared
COPY scripts/build-web.ts ./scripts/build-web.ts
COPY web ./web
ARG SOURCE_REVISION=local
RUN SOURCE_REVISION=$SOURCE_REVISION npm run build:web

FROM alpine:3.23@sha256:469c9ea410b9215eaee7976ba6c0639039b444be8e5d638f7abbada189971eb2 AS runtime-files
RUN apk upgrade --no-cache && apk add --no-cache nginx=1.28.3-r12 nginx-mod-http-headers-more=1.28.3-r12 ca-certificates=20261020-r0 gcc=15.2.0-r2 musl-dev=1.2.5-r24
COPY docker/http-health.c /http-health.c
RUN cc -Os -static -s -o /usr/bin/http-health /http-health.c
COPY docker/minimal-rootfs.sh /minimal-rootfs.sh
RUN sh /minimal-rootfs.sh /usr/sbin/nginx /usr/bin/http-health /usr/lib/nginx/modules/ngx_http_headers_more_filter_module.so \
    && mkdir -p /rootfs/etc/nginx \
    && cp /etc/nginx/mime.types /rootfs/etc/nginx/mime.types

FROM scratch
COPY --from=runtime-files /rootfs/ /
COPY web/nginx.docker.conf /etc/nginx/default.conf
COPY web/nginx.production.conf /etc/nginx/nginx.conf
COPY --from=build /app/web/dist /usr/share/nginx/html
USER 101:101
EXPOSE 8080
HEALTHCHECK --interval=5s --timeout=3s --start-period=2s --retries=3 \
  CMD ["/usr/bin/http-health"]
ENTRYPOINT ["/usr/sbin/nginx"]
CMD ["-g", "daemon off;"]
