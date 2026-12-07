"use server";

/**
 * Descuentos del panel: un porcentaje sobre el precio base, por reloj, por marca o para todo el
 * catálogo. Todo exige sesión (REQ-AUT-1).
 */

import { ejecutarApi, leerApi } from "@/lib/api/cliente";
import type { AlcanceDescuento, Descuento, Resultado } from "@/lib/api/tipos";

/** La ruta del API de cada alcance: el catálogo no lleva id. */
function ruta(alcance: AlcanceDescuento, idObjetivo: number | null) {
  if (alcance === "CATALOGO") return "/admin/descuentos/catalogo";
  return `/admin/descuentos/${alcance === "MARCA" ? "marcas" : "relojes"}/${idObjetivo}`;
}

export async function listarDescuentos(): Promise<Descuento[]> {
  return leerApi<Descuento[]>("/admin/descuentos", { conSesion: true });
}

/** Crea el descuento o cambia su porcentaje si ya existía. */
export async function establecerDescuento(
  alcance: AlcanceDescuento,
  idObjetivo: number | null,
  porcentaje: number,
): Promise<Resultado<Descuento>> {
  return ejecutarApi<Descuento>(ruta(alcance, idObjetivo), {
    metodo: "PUT",
    cuerpo: { porcentaje },
    conSesion: true,
  });
}

/** Quita el descuento; el precio vuelve al base o al descuento general que le toque. */
export async function quitarDescuento(
  alcance: AlcanceDescuento,
  idObjetivo: number | null,
): Promise<Resultado<null>> {
  return ejecutarApi<null>(ruta(alcance, idObjetivo), { metodo: "DELETE", conSesion: true });
}
