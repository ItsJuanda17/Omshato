import { z } from "zod";

/** Un descuento se aplica a un reloj, a todos los de una marca o a todo el catálogo. */
export const ALCANCES_DESCUENTO = ["RELOJ", "MARCA", "CATALOGO"] as const;
export type AlcanceDescuento = (typeof ALCANCES_DESCUENTO)[number];

/** Tope para que un error de digitación (por ejemplo 100) no regale el catálogo. */
export const PORCENTAJE_MINIMO_DESCUENTO = 1;
export const PORCENTAJE_MAXIMO_DESCUENTO = 90;

/** Un descuento guardado. `idMarca` solo va en los de marca y `idReloj` en los de reloj. */
export interface Descuento {
  id: number;
  alcance: AlcanceDescuento;
  idMarca: number | null;
  idReloj: number | null;
  porcentaje: number;
}

/** El descuento que le toca a un reloj y de dónde viene. */
export interface DescuentoAplicado {
  porcentaje: number;
  alcance: AlcanceDescuento;
}

export const esquemaPorcentajeDescuento = z.object({
  porcentaje: z
    .number("El porcentaje debe ser un número.")
    .int("El porcentaje debe ser un número entero, sin decimales.")
    .min(PORCENTAJE_MINIMO_DESCUENTO, `El porcentaje mínimo es ${PORCENTAJE_MINIMO_DESCUENTO}.`)
    .max(PORCENTAJE_MAXIMO_DESCUENTO, `El porcentaje máximo es ${PORCENTAJE_MAXIMO_DESCUENTO}.`),
});
export type PorcentajeDescuento = z.infer<typeof esquemaPorcentajeDescuento>;

/**
 * El precio con el porcentaje descontado, en pesos enteros (REQ-ADM-3). Se redondea al peso más
 * cercano y nunca baja de uno. Sin porcentaje, el precio queda igual.
 */
export function aplicarDescuento(precioCop: number, porcentaje: number | null | undefined) {
  if (!porcentaje) {
    return precioCop;
  }
  return Math.max(1, Math.round((precioCop * (100 - porcentaje)) / 100));
}

/**
 * Cuál descuento le toca a un reloj. Gana el más específico: el del propio reloj, después el de
 * su marca y al final el del catálogo. No se suman: el de reloj es una decisión puntual y manda
 * sobre los generales, aunque sea menor.
 */
export function resolverDescuento(
  descuentos: readonly Descuento[],
  reloj: { id: number; idMarca: number },
): DescuentoAplicado | null {
  const encontrado =
    descuentos.find((d) => d.alcance === "RELOJ" && d.idReloj === reloj.id) ??
    descuentos.find((d) => d.alcance === "MARCA" && d.idMarca === reloj.idMarca) ??
    descuentos.find((d) => d.alcance === "CATALOGO");
  return encontrado ? { porcentaje: encontrado.porcentaje, alcance: encontrado.alcance } : null;
}
