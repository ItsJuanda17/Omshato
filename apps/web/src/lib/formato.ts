const formatoPesos = new Intl.NumberFormat("es-CO", {
  style: "decimal",
  maximumFractionDigits: 0,
});

/** "$3.450.000" (la moneda "COP" se rotula aparte para poder darle otro estilo). */
export function formatoCOP(valor: number) {
  return `$${formatoPesos.format(valor)}`;
}

/** Minúsculas y sin tildes, para comparar textos de búsqueda. */
export function normalizar(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

/** "Orient Star" pasa a "orient-star". Sirve para URL legibles. */
export function slugificar(texto: string) {
  return normalizar(texto)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * "Chrome en Windows" a partir del `User-Agent`. Es una pista para que el administrador
 * reconozca sus propios accesos, no una detección exacta.
 */
export function resumirDispositivo(userAgent: string | null) {
  if (!userAgent) return "Dispositivo desconocido";
  // El orden importa: Edge y Opera también dicen "Chrome", y Chrome también dice "Safari".
  const navegador = /Edg\//.test(userAgent)
    ? "Edge"
    : /OPR\/|Opera/.test(userAgent)
      ? "Opera"
      : /Firefox\//.test(userAgent)
        ? "Firefox"
        : /Chrome\/|CriOS\//.test(userAgent)
          ? "Chrome"
          : /Safari\//.test(userAgent)
            ? "Safari"
            : null;
  // Android e iPhone también dicen "Linux" y "Mac OS X": se miran primero.
  const sistema = /Android/.test(userAgent)
    ? "Android"
    : /iPhone|iPad|iPod/.test(userAgent)
      ? "iOS"
      : /Windows/.test(userAgent)
        ? "Windows"
        : /Mac OS X|Macintosh/.test(userAgent)
          ? "macOS"
          : /Linux/.test(userAgent)
            ? "Linux"
            : null;
  if (navegador && sistema) return `${navegador} en ${sistema}`;
  return navegador ?? sistema ?? "Dispositivo desconocido";
}

const formatoFechaHoraBogota = new Intl.DateTimeFormat("es-CO", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "America/Bogota",
});

/** "23 nov 2026, 14:32", en hora de Colombia. */
export function formatoFechaHora(iso: string) {
  return formatoFechaHoraBogota.format(new Date(iso)).replace(/ de /g, " ").replace(".", "");
}
