import { Injectable } from "@nestjs/common";

import { CorreoService } from "../../common/correo/correo.service.js";
import type { ContextoAcceso } from "./accesos.service.js";

interface Destinatario {
  nombre: string;
  correo: string;
}

const formatoFecha = new Intl.DateTimeFormat("es-CO", {
  dateStyle: "full",
  timeStyle: "short",
  timeZone: "America/Bogota",
});

/**
 * Avisa por correo al administrador de lo que toca su cuenta: un acceso desde un lugar donde no
 * había entrado, o un bloqueo por intentos fallidos. El envío lo hace `CorreoService`, que nunca
 * lanza: un fallo del correo no debe impedir entrar ni delatar nada a quien insiste.
 */
@Injectable()
export class AlertasSeguridadService {
  constructor(private readonly correo: CorreoService) {}

  accesoDesdeLugarNuevo(administrador: Destinatario, contexto: ContextoAcceso) {
    return this.correo.enviar({
      para: administrador.correo,
      asunto: "Nuevo inicio de sesión en el panel",
      texto: [
        `Hola ${administrador.nombre},`,
        "",
        "Alguien inició sesión en el panel de administración de Omshato desde un lugar donde esta cuenta no había entrado antes.",
        "",
        ...this.detalle(contexto),
        "",
        "Si fuiste tú, no tienes que hacer nada.",
        'Si no reconoces este acceso, cambia tu contraseña ahora desde "Mi cuenta": al cambiarla se cierran todas las demás sesiones.',
      ].join("\n"),
    });
  }

  cuentaBloqueada(administrador: Destinatario, contexto: ContextoAcceso, minutos: number) {
    return this.correo.enviar({
      para: administrador.correo,
      asunto: "Tu cuenta del panel se bloqueó temporalmente",
      texto: [
        `Hola ${administrador.nombre},`,
        "",
        `Hubo varios intentos fallidos de iniciar sesión en tu cuenta y quedó bloqueada durante ${minutos} minutos. Nadie entró: la contraseña no coincidió.`,
        "",
        ...this.detalle(contexto),
        "",
        "Si no fuiste tú, alguien está intentando adivinar tu contraseña. Revisa que sea larga y que no la uses en otros sitios.",
      ].join("\n"),
    });
  }

  private detalle({ ip, dispositivo }: ContextoAcceso) {
    return [
      `Fecha: ${formatoFecha.format(new Date())}`,
      `Dirección IP: ${ip ?? "desconocida"}`,
      `Dispositivo: ${dispositivo ?? "desconocido"}`,
    ];
  }
}
