import { aplicarDescuento, type DescuentoAplicado } from "@omshato/contratos";

import type { Reloj } from "./entities/reloj.entity.js";

/**
 * El reloj como lo recibe el front: con su marca y su galería ordenada. `precioCop` es el
 * precio base y `precioFinalCop` el que se paga, con el descuento vigente si lo hay.
 */
export function aRelojDto(reloj: Reloj, descuento: DescuentoAplicado | null) {
  return {
    id: reloj.id,
    marca: { id: reloj.marca.id, nombre: reloj.marca.nombre },
    nombre: reloj.nombre,
    genero: reloj.genero,
    precioCop: reloj.precioCop,
    precioFinalCop: aplicarDescuento(reloj.precioCop, descuento?.porcentaje),
    descuento,
    cantidad: reloj.cantidad,
    garantia: reloj.garantia,
    detalleMecanica: reloj.detalleMecanica,
    descripcion: reloj.descripcion,
    modo: reloj.modo,
    visible: reloj.visible,
    plazoEstimado: reloj.plazoEstimado,
    urlAmigable: reloj.urlAmigable,
    imagenes: ordenarImagenes(reloj).map((imagen) => ({
      id: imagen.id,
      archivo: imagen.archivo,
      orden: imagen.orden,
      esPrincipal: imagen.esPrincipal,
    })),
    fechaPublicacion: reloj.fechaPublicacion,
    fechaActualizacion: reloj.fechaActualizacion,
  };
}

/** Lo que muestra cada tarjeta del catálogo (REQ-CAT-2). */
export function aResumenDto(reloj: Reloj, descuento: DescuentoAplicado | null) {
  const imagenes = ordenarImagenes(reloj);
  const principal = imagenes.find((imagen) => imagen.esPrincipal) ?? imagenes[0];
  return {
    id: reloj.id,
    marca: { id: reloj.marca.id, nombre: reloj.marca.nombre },
    nombre: reloj.nombre,
    precioCop: reloj.precioCop,
    precioFinalCop: aplicarDescuento(reloj.precioCop, descuento?.porcentaje),
    descuento,
    modo: reloj.modo,
    urlAmigable: reloj.urlAmigable,
    imagenPrincipal: {
      id: principal.id,
      archivo: principal.archivo,
      orden: principal.orden,
      esPrincipal: principal.esPrincipal,
    },
  };
}

function ordenarImagenes(reloj: Reloj) {
  return reloj.imagenes.toSorted((a, b) => a.orden - b.orden);
}
