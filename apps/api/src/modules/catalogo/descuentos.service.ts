import { type AlcanceDescuento, type Descuento as DescuentoDto } from "@omshato/contratos";
import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { type EntityManager, Repository } from "typeorm";

import { Descuento } from "./entities/descuento.entity.js";
import { Marca } from "./entities/marca.entity.js";
import { Reloj } from "./entities/reloj.entity.js";

/**
 * La columna única de cada alcance y el índice parcial que la respalda. Son constantes del
 * código, nunca texto del usuario, así que es seguro armarlas dentro de la consulta.
 */
const DESTINO = {
  RELOJ: { columna: "id_reloj" },
  MARCA: { columna: "id_marca" },
  CATALOGO: { columna: "alcance" },
} as const satisfies Record<AlcanceDescuento, { columna: string }>;

/**
 * Los descuentos por porcentaje (alcance reloj, marca o catálogo). Guarda el porcentaje y deja
 * el precio base intacto: el precio final se calcula al leerlo con `resolverDescuento` y
 * `aplicarDescuento` del paquete de contratos.
 */
@Injectable()
export class DescuentosService {
  constructor(
    @InjectRepository(Descuento) private readonly descuentos: Repository<Descuento>,
    @InjectRepository(Reloj) private readonly relojes: Repository<Reloj>,
    @InjectRepository(Marca) private readonly marcas: Repository<Marca>,
  ) {}

  /** Todos los descuentos guardados, para el panel. */
  async listar(): Promise<DescuentoDto[]> {
    const todos = await this.vigentes();
    return todos.toSorted((a, b) => a.id - b.id);
  }

  /**
   * Los descuentos de hoy, listos para resolver el de cada reloj. Se puede leer dentro de una
   * transacción, como hace el pedido para congelar el precio con lo vigente en ese instante.
   */
  async vigentes(manager: EntityManager = this.descuentos.manager): Promise<DescuentoDto[]> {
    const filas = await manager.find(Descuento);
    return filas.map(({ id, alcance, idMarca, idReloj, porcentaje }) => ({
      id,
      alcance,
      idMarca,
      idReloj,
      porcentaje,
    }));
  }

  /** Crea el descuento del alcance indicado o cambia el porcentaje si ya existía. */
  async establecer(alcance: AlcanceDescuento, idObjetivo: number | null, porcentaje: number) {
    await this.exigirObjetivo(alcance, idObjetivo);
    const { columna } = DESTINO[alcance];
    await this.descuentos.query(
      `INSERT INTO descuento (alcance, id_marca, id_reloj, porcentaje)
         VALUES ($1, $2, $3, $4)
       ON CONFLICT (${columna}) WHERE alcance = '${alcance}'
         DO UPDATE SET porcentaje = EXCLUDED.porcentaje, fecha_actualizacion = now()`,
      [
        alcance,
        alcance === "MARCA" ? idObjetivo : null,
        alcance === "RELOJ" ? idObjetivo : null,
        porcentaje,
      ],
    );
    const guardado = await this.buscar(alcance, idObjetivo);
    return {
      id: guardado.id,
      alcance: guardado.alcance,
      idMarca: guardado.idMarca,
      idReloj: guardado.idReloj,
      porcentaje: guardado.porcentaje,
    } satisfies DescuentoDto;
  }

  /** Quita el descuento. Si no había, no pasa nada: el resultado es el mismo. */
  async quitar(alcance: AlcanceDescuento, idObjetivo: number | null) {
    await this.descuentos.delete({
      alcance,
      ...(alcance === "MARCA" ? { idMarca: idObjetivo as number } : {}),
      ...(alcance === "RELOJ" ? { idReloj: idObjetivo as number } : {}),
    });
  }

  private buscar(alcance: AlcanceDescuento, idObjetivo: number | null) {
    return this.descuentos.findOneByOrFail({
      alcance,
      ...(alcance === "MARCA" ? { idMarca: idObjetivo as number } : {}),
      ...(alcance === "RELOJ" ? { idReloj: idObjetivo as number } : {}),
    });
  }

  private async exigirObjetivo(alcance: AlcanceDescuento, idObjetivo: number | null) {
    if (alcance === "RELOJ" && !(await this.relojes.existsBy({ id: idObjetivo as number }))) {
      throw new NotFoundException("No encontramos ese reloj.");
    }
    if (alcance === "MARCA" && !(await this.marcas.existsBy({ id: idObjetivo as number }))) {
      throw new NotFoundException("No encontramos esa marca.");
    }
  }
}
