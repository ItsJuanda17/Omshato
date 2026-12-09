import { describe, expect, it } from "vitest";

import {
  aplicarDescuento,
  type Descuento,
  esquemaPorcentajeDescuento,
  resolverDescuento,
} from "./descuentos.js";

describe("aplicarDescuento", () => {
  it("resta el porcentaje al precio base", () => {
    expect(aplicarDescuento(120_000, 15)).toBe(102_000);
    expect(aplicarDescuento(160_000, 50)).toBe(80_000);
  });

  it("deja el precio igual sin porcentaje", () => {
    expect(aplicarDescuento(120_000, null)).toBe(120_000);
    expect(aplicarDescuento(120_000, undefined)).toBe(120_000);
    expect(aplicarDescuento(120_000, 0)).toBe(120_000);
  });

  it("redondea al peso más cercano y devuelve siempre un entero", () => {
    expect(aplicarDescuento(99_999, 7)).toBe(92_999);
    expect(Number.isInteger(aplicarDescuento(123_457, 13))).toBe(true);
  });

  it("nunca baja de un peso", () => {
    expect(aplicarDescuento(1, 90)).toBe(1);
  });
});

describe("resolverDescuento", () => {
  const reloj = { id: 7, idMarca: 3 };
  const catalogo: Descuento = {
    id: 1,
    alcance: "CATALOGO",
    idMarca: null,
    idReloj: null,
    porcentaje: 5,
  };
  const marca: Descuento = { id: 2, alcance: "MARCA", idMarca: 3, idReloj: null, porcentaje: 10 };
  const delReloj: Descuento = {
    id: 3,
    alcance: "RELOJ",
    idMarca: null,
    idReloj: 7,
    porcentaje: 20,
  };

  it("no devuelve nada si no hay descuentos", () => {
    expect(resolverDescuento([], reloj)).toBeNull();
  });

  it("aplica el del catálogo a cualquier reloj", () => {
    expect(resolverDescuento([catalogo], reloj)).toEqual({ porcentaje: 5, alcance: "CATALOGO" });
  });

  it("el de marca solo toca a los relojes de esa marca", () => {
    expect(resolverDescuento([marca], reloj)).toEqual({ porcentaje: 10, alcance: "MARCA" });
    expect(resolverDescuento([marca], { id: 8, idMarca: 4 })).toBeNull();
  });

  it("el de reloj solo toca a ese reloj", () => {
    expect(resolverDescuento([delReloj], { id: 8, idMarca: 3 })).toBeNull();
  });

  it("gana el más específico, aunque sea menor, y no se suman", () => {
    const menorDelReloj: Descuento = { ...delReloj, porcentaje: 2 };
    expect(resolverDescuento([catalogo, marca, delReloj], reloj)).toEqual({
      porcentaje: 20,
      alcance: "RELOJ",
    });
    expect(resolverDescuento([catalogo, marca, menorDelReloj], reloj)).toEqual({
      porcentaje: 2,
      alcance: "RELOJ",
    });
    expect(resolverDescuento([catalogo, marca], reloj)).toEqual({
      porcentaje: 10,
      alcance: "MARCA",
    });
  });
});

describe("esquemaPorcentajeDescuento", () => {
  it.each([1, 15, 90])("acepta %i", (porcentaje) => {
    expect(esquemaPorcentajeDescuento.safeParse({ porcentaje }).success).toBe(true);
  });

  it.each([0, -5, 91, 100, 12.5, "15", null])("rechaza %j", (porcentaje) => {
    expect(esquemaPorcentajeDescuento.safeParse({ porcentaje }).success).toBe(false);
  });
});
