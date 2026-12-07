import { esquemaPorcentajeDescuento, type PorcentajeDescuento } from "@omshato/contratos";
import { Body, Controller, Delete, Get, HttpCode, Param, Put } from "@nestjs/common";

import { esquemaId } from "./catalogo.schemas.js";
import { DescuentosService } from "./descuentos.service.js";

/** Los descuentos que fija el administrador. Toda ruta exige sesión (REQ-AUT-1). */
@Controller("admin/descuentos")
export class DescuentosController {
  constructor(private readonly descuentos: DescuentosService) {}

  @Get()
  listar() {
    return this.descuentos.listar();
  }

  @Put("catalogo")
  establecerCatalogo(@Body({ schema: esquemaPorcentajeDescuento }) cuerpo: PorcentajeDescuento) {
    return this.descuentos.establecer("CATALOGO", null, cuerpo.porcentaje);
  }

  @Delete("catalogo")
  @HttpCode(204)
  quitarCatalogo() {
    return this.descuentos.quitar("CATALOGO", null);
  }

  @Put("marcas/:id")
  establecerMarca(
    @Param("id", { schema: esquemaId }) id: number,
    @Body({ schema: esquemaPorcentajeDescuento }) cuerpo: PorcentajeDescuento,
  ) {
    return this.descuentos.establecer("MARCA", id, cuerpo.porcentaje);
  }

  @Delete("marcas/:id")
  @HttpCode(204)
  quitarMarca(@Param("id", { schema: esquemaId }) id: number) {
    return this.descuentos.quitar("MARCA", id);
  }

  @Put("relojes/:id")
  establecerReloj(
    @Param("id", { schema: esquemaId }) id: number,
    @Body({ schema: esquemaPorcentajeDescuento }) cuerpo: PorcentajeDescuento,
  ) {
    return this.descuentos.establecer("RELOJ", id, cuerpo.porcentaje);
  }

  @Delete("relojes/:id")
  @HttpCode(204)
  quitarReloj(@Param("id", { schema: esquemaId }) id: number) {
    return this.descuentos.quitar("RELOJ", id);
  }
}
