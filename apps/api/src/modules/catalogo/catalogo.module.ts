import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";

import { AlmacenamientoModule } from "../almacenamiento/almacenamiento.module.js";
import { CatalogoAdminController } from "./catalogo-admin.controller.js";
import { CatalogoAdminService } from "./catalogo-admin.service.js";
import { CatalogoController } from "./catalogo.controller.js";
import { CatalogoService } from "./catalogo.service.js";
import { DescuentosController } from "./descuentos.controller.js";
import { DescuentosService } from "./descuentos.service.js";
import { Descuento } from "./entities/descuento.entity.js";
import { HistorialPrecio } from "./entities/historial-precio.entity.js";
import { ImagenReloj } from "./entities/imagen-reloj.entity.js";
import { Marca } from "./entities/marca.entity.js";
import { Reloj } from "./entities/reloj.entity.js";

/** Relojes, marcas, imágenes, historial de precio y descuentos. */
@Module({
  imports: [
    TypeOrmModule.forFeature([Reloj, Marca, ImagenReloj, HistorialPrecio, Descuento]),
    AlmacenamientoModule,
  ],
  controllers: [CatalogoController, CatalogoAdminController, DescuentosController],
  providers: [CatalogoService, CatalogoAdminService, DescuentosService],
  exports: [CatalogoService, DescuentosService],
})
export class CatalogoModule {}
