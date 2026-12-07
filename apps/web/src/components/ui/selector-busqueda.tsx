"use client";

import { useMemo } from "react";
import { Combobox } from "@base-ui/react/combobox";
import { CheckIcon, ChevronDownIcon } from "lucide-react";

import type { AtributosControl } from "@/components/ui/campo";
import { cn } from "@/lib/utils";

export interface OpcionBusqueda {
  valor: string;
  etiqueta: string;
}

interface Props extends Partial<AtributosControl> {
  opciones: OpcionBusqueda[];
  /** El valor de la opción elegida, o texto vacío si no hay ninguna. */
  valor: string;
  alCambiar: (valor: string) => void;
  alSalir?: () => void;
  placeholder?: string;
  deshabilitado?: boolean;
  sinResultados?: string;
  className?: string;
}

/**
 * Campo en el que se escribe para filtrar una lista y solo se acepta una de sus opciones. La
 * búsqueda ignora tildes y mayúsculas ("bogota" encuentra "Bogotá"). Si lo escrito no es una
 * opción, al salir el campo vuelve a lo último que se eligió: no queda texto libre.
 */
export function SelectorBusqueda({
  opciones,
  valor,
  alCambiar,
  alSalir,
  placeholder,
  deshabilitado,
  sinResultados = "No encontramos coincidencias.",
  className,
  ...atributos
}: Props) {
  const items = useMemo(
    () => opciones.map((opcion) => ({ value: opcion.valor, label: opcion.etiqueta })),
    [opciones],
  );
  const elegida = items.find((item) => item.value === valor) ?? null;

  return (
    <Combobox.Root
      items={items}
      value={elegida}
      onValueChange={(item) => alCambiar(item?.value ?? "")}
      isItemEqualToValue={(a, b) => a.value === b.value}
      disabled={deshabilitado}
      autoHighlight
      autoComplete="off"
    >
      <Combobox.InputGroup className="relative">
        <Combobox.Input
          {...atributos}
          placeholder={placeholder}
          onBlur={alSalir}
          className={cn(
            "h-12 w-full min-w-0 rounded-none border border-linea bg-carbon-2 pr-12 pl-5 text-body-md text-tinta transition-colors outline-none placeholder:text-tenue focus-visible:border-tinta disabled:cursor-not-allowed disabled:opacity-40 aria-invalid:border-dashed aria-invalid:border-tinta",
            className,
          )}
        />
        <Combobox.Trigger
          aria-label="Mostrar las opciones"
          className="absolute top-0 right-0 flex h-12 w-12 cursor-pointer items-center justify-center text-tinta-2 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronDownIcon className="size-4" aria-hidden="true" />
        </Combobox.Trigger>
      </Combobox.InputGroup>

      <Combobox.Portal>
        <Combobox.Positioner className="z-50 outline-none" sideOffset={4}>
          <Combobox.Popup className="w-[var(--anchor-width)] max-w-[var(--available-width)] border border-linea bg-superficie text-tinta shadow-[0_12px_32px_rgb(0_0_0_/_45%)]">
            <Combobox.Empty className="px-5 py-4 text-body-sm text-tinta-3 empty:hidden">
              {sinResultados}
            </Combobox.Empty>
            <Combobox.List className="max-h-64 overflow-y-auto overscroll-contain py-1 outline-0 data-empty:p-0">
              {(item: { value: string; label: string }) => (
                <Combobox.Item
                  key={item.value}
                  value={item}
                  className="grid cursor-pointer grid-cols-[1.25rem_1fr] items-center gap-2 px-4 py-3 text-body-md outline-none select-none data-highlighted:bg-carbon-2 data-highlighted:text-tinta"
                >
                  <Combobox.ItemIndicator className="col-start-1">
                    <CheckIcon className="size-4" aria-hidden="true" />
                  </Combobox.ItemIndicator>
                  <span className="col-start-2">{item.label}</span>
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}
