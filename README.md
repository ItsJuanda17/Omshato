# Omshato

Tienda web de relojes con un solo vendedor (Colombia). Monorepo con pnpm workspaces.

```
omshato/
├── apps/
│   ├── web/                  Frontend en Next.js. Habla con el API desde su servidor
│   └── api/                  Backend en NestJS + TypeORM + PostgreSQL (ver apps/api/README.md)
├── packages/
│   └── contratos/            Lo que comparten front y API: tipos, esquemas Zod y reglas del negocio
├── e2e/                      Prueba de navegador de punta a punta (Chrome headless)
├── docs/
│   ├── srs/                  Especificación de requisitos
│   ├── architecture/         Diagramas: casos de uso, C4, base de datos, secuencia y estados
│   └── diseno/               Referencias visuales (Stitch y prototipo HTML), solo lectura
├── docker-compose.yml        PostgreSQL para desarrollo
├── package.json              Scripts del monorepo
└── pnpm-workspace.yaml
```

`docs/` no se modifica desde el código.

### Estructura de `apps/web/src`

```
src/
├── app/                      Rutas (App Router)
│   ├── (public)/             Sitio público: inicio, ficha, pedido, confirmación, ayuda, política
│   └── admin/                Panel: login y (panel)/ con pedidos, relojes, enlaces y cuenta
├── components/
│   ├── ui/                   Primitivas de interfaz (botón, campo, chip…)
│   ├── brand/                Logo, engranajes y motivos mecánicos
│   ├── feedback/             Estados de carga y vacíos
│   ├── layout/               Cabecera, pie y páginas de texto del sitio público
│   ├── catalogo/             Portada y catálogo con filtros
│   ├── relojes/              Tarjeta, galería, especificaciones, precio
│   ├── pedidos/              Formulario, resumen y confirmación del pedido
│   └── admin/                Panel, una carpeta por sección:
│       ├── layout/  comun/  sesion/  pedidos/  relojes/  enlaces/
├── lib/
│   ├── api/                  Servicios que llaman al API (cliente.ts es el cliente HTTP) y los tipos
│   ├── auth/                 Sesión del administrador: guarda el token que entrega el API
│   ├── validaciones/         Esquemas de los formularios (las reglas de fondo son de contratos)
│   ├── catalogo/  contacto/  pedidos/  relojes/   Reglas y utilidades por dominio
│   ├── svg/                  Geometría de los engranajes
│   └── formato.ts  utils.ts  Utilidades comunes
```

**Convenciones:** los componentes se agrupan por dominio y no por tipo; la lógica sin interfaz va en `lib/<dominio>`; nada fuera de `lib/api` y `lib/auth` sabe de dónde vienen los datos, y las reglas que el API también aplica (validaciones, estados del pedido, contacto) viven en `packages/contratos`, no aquí.

## Puesta en marcha

Requieren Node 20 o superior, pnpm 10 y Docker Desktop. Todo se ejecuta desde la raíz.

```bash
pnpm install                  # también compila packages/contratos
pnpm db:up                    # PostgreSQL en Docker
cp apps/api/.env.example apps/api/.env
pnpm db:migrate               # crea las tablas
pnpm db:seed                  # estados del pedido, departamentos, ciudades y enlaces de contacto

# El primer administrador (no hay registro público). La clave va por entorno, no por argumentos.
ADMIN_CORREO=tu@correo.com ADMIN_CONTRASENA=una-clave-larga pnpm admin:crear

pnpm stock:cargar             # el stock real: 12 relojes con sus fotos (ver abajo)
pnpm demo:cargar              # alternativa para desarrollo: 8 relojes de ejemplo y los enlaces de contacto

pnpm dev:api                  # API en http://localhost:3001/api/salud
pnpm dev                      # sitio en http://localhost:3000 y panel en /admin
```

### El stock real

`pnpm stock:cargar` publica los relojes que el cliente mandó por WhatsApp: nombre y precio de cada publicación y sus fotos originales (`docs/stock`, más un recorte en `apps/api/stock` de la que llegó como captura de pantalla). Los datos están en `apps/api/src/database/stock/relojes-stock.ts`. Se puede repetir sin duplicar: lo que ya está se omite. No lo mezcles con `demo:cargar`: la demostración es para ver el sitio con datos de ejemplo.

Lo que el cliente no dijo no se inventó y queda con un valor por defecto, definido arriba en ese mismo archivo: cantidad 1 por reloj y garantía "Por confirmar con el vendedor". Se corrigen desde el panel o ahí antes de cargar.

El front solo necesita `API_URL` si el API no está en `http://localhost:3001` (ver `apps/web/.env.example`).

## Comandos

```bash
pnpm test              # pruebas unitarias de todos los paquetes
pnpm test:e2e          # e2e del API, sin base de datos
pnpm test:integracion  # API contra PostgreSQL real (base omshato_test)
pnpm test:navegador    # sitio + API + Chrome headless (base omshato_e2e, ver abajo)
pnpm build             # compilación de producción del front
pnpm build:api         # compilación del API
pnpm lint              # ESLint y oxlint
pnpm typecheck         # TypeScript estricto
pnpm format            # Prettier
pnpm check             # lint, typecheck y formato
pnpm db:down           # apaga la base de datos
```

