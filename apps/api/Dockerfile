# API de Omshato. Se construye desde la RAÍZ del repositorio (necesita packages/contratos y
# docs/stock): docker build -f apps/api/Dockerfile .
#
# Railway: en los ajustes del servicio el constructor debe ser Dockerfile con la ruta
# apps/api/Dockerfile, y los comandos de build e inicio deben quedar vacíos. Railway no lee el
# railway.json de una subcarpeta, y con Railpack el servicio arranca con `nest start`: sin
# migraciones, y la base queda sin tablas.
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
