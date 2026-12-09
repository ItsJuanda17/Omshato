import { identificador } from "@omshato/contratos";
import { z } from "zod";

/** El id que viaja en la ruta: `/admin/relojes/12`. Debe caber en `INTEGER`, o la base daría un 500. */
export const esquemaId = z.coerce.number().pipe(identificador);
