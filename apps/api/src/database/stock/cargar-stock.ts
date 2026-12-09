import { NestFactory } from "@nestjs/core";
import { StorageDisk } from "@nestjs/storage";

import { AppModule } from "../../app.module.js";
import { CatalogoAdminService } from "../../modules/catalogo/catalogo-admin.service.js";
import { ContactoService } from "../../modules/contacto/contacto.service.js";
import { poblarContacto } from "./poblar-contacto.js";
import { poblarStock } from "./poblar-stock.js";

/**
 * Punto de entrada de `pnpm stock:cargar`. Carga el stock real (ver `relojes-stock.ts`) y los
 * enlaces de contacto del cliente si aún no hay ninguno.
 * Corre desde `dist` (no con tsx) porque Nest necesita los metadatos que genera `tsc`.
 * Se puede repetir: lo que ya está en el catálogo se omite.
 */
const app = await NestFactory.createApplicationContext(AppModule, { logger: ["error", "warn"] });
try {
  const catalogo = app.get(CatalogoAdminService, { strict: false });
  const disco = app.get(StorageDisk, { strict: false });
  const { creados, omitidos } = await poblarStock(catalogo, disco);
  console.log(`Stock cargado: ${creados} relojes nuevos, ${omitidos} ya estaban.`);
  const contacto = await poblarContacto(app.get(ContactoService, { strict: false }));
  console.log(contacto ? "Enlaces de contacto cargados." : "Los enlaces de contacto ya estaban.");
} finally {
  await app.close();
}
