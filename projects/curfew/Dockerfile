# curfew: a porch light for Claude. Zero npm dependencies, so this stays tiny.
FROM node:24-alpine

ENV NODE_ENV=production \
    PORT=7433 \
    CURFEW_DB=/data/curfew.db \
    NODE_NO_WARNINGS=1

WORKDIR /app
COPY package.json server.mjs ./
COPY public ./public

RUN mkdir -p /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 7433

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD wget -qO- http://127.0.0.1:7433/healthz || exit 1

CMD ["node", "server.mjs"]
