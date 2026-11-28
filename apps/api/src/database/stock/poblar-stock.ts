import { esquemaDatosReloj } from "@omshato/contratos";
import type { StorageDisk } from "@nestjs/storage";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { extname, resolve } from "node:path";

import type { CatalogoAdminService } from "../../modules/catalogo/catalogo-admin.service.js";
import {
  CANTIDAD_POR_DEFECTO,
  GARANTIA_POR_DEFECTO,
  MODO_POR_DEFECTO,
  RELOJES_STOCK,
  type RelojStock,
} from "./relojes-stock.js";

/** La raíz del repo, tanto desde `src` como desde `dist` (mismo nivel de profundidad). */
export const RAIZ_DEL_REPO = resolve(import.meta.dirname, "../../../../..");

const TIPOS: Record<string, { extension: string; tipo: string }> = {
  ".jpeg": { extension: "jpg", tipo: "image/jpeg" },
  ".jpg": { extension: "jpg", tipo: "image/jpeg" },
  ".png": { extension: "png", tipo: "image/png" },
  ".webp": { extension: "webp", tipo: "image/webp" },
};

const llave = (marca: string, nombre: string) => `${marca}|${nombre}`.toLowerCase();

export interface ResultadoStock {
  creados: number;
  /** Los que ya estaban en el catálogo. */
  omitidos: number;
}

/**
 * Sube las fotos del stock y crea cada reloj con los mismos servicios que usa el panel, así que
 * pasa por las mismas reglas. Se puede repetir sin duplicar: un reloj con la misma marca y el
 * mismo nombre que ya existe se omite (si el stock repite un nombre, se cuentan las copias).
 * Si falla a medias, borra las fotos que alcanzó a subir de ese reloj.
 */
export async function poblarStock(
  catalogo: CatalogoAdminService,
  disco: StorageDisk,
  { relojes = RELOJES_STOCK, raiz = RAIZ_DEL_REPO } = {},
): Promise<ResultadoStock> {
  const existentes = new Map<string, number>();
  for (const reloj of await catalogo.listar()) {
    const clave = llave(reloj.marca.nombre, reloj.nombre);
    existentes.set(clave, (existentes.get(clave) ?? 0) + 1);
  }

  // Del último al primero: el catálogo muestra primero el más reciente.
  const pendientes = new Map<string, number>();
  const aCrear: RelojStock[] = [];
  let omitidos = 0;
  for (const reloj of relojes) {
    const clave = llave(reloj.marca, reloj.nombre);
    const visto = pendientes.get(clave) ?? 0;
    pendientes.set(clave, visto + 1);
    if ((existentes.get(clave) ?? 0) > visto) omitidos += 1;
    else aCrear.push(reloj);
  }

  for (const reloj of aCrear.reverse()) {
    const subidas: string[] = [];
    try {
      for (const ruta of reloj.fotos) {
        const formato = TIPOS[extname(ruta).toLowerCase()];
        if (!formato) throw new Error(`Formato de foto no admitido: ${ruta}`);
        const clave = `relojes/${randomUUID()}.${formato.extension}`;
        await disco.put(clave, await readFile(resolve(raiz, ruta)), { contentType: formato.tipo });
        subidas.push(clave);
      }
      await catalogo.crear(
        esquemaDatosReloj.parse({
          nombre: reloj.nombre,
          marcaNueva: reloj.marca,
          genero: reloj.genero,
          precioCop: reloj.precioCop,
          modo: MODO_POR_DEFECTO,
          cantidad: reloj.cantidad ?? CANTIDAD_POR_DEFECTO,
          garantia: GARANTIA_POR_DEFECTO,
          detalleMecanica: reloj.mecanica?.join("\n") ?? null,
          visible: true,
          fotos: subidas,
        }),
      );
    } catch (error) {
      if (subidas.length > 0) await disco.delete(subidas).catch(() => undefined);
      throw error;
    }
  }

  return { creados: aCrear.length, omitidos };
}
