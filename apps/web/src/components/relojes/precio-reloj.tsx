import { Precio } from "@/components/relojes/precio";
import { Badge } from "@/components/ui/badge";
import type { DescuentoAplicado } from "@/lib/api/tipos";
import { cn } from "@/lib/utils";

/**
 * El precio que paga el comprador. Con descuento, muestra el precio base tachado, el final y el
 * porcentaje; sin descuento, solo el precio. El tamaño del texto lo da quien lo usa.
 */
export function PrecioReloj({
  reloj,
  className,
}: {
  reloj: { precioCop: number; precioFinalCop: number; descuento: DescuentoAplicado | null };
  className?: string;
}) {
  if (!reloj.descuento) {
    return <Precio valor={reloj.precioFinalCop} className={className} />;
  }

  return (
    <span className={cn("flex flex-wrap items-baseline gap-x-3 gap-y-1", className)}>
      <Precio valor={reloj.precioFinalCop} />
      <span className="text-[0.7em] text-tinta-3 line-through">
        <span className="sr-only">Antes: </span>
        <Precio valor={reloj.precioCop} />
      </span>
      <Badge variant="solido" className="self-center text-label-sm">
        <span className="sr-only">Descuento de </span>-{reloj.descuento.porcentaje}%
      </Badge>
    </span>
  );
}
