import { Column, Entity, PrimaryGeneratedColumn } from "typeorm";

/**
 * Cómo terminó un intento de inicio de sesión: entró, falló la contraseña, o la cuenta estaba
 * bloqueada por intentos anteriores.
 */
export const RESULTADOS_ACCESO = ["EXITOSO", "CREDENCIALES", "BLOQUEADA"] as const;
export type ResultadoAcceso = (typeof RESULTADOS_ACCESO)[number];

/** Un intento de inicio de sesión sobre una cuenta del panel. Nunca guarda la contraseña. */
@Entity("acceso_administrador")
export class AccesoAdministrador {
  @PrimaryGeneratedColumn("identity", { name: "id_acceso", generatedIdentity: "ALWAYS" })
  id: number;

  @Column({ type: "integer", name: "id_administrador" })
  idAdministrador: number;

  @Column({ type: "varchar", length: 20 })
  resultado: ResultadoAcceso;

  @Column({ type: "varchar", length: 45, nullable: true })
  ip: string | null;

  /** El `User-Agent` del navegador, recortado. */
  @Column({ type: "varchar", length: 200, nullable: true })
  dispositivo: string | null;

  @Column({ type: "timestamptz", default: () => "now()" })
  fecha: Date;
}
