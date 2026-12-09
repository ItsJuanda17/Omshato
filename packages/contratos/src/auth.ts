import { z } from "zod";

import { limpiarLinea } from "./texto.js";

/**
 * El correo del administrador, limpio y en minúsculas: sin caracteres invisibles ni espacios de
 * más, para que "Admin@Omshato.com " y "admin@omshato.com" sean la misma cuenta. La contraseña
 * nunca se limpia: se usa tal como se escribió.
 */
export const correoAdministrador = z
  .string("Escribe tu correo.")
  .max(1000, "El correo es demasiado largo.")
  .transform((correo) => limpiarLinea(correo).toLowerCase())
  .pipe(z.string().min(1, "Escribe tu correo.").max(254, "El correo es demasiado largo."));

/** Largo mínimo de la contraseña nueva. Valor de referencia hasta que el cliente fije su política (TBD-17). */
export const LARGO_MINIMO_CONTRASENA = 10;
/** El hash admite hasta 4 KiB; 128 caracteres sobra y evita pedirle trabajo inútil al servidor. */
export const LARGO_MAXIMO_CONTRASENA = 128;

/** Las reglas de una contraseña nueva, las mismas al cambiarla y al restablecerla. */
const contrasenaNueva = z
  .string()
  .min(LARGO_MINIMO_CONTRASENA, `Debe tener al menos ${LARGO_MINIMO_CONTRASENA} caracteres`)
  .max(LARGO_MAXIMO_CONTRASENA, `No puede pasar de ${LARGO_MAXIMO_CONTRASENA} caracteres`);

/** CU-12: la contraseña actual para confirmar y una nueva, distinta de la actual. */
export const esquemaCambioContrasena = z
  .object({
    contrasenaActual: z
      .string()
      .min(1, "Escribe tu contraseña actual")
      .max(LARGO_MAXIMO_CONTRASENA),
    contrasenaNueva,
  })
  .refine((datos) => datos.contrasenaNueva !== datos.contrasenaActual, {
    path: ["contrasenaNueva"],
    message: "La contraseña nueva debe ser distinta de la actual",
  });

export type CambioContrasena = z.infer<typeof esquemaCambioContrasena>;

/** Pedir el enlace para recuperar la contraseña: el correo de la cuenta y la prueba de Turnstile. */
export const esquemaSolicitudRecuperacion = z.object({
  correo: correoAdministrador,
  // Opaco: solo se reenvía a Cloudflare, que lo valida.
  tokenTurnstile: z.string().max(2048).optional(),
});

export type SolicitudRecuperacion = z.infer<typeof esquemaSolicitudRecuperacion>;

/** Elegir la contraseña nueva con el código que llegó en el enlace del correo. */
export const esquemaRestablecerContrasena = z.object({
  token: z.string().min(20, "El enlace no es válido.").max(200, "El enlace no es válido."),
  contrasenaNueva,
});

export type RestablecerContrasena = z.infer<typeof esquemaRestablecerContrasena>;
