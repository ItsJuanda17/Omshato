import type { Metadata } from "next";

import { PanelDescuentos } from "@/components/admin/descuentos/panel-descuentos";

export const metadata: Metadata = { title: "Descuentos" };

export default function PaginaDescuentos() {
  return (
    <div className="max-w-3xl space-y-10">
      <header className="space-y-2">
        <p className="etiqueta">Catálogo</p>
        <h1 className="font-display text-headline-lg uppercase">Descuentos</h1>
        <p className="text-body-md text-tinta-2">
          Escribe un porcentaje y el precio baja en el sitio al instante. El precio base no se toca:
          al quitar el descuento, el reloj vuelve a su precio. Los pedidos que ya se hicieron
          conservan el precio con que se pidieron.
        </p>
      </header>
      <PanelDescuentos />
    </div>
  );
}
