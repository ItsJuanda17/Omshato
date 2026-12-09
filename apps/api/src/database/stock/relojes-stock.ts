import type { ModoReloj } from "@omshato/contratos";

/**
 * El stock real de Omshato, tomado del catálogo que el cliente publicó en WhatsApp: nombre y
 * precio salen de cada publicación y las fotos son las originales de `docs/stock`, emparejadas
 * una por una con la publicación mirando el reloj.
 *
 * Lo que el cliente no mandó (cantidad, garantía, descripción) NO se inventa: usa los valores por
 * defecto de abajo, que se corrigen desde el panel o aquí antes de cargar.
 */
export interface RelojStock {
  marca: string;
  /** El modelo tal como lo escribió el cliente, sin la palabra "Reloj" ni la marca (van aparte). */
  nombre: string;
  genero: "Hombre" | "Mujer" | "Unisex";
  precioCop: number;
  /** Rutas desde la raíz del repo. La primera es la principal. */
  fotos: string[];
  /** Una línea por dato, "Clave: valor". Solo lo que se lee en la esfera del reloj. */
  mecanica?: string[];
  cantidad?: number;
}

export const MODO_POR_DEFECTO: ModoReloj = "DISPONIBLE";
/** Pendiente: el cliente no dijo cuántas unidades hay de cada uno. */
export const CANTIDAD_POR_DEFECTO = 1;
/** Pendiente: la garantía la define el vendedor. Se muestra tal cual en la ficha. */
export const GARANTIA_POR_DEFECTO = "Por confirmar con el vendedor";

const STOCK = "docs/stock/WhatsApp Image 2026-11-17 at";
const foto = (hora: string) => `${STOCK} ${hora}.jpeg`;

/**
 * En el orden en que el cliente los publicó. El catálogo muestra primero el más reciente, así
 * que la carga los inserta al revés y la tienda queda en el mismo orden que su catálogo.
 */
export const RELOJES_STOCK: RelojStock[] = [
  {
    marca: "Hublot",
    nombre: "Caballero correa tipo cuero",
    genero: "Hombre",
    precioCop: 120_000,
    fotos: [foto("8.27.06 AM")],
  },
  {
    marca: "Rolex",
    nombre: "Caballero brazalete jubilee",
    genero: "Hombre",
    precioCop: 120_000,
    fotos: [foto("8.30.24 AM"), foto("8.31.31 AM")],
  },
  {
    marca: "Technomarine",
    nombre: "Caballero brazalete en silicona bisel giratorio",
    genero: "Hombre",
    precioCop: 120_000,
    fotos: [foto("8.32.34 AM")],
  },
  {
    marca: "Rolex",
    nombre: "Caballero brazalete jubilee Negro",
    genero: "Hombre",
    precioCop: 120_000,
    fotos: [foto("8.45.18 AM"), foto("8.48.06 AM")],
  },
  {
    marca: "Rolex",
    nombre: "Caballero brazalete jubilee Submarino",
    genero: "Hombre",
    precioCop: 120_000,
    fotos: [foto("8.51.23 AM"), foto("8.51.27 AM")],
  },
  {
    marca: "Tissot",
    nombre: "Unisex brazalete silicona",
    genero: "Unisex",
    precioCop: 120_000,
    // El cliente mandó una captura de la galería del teléfono; esta es la misma foto recortada.
    fotos: ["apps/api/stock/tissot-unisex-silicona.jpg"],
  },
  {
    marca: "Rolex",
    nombre: "Caballero brazalete silicona Submarino",
    genero: "Hombre",
    precioCop: 120_000,
    fotos: [foto("8.53.53 AM"), foto("8.53.59 AM")],
  },
  {
    marca: "Kairos",
    nombre: "Original Caballero brazalete metálico",
    genero: "Hombre",
    precioCop: 160_000,
    fotos: [foto("8.56.51 AM")],
    mecanica: ["Movimiento: Cuarzo"],
  },
  {
    marca: "Rolex",
    nombre: "Caballero brazalete jubilee",
    genero: "Hombre",
    precioCop: 120_000,
    fotos: [foto("9.00.08 AM")],
  },
  {
    marca: "Snille",
    nombre: "Original Caballero Brazalete de Cuero",
    genero: "Hombre",
    precioCop: 150_000,
    fotos: [foto("9.03.22 AM"), foto("9.03.45 AM")],
    mecanica: ["Movimiento: Cuarzo"],
  },
  {
    marca: "Rolex",
    nombre: "Caballero brazalete jubilee",
    genero: "Hombre",
    precioCop: 120_000,
    fotos: [foto("9.05.29 AM"), foto("9.05.36 AM")],
  },
  {
    marca: "Patek Philippe",
    nombre: "Dama brazalete en silicona",
    genero: "Mujer",
    precioCop: 120_000,
    fotos: [foto("9.06.25 AM"), foto("9.06.29 AM")],
  },
];
