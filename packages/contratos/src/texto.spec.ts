import { describe, expect, it } from "vitest";

import { correoAdministrador } from "./auth.js";
import { esquemaEnlaces } from "./contacto.js";
import {
  barrioEntrega,
  direccionEntrega,
  informacionAdicionalEntrega,
  nombreComprador,
} from "./pedidos.js";
import { identificador, limpiarBloque, limpiarLinea, textoLinea } from "./texto.js";

describe("limpiarLinea", () => {
  it("recorta y junta los espacios, tabuladores y saltos de línea", () => {
    expect(limpiarLinea("  Ana \t  María\n\nPérez  ")).toBe("Ana María Pérez");
  });

  it("quita los caracteres invisibles y de control", () => {
    expect(limpiarLinea("An​a‍﻿ Mar\u0000ía\u0007")).toBe("Ana María");
  });

  it("quita las marcas de dirección de texto que disfrazan lo escrito", () => {
    expect(limpiarLinea("abc‮def⁦ghi⁩")).toBe("abcdefghi");
  });

  it("deja un solo carácter para la misma letra (NFC)", () => {
    const descompuesta = "María";
    expect(limpiarLinea(descompuesta)).toBe("María");
    expect(limpiarLinea(descompuesta)).toHaveLength(5);
  });

  it("trata el espacio de no separación como un espacio", () => {
    expect(limpiarLinea("Calle 10")).toBe("Calle 10");
  });
});

describe("limpiarBloque", () => {
  it("conserva los saltos de línea, con una sola línea en blanco como máximo", () => {
    expect(limpiarBloque("Casa  blanca \r\n\r\n\r\n\r\npiso 3​")).toBe("Casa blanca\n\npiso 3");
  });

  it("también convierte los separadores de línea raros en saltos normales", () => {
    expect(limpiarBloque("a b c")).toBe("a\nb\nc");
  });
});

describe("nombreComprador", () => {
  it.each(["Ana María Pérez", "José Ángel Núñez", "O'Neil", "Ana-Lucía de la O.", "Zoë Müller"])(
    "acepta %s",
    (nombre) => {
      expect(nombreComprador.safeParse(nombre).success).toBe(true);
    },
  );

  it("devuelve el nombre limpio", () => {
    expect(nombreComprador.parse("  Ana​   María\tPérez ")).toBe("Ana María Pérez");
  });

  it.each([
    "<script>alert(1)</script>",
    "Ana 123",
    "Ana; DROP TABLE pedido;--",
    "Ana\"'><img src=x onerror=alert(1)>",
    "1Ana",
    "Ana@correo.com",
    "Ana{{7*7}}",
    "😀",
  ])("rechaza %j", (nombre) => {
    expect(nombreComprador.safeParse(nombre).success).toBe(false);
  });

  it("rechaza un nombre vacío o solo de invisibles", () => {
    expect(nombreComprador.safeParse("").success).toBe(false);
    expect(nombreComprador.safeParse(" ​\t ").success).toBe(false);
  });

  it("rechaza lo que no es texto", () => {
    expect(nombreComprador.safeParse(undefined).success).toBe(false);
    expect(nombreComprador.safeParse(123).success).toBe(false);
    expect(nombreComprador.safeParse({ toString: () => "Ana" }).success).toBe(false);
    expect(nombreComprador.safeParse(["Ana"]).success).toBe(false);
  });

  it("rechaza un texto gigante sin procesarlo", () => {
    expect(nombreComprador.safeParse("a".repeat(1_000_000)).success).toBe(false);
  });
});

describe("direccionEntrega y barrioEntrega", () => {
  it.each([
    "Cra 49A # 48-87",
    "Calle 10 No. 20-30",
    "Km 3 vía Cali-Jamundí",
    "Mz 5 Cs 12 (frente al parque)",
    "Av. 6N # 25-40, local 2",
    "Diagonal 5ª #10/20",
  ])("acepta la dirección %s", (direccion) => {
    expect(direccionEntrega.safeParse(direccion).success).toBe(true);
  });

  it.each([
    "<b>Calle 1</b>",
    "Calle 1; DROP TABLE pedido",
    "Calle 1 `ls`",
    'Calle 1 "x"',
    "Calle 1 $(whoami)",
    "Calle 1 \\ 2",
    "Calle 1 = 2",
    '=HYPERLINK("http://malo")',
  ])("rechaza la dirección %j", (direccion) => {
    expect(direccionEntrega.safeParse(direccion).success).toBe(false);
  });

  it("limpia lo que acepta", () => {
    expect(direccionEntrega.parse("  Cra   49A​ # 48-87 ")).toBe("Cra 49A # 48-87");
  });

  it.each(["Ciudad Córdoba", "El Poblado - Sector 3", "Urb. La Esmeralda", "20 de Julio"])(
    "acepta el barrio %s",
    (barrio) => {
      expect(barrioEntrega.safeParse(barrio).success).toBe(true);
    },
  );

  it.each(["<img src=x>", "Laureles; --", "Barrio #1", "Laureles@x"])(
    "rechaza el barrio %j",
    (barrio) => {
      expect(barrioEntrega.safeParse(barrio).success).toBe(false);
    },
  );
});

