FROM node:24-bookworm-slim

WORKDIR /app

COPY package.json package-lock.json .npmrc ./
COPY vendor ./vendor

RUN npm ci --no-audit --no-fund

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/*

ENV NODE_EXTRA_CA_CERTS=/etc/ssl/certs/ca-certificates.crt
COPY . .

EXPOSE 5173

CMD ["sh", "-c", "rm -f /app/.vinext/dev/lock.json && exec npm run local"]