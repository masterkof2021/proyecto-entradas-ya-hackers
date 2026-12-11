# syntax=docker/dockerfile:1
# Contexto: raiz del repositorio. Runtime sin shell, npm ni herramientas de compilacion.
FROM node:24.20.0-alpine3.23@sha256:0388af2af070cd4736a1567cfed02469ba117848845b4165d87a333edb53d2ca AS build
WORKDIR /src
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --include=dev
COPY shared ./shared
COPY services ./services
COPY docker/build-backend.mjs docker/runtime-entry.mjs docker/healthcheck.mjs docker/seed-events.mjs ./docker/
COPY docs/openapi.yaml ./docs/openapi.yaml
RUN node docker/build-backend.mjs notifications

FROM alpine:3.24@sha256:f59abe656b692d901e184be3445e084786602108599d2a51d229c0f5a48c71bf AS runtime-files
RUN apk upgrade --no-cache && apk add --no-cache 'nodejs~24' 'sqlite-libs>=3.54.1-r0' 'nghttp2-libs>=1.70.0-r0' ca-certificates
COPY docker/minimal-rootfs.sh /minimal-rootfs.sh
RUN sh /minimal-rootfs.sh /usr/bin/node

FROM scratch
COPY --from=runtime-files /rootfs/ /
WORKDIR /app
COPY --from=build /src/.build/output/ /app/
ENV PATH=/usr/bin NODE_ENV=production HOST=0.0.0.0 PORT=3006 LOG_LEVEL=info
USER node
EXPOSE 3006
HEALTHCHECK --interval=30s --timeout=3s --start-period=2s --start-interval=250ms --retries=3 \
  CMD ["/usr/bin/node", "/app/healthcheck.mjs"]
ENTRYPOINT ["/usr/bin/node", "/app/scripts/service.mjs"]
CMD ["start"]
