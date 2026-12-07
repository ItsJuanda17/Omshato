import {
  correoAdministrador,
  esquemaCambioContrasena,
  esquemaRestablecerContrasena,
} from "@omshato/contratos";
import { z } from "zod";

export const esquemaInicioSesion = z.object({
  correo: correoAdministrador.pipe(z.email("Escribe un correo válido.")),
  contrasena: z.string().min(1, "Escribe tu contraseña."),
});

export type DatosInicioSesion = z.infer<typeof esquemaInicioSesion>;

/**
 * El formulario de cambio de contraseña pide además repetir la nueva. Las reglas de fondo
 * (largo, distinta de la actual) son las de `@omshato/contratos`, las mismas que aplica el API.
 */
export const esquemaFormularioCambioContrasena = z
  .object({
    contrasenaActual: z.string(),
    contrasenaNueva: z.string(),
    confirmacion: z.string().min(1, "Repite la contraseña nueva"),
  })
  .superRefine((datos, ctx) => {
    const reglas = esquemaCambioContrasena.safeParse({
      contrasenaActual: datos.contrasenaActual,
      contrasenaNueva: datos.contrasenaNueva,
    });
    if (!reglas.success) {
      for (const problema of reglas.error.issues) {
        ctx.addIssue({ code: "custom", path: problema.path, message: problema.message });
      }
    }
    if (datos.confirmacion && datos.confirmacion !== datos.contrasenaNueva) {
      ctx.addIssue({
        code: "custom",
        path: ["confirmacion"],
        message: "Las contraseñas no coinciden",
      });
    }
  });

export type DatosCambioContrasena = z.infer<typeof esquemaFormularioCambioContrasena>;

export const esquemaFormularioRecuperar = z.object({
  correo: correoAdministrador.pipe(z.email("Escribe un correo válido.")),
});

export type DatosRecuperar = z.infer<typeof esquemaFormularioRecuperar>;

/**
 * El formulario para elegir la contraseña nueva pide repetirla. El largo es el mismo de
 * `@omshato/contratos`, el que aplica el API.
 */
export const esquemaFormularioRestablecer = z
  .object({
    contrasenaNueva: z.string(),
    confirmacion: z.string().min(1, "Repite la contraseña nueva"),
  })
  .superRefine((datos, ctx) => {
    const reglas = esquemaRestablecerContrasena.shape.contrasenaNueva.safeParse(
      datos.contrasenaNueva,
    );
    if (!reglas.success) {
      ctx.addIssue({
        code: "custom",
        path: ["contrasenaNueva"],
        message: reglas.error.issues[0]?.message ?? "Revisa la contraseña",
      });
    }
    if (datos.confirmacion && datos.confirmacion !== datos.contrasenaNueva) {
      ctx.addIssue({
        code: "custom",
        path: ["confirmacion"],
        message: "Las contraseñas no coinciden",
      });
    }
  });

export type DatosRestablecer = z.infer<typeof esquemaFormularioRestablecer>;
