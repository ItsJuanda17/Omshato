import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Registro de intentos de inicio de sesión sobre una cuenta del panel: desde qué IP y
 * dispositivo, cuándo y con qué resultado. Sirve para avisar de accesos desde un lugar nuevo y
 * para que el administrador vea si alguien intentó entrar a su cuenta. Solo se anotan los
 * intentos sobre cuentas que existen; nunca se guarda la contraseña. Los registros viejos los
 * borra el API al pasar 90 días (ver `AccesosService`).
 */
export class AccesosAdministrador1795989600000 implements MigrationInterface {
  name = "AccesosAdministrador1795989600000";

  async up(queryRunner: QueryRunner) {
    await queryRunner.query(`
      CREATE TABLE acceso_administrador (
          id_acceso        INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          id_administrador INTEGER NOT NULL REFERENCES administrador (id_administrador) ON DELETE CASCADE,
          resultado        VARCHAR(20) NOT NULL
                           CHECK (resultado IN ('EXITOSO', 'CREDENCIALES', 'BLOQUEADA')),
          ip               VARCHAR(45),
          dispositivo      VARCHAR(200),
          fecha            TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE INDEX ix_acceso_administrador_cuenta ON acceso_administrador (id_administrador, fecha DESC);
      CREATE INDEX ix_acceso_administrador_fecha  ON acceso_administrador (fecha);
    `);
  }

  async down(queryRunner: QueryRunner) {
    await queryRunner.query(`DROP TABLE IF EXISTS acceso_administrador`);
  }
}
