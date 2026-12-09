import { createHash, randomBytes } from "node:crypto";

import { PasswordHasher, SessionService } from "@nestjs/authentication";
import { BadRequestException, Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import { LessThan, Repository } from "typeorm";

import { TurnstileService } from "../../common/captcha/turnstile.service.js";
import { CorreoService } from "../../common/correo/correo.service.js";
import type { Env } from "../../config/env.schema.js";
import { normalizarCorreo } from "./auth.service.js";
import { Administrador } from "./entities/administrador.entity.js";
import { RecuperacionContrasena } from "./entities/recuperacion-contrasena.entity.js";

/** Cuánto vive un enlace. Corto: es una llave a la cuenta que viaja por correo. */
export const MINUTOS_VALIDEZ_ENLACE = 30;
/** Entre un enlace y el siguiente para la misma cuenta, para que nadie use esto para llenar un buzón. */
const SEGUNDOS_ENTRE_ENLACES = 60;
const MS_POR_MINUTO = 60_000;

/** El hash con el que se guarda y se busca un código: el código en sí nunca llega a la base. */
export function hashDeCodigo(codigo: string) {
  return createHash("sha256").update(codigo).digest("hex");
}

/**
 * Recuperar la contraseña del panel por correo.
 *
 * - `solicitar` nunca revela si el correo existe: responde igual en los dos casos, y lo único
 *   distinto (mandar el correo) pasa en segundo plano.
 * - El código es aleatorio de 256 bits, se guarda solo su hash, vence a los 30 minutos y sirve
 *   una sola vez. Pedir un enlace nuevo deja sin efecto los anteriores.
 * - `restablecer` cambia la contraseña, levanta el bloqueo por intentos y cierra todas las
 *   sesiones de la cuenta: quien la tuviera abierta con la clave vieja queda fuera.
 */
@Injectable()
export class RecuperacionService {
  private readonly logger = new Logger(RecuperacionService.name);
  private readonly origen: string;
  private readonly produccion: boolean;

  constructor(
    @InjectRepository(Administrador) private readonly administradores: Repository<Administrador>,
    @InjectRepository(RecuperacionContrasena)
    private readonly enlaces: Repository<RecuperacionContrasena>,
    private readonly turnstile: TurnstileService,
    private readonly correo: CorreoService,
    private readonly hasher: PasswordHasher,
    private readonly sesiones: SessionService,
    config: ConfigService<Env, true>,
  ) {
    this.origen = config.get("CORS_ORIGIN", { infer: true }).replace(/\/$/, "");
    this.produccion = config.get("NODE_ENV", { infer: true }) === "production";
  }

  async solicitar(correo: string, tokenTurnstile: string | undefined, ip: string | undefined) {
    await this.turnstile.verificar(tokenTurnstile, ip);

    const administrador = await this.administradores.findOneBy({
      correo: normalizarCorreo(correo),
    });
    if (administrador) {
      // En segundo plano: que el correo tarde (o falle) no delata que la cuenta existe.
      void this.enviarEnlace(administrador).catch((error: unknown) => {
        this.logger.error(
          `No se pudo preparar el enlace de recuperación: ${error instanceof Error ? error.message : String(error)}`,
        );
      });
    }
    void this.borrarVencidos();
  }

  async restablecer(codigo: string, contrasenaNueva: string) {
    const idAdministrador = await this.enlaces.manager.transaction(async (manager) => {
      // Bloquea la fila: si el mismo enlace llega dos veces a la vez, solo uno lo consume.
      const enlace = await manager.findOne(RecuperacionContrasena, {
        where: { tokenHash: hashDeCodigo(codigo) },
        lock: { mode: "pessimistic_write" },
      });
      if (!enlace || enlace.fechaUsado || enlace.fechaExpira.getTime() <= Date.now()) {
        throw new BadRequestException(
          "Este enlace ya no sirve: venció o ya se usó. Pide uno nuevo.",
          { errorCode: "ENLACE_INVALIDO" },
        );
      }

      const ahora = new Date();
      // Todos los enlaces pendientes de la cuenta quedan gastados, no solo este.
      await manager
        .createQueryBuilder()
        .update(RecuperacionContrasena)
        .set({ fechaUsado: ahora })
        .where("id_administrador = :id AND fecha_usado IS NULL", { id: enlace.idAdministrador })
        .execute();
      await manager.update(
        Administrador,
        { id: enlace.idAdministrador },
        {
          contrasenaHash: await this.hasher.hash(contrasenaNueva),
          intentosFallidos: 0,
          bloqueadoHasta: null,
        },
      );
      return enlace.idAdministrador;
    });

    await this.sesiones.revokeAll(String(idAdministrador));

    const administrador = await this.administradores.findOneBy({ id: idAdministrador });
    if (administrador) {
      void this.correo.enviar({
        para: administrador.correo,
        asunto: "Tu contraseña del panel cambió",
        texto: [
          `Hola ${administrador.nombre},`,
          "",
          "La contraseña de tu cuenta del panel de Omshato se restableció con un enlace enviado a este correo, y se cerraron todas las sesiones abiertas.",
          "",
          "Si fuiste tú, no tienes que hacer nada.",
          "Si no fuiste tú, alguien tiene acceso a este buzón: cambia también la contraseña de tu correo y vuelve a restablecer la del panel.",
        ].join("\n"),
      });
    }
  }

  private async enviarEnlace(administrador: Administrador) {
    const ultimo = await this.enlaces.findOne({
      where: { idAdministrador: administrador.id },
      order: { fechaCreacion: "DESC" },
    });
    if (ultimo && Date.now() - ultimo.fechaCreacion.getTime() < SEGUNDOS_ENTRE_ENLACES * 1000) {
      return;
    }

    const codigo = randomBytes(32).toString("base64url");
    const ahora = new Date();
    // Un enlace nuevo reemplaza a los anteriores: solo el último sirve.
    await this.enlaces
      .createQueryBuilder()
      .update()
      .set({ fechaUsado: ahora })
      .where("id_administrador = :id AND fecha_usado IS NULL", { id: administrador.id })
      .execute();
    await this.enlaces.insert({
      idAdministrador: administrador.id,
      tokenHash: hashDeCodigo(codigo),
      fechaExpira: new Date(ahora.getTime() + MINUTOS_VALIDEZ_ENLACE * MS_POR_MINUTO),
    });

    const enlace = `${this.origen}/admin/restablecer?token=${codigo}`;
    const enviado = await this.correo.enviar({
      para: administrador.correo,
      asunto: "Recupera tu contraseña del panel",
      texto: [
        `Hola ${administrador.nombre},`,
        "",
        "Pediste cambiar la contraseña de tu cuenta del panel de Omshato. Entra a este enlace para elegir una nueva:",
        "",
        enlace,
        "",
        `El enlace sirve una sola vez y vence en ${MINUTOS_VALIDEZ_ENLACE} minutos.`,
        "Si no lo pediste tú, ignora este correo: tu contraseña sigue igual.",
      ].join("\n"),
    });
    // Sin correo configurado, en desarrollo el enlace sale por la consola para poder probar el flujo.
    // En producción nunca: un enlace en un log es una llave a la cuenta.
    if (!enviado && !this.produccion && !this.correo.activo) {
      this.logger.warn(`Enlace de recuperación (solo desarrollo): ${enlace}`);
    }
  }

  private async borrarVencidos() {
    try {
      await this.enlaces.delete({
        fechaExpira: LessThan(new Date(Date.now() - 24 * 60 * MS_POR_MINUTO)),
      });
    } catch (error) {
      this.logger.warn(
        `No se pudieron limpiar los enlaces vencidos: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