describe("informacionAdicionalEntrega", () => {
  it("acepta texto libre con saltos de línea y lo deja limpio", () => {
    expect(informacionAdicionalEntrega.parse("  Casa,  piso 03\n\n\n\nde color blanco  ")).toBe(
      "Casa, piso 03\n\nde color blanco",
    );
  });

  it("no admite los símbolos de las etiquetas HTML", () => {
    const resultado = informacionAdicionalEntrega.safeParse("<script>alert(1)</script>");
    expect(resultado.success).toBe(false);
    expect(resultado.error?.issues[0]?.message).toContain("< ni >");
  });
});

describe("textoLinea", () => {
  it("mide el largo después de limpiar, no antes", () => {
    const texto = textoLinea({ max: 5, mensajeMax: "largo" });
    expect(texto.safeParse("ab​​​cd").success).toBe(true);
    expect(texto.safeParse("abcdef").success).toBe(false);
  });

  it("sin mensaje de vacío admite el texto en blanco", () => {
    expect(textoLinea({ max: 5, mensajeMax: "largo" }).parse("  ​ ")).toBe("");
  });
});

describe("identificador", () => {
  it.each([1, 42, 2_147_483_647])("acepta %i", (id) => {
    expect(identificador.safeParse(id).success).toBe(true);
  });

  it.each([0, -1, 1.5, 2_147_483_648, 99_999_999_999, Number.NaN, Infinity, "5", null])(
    "rechaza %j",
    (id) => {
      expect(identificador.safeParse(id).success).toBe(false);
    },
  );
});

describe("correoAdministrador", () => {
  it("lo deja en minúsculas y sin espacios ni caracteres invisibles", () => {
    expect(correoAdministrador.parse("  Admin@Omshato.COM ​")).toBe("admin@omshato.com");
  });

  it("rechaza uno vacío o demasiado largo", () => {
    expect(correoAdministrador.safeParse("  ").success).toBe(false);
    expect(correoAdministrador.safeParse(`${"a".repeat(250)}@x.co`).success).toBe(false);
  });
});

describe("enlaces de contacto: direcciones de perfil", () => {
  const base = {
    whatsapp: { valor: "", activo: false },
    instagram: { valor: "", activo: false },
    tiktok: { valor: "", activo: false },
  };
  const instagram = (valor: string) =>
    esquemaEnlaces.safeParse({ ...base, instagram: { valor, activo: true } }).success;
  const tiktok = (valor: string) =>
    esquemaEnlaces.safeParse({ ...base, tiktok: { valor, activo: true } }).success;

  it.each([
    "https://www.instagram.com/omsha_to/",
    "https://instagram.com/omsha_to",
    "https://l.instagram.com/?u=x",
  ])("acepta %s", (url) => {
    expect(instagram(url)).toBe(true);
  });

  it.each([
    "http://www.instagram.com/omsha_to",
    "javascript:alert(1)//instagram.com/",
    "https://sitio-malo.com/?x=instagram.com/",
    "https://instagram.com.sitio-malo.com/omsha_to",
    "https://sitio-malo.com/instagram.com/omsha_to",
    "https://usuario:clave@www.instagram.com/omsha_to",
    "https://www.instagram.com/omsha to",
    "https://www.instagram.com/<script>",
    "https://notinstagram.com/omsha_to",
    "ftp://www.instagram.com/x",
    "www.instagram.com/omsha_to",
  ])("rechaza %s", (url) => {
    expect(instagram(url)).toBe(false);
  });

  it("aplica lo mismo a TikTok", () => {
    expect(tiktok("https://www.tiktok.com/@omsha_to")).toBe(true);
    expect(tiktok("https://sitio-malo.com/?r=tiktok.com/@x")).toBe(false);
    expect(tiktok("https://www.instagram.com/omsha_to")).toBe(false);
  });
});
