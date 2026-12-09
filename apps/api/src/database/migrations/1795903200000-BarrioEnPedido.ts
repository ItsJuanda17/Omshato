import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * La dirección de entrega se divide en tres datos: la dirección (que ya existía), el barrio y la
 * información adicional (casa o apartamento, piso, color). Las dos columnas nuevas admiten nulo
 * porque los pedidos anteriores llevaban el barrio dentro de la dirección; los pedidos nuevos
 * siempre traen barrio, y eso lo exige la validación de la API.
 */
export class BarrioEnPedido1795903200000 implements MigrationInterface {
  name = "BarrioEnPedido1795903200000";

  async up(queryRunner: QueryRunner) {
    await queryRunner.query(`
      ALTER TABLE pedido
        ADD COLUMN barrio VARCHAR(100)
          CHECK (barrio IS NULL OR btrim(barrio) <> ''),
        ADD COLUMN informacion_adicional VARCHAR(250)
          CHECK (informacion_adicional IS NULL OR btrim(informacion_adicional) <> '')
    `);
  }

  async down(queryRunner: QueryRunner) {
    await queryRunner.query(
      "ALTER TABLE pedido DROP COLUMN IF EXISTS informacion_adicional, DROP COLUMN IF EXISTS barrio",
    );
  }
}
