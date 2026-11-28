import { esquemaDatosReloj } from "@omshato/contratos";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

import { RAIZ_DEL_REPO } from "./poblar-stock.js";
import {
  CANTIDAD_POR_DEFECTO,
  GARANTIA_POR_DEFECTO,
  MODO_POR_DEFECTO,
  RELOJES_STOCK,
} from "./relojes-stock.js";

describe("RELOJES_STOCK", () => {
  it("tiene las 12 publicaciones del cliente y sus 19 fotos", () => {
    expect(RELOJES_STOCK).toHaveLength(12);
    expect(RELOJES_STOCK.flatMap((reloj) => reloj.fotos)).toHaveLength(19);
  });

  it("usa cada foto una sola vez", () => {
    const fotos = RELOJES_STOCK.flatMap((reloj) => reloj.fotos);
    expect(new Set(fotos).size).toBe(fotos.length);
  });

  it("apunta a archivos que existen en el repo", () => {
    for (const ruta of RELOJES_STOCK.flatMap((reloj) => reloj.fotos)) {
      expect(existsSync(resolve(RAIZ_DEL_REPO, ruta)), ruta).toBe(true);
    }
  });

  it("cada reloj pasa las mismas reglas que el panel", () => {
    for (const reloj of RELOJES_STOCK) {
      const resultado = esquemaDatosReloj.safeParse({
        nombre: reloj.nombre,
        marcaNueva: reloj.marca,
        genero: reloj.genero,
        precioCop: reloj.precioCop,
        modo: MODO_POR_DEFECTO,
        cantidad: reloj.cantidad ?? CANTIDAD_POR_DEFECTO,
        garantia: GARANTIA_POR_DEFECTO,
        visible: true,
        fotos: reloj.fotos.map((_, posicion) => `relojes/prueba-${posicion}.jpg`),
      });
      expect(resultado.success, `${reloj.marca} ${reloj.nombre}`).toBe(true);
    }
  });

  it("no lleva la palabra Reloj ni la marca en el nombre: van aparte", () => {
    for (const { marca, nombre } of RELOJES_STOCK) {
      expect(nombre.toLowerCase()).not.toMatch(/^reloj\b/);
      expect(nombre.toLowerCase()).not.toContain(marca.toLowerCase());
    }
  });
});