`@omshato/contratos` se compila a `dist` y el front y el API lo importan de ahí. Los scripts que lo necesitan (`dev`, `build`, `test`, `typecheck`, `lint`…) lo recompilan antes, así que no hay que hacerlo a mano.

## Descuentos

El administrador fija un porcentaje (de 1 a 90, entero) en **Descuentos** del panel, con tres alcances: un reloj, una marca (también los relojes que se publiquen después) o todo el catálogo.

- **El precio base no se toca.** El descuento se guarda aparte (tabla `descuento`) y el precio final se calcula al leer: `aplicarDescuento` y `resolverDescuento` en `packages/contratos`. Quitar el descuento devuelve el precio base.
- **Gana el más específico**: reloj, luego marca, luego catálogo. No se suman; el de un reloj manda aunque sea menor que el general.
- **Todo precio que viaja lleva `precioCop` (base), `precioFinalCop` y `descuento`** (porcentaje y alcance, o nulo). El sitio muestra el final, el base tachado y el porcentaje, y los filtros de precio usan el final.
- **Un pedido guarda el precio con descuento de ese instante** (`precio_reloj`). Si el descuento cambia o se quita después, los pedidos ya hechos no se mueven.
- El precio final se redondea al peso más cercano y nunca baja de un peso.

## Seguridad del panel y del sitio

- **Turnstile (anti bots) en el inicio de sesión.** Crea un widget gratis en el panel de Cloudflare (Turnstile) para tu dominio. La clave **del sitio** (pública) va en `TURNSTILE_SITE_KEY` del web y la clave **secreta** en `TURNSTILE_SECRET` del API. El API comprueba el reto _antes_ de mirar la contraseña, así un bot no gasta intentos ni bloquea la cuenta. Sin las claves no se pide el reto (desarrollo y pruebas); **en producción el API no arranca sin `TURNSTILE_SECRET`**. Para probar el widget de punta a punta usa las claves de prueba de Cloudflare que siempre aprueban (`1x00000000000000000000AA` y `1x0000000000000000000000000000000AA`). Si Cloudflare no responde, el inicio de sesión se rechaza (falla cerrado).
- **Registro de accesos y alertas.** Cada intento sobre una cuenta existente queda en `acceso_administrador` (resultado, IP, dispositivo y fecha; nunca la contraseña; se borra a los 90 días) y el administrador lo ve en **Mi cuenta → Accesos recientes**. Si la cuenta entra desde una IP donde nunca había entrado, o un fallo la bloquea, el API manda un correo en texto plano. El correo es opcional: define `SMTP_URL` (`smtps://usuario:clave@servidor:465`, el de tu proveedor) y `CORREO_REMITENTE`; sin ellos solo queda el registro y una línea en el log. Que el correo falle no impide entrar. La primera entrada de una cuenta no alerta (no hay con qué compararla).
- **Recuperar la contraseña.** En el inicio de sesión, «¿Olvidaste tu contraseña?» pide el correo de la cuenta (con Turnstile) y manda un enlace a `/admin/restablecer?token=…`. Responde igual exista o no la cuenta, así no sirve para averiguar qué correos están registrados. El código es aleatorio de 256 bits, en la base solo se guarda su hash, vence a los 30 minutos y sirve una sola vez; pedir otro enlace anula el anterior, y entre uno y otro pasa al menos un minuto. Al restablecer se levanta el bloqueo por intentos, se cierran **todas** las sesiones de la cuenta y llega un correo avisando del cambio. Necesita `SMTP_URL` (sin él no sale ningún correo); **en desarrollo sin SMTP el enlace aparece en el log del API** para poder probar el flujo, nunca en producción.
- **Cabeceras de seguridad (web).** `next.config.ts` manda una política de contenido (`frame-ancestors 'none'`, sin objetos ni formularios hacia fuera, scripts solo propios y de Turnstile), `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` y `Cross-Origin-Opener-Policy`, y no anuncia `X-Powered-By`. La política permite scripts en línea (`'unsafe-inline'`) porque Next los usa para arrancar cada página y los nonces obligarían a renderizar todo el sitio en cada visita; lo demás de la política sigue restringiendo de dónde carga el navegador. La cookie de sesión del panel es `SameSite=Strict`.
- **HTTPS.** El certificado lo maneja el hosting o el proxy delante de Next. Cuando `NEXT_PUBLIC_SITE_URL` empieza con `https://` (se lee **al compilar**: ponla antes de `pnpm build`), el sitio: redirige con 308 toda visita que llegue con `X-Forwarded-Proto: http` a esa misma dirección (el destino sale de la variable, no del `Host`, así no sirve de redirección abierta), manda `Strict-Transport-Security` por dos años y agrega `upgrade-insecure-requests` a la política. El proxy tiene que mandar `X-Forwarded-Proto`. Antes de publicar con HTTPS, confirma que el certificado funciona: HSTS hace que el navegador rechace volver a HTTP durante ese tiempo.

