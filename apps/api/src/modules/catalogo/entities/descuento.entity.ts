import type { AlcanceDescuento } from "@omshato/contratos";
import { Column, Entity, PrimaryGeneratedColumn } from "typeorm";

/**
 * Un porcentaje de descuento sobre el precio base. Hay a lo sumo uno por reloj, uno por marca y
 * uno para todo el catálogo; la base lo garantiza con índices únicos.
 */
@Entity("descuento")
export class Descuento {
  @PrimaryGeneratedColumn("identity", { name: "id_descuento", generatedIdentity: "ALWAYS" })
  id: number;

  @Column({ type: "varchar", length: 10 })
  alcance: AlcanceDescuento;

  /** Solo en los descuentos de marca. */
  @Column({ name: "id_marca", type: "integer", nullable: true })
  idMarca: number | null;

  /** Solo en los descuentos de reloj. */
  @Column({ name: "id_reloj", type: "integer", nullable: true })
  idReloj: number | null;

  @Column({ type: "smallint" })
  porcentaje: number;

  @Column({ type: "timestamptz", default: () => "now()" })
  fechaActualizacion: Date;
}
