# Construir desde la raiz: docker build -f services/orders/Dockerfile -t entradasya-hackers/orders:v1 .
FROM node:24.20.0-bookworm-slim AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

FROM node:24.20.0-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3003 LOG_LEVEL=info
COPY --from=dependencies /app/node_modules ./node_modules
COPY package.json ./
COPY shared ./shared
COPY docs/openapi.yaml ./docs/openapi.yaml
COPY scripts/service.ts ./scripts/service.ts
COPY docker/service-entrypoint.sh ./docker/service-entrypoint.sh
COPY services/orders ./services/orders
RUN mkdir -p /data/images /data/pdf && chown -R node:node /data
USER node
EXPOSE 3003
HEALTHCHECK --interval=10s --timeout=4s --start-period=30s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/health',{signal:AbortSignal.timeout(2500)}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["sh", "docker/service-entrypoint.sh"]
CMD ["orders"]
