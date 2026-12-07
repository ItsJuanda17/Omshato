import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";

import { Administrador } from "../auth/entities/administrador.entity.js";
import { NotificacionesService } from "./notificaciones.service.js";

/** Avisos al administrador cuando entra un pedido nuevo. */
@Module({
  imports: [TypeOrmModule.forFeature([Administrador])],
  providers: [NotificacionesService],
  exports: [NotificacionesService],
})
export class NotificacionesModule {}
