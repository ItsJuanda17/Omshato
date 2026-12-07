import { z } from "zod";

import {
  identificador,
  opcionalANulo,
  PATRON_BARRIO,
  PATRON_DIRECCION,
  PATRON_NOMBRE_PERSONA,
  textoBloque,
  textoLinea,
} from "./texto.js";
import { CODIGOS_ESTADO_PEDIDO } from "./tipos.js";

/**
 * Reglas del pedido sin registro (REQ-PED-2 a REQ-PED-6). El formulario y el API usan
 * las mismas, porque la validación del servidor es la que cuenta y la del navegador solo
 * adelanta los mensajes.
 */

export const nombreComprador = textoLinea({
  mensajeVacio: "Escribe tu nombre y apellidos.",
  max: 120,
  mensajeMax: "El nombre es demasiado largo. Usa máximo 120 caracteres.",
  permitido: PATRON_NOMBRE_PERSONA,
  mensajePermitido:
    "Escribe tu nombre con letras. Solo se admiten espacios, apóstrofes, puntos y guiones.",
});

// REQ-PED-3: solo dígitos y 10 de longitud, propio de un celular colombiano (TBD-21).
export const telefonoComprador = z
  .string()
  .regex(/^\d{10}$/, "Escribe un celular colombiano de 10 dígitos, solo números.");

/** La calle y el número, por ejemplo "Cra 49A # 48-87". El barrio y los detalles van aparte. */
export const direccionEntrega = textoLinea({
  mensajeVacio: "Escribe la dirección de entrega.",
  max: 150,
  mensajeMax: "La dirección es demasiado larga. Usa máximo 150 caracteres.",
  permitido: PATRON_DIRECCION,
  mensajePermitido:
    "La dirección tiene caracteres que no podemos aceptar. Usa letras, números y los símbolos # - . , / °",
});

export const barrioEntrega = textoLinea({
  mensajeVacio: "Escribe el barrio.",
  max: 100,
  mensajeMax: "El barrio es demasiado largo. Usa máximo 100 caracteres.",
  permitido: PATRON_BARRIO,
  mensajePermitido:
    "El barrio tiene caracteres que no podemos aceptar. Usa letras, números y los símbolos . , - ' ( ) /",
});

/** Opcional: casa o apartamento, piso, color de la fachada. Vacío significa que no hay nada. */
export const informacionAdicionalEntrega = textoBloque({
  max: 250,
  mensajeMax: "La información adicional es demasiado larga. Usa máximo 250 caracteres.",
});

export const MENSAJE_ACEPTAR_POLITICA =
  "Debes aceptar la política de tratamiento de datos personales para continuar.";

// REQ-PED-6: sin aceptar la política no hay pedido. El servidor pone la fecha, no el cliente.
export const aceptaPolitica = z.literal(true, MENSAJE_ACEPTAR_POLITICA);

/** REQ-GPE-6: cancelar exige un motivo breve. */
export const motivoCancelacion = textoLinea({
  mensajeVacio: "Escribe el motivo de la cancelación.",
  max: 250,
  mensajeMax: "El motivo es demasiado largo. Usa máximo 250 caracteres.",
});

/** REQ-GPE-11: nota interna de un pedido. */
export const textoNota = textoBloque({
  mensajeVacio: "Escribe la nota antes de guardarla.",
  max: 1000,
  mensajeMax: "La nota es demasiado larga. Usa máximo 1000 caracteres.",
});

/** Lo que recibe el API para registrar un pedido. */
export const esquemaNuevoPedido = z.object({
  idReloj: identificador,
  nombreComprador,
  telefonoComprador,
  idCiudad: identificador,
  direccion: direccionEntrega,
  barrio: barrioEntrega,
  /** Un texto vacío o ausente se guarda como nulo. */
  informacionAdicional: opcionalANulo(informacionAdicionalEntrega),
  aceptaPolitica,
  /** Evita registrar dos veces el mismo envío (REQ-PED-12). Lo genera el navegador. */
  claveIdempotencia: z
    .string()
    .min(8, "La clave de envío no es válida.")
    .max(64, "La clave de envío no es válida.")
    .regex(/^[\w-]+$/, "La clave de envío no es válida."),
});

export type NuevoPedido = z.infer<typeof esquemaNuevoPedido>;

/** REQ-GPE-5 y REQ-GPE-6: cambiar el estado; cancelar exige un motivo breve. */
export const esquemaCambioEstado = z
  .object({
    estado: z.enum(CODIGOS_ESTADO_PEDIDO),
    motivo: textoLinea({
      max: 250,
      mensajeMax: "El motivo es demasiado largo. Usa máximo 250 caracteres.",
    }).nullish(),
  })
  .superRefine((datos, contexto) => {
    if (datos.estado === "CANCELADO" && !datos.motivo) {
      contexto.addIssue({
        code: "custom",
        path: ["motivo"],
        message: "Escribe el motivo de la cancelación.",
      });
    }
  });

export type CambioEstado = z.infer<typeof esquemaCambioEstado>;

export const esquemaNota = z.object({ texto: textoNota });

export type NuevaNota = z.infer<typeof esquemaNota>;
