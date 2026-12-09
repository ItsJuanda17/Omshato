import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Descuentos por porcentaje sobre el precio base. El precio de cada reloj no cambia: el
 * descuento se calcula al mostrarlo y al pedirlo. Un descuento es de un reloj, de una marca
 * o de todo el catálogo; los índices únicos dejan a lo sumo uno por cada uno.
 */
export class Descuentos1795816800000 implements MigrationInterface {
  name = "Descuentos1795816800000";

  async up(queryRunner: QueryRunner) {
    await queryRunner.query(`
      CREATE TABLE descuento (
          id_descuento       INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          alcance            VARCHAR(10) NOT NULL CHECK (alcance IN ('RELOJ', 'MARCA', 'CATALOGO')),
          id_marca           INTEGER REFERENCES marca (id_marca) ON DELETE CASCADE,
          id_reloj           INTEGER REFERENCES reloj (id_reloj) ON DELETE CASCADE,
          porcentaje         SMALLINT NOT NULL CHECK (porcentaje BETWEEN 1 AND 90),
          fecha_actualizacion TIMESTAMPTZ NOT NULL DEFAULT now(),
          -- Cada alcance usa solo su referencia.
          CHECK (
              (alcance = 'RELOJ'    AND id_reloj IS NOT NULL AND id_marca IS NULL) OR
              (alcance = 'MARCA'    AND id_marca IS NOT NULL AND id_reloj IS NULL) OR
              (alcance = 'CATALOGO' AND id_marca IS NULL     AND id_reloj IS NULL)
          )
      )
    `);
    await queryRunner.query(
      "CREATE UNIQUE INDEX uq_descuento_reloj ON descuento (id_reloj) WHERE alcance = 'RELOJ'",
    );
    await queryRunner.query(
      "CREATE UNIQUE INDEX uq_descuento_marca ON descuento (id_marca) WHERE alcance = 'MARCA'",
    );
    await queryRunner.query(
      "CREATE UNIQUE INDEX uq_descuento_catalogo ON descuento (alcance) WHERE alcance = 'CATALOGO'",
    );
  }

  async down(queryRunner: QueryRunner) {
    await queryRunner.query("DROP TABLE IF EXISTS descuento");
  }
}