## Entorno de pruebas (Railway)

Cada app trae su `Dockerfile` y su `railway.json` (se construyen desde la raíz del repositorio). El API
arranca solo la base: migraciones, datos base, primera cuenta y stock. El sitio puede ir detrás de un
usuario y clave (`ACCESO_PRUEBAS`) y mostrar la cinta «Entorno de pruebas» (`NEXT_PUBLIC_ENTORNO_PRUEBAS`).
Los pasos están en [docs/despliegue-railway.md](docs/despliegue-railway.md).

## Prueba de navegador

`pnpm test:navegador` recorre el sitio y el panel como lo haría una persona: catálogo, pedido, inicio de sesión, bloqueo por intentos, lista de accesos recientes, cabeceras de seguridad, pedidos, relojes con foto real, enlaces, descuentos y cambio de contraseña. Necesita PostgreSQL arriba (`pnpm db:up`) y Chrome (o Edge; si está en otra ruta, define `CHROME_PATH`), con Node 22 o superior.

Crea su propia base `omshato_e2e` en cada corrida, así que no toca la de desarrollo, y levanta el API y el sitio en modo producción en los puertos 3101 y 3100 (deben estar libres; compila el sitio en `apps/web/.next`, así que detén `pnpm dev` antes). Con `E2E_CAPTURAS=<carpeta>` guarda capturas de pantalla. Tarda unos dos minutos, casi todo en compilar.

## Cómo se conectan el front y el API

El navegador nunca habla con el API: habla con Next, y el servidor de Next habla con el API (`apps/web/src/lib/api/cliente.ts`).

- **Sesión del administrador:** el API la guarda en su tabla `sesion` y entrega un token. Next lo deja en una cookie `HttpOnly` del sitio (`omshato_sesion`) y lo reenvía en cada llamada. Un 401 del API lleva al inicio de sesión.
- **Fotos:** el API guarda la clave (`relojes/<id>.png`) y Next las sirve bajo `/fotos/…` con un `rewrite` al API. Así no hay CORS y el optimizador de imágenes las ve como locales.
- **Errores:** los rechazos de negocio (reloj con pedidos, transición no permitida, datos inválidos) llegan al formulario como dato y conservan lo escrito. Una caída del API muestra `app/error.tsx`.
- **Contratos compartidos:** los tipos, los esquemas Zod y las reglas que ambos aplican (estados del pedido, resolución del contacto) viven en `packages/contratos`. Hay una sola copia.

### Para producción

- **IP del visitante:** el límite de solicitudes (login y pedido) cuenta por IP. Next reenvía la IP en `X-Forwarded-For` y el API debe tener `PROXIES_DE_CONFIANZA=1` (el número de proxies delante de él). Si el sitio está detrás de otro proxy (Nginx, Cloudflare), ese proxy debe ser quien agrega la IP real al encabezado y el API debe ser alcanzable solo desde Next.
- **Cookie de sesión:** en producción la cookie del sitio es `Secure` y `SameSite=Strict`, así que el sitio debe servirse por HTTPS (ver _Seguridad del panel y del sitio_).
- **Variables de seguridad:** `TURNSTILE_SECRET` (API, obligatoria), `TURNSTILE_SITE_KEY` (web), `NEXT_PUBLIC_SITE_URL` con `https://` y, para las alertas, `SMTP_URL` y `CORREO_REMITENTE`. Tras actualizar, corre `pnpm db:migrate` (tabla `acceso_administrador`).
- **Fotos:** hoy van a una carpeta del servidor del API (`ALMACENAMIENTO_RUTA`). Esa carpeta debe respaldarse o vivir en un volumen persistente.
- **Aviso de pedido nuevo (TBD-9):** cada pedido manda un correo con número, reloj, precio, estado, nombre y celular del cliente (con enlace a WhatsApp) y un enlace al pedido en el panel. La dirección de entrega no viaja por correo. Usa el mismo SMTP de las alertas (`SMTP_URL`, `CORREO_REMITENTE`); llega a `CORREO_PEDIDOS` (uno o varios, separados por coma) o, si está vacío, a los correos de las cuentas del panel. Para enviar desde Gmail: verificación en dos pasos, una contraseña de aplicación y `SMTP_URL=smtps://cuenta%40gmail.com:CLAVE_APP@smtp.gmail.com:465` (la `@` del usuario va como `%40`). Si el correo falla o no está configurado, el pedido se guarda igual y queda en el panel, que es la fuente de verdad.
- **Pruebas y claves reales:** las pruebas del API y el recorrido de navegador ignoran `TURNSTILE_SECRET`, `TURNSTILE_SITE_KEY`, `SMTP_URL` y `CORREO_*` de tu `.env`, así que nunca piden captcha ni mandan correos reales.
