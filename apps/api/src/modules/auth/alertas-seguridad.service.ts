import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import nodemailer, { type Transporter } from "nodemailer";

import type { Env } from "../../config/env.schema.js";
import type { ContextoAcceso } from "./accesos.service.js";

interface Destinatario {
  nombre: string;
  correo: string;
}

const REMITENTE_POR_DEFECTO = "Omshato <alertas@omshato.com>";

const formatoFecha = new Intl.DateTimeFormat("es-CO", {
  dateStyle: "full",
  timeStyle: "short",
  timeZone: "America/Bogota",
});

/**
 * Avisa por correo al administrador de lo que toca su cuenta: un acceso desde un lugar donde no
 * había entrado, o un bloqueo por intentos fallidos. Sin `SMTP_URL` no envía nada y lo deja en
 * el log (sin datos personales); en ambos casos el acceso queda en el registro del panel.
 *
 * Nunca lanza: un fallo del correo no debe impedir entrar ni delatar nada a quien insiste. Los
 * textos son planos, porque la IP y el navegador los manda quien llama y no deben interpretarse.
 */
@Injectable()
export class AlertasSeguridadService {
  private readonly logger = new Logger(AlertasSeguridadService.name);
  private readonly transporte: Transporter | null;
  private readonly remitente: string;

  constructor(config: ConfigService<Env, true>) {
    const url = config.get("SMTP_URL", { infer: true });
    this.transporte = url ? nodemailer.createTransport(url) : null;
    this.remitente = config.get("CORREO_REMITENTE", { infer: true }) ?? REMITENTE_POR_DEFECTO;
  }

  accesoDesdeLugarNuevo(administrador: Destinatario, contexto: ContextoAcceso) {
    return this.enviar(administrador, "Nuevo inicio de sesión en el panel", [
      `Hola ${administrador.nombre},`,
      "",
      "Alguien inició sesión en el panel de administración de Omshato desde un lugar donde esta cuenta no había entrado antes.",
      "",
      ...this.detalle(contexto),
      "",
      "Si fuiste tú, no tienes que hacer nada.",
      'Si no reconoces este acceso, cambia tu contraseña ahora desde "Mi cuenta": al cambiarla se cierran todas las demás sesiones.',
    ]);
  }

  cuentaBloqueada(administrador: Destinatario, contexto: ContextoAcceso, minutos: number) {
    return this.enviar(administrador, "Tu cuenta del panel se bloqueó temporalmente", [
      `Hola ${administrador.nombre},`,
      "",
      `Hubo varios intentos fallidos de iniciar sesión en tu cuenta y quedó bloqueada durante ${minutos} minutos. Nadie entró: la contraseña no coincidió.`,
      "",
      ...this.detalle(contexto),
      "",
      "Si no fuiste tú, alguien está intentando adivinar tu contraseña. Revisa que sea larga y que no la uses en otros sitios.",
    ]);
  }

  private detalle({ ip, dispositivo }: ContextoAcceso) {
    return [
      `Fecha: ${formatoFecha.format(new Date())}`,
      `Dirección IP: ${ip ?? "desconocida"}`,
      `Dispositivo: ${dispositivo ?? "desconocido"}`,
    ];
  }

  private async enviar({ correo }: Destinatario, asunto: string, lineas: string[]) {
    if (!this.transporte) {
      this.logger.warn(`Alerta de seguridad sin enviar (SMTP_URL no está configurado): ${asunto}`);
      return;
    }
    try {
      await this.transporte.sendMail({
        from: this.remitente,
        to: correo,
        subject: `Omshato: ${asunto}`,
        text: lineas.join("\n"),
      });
    } catch (error) {
      this.logger.error(
        `No se pudo enviar la alerta "${asunto}": ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
