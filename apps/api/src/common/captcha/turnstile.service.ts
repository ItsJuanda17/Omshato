import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

import type { Env } from "../../config/env.schema.js";

const URL_VERIFICACION = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const TIEMPO_MAXIMO_MS = 5_000;

const MENSAJE_INVALIDO = "No pudimos comprobar que eres una persona. Inténtalo de nuevo.";
const MENSAJE_NO_DISPONIBLE =
  "No pudimos hacer la comprobación de seguridad en este momento. Inténtalo de nuevo en unos minutos.";

/**
 * Comprueba con Cloudflare Turnstile que la solicitud viene de una persona y no de un bot. El
 * navegador resuelve el reto y entrega un token de un solo uso; aquí se valida con la clave
 * secreta, que nunca sale del servidor.
 *
 * Sin `TURNSTILE_SECRET` no se comprueba nada (desarrollo y pruebas). En producción el entorno
 * no deja arrancar sin ella. Si Cloudflare no responde, la solicitud se rechaza: es mejor no
 * dejar entrar a alguien que dejar sin comprobar a un bot.
 */
@Injectable()
export class TurnstileService {
  private readonly logger = new Logger(TurnstileService.name);
  private readonly secreto?: string;

  constructor(config: ConfigService<Env, true>) {
    this.secreto = config.get("TURNSTILE_SECRET", { infer: true });
  }

  get activo() {
    return Boolean(this.secreto);
  }

  async verificar(token: string | undefined, ip?: string) {
    if (!this.secreto) {
      return;
    }
    if (!token) {
      throw new BadRequestException(MENSAJE_INVALIDO, { errorCode: "CAPTCHA_INVALIDO" });
    }

    const cuerpo = new URLSearchParams({ secret: this.secreto, response: token });
    if (ip) {
      cuerpo.set("remoteip", ip);
    }

    let resultado: { success?: boolean; "error-codes"?: string[] };
    try {
      const respuesta = await fetch(URL_VERIFICACION, {
        method: "POST",
        body: cuerpo,
        signal: AbortSignal.timeout(TIEMPO_MAXIMO_MS),
      });
      if (!respuesta.ok) {
        throw new Error(`Cloudflare respondió ${respuesta.status}`);
      }
      resultado = (await respuesta.json()) as typeof resultado;
    } catch (error) {
      this.logger.error(
        `No se pudo consultar a Turnstile: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new ServiceUnavailableException(MENSAJE_NO_DISPONIBLE, {
        errorCode: "CAPTCHA_NO_DISPONIBLE",
      });
    }

    if (resultado.success !== true) {
      // Los códigos ("timeout-or-duplicate", "invalid-input-response"…) no llevan datos personales.
      this.logger.warn(
        `Turnstile rechazó el token: ${(resultado["error-codes"] ?? []).join(", ")}`,
      );
      throw new BadRequestException(MENSAJE_INVALIDO, { errorCode: "CAPTCHA_INVALIDO" });
    }
  }
}
