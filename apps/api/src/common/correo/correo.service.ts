import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import nodemailer, { type Transporter } from "nodemailer";

import type { Env } from "../../config/env.schema.js";

const REMITENTE_POR_DEFECTO = "Omshato <alertas@omshato.com>";

export interface Correo {
  para: string | string[];
  asunto: string;
  /** Texto plano: lo que llega de los visitantes (nombre, IP, navegador) nunca se interpreta como HTML. */
  texto: string;
}

/**
 * El envío de correo por SMTP (`SMTP_URL`) para todo el API: alertas de seguridad, avisos de
 * pedidos y recuperación de contraseña. Sin `SMTP_URL` no envía nada y lo deja en el log (solo el
 * asunto, sin datos personales).
 *
 * `enviar` nunca lanza: un SMTP caído no debe tumbar un pedido ni un inicio de sesión. Devuelve
 * si el correo salió, para quien necesite decidir algo con eso.
 */
@Injectable()
export class CorreoService {
  private readonly logger = new Logger(CorreoService.name);
  private readonly transporte: Transporter | null;
  private readonly remitente: string;

  constructor(config: ConfigService<Env, true>) {
    const url = config.get("SMTP_URL", { infer: true });
    this.transporte = url
      ? nodemailer.createTransport({
          url,
          // Un servidor de correo lento no debe dejar colgada una tarea de fondo.
          connectionTimeout: 10_000,
          greetingTimeout: 10_000,
          socketTimeout: 20_000,
        })
      : null;
    this.remitente = config.get("CORREO_REMITENTE", { infer: true }) ?? REMITENTE_POR_DEFECTO;
  }

  get activo() {
    return this.transporte !== null;
  }

  async enviar({ para, asunto, texto }: Correo) {
    const destinatarios = Array.isArray(para) ? para : [para];
    if (!this.transporte) {
      this.logger.warn(`Correo sin enviar (SMTP_URL no está configurado): ${asunto}`);
      return false;
    }
    if (destinatarios.length === 0) {
      this.logger.warn(`Correo sin enviar (no hay a quién): ${asunto}`);
      return false;
    }
    try {
      await this.transporte.sendMail({
        from: this.remitente,
        to: destinatarios,
        subject: `Omshato: ${asunto}`,
        text: texto,
      });
      return true;
    } catch (error) {
      this.logger.error(
        `No se pudo enviar "${asunto}": ${error instanceof Error ? error.message : String(error)}`,
      );
      return false;
    }
  }
}
