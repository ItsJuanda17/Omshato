import { z } from "zod";

/**
 * Sanitización y validación de los textos que entran por formularios. El API aplica estas reglas
 * (la del servidor es la que cuenta) y los formularios las reutilizan para adelantar los
 * mensajes, así que ambos limpian y validan igual.
 *
 * Primero se LIMPIA (normalización, caracteres invisibles o de control, espacios) y después se
 * VALIDA el resultado (largo, caracteres permitidos). Lo que se guarda es siempre lo limpio.
 */

/**
 * Caracteres que no tienen por qué llegar a la base ni a una pantalla: controles C0 y C1 (salvo
 * tabulador y salto de línea, que se tratan aparte), espacios de ancho cero, marcas de dirección
 * de texto (que sirven para disfrazar texto, "Trojan Source"), el guion blando y los
 * caracteres de formato invisibles.
 */
const INVISIBLES =
  // eslint-disable-next-line no-control-regex
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F­؜᠎​-‏‪-‮⁠-⁯﻿￹-￻]/gu;

/** Lo máximo que se procesa de una entrada, para no gastar tiempo en textos gigantes. */
const factorDeEntrada = 4;

/**
 * Un texto de una sola línea: normaliza (NFC, para que "é" sea siempre el mismo carácter), quita
 * los caracteres invisibles y de control, vuelve cualquier espacio o salto de línea un solo
 * espacio y recorta los extremos.
 */
export function limpiarLinea(texto: string) {
  return texto.normalize("NFC").replace(INVISIBLES, "").replace(/\s+/gu, " ").trim();
}

/**
 * Un texto de varias líneas: igual que `limpiarLinea`, pero conserva los saltos de línea (no más
 * de una línea en blanco seguida) y limpia los espacios de cada línea.
 */
export function limpiarBloque(texto: string) {
  return texto
    .normalize("NFC")
    .replace(/\r\n?|\u2028|\u2029/gu, "\n")
    .replace(INVISIBLES, "")
    .split("\n")
    .map((linea) => linea.replace(/\s+/gu, " ").trim())
    .join("\n")
    .replace(/\n{3,}/gu, "\n\n")
    .trim();
}

/** Los símbolos de las etiquetas HTML no tienen cabida en estos textos. */
export const MENSAJE_SIN_ETIQUETAS = "No uses los símbolos < ni >.";
const sinEtiquetas = (texto: string) => !/[<>]/u.test(texto);

interface ReglasTexto {
  max: number;
  mensajeMax: string;
  /** Si se da, el texto es obligatorio y este es el mensaje cuando queda vacío. */
  mensajeVacio?: string;
  /** Caracteres permitidos, para campos con forma conocida (un nombre, una dirección). */
  permitido?: RegExp;
  mensajePermitido?: string;
}

function validar(reglas: ReglasTexto) {
  let texto = z.string();
  if (reglas.mensajeVacio) {
    texto = texto.min(1, reglas.mensajeVacio);
  }
  texto = texto.max(reglas.max, reglas.mensajeMax);
  const sinSimbolos = texto.refine(sinEtiquetas, MENSAJE_SIN_ETIQUETAS);
  return reglas.permitido
    ? sinSimbolos.regex(
        reglas.permitido,
        reglas.mensajePermitido ?? "Hay caracteres que no podemos aceptar.",
      )
    : sinSimbolos;
}

function entrada(reglas: ReglasTexto) {
  return z.string("Escribe un texto.").max(reglas.max * factorDeEntrada, reglas.mensajeMax);
}

/**
 * Texto de una línea. Con `mensajeVacio` es obligatorio; sin él puede quedar en blanco, y el
 * resultado es un texto vacío (el API lo guarda como nulo).
 */
export function textoLinea(reglas: ReglasTexto) {
  return entrada(reglas).transform(limpiarLinea).pipe(validar(reglas));
}

/** Texto de varias líneas, con las mismas opciones que `textoLinea`. */
export function textoBloque(reglas: ReglasTexto) {
  return entrada(reglas).transform(limpiarBloque).pipe(validar(reglas));
}

/**
 * Un texto opcional que el API guarda como nulo cuando llega vacío o ausente. Se aplica sobre un
 * `textoLinea` o un `textoBloque` sin `mensajeVacio`.
 */
export function opcionalANulo<T extends z.ZodType<string>>(texto: T) {
  return texto.nullish().transform((valor) => valor || null);
}

/** Un identificador de la base: entero positivo que cabe en `INTEGER`, para no llegar a un 500. */
export const ID_MAXIMO = 2_147_483_647;
export const identificador = z
  .number("El identificador no es válido.")
  .int("El identificador no es válido.")
  .positive("El identificador no es válido.")
  .max(ID_MAXIMO, "El identificador no es válido.");

/**
 * Letras de cualquier idioma, con sus tildes y marcas, y los signos que llevan los nombres:
 * espacio, apóstrofe, punto y guion. Debe empezar por una letra.
 */
export const PATRON_NOMBRE_PERSONA = /^\p{L}[\p{L}\p{M} '’.-]*$/u;

/** Una dirección colombiana: letras, números y `# - . , / ° º ª ' : ( )`. */
export const PATRON_DIRECCION = /^[\p{L}\p{M}\p{N} #°ºª'’.,:/()-]+$/u;

/** Un barrio: letras, números y `. , - ' ( ) /`. */
export const PATRON_BARRIO = /^[\p{L}\p{M}\p{N} '’.,()/-]+$/u;
