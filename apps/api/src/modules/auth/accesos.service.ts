import { Injectable, Logger } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { LessThan, Repository } from "typeorm";

import {
  AccesoAdministrador,
  type ResultadoAcceso,
} from "./entities/acceso-administrador.entity.js";

/** Cuánto se conserva el registro de accesos. */
const DIAS_DE_CONSERVACION = 90;
const MS_POR_DIA = 86_400_000;

/** Desde dónde llegó el intento: la IP y el navegador, tal como los ve el API. */
export interface ContextoAcceso {
  ip?: string;
  dispositivo?: string;
}

export interface NuevoAcceso extends ContextoAcceso {
  idAdministrador: number;
  resultado: ResultadoAcceso;
}

/** Quita lo que no cabe o no debe guardarse de un dato que manda el cliente (nulo si queda vacío). */
export function recortar(valor: string | undefined, largo: number) {
  // \p{Cc}: caracteres de control (saltos de línea, nulos, escapes…).
  const limpio = (valor ?? "").replace(/\p{Cc}/gu, " ").trim();
  return limpio ? limpio.slice(0, largo) : null;
}

/** El registro de intentos de inicio de sesión del panel. */
@Injectable()
export class AccesosService {
  private readonly logger = new Logger(AccesosService.name);

  constructor(
    @InjectRepository(AccesoAdministrador)
    private readonly accesos: Repository<AccesoAdministrador>,
  ) {}

  /**
   * Anota un intento. Si no se puede guardar, lo registra en el log y sigue: que falle el
   * registro no debe impedir entrar al administrador ni revelar el motivo a quien insiste.
   */
  async registrar({ idAdministrador, resultado, ip, dispositivo }: NuevoAcceso) {
    try {
      await this.accesos.insert({
        idAdministrador,
        resultado,
        ip: recortar(ip, 45),
        dispositivo: recortar(dispositivo, 200),
      });
    } catch (error) {
      this.logger.error(
        `No se pudo registrar el acceso: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  /**
   * Si la cuenta ya había entrado antes, pero nunca desde esa IP (dentro del tiempo que se
   * conserva el registro). El primer acceso de una cuenta no cuenta como nuevo: no hay con qué compararlo.
   */
  async esIpNueva(idAdministrador: number, ip: string | undefined) {
    const direccion = recortar(ip, 45);
    if (!direccion) {
      return false;
    }
    const hayAnteriores = await this.accesos.existsBy({ idAdministrador, resultado: "EXITOSO" });
    if (!hayAnteriores) {
      return false;
    }
    return !(await this.accesos.existsBy({
      idAdministrador,
      resultado: "EXITOSO",
      ip: direccion,
    }));
  }

  /** Los últimos intentos sobre esta cuenta, del más reciente al más antiguo. */
  recientes(idAdministrador: number, limite = 20) {
    return this.accesos.find({
      where: { idAdministrador },
      order: { fecha: "DESC", id: "DESC" },
      take: limite,
    });
  }

  /** Borra lo que pasó del tiempo de conservación. Se llama al entrar, así no hace falta un cron. */
  async limpiarAntiguos() {
    try {
      await this.accesos.delete({
        fecha: LessThan(new Date(Date.now() - DIAS_DE_CONSERVACION * MS_POR_DIA)),
      });
    } catch (error) {
      this.logger.error(
        `No se pudo limpiar el registro de accesos: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
