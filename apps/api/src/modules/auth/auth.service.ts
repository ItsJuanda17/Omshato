import { PasswordHasher, SessionService, SignInService } from "@nestjs/authentication";
import {
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";

import { TurnstileService } from "../../common/captcha/turnstile.service.js";
import type { Env } from "../../config/env.schema.js";
import { type ContextoAcceso, AccesosService } from "./accesos.service.js";
import type { AdministradorActual } from "./administrador-actual.js";
import { AlertasSeguridadService } from "./alertas-seguridad.service.js";
import type { InicioSesion } from "./auth.schemas.js";
import { Administrador } from "./entities/administrador.entity.js";

const MS_POR_MINUTO = 60_000;

/** Lo que el front puede ver de una cuenta: nunca el hash ni el estado del bloqueo. */
function publico({ id, nombre, correo }: Administrador): AdministradorActual {
  return { id, nombre, correo };
}

/** Normaliza el correo para que `Admin@Omshato.com ` y `admin@omshato.com` sean la misma cuenta. */
export function normalizarCorreo(correo: string) {
  return correo.trim().toLowerCase();
}

@Injectable()
export class AuthService {
  private readonly maxIntentos: number;
  private readonly minutosBloqueo: number;

  constructor(
    @InjectRepository(Administrador) private readonly administradores: Repository<Administrador>,
    private readonly hasher: PasswordHasher,
    private readonly sesiones: SessionService,
    private readonly inicioSesion: SignInService,
    private readonly turnstile: TurnstileService,
    private readonly accesos: AccesosService,
    private readonly alertas: AlertasSeguridadService,
    config: ConfigService<Env, true>,
  ) {
    this.maxIntentos = config.get("AUTH_MAX_INTENTOS", { infer: true });
    this.minutosBloqueo = config.get("AUTH_BLOQUEO_MINUTOS", { infer: true });
  }

  /**
   * Inicia la sesión del administrador. Primero comprueba que quien llama es una persona
   * (Turnstile), así un bot no gasta intentos de la cuenta; luego las credenciales; y deja
   * constancia del acceso. Si la cuenta entra desde una IP donde no había entrado, le avisa por correo.
   */
  async iniciarSesion(datos: InicioSesion, contexto: ContextoAcceso) {
    await this.turnstile.verificar(datos.tokenTurnstile, contexto.ip);
    const administrador = await this.verificarCredenciales(
      datos.correo,
      datos.contrasena,
      contexto,
    );

    // Se mira antes de anotar este acceso: si no, siempre habría entrado ya desde esa IP.
    const desdeLugarNuevo = await this.accesos.esIpNueva(administrador.id, contexto.ip);
    await this.inicioSesion.signIn(String(administrador.id), { method: "password" });
    await this.accesos.registrar({
      idAdministrador: administrador.id,
      resultado: "EXITOSO",
      ...contexto,
    });
    if (desdeLugarNuevo) {
      void this.alertas.accesoDesdeLugarNuevo(administrador, contexto);
    }
    void this.accesos.limpiarAntiguos();
    return administrador;
  }

  /** Los últimos intentos de inicio de sesión sobre esta cuenta (para que vea si alguien probó entrar). */
  accesosRecientes(idAdministrador: number) {
    return this.accesos.recientes(idAdministrador);
  }

  /**
   * Comprueba correo y contraseña. Un correo desconocido y una contraseña
   * equivocada dan la misma respuesta y tardan lo mismo (REQ-AUT-3). Tras
   * `AUTH_MAX_INTENTOS` fallos seguidos la cuenta se bloquea `AUTH_BLOQUEO_MINUTOS` (REQ-AUT-4).
   */
  async verificarCredenciales(correo: string, contrasena: string, contexto: ContextoAcceso = {}) {
    const administrador = await this.administradores.findOneBy({
      correo: normalizarCorreo(correo),
    });

    if (administrador) {
      try {
        this.rechazarSiEstaBloqueada(administrador);
      } catch (error) {
        await this.accesos.registrar({
          idAdministrador: administrador.id,
          resultado: "BLOQUEADA",
          ...contexto,
        });
        throw error;
      }
    }

    // Con una cuenta inexistente `verify` compara contra un hash de relleno: tarda lo mismo.
    const esValida = await this.hasher.verify(contrasena, administrador?.contrasenaHash);
    if (!administrador || !esValida) {
      if (administrador) {
        const seBloqueo = await this.registrarFallo(administrador.id);
        await this.accesos.registrar({
          idAdministrador: administrador.id,
          resultado: "CREDENCIALES",
          ...contexto,
        });
        if (seBloqueo) {
          void this.alertas.cuentaBloqueada(administrador, contexto, this.minutosBloqueo);
        }
      }
      throw new UnauthorizedException("Correo o contraseña incorrectos.", {
        errorCode: "CREDENCIALES_INVALIDAS",
      });
    }

    await this.registrarAcierto(administrador, contrasena);
    return publico(administrador);
  }

  /**
   * Cambia la contraseña (CU-12). Exige la actual, y como cambia el nivel de acceso
   * cierra las demás sesiones y le da una sesión nueva a la actual.
   */
  async cambiarContrasena(actual: AdministradorActual, contrasenaActual: string, nueva: string) {
    const administrador = await this.administradores.findOneByOrFail({ id: actual.id });
    this.rechazarSiEstaBloqueada(administrador);

    if (!(await this.hasher.verify(contrasenaActual, administrador.contrasenaHash))) {
      // También cuenta como intento: sin esto, una sesión robada serviría para adivinar la clave.
      await this.registrarFallo(administrador.id);
      throw new UnprocessableEntityException("La contraseña actual no es correcta.", {
        errorCode: "CONTRASENA_ACTUAL_INCORRECTA",
      });
    }

    await this.administradores.update(
      { id: administrador.id },
      {
        contrasenaHash: await this.hasher.hash(nueva),
        intentosFallidos: 0,
        bloqueadoHasta: null,
      },
    );

    const sesionNueva = await this.inicioSesion.rotateSession();
    await this.sesiones.revokeAll(String(administrador.id), { except: sesionNueva?.session.id });
  }

  private rechazarSiEstaBloqueada({ bloqueadoHasta }: Administrador) {
    const ahora = Date.now();
    if (bloqueadoHasta && bloqueadoHasta.getTime() > ahora) {
      const minutos = Math.ceil((bloqueadoHasta.getTime() - ahora) / MS_POR_MINUTO);
      throw new HttpException(
        {
          message: `Demasiados intentos fallidos. Inténtalo de nuevo en ${minutos} ${minutos === 1 ? "minuto" : "minutos"}.`,
          errorCode: "CUENTA_BLOQUEADA",
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  /**
   * Suma un intento fallido. Bloquea la fila mientras cuenta para que cinco intentos
   * simultáneos no se cuenten como uno solo. Devuelve si este fallo fue el que bloqueó la cuenta.
   * Si el bloqueo anterior ya venció, el conteo
   * empieza de cero: de lo contrario el primer fallo después de esperar bloquearía otra vez.
   */
  private async registrarFallo(idAdministrador: number) {
    return this.administradores.manager.transaction(async (manager) => {
      const administrador = await manager.findOne(Administrador, {
        where: { id: idAdministrador },
        lock: { mode: "pessimistic_write" },
      });
      if (!administrador) {
        return false;
      }

      const ahora = Date.now();
      const bloqueo = administrador.bloqueadoHasta?.getTime();
      if (bloqueo !== undefined && bloqueo > ahora) {
        return false; // Ya está bloqueada: otra solicitud llegó primero.
      }

      const intentos = (bloqueo === undefined ? administrador.intentosFallidos : 0) + 1;
      const seBloquea = intentos >= this.maxIntentos;
      await manager.update(
        Administrador,
        { id: idAdministrador },
        {
          intentosFallidos: intentos,
          bloqueadoHasta: seBloquea ? new Date(ahora + this.minutosBloqueo * MS_POR_MINUTO) : null,
        },
      );
      return seBloquea;
    });
  }

  /** Reinicia el conteo y, si el hash se hizo con parámetros más débiles que los actuales, lo renueva. */
  private async registrarAcierto(administrador: Administrador, contrasena: string) {
    const cambios: Partial<Administrador> = {};
    if (administrador.intentosFallidos > 0 || administrador.bloqueadoHasta) {
      cambios.intentosFallidos = 0;
      cambios.bloqueadoHasta = null;
    }
    if (this.hasher.needsRehash(administrador.contrasenaHash)) {
      cambios.contrasenaHash = await this.hasher.hash(contrasena);
    }
    if (Object.keys(cambios).length > 0) {
      await this.administradores.update({ id: administrador.id }, cambios);
    }
  }
}
