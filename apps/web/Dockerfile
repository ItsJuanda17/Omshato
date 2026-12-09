# Sitio de Omshato (Next.js). Se construye desde la RAÍZ del repositorio (necesita packages/contratos):
# docker build -f apps/web/Dockerfile .
#
# Railway: en los ajustes del servicio el constructor debe ser Dockerfile con la ruta
# apps/web/Dockerfile, y los comandos de build e inicio deben quedar vacíos. Railway no lee el
# railway.json de una subcarpeta.
FROM node:22-slim

RUN corepack enable
WORKDIR /app

COPY . .
RUN pnpm install --frozen-lockfile --filter @omshato/web...

# Next fija estos valores al compilar, así que tienen que llegar antes del build.
#   API_URL                      dónde está el API (para las fotos del catálogo)
#   NEXT_PUBLIC_SITE_URL         la dirección pública del sitio; con https:// activa HSTS y la redirección
#   NEXT_PUBLIC_ENTORNO_PRUEBAS  1 = muestra la cinta "Entorno de pruebas"
ARG API_URL
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_ENTORNO_PRUEBAS
RUN pnpm --filter @omshato/web build

ENV NODE_ENV=production
EXPOSE 3000
# El hosting pone el puerto en PORT.
CMD ["sh", "-c", "exec pnpm --filter @omshato/web exec next start -p ${PORT:-3000}"]
