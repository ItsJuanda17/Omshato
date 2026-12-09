import { correoAdministrador, LARGO_MAXIMO_CONTRASENA } from "@omshato/contratos";
import { z } from "zod";

// La contraseña nueva y su largo los comparte el front desde `@omshato/contratos`.
export {
  type CambioContrasena,
  esquemaCambioContrasena,
  esquemaRestablecerContrasena,
  esquemaSolicitudRecuperacion,
  type RestablecerContrasena,
  type SolicitudRecuperacion,
  LARGO_MAXIMO_CONTRASENA,
  LARGO_MINIMO_CONTRASENA,
} from "@omshato/contratos";

export const esquemaInicioSesion = z.object({
  // Limpio y en minúsculas; sin reglas de formato: un correo mal escrito falla como credencial.
  correo: correoAdministrador,
  // Sin reglas de formato: una contraseña mal escrita debe fallar como credencial, no como dato.
  contrasena: z.string().min(1, "Escribe tu contraseña").max(LARGO_MAXIMO_CONTRASENA),
  // El token que entrega el widget de Turnstile (hasta 2048 caracteres según Cloudflare). No se
  // limpia: es opaco y solo se reenvía a Cloudflare, que lo valida.
  tokenTurnstile: z.string().max(2048).optional(),
});

export type InicioSesion = z.infer<typeof esquemaInicioSesion>;
