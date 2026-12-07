"use client";

import { useState, type ReactNode } from "react";
import { CircleAlertIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { esquemaPorcentajeDescuento } from "@omshato/contratos";

/** Lee lo escrito: un entero, o nulo si está vacío. Lo que no sea número se deja pasar para que la validación lo rechace. */
function leerPorcentaje(texto: string) {
  const limpio = texto.trim();
  return limpio === "" ? null : Number(limpio);
}

/**
 * Una fila con el porcentaje de descuento de un reloj, una marca o el catálogo. Aplica el que se
 * escribe y, si ya hay uno guardado, deja quitarlo. El resultado lo informa quien la usa.
 */
export function FilaDescuento({
  nombre,
  detalle,
  porcentaje,
  pendiente,
  error,
  alAplicar,
  alQuitar,
}: {
  nombre: string;
  /** Texto secundario bajo el nombre: precio, estado, aviso. */
  detalle?: ReactNode;
  /** El descuento guardado en este alcance, o nulo si no hay. */
  porcentaje: number | null;
  pendiente: boolean;
  error?: string | null;
  alAplicar: (porcentaje: number) => void;
  alQuitar: () => void;
}) {
  const [texto, setTexto] = useState(porcentaje === null ? "" : String(porcentaje));
  // Si el valor guardado cambia desde fuera (otra fila, otra pestaña), el campo lo sigue.
  const [guardado, setGuardado] = useState(porcentaje);
  if (porcentaje !== guardado) {
    setGuardado(porcentaje);
    setTexto(porcentaje === null ? "" : String(porcentaje));
  }

  const valor = leerPorcentaje(texto);
  const validacion =
    valor === null ? null : esquemaPorcentajeDescuento.safeParse({ porcentaje: valor });
  const mensaje = validacion && !validacion.success ? validacion.error.issues[0]?.message : null;
  const sinCambios = valor === porcentaje;
  const idError = `error-${nombre.replace(/\W+/g, "-")}`;

  return (
    <div className="grid gap-4 border-b border-linea py-5 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
      <div className="min-w-0 space-y-1">
        <p className="truncate text-body-md text-tinta">{nombre}</p>
        {detalle && <div className="text-body-sm text-tinta-3">{detalle}</div>}
      </div>

      <form
        className="flex flex-wrap items-start gap-3"
        onSubmit={(evento) => {
          evento.preventDefault();
          if (validacion?.success) alAplicar(validacion.data.porcentaje);
        }}
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Input
              aria-label={`Porcentaje de descuento para ${nombre}`}
              aria-invalid={mensaje ? true : undefined}
              aria-describedby={mensaje ? idError : undefined}
              inputMode="numeric"
              placeholder="0"
              value={texto}
              onChange={(evento) => setTexto(evento.target.value)}
              className="dato h-11 w-24 px-3 text-right"
            />
            <span aria-hidden="true" className="dato text-tinta-2">
              %
            </span>
          </div>
        </div>
        <Button
          type="submit"
          size="sm"
          className="h-11"
          disabled={pendiente || !validacion?.success || sinCambios}
        >
          Aplicar
        </Button>
        {porcentaje !== null && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-11"
            disabled={pendiente}
            onClick={alQuitar}
            aria-label={`Quitar el descuento de ${nombre}`}
          >
            Quitar
          </Button>
        )}
        {(mensaje || error) && (
          <p
            id={idError}
            role="alert"
            className="flex basis-full items-start gap-2 text-body-sm text-tinta"
          >
            <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {mensaje ?? error}
          </p>
        )}
      </form>
    </div>
  );
}
