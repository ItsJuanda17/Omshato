import type { NextConfig } from "next";

/** Dirección del API. Solo la ve el servidor de Next: el navegador nunca habla con el API. */
const API_URL = process.env.API_URL ?? "http://localhost:3001";

/** La dirección pública del sitio. Si es https://, el sitio exige HTTPS (ver más abajo). */
const URL_DEL_SITIO = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(
  /\/+$/,
  "",
);
const FORZAR_HTTPS = URL_DEL_SITIO.startsWith("https://");
const ES_DESARROLLO = process.env.NODE_ENV === "development";

/** El reto de Cloudflare Turnstile del inicio de sesión del panel: su script, su recuadro y sus llamadas. */
const TURNSTILE = "https://challenges.cloudflare.com";

/**
 * Política de contenido: de dónde puede cargar el navegador scripts, estilos, imágenes y marcos, y
 * quién puede incrustar el sitio. Limita el daño de un XSS y bloquea el clickjacking.
 *
 * `'unsafe-inline'` en scripts es el costo de no usar nonces: Next pone scripts en línea para
 * arrancar cada página, y un nonce obligaría a renderizar todo el sitio en cada visita (sin caché
 * ni páginas estáticas). Lo que sigue vigente es lo importante: solo cargan scripts de este sitio
 * y de Turnstile, no hay `eval` en producción, nada se incrusta ni se envía formularios fuera.
 */
const politicaDeContenido = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${ES_DESARROLLO ? " 'unsafe-eval'" : ""} ${TURNSTILE}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self'",
  `connect-src 'self' ${TURNSTILE}`,
  `frame-src ${TURNSTILE}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(FORZAR_HTTPS ? ["upgrade-insecure-requests"] : []),
].join("; ");

const cabecerasDeSeguridad = [
  { key: "Content-Security-Policy", value: politicaDeContenido },
  // Que el navegador no adivine el tipo de un archivo (un .txt que se ejecuta como script).
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Para los navegadores que aún no leen `frame-ancestors`.
  { key: "X-Frame-Options", value: "DENY" },
  // A otros sitios solo les llega el origen, nunca la ruta (que en el panel trae ids de pedidos).
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // El sitio no usa estas funciones del dispositivo: que ningún script pueda pedirlas.
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), bluetooth=()",
  },
  // Aísla la ventana del sitio de las que abra otro origen.
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  // Con HTTPS, el navegador recuerda dos años que este sitio solo se visita por HTTPS.
  ...(FORZAR_HTTPS
    ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]
    : []),
];

const nextConfig: NextConfig = {
  // No anunciar con qué está hecho el servidor.
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  experimental: {
    // Las fotos de los relojes (hasta 5 MB) se suben como acción del servidor.
    serverActions: { bodySizeLimit: "6mb" },
  },
  async headers() {
    return [{ source: "/:path*", headers: cabecerasDeSeguridad }];
  },
  async redirects() {
    // El HTTPS lo termina el hosting o el proxy delante de Next y avisa con `X-Forwarded-Proto`.
    // Una visita por HTTP se lleva, de forma permanente, a la dirección pública del sitio. El
    // destino sale de NEXT_PUBLIC_SITE_URL y no del encabezado `Host`, para que nadie pueda usar
    // este redireccionamiento hacia un sitio ajeno.
    if (!FORZAR_HTTPS) return [];
    return [
      {
        source: "/:path*",
        has: [{ type: "header", key: "x-forwarded-proto", value: "http" }],
        destination: `${URL_DEL_SITIO}/:path*`,
        permanent: true,
      },
    ];
  },
  async rewrites() {
    // Las fotos se piden a este mismo sitio y Next las trae del API. Así el navegador no necesita
    // saber dónde está el API, no hay CORS y el optimizador de imágenes las ve como locales.
    return [{ source: "/fotos/:path*", destination: `${API_URL}/api/fotos/:path*` }];
  },
};

export default nextConfig;
