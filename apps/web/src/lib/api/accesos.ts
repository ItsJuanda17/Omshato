import "server-only";

import { llamarApi } from "@/lib/api/cliente";

export type ResultadoAcceso = "EXITOSO" | "CREDENCIALES" | "BLOQUEADA";

/** Un intento de iniciar sesión sobre la cuenta del administrador. */
export interface AccesoAdministrador {
  id: number;
  resultado: ResultadoAcceso;
  ip: string | null;
  dispositivo: string | null;
  fecha: string;
}

/**
 * Los últimos intentos de inicio de sesión sobre la cuenta. Es información de apoyo: si el API
 * no responde, devuelve una lista vacía en lugar de tumbar la pantalla de la cuenta.
 */
export async function leerAccesosRecientes(): Promise<AccesoAdministrador[]> {
  const respuesta = await llamarApi<{ accesos: AccesoAdministrador[] }>("/auth/accesos", {
    conSesion: true,
  });
  return respuesta.ok ? respuesta.dato.accesos : [];
}
