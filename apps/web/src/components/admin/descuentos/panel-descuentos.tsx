"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { CargandoPanel, ErrorPanel } from "@/components/admin/comun/cargando-panel";
import { FilaDescuento } from "@/components/admin/descuentos/fila-descuento";
import { PrecioReloj } from "@/components/relojes/precio-reloj";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { establecerDescuento, listarDescuentos, quitarDescuento } from "@/lib/api/descuentos";
import { listarMarcasAdmin, listarRelojesAdmin } from "@/lib/api/relojes-admin";
import type { AlcanceDescuento, Descuento, RelojAdmin, Resultado } from "@/lib/api/tipos";
import { normalizar } from "@/lib/formato";

const ETIQUETA_ALCANCE: Record<AlcanceDescuento, string> = {
  CATALOGO: "todo el catálogo",
  MARCA: "su marca",
  RELOJ: "este reloj",
};

function cuantosRelojes(cantidad: number) {
  if (cantidad === 0) return "Sin relojes";
  return `${cantidad} ${cantidad === 1 ? "reloj" : "relojes"}`;
}

function Seccion({
  titulo,
  descripcion,
  children,
}: {
  titulo: string;
  descripcion: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-4">
      <header className="space-y-1">
        <h2 className="font-display text-headline-md uppercase">{titulo}</h2>
        <p className="text-body-md text-tinta-2">{descripcion}</p>
      </header>
      <div className="border-t border-linea">{children}</div>
    </section>
  );
}

/** Qué descuento tiene este reloj y de dónde viene, para que la fila no confunda. */
function DetalleReloj({ reloj, propio }: { reloj: RelojAdmin; propio: boolean }) {
  return (
    <div className="space-y-1">
      <PrecioReloj reloj={reloj} className="text-body-sm" />
      {reloj.descuento && !propio && (
        <p>Aplica el descuento de {ETIQUETA_ALCANCE[reloj.descuento.alcance]}.</p>
      )}
      {!reloj.visible && <p>Oculto en el catálogo.</p>}
    </div>
  );
}

export function PanelDescuentos() {
  const cliente = useQueryClient();
  const [busqueda, setBusqueda] = useState("");
  /** Qué fila falló y por qué, para mostrar el error junto a ella. */
  const [fallo, setFallo] = useState<{ clave: string; mensaje: string } | null>(null);

  const descuentos = useQuery({ queryKey: ["descuentos"], queryFn: () => listarDescuentos() });
  const relojes = useQuery({ queryKey: ["relojes-admin"], queryFn: () => listarRelojesAdmin() });
  const marcas = useQuery({ queryKey: ["marcas-admin"], queryFn: () => listarMarcasAdmin() });

  const refrescar = () =>
    Promise.all([
      cliente.invalidateQueries({ queryKey: ["descuentos"] }),
      // Los precios finales de los relojes cambian con cualquier descuento.
      cliente.invalidateQueries({ queryKey: ["relojes-admin"] }),
    ]);

  const aplicar = useMutation({
    mutationFn: (datos: {
      clave: string;
      alcance: AlcanceDescuento;
      id: number | null;
      porcentaje: number | null;
    }): Promise<Resultado<unknown>> =>
      datos.porcentaje === null
        ? quitarDescuento(datos.alcance, datos.id)
        : establecerDescuento(datos.alcance, datos.id, datos.porcentaje),
    onSuccess: (resultado, datos) => {
      setFallo(resultado.ok ? null : { clave: datos.clave, mensaje: resultado.mensaje });
      return refrescar();
    },
    onError: (_error, datos) =>
      setFallo({
        clave: datos.clave,
        mensaje: "No pudimos guardar el descuento. Inténtalo de nuevo.",
      }),
  });

  if (descuentos.isPending || relojes.isPending || marcas.isPending) {
    return <CargandoPanel mensaje="Cargando descuentos" />;
  }
  if (descuentos.isError || relojes.isError || marcas.isError) {
    return (
      <ErrorPanel
        alReintentar={() => {
          void descuentos.refetch();
          void relojes.refetch();
          void marcas.refetch();
        }}
      />
    );
  }

  const guardados: Descuento[] = descuentos.data;
  const de = (alcance: AlcanceDescuento, id: number | null) =>
    guardados.find(
      (d) =>
        d.alcance === alcance &&
        (alcance === "MARCA" ? d.idMarca === id : alcance === "RELOJ" ? d.idReloj === id : true),
    )?.porcentaje ?? null;

  const fila = (clave: string, alcance: AlcanceDescuento, id: number | null) => ({
    porcentaje: de(alcance, id),
    pendiente: aplicar.isPending,
    error: fallo?.clave === clave ? fallo.mensaje : null,
    alAplicar: (porcentaje: number) => aplicar.mutate({ clave, alcance, id, porcentaje }),
    alQuitar: () => aplicar.mutate({ clave, alcance, id, porcentaje: null }),
  });

  const textoBusqueda = normalizar(busqueda);
  const relojesVisibles = relojes.data.filter(
    (reloj) =>
      !textoBusqueda || normalizar(`${reloj.marca.nombre} ${reloj.nombre}`).includes(textoBusqueda),
  );

  return (
    <div className="space-y-14">
      <Seccion
        titulo="Todo el catálogo"
        descripcion="Baja el precio de todos los relojes. Un descuento de marca o de un reloj reemplaza a este en esos relojes; no se suman."
      >
        <FilaDescuento
          nombre="Catálogo completo"
          detalle={cuantosRelojes(relojes.data.length)}
          {...fila("catalogo", "CATALOGO", null)}
        />
      </Seccion>

      <Seccion
        titulo="Por marca"
        descripcion="Aplica a todos los relojes de la marca, también a los que publiques después. Reemplaza al del catálogo."
      >
        {marcas.data.length === 0 ? (
          <p className="py-5 text-body-md text-tinta-3">Aún no hay marcas.</p>
        ) : (
          marcas.data.map((marca) => (
            <FilaDescuento
              key={marca.id}
              nombre={marca.nombre}
              detalle={cuantosRelojes(relojes.data.filter((r) => r.marca.id === marca.id).length)}
              {...fila(`marca-${marca.id}`, "MARCA", marca.id)}
            />
          ))
        )}
      </Seccion>

      <Seccion
        titulo="Por reloj"
        descripcion="Aplica solo a ese reloj y manda sobre el de su marca y el del catálogo."
      >
        <div className="space-y-2 py-5">
          <Label htmlFor="buscar-reloj-descuento">Buscar reloj</Label>
          <Input
            id="buscar-reloj-descuento"
            value={busqueda}
            onChange={(evento) => setBusqueda(evento.target.value)}
            placeholder="Marca o nombre"
            className="max-w-md"
          />
        </div>
        {relojesVisibles.length === 0 ? (
          <p className="border-t border-linea py-5 text-body-md text-tinta-3">
            Ningún reloj coincide con la búsqueda.
          </p>
        ) : (
          relojesVisibles.map((reloj) => {
            const propio = de("RELOJ", reloj.id);
            return (
              <FilaDescuento
                key={reloj.id}
                nombre={`${reloj.marca.nombre} ${reloj.nombre}`}
                detalle={<DetalleReloj reloj={reloj} propio={propio !== null} />}
                {...fila(`reloj-${reloj.id}`, "RELOJ", reloj.id)}
              />
            );
          })
        )}
      </Seccion>
    </div>
  );
}
