import { Global, Module } from "@nestjs/common";

import { CorreoService } from "./correo.service.js";

/** El envío de correo, disponible en todo el API sin importarlo módulo por módulo. */
@Global()
@Module({
  providers: [CorreoService],
  exports: [CorreoService],
})
export class CorreoModule {}
