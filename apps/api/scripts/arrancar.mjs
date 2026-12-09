// Arranque del API en un despliegue (Railway u otro hosting con contenedores).
//
// Antes de levantar el servidor deja la base lista, en este orden:
//   1. aplica las migraciones pendientes;
//   2. carga los datos base (estados del pedido, departamentos, ciudades; se pueden repetir);
//   3. si hay ADMIN_CORREO y ADMIN_CONTRASENA, crea la primera cuenta del panel, pero solo si aún
//      no hay ninguna: los despliegues siguientes no tocan las contraseñas;
//   4. si CARGAR_STOCK=1, carga el stock real (lo que ya está en el catálogo se omite).
// Si un paso falla, el contenedor termina con error y el despliegue no queda como bueno.
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";

const RAIZ = resolve(import.meta.dirname, "../../..");

function paso(descripcion, comando, argumentos, env = {}) {
  console.log(`[arranque] ${descripcion}`);
  execFileSync(comando, argumentos, {
    cwd: RAIZ,
    stdio: "inherit",
    env: { ...process.env, ...env },
    shell: process.platform === "win32",
  });
}

paso("Aplicando migraciones", "pnpm", ["--filter", "@omshato/api", "migration:run"]);
paso("Cargando estados, departamentos y ciudades", "pnpm", ["--filter", "@omshato/api", "seed"]);

if (process.env.ADMIN_CORREO && process.env.ADMIN_CONTRASENA) {
  paso(
    "Creando la primera cuenta del panel (si no hay ninguna)",
    "pnpm",
    ["--filter", "@omshato/api", "admin:crear"],
    { ADMIN_SOLO_SI_NO_HAY: "1" },
  );
}

if (process.env.CARGAR_STOCK === "1") {
  paso("Cargando el stock", process.execPath, [
    resolve(RAIZ, "apps/api/dist/database/stock/cargar-stock.js"),
  ]);
}

console.log("[arranque] Levantando el API");
// En este mismo proceso: así las señales de apagado llegan directo a Nest.
await import("../dist/main.js");
