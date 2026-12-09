# Entorno de pruebas en Railway

Una copia de Omshato, aparte de tu máquina, para que el cliente la pruebe y opine. Tres servicios en
un mismo proyecto de Railway:

```
 navegador ──https──▶  web (Next.js)  ──red privada──▶  api (NestJS)  ──▶  PostgreSQL
                       acceso con clave                  sin dominio        + volumen con las fotos
```

Solo el `web` tiene dirección pública. El `api` y la base de datos quedan en la red privada del
proyecto: nadie de fuera puede hablarles directamente.

## Antes de empezar

1. **Cuenta de Railway** conectada con tu GitHub (railway.com → Login with GitHub). Revisa el plan y
   su precio vigente: un proyecto con estos tres servicios pequeños cabe en el plan Hobby.
2. **La rama en GitHub.** Railway construye desde el repositorio; sube la rama que quieras desplegar.
3. **Turnstile.** En el panel de Cloudflare → Turnstile → tu widget → _Hostnames_, agrega la dirección
   del `web` cuando la tengas (paso 4). Mientras no esté, el inicio de sesión del panel falla.
4. **Correo.** Gmail no acepta la contraseña normal de la cuenta por SMTP: necesita una
   _contraseña de aplicación_. En la cuenta `omshato1@gmail.com`: Seguridad → Verificación en dos
   pasos (actívala) → Contraseñas de aplicación → crea una llamada «Omshato». Te da 16 letras; úsalas
   **sin espacios**.

## 1. Proyecto y base de datos

1. Railway → **New Project** → **Deploy PostgreSQL**. Queda un servicio llamado `Postgres`.

## 2. Servicio `api`

1. En el proyecto: **New** → **GitHub Repo** → este repositorio. Ponle de nombre `api`.
2. **Settings** → _Config-as-code_ → _Railway Config File_: `/apps/api/railway.json`. (La raíz del
   servicio se deja en `/`: el build necesita todo el repositorio.)
3. **Settings** → _Networking_: no generes dominio público.
4. **Volumes** → **New Volume** → _Mount path_ `/data`. Ahí se guardan las fotos de los relojes; sin
   el volumen se perderían en cada despliegue.
5. **Variables**:

| Variable               | Valor                                                                                                                   |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `PORT`                 | `3001`                                                                                                                  |
| `DATABASE_URL`         | `${{Postgres.DATABASE_URL}}`                                                                                            |
| `CORS_ORIGIN`          | `https://${{web.RAILWAY_PUBLIC_DOMAIN}}`                                                                                |
| `PROXIES_DE_CONFIANZA` | `1`                                                                                                                     |
| `ALMACENAMIENTO_RUTA`  | `/data/fotos`                                                                                                           |
| `TURNSTILE_SECRET`     | la clave **secreta** del widget de Turnstile                                                                            |
| `ADMIN_CORREO`         | `omshato1@gmail.com`                                                                                                    |
| `ADMIN_CONTRASENA`     | la contraseña del panel (mínimo 10 caracteres)                                                                          |
| `ADMIN_NOMBRE`         | `Omshato`                                                                                                               |
| `CARGAR_STOCK`         | `1`                                                                                                                     |
| `SMTP_URL`             | `smtps://omshato1%40gmail.com:LACLAVEDE16LETRAS@smtp.gmail.com:465`                                                     |
| `CORREO_REMITENTE`     | `Omshato <omshato1@gmail.com>`                                                                                          |
| `CORREO_PEDIDOS`       | (opcional) a quién llegan los avisos de pedido; vacío = a las cuentas del panel                                         |

Al arrancar, el API solo (ver `apps/api/scripts/arrancar.mjs`): aplica las migraciones, carga estados,
departamentos y ciudades, crea la primera cuenta **si aún no hay ninguna**, y carga el stock real (lo
que ya está se omite). Repetir el despliegue no duplica nada ni cambia contraseñas.

## 3. Servicio `web`

1. **New** → **GitHub Repo** → el mismo repositorio. Ponle de nombre `web`.
2. **Settings** → _Railway Config File_: `/apps/web/railway.json`.
3. **Settings** → _Networking_ → **Generate Domain**. Anota la dirección (`algo.up.railway.app`).
4. **Variables**:

| Variable                      | Valor                                                                 |
| ----------------------------- | --------------------------------------------------------------------- |
| `API_URL`                     | `http://${{api.RAILWAY_PRIVATE_DOMAIN}}:3001`                         |
| `NEXT_PUBLIC_SITE_URL`        | `https://${{RAILWAY_PUBLIC_DOMAIN}}`                                  |
| `NEXT_PUBLIC_ENTORNO_PRUEBAS` | `1`                                                                   |
| `TURNSTILE_SITE_KEY`          | la clave **pública** del widget                                       |
| `ACCESO_PRUEBAS`              | `usuario:clave` que le darás al cliente, p. ej. `cliente:una-clave-larga` |

`API_URL`, `NEXT_PUBLIC_SITE_URL` y `NEXT_PUBLIC_ENTORNO_PRUEBAS` se fijan al **compilar**: si los
cambias, hay que volver a desplegar el `web`. `ACCESO_PRUEBAS` y `TURNSTILE_SITE_KEY` se leen al
arrancar.

## 4. Primer despliegue

1. Despliega `api` y espera a que quede en verde (el healthcheck es `/api/salud`).
2. Despliega `web`.
3. Agrega la dirección del `web` a los _Hostnames_ del widget de Turnstile.
4. Abre la dirección: el navegador pide usuario y clave (`ACCESO_PRUEBAS`). Dentro verás la cinta
   «Entorno de pruebas» y el catálogo con el stock.
5. Entra a `/admin/login` con `ADMIN_CORREO` y `ADMIN_CONTRASENA`. Cuando ya entraste, **borra
   `ADMIN_CONTRASENA`** de las variables del `api`.

## Qué revisar la primera vez

- **IP real.** En _Mi cuenta → Accesos recientes_ debe verse tu IP y no una interna de Railway. Si
  todos los accesos muestran la misma IP, el límite de solicitudes cuenta a todos como una sola
  persona: avísame y ajusto cuántos proxies hay delante.
- **Correo.** Haz un pedido de prueba: debe llegar el aviso con el reloj, el número, el cliente y su
  celular. Si no llega, mira los logs del `api`: dicen el motivo del rechazo de Gmail.
- **Recuperar contraseña.** Desde el login, «¿Olvidaste tu contraseña?», con tu correo.

## Datos y cuidado

- La base de pruebas es independiente de la de tu máquina. Lo que el cliente haga allí (pedidos,
  cambios de precios) no toca nada tuyo.
- Los pedidos que haga el cliente son de prueba: la cinta lo avisa, pero dile que no use datos reales.
- Para pasar a producción de verdad se arma un entorno **nuevo** (otra base, otras claves, el dominio
  propio sin `ACCESO_PRUEBAS` ni `NEXT_PUBLIC_ENTORNO_PRUEBAS`); este no se convierte.
