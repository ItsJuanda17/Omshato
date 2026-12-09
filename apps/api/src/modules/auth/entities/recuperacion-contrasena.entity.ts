import { Column, Entity, PrimaryGeneratedColumn } from "typeorm";

/** Un enlace de recuperación de contraseña enviado por correo. Guarda el hash del código, nunca el código. */
@Entity("recuperacion_contrasena")
export class RecuperacionContrasena {
  @PrimaryGeneratedColumn("identity", { name: "id_recuperacion", generatedIdentity: "ALWAYS" })
  id: number;

  @Column({ type: "integer", name: "id_administrador" })
  idAdministrador: number;

  @Column({ type: "char", length: 64 })
  tokenHash: string;

  @Column({ type: "timestamptz", default: () => "now()" })
  fechaCreacion: Date;

  @Column({ type: "timestamptz" })
  fechaExpira: Date;

  @Column({ type: "timestamptz", nullable: true })
  fechaUsado: Date | null;
}
