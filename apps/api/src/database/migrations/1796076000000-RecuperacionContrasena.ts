import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Enlaces para recuperar la contraseña del panel. Cada fila es un enlace enviado por correo:
 * se guarda solo el hash del código (si alguien viera la base, no podría usarlo), cuándo vence
 * y cuándo se usó. Un enlace sirve una sola vez. Los vencidos los borra el API (ver
 * `RecuperacionService`).
 */
export class RecuperacionContrasena1796076000000 implements MigrationInterface {
  name = "RecuperacionContrasena1796076000000";

  async up(queryRunner: QueryRunner) {
    await queryRunner.query(`
      CREATE TABLE recuperacion_contrasena (
          id_recuperacion  INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          id_administrador INTEGER NOT NULL REFERENCES administrador (id_administrador) ON DELETE CASCADE,
          token_hash       CHAR(64) NOT NULL UNIQUE,
          fecha_creacion   TIMESTAMPTZ NOT NULL DEFAULT now(),
          fecha_expira     TIMESTAMPTZ NOT NULL,
          fecha_usado      TIMESTAMPTZ
      );

      CREATE INDEX ix_recuperacion_contrasena_cuenta
          ON recuperacion_contrasena (id_administrador, fecha_creacion DESC);
    `);
  }

  async down(queryRunner: QueryRunner) {
    await queryRunner.query(`DROP TABLE IF EXISTS recuperacion_contrasena`);
  }
}
