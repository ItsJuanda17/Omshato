# API de Omshato. Se construye desde la RAÍZ del repositorio (necesita packages/contratos y
# docs/stock): docker build -f apps/api/Dockerfile .
FROM node:22-slim

RUN corepack enable
WORKDIR /app

COPY . .
# Todas las dependencias, también las de desarrollo: el arranque corre migraciones y seeds con tsx.
RUN pnpm install --frozen-lockfile --filter @omshato/api...
RUN pnpm --filter @omshato/api build

ENV NODE_ENV=production
EXPOSE 3001
CMD ["node", "apps/api/scripts/arrancar.mjs"]
