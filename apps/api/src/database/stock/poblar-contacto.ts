import type { DatosEnlaces } from "@omshato/contratos";

import type { ContactoService } from "../../modules/contacto/contacto.service.js";

/** Los enlaces de contacto reales del cliente. */
export const CONTACTO_DEL_CLIENTE: DatosEnlaces = {
  whatsapp: { valor: "3052088279", activo: true },
  instagram: { valor: "https://www.instagram.com/omsha_to/", activo: true },
  tiktok: { valor: "https://www.tiktok.com/@omsha_to", activo: true },
};

/**
 * Carga los enlaces del cliente solo si todavía no hay ninguno escrito. Si el administrador ya
 * los editó en el panel, no los pisa: así se puede repetir `stock:cargar` sin perder sus cambios.
 * Devuelve si cargó algo.
 */
export async function poblarContacto(
  contacto: ContactoService,
  datos: DatosEnlaces = CONTACTO_DEL_CLIENTE,
) {
  const hayAlgunoEscrito = (await contacto.listar()).some((enlace) => enlace.valor.trim() !== "");
  if (hayAlgunoEscrito) {
    return false;
  }
  await contacto.actualizar(datos);
  return true;
}
