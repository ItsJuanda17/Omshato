"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlertIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Campo } from "@/components/ui/campo";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { SelectorBusqueda } from "@/components/ui/selector-busqueda";
import { Textarea } from "@/components/ui/textarea";
import { crearPedido } from "@/lib/api/pedidos";
import type { Ciudad, Departamento } from "@/lib/api/tipos";
import { guardarPedidoReciente } from "@/lib/pedidos/pedido-reciente";
import { esquemaFormularioPedido, type DatosFormularioPedido } from "@/lib/validaciones/pedido";

interface Props {
  idReloj: number;
  departamentos: Departamento[];
  ciudades: Ciudad[];
}

/**
 * Formulario de pedido sin registro, en una sola pantalla (CAL-1).
 * Los mensajes salen junto a cada campo y nunca se borra lo escrito (REQ-PED-7).
 */
export function FormularioPedido({ idReloj, departamentos, ciudades }: Props) {
  const router = useRouter();
  const [errorServidor, setErrorServidor] = useState<string | null>(null);
  const [registrado, setRegistrado] = useState(false);
  // Misma clave en cada reintento: el servicio no registra el pedido dos veces (REQ-PED-12).
  const [claveIdempotencia] = useState(() => crypto.randomUUID());

  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<DatosFormularioPedido>({
    resolver: zodResolver(esquemaFormularioPedido),
    mode: "onTouched",
    defaultValues: {
      nombre: "",
      telefono: "",
      departamento: "",
      ciudad: "",
      direccion: "",
      barrio: "",
      informacionAdicional: "",
      aceptaPolitica: false,
    },
  });

  const campoTelefono = register("telefono");
  const departamento = useWatch({ control, name: "departamento" });
  const opcionesDepartamento = useMemo(
    () => departamentos.map((d) => ({ valor: String(d.id), etiqueta: d.nombre })),
    [departamentos],
  );
  const opcionesCiudad = useMemo(
    () =>
      ciudades
        .filter((c) => String(c.idDepartamento) === departamento)
        .map((c) => ({ valor: String(c.id), etiqueta: c.nombre })),
    [ciudades, departamento],
  );

  async function enviar(datos: DatosFormularioPedido) {
    setErrorServidor(null);
    try {
      const resultado = await crearPedido({
        idReloj,
        nombreComprador: datos.nombre,
        telefonoComprador: datos.telefono,
        idCiudad: Number(datos.ciudad),
        direccion: datos.direccion,
        barrio: datos.barrio,
        informacionAdicional: datos.informacionAdicional || null,
        aceptaPolitica: true,
        claveIdempotencia,
      });

      if (!resultado.ok) {
        setErrorServidor(resultado.mensaje);
        return;
      }
      setRegistrado(true);
      guardarPedidoReciente(resultado.pedido);
      router.push("/confirmacion");
    } catch {
      setErrorServidor(
        "No pudimos registrar tu pedido. Revisa tu conexión e inténtalo de nuevo; tus datos siguen aquí.",
      );
    }
  }

  const enviando = isSubmitting || registrado;

  return (
    <form onSubmit={handleSubmit(enviar)} noValidate className="space-y-8">
      {errorServidor && (
        <div role="alert" className="flex gap-3 border border-tinta bg-superficie p-5">
          <CircleAlertIcon className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <div className="space-y-3">
            <p className="text-body-md text-tinta">{errorServidor}</p>
            <Link href="/#catalogo" className="etiqueta text-tinta underline underline-offset-4">
              Ver el catálogo
            </Link>
          </div>
        </div>
      )}

      <fieldset className="space-y-6">
        <legend className="etiqueta mb-6 w-full border-b border-linea pb-3 text-tinta">
          1. Tus datos de contacto
        </legend>

        <Campo id="nombre" etiqueta="Nombre y apellidos" error={errors.nombre?.message}>
          {(atributos) => (
            <Input
              {...atributos}
              {...register("nombre")}
              autoComplete="name"
              placeholder="Como aparece en tu documento"
            />
          )}
        </Campo>

        <Campo
          id="telefono"
          etiqueta="Celular o WhatsApp"
          error={errors.telefono?.message}
          ayuda="Por aquí te contactaremos. 10 dígitos, sin espacios."
        >
          {(atributos) => (
            <div className="relative">
              <span
                aria-hidden="true"
                className="dato pointer-events-none absolute top-1/2 left-5 -translate-y-1/2 text-body-md text-tinta-3"
              >
                +57
              </span>
              <Input
                {...atributos}
                {...campoTelefono}
                onChange={(evento) => {
                  // Quita espacios y guiones al escribir o pegar, antes de validar.
                  evento.target.value = evento.target.value.replace(/\D/g, "");
                  return campoTelefono.onChange(evento);
                }}
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                maxLength={14}
                placeholder="3001234567"
                className="dato pl-14"
              />
            </div>
          )}
        </Campo>
      </fieldset>

      <fieldset className="space-y-6">
        <legend className="etiqueta mb-6 w-full border-b border-linea pb-3 text-tinta">
          2. Dónde te lo entregamos
        </legend>

        <div className="grid gap-6 sm:grid-cols-2">
          <Campo id="departamento" etiqueta="Departamento" error={errors.departamento?.message}>
            {(atributos) => (
              <Controller
                control={control}
                name="departamento"
                render={({ field }) => (
                  <SelectorBusqueda
                    {...atributos}
                    opciones={opcionesDepartamento}
                    valor={field.value}
                    alCambiar={(valor) => {
                      field.onChange(valor);
                      // Otro departamento deja sin efecto la ciudad que había.
                      setValue("ciudad", "", { shouldValidate: false });
                    }}
                    alSalir={field.onBlur}
                    placeholder="Escribe o elige un departamento"
                    sinResultados="No hay ningún departamento con ese nombre."
                  />
                )}
              />
            )}
          </Campo>

          <Campo id="ciudad" etiqueta="Ciudad o municipio" error={errors.ciudad?.message}>
            {(atributos) => (
              <Controller
                control={control}
                name="ciudad"
                render={({ field }) => (
                  <SelectorBusqueda
                    {...atributos}
                    opciones={opcionesCiudad}
                    valor={field.value}
                    alCambiar={field.onChange}
                    alSalir={field.onBlur}
                    deshabilitado={!departamento}
                    placeholder={
                      departamento ? "Escribe o elige una ciudad" : "Primero elige un departamento"
                    }
                    sinResultados="No hay ninguna ciudad con ese nombre en este departamento."
                  />
                )}
              />
            )}
          </Campo>
        </div>

        <div className="grid gap-6 sm:grid-cols-2">
          <Campo id="direccion" etiqueta="Dirección de entrega" error={errors.direccion?.message}>
            {(atributos) => (
              <Input
                {...atributos}
                {...register("direccion")}
                autoComplete="address-line1"
                placeholder="Cra 49A # 48-87"
              />
            )}
          </Campo>

          <Campo id="barrio" etiqueta="Barrio" error={errors.barrio?.message}>
            {(atributos) => (
              <Input
                {...atributos}
                {...register("barrio")}
                autoComplete="address-level3"
                placeholder="Ciudad Córdoba"
              />
            )}
          </Campo>
        </div>

        <Campo
          id="informacion-adicional"
          etiqueta="Información adicional (opcional)"
          error={errors.informacionAdicional?.message}
          ayuda="Casa o apartamento, piso, color de la fachada o cualquier indicación para encontrarte."
        >
          {(atributos) => (
            <Textarea
              {...atributos}
              {...register("informacionAdicional")}
              autoComplete="address-line2"
              rows={2}
              placeholder="Casa, piso 03, de color blanco"
            />
          )}
        </Campo>
      </fieldset>

      <div className="space-y-3 border-t border-linea pt-8">
        <Controller
          control={control}
          name="aceptaPolitica"
          render={({ field }) => (
            <label className="flex cursor-pointer items-start gap-3 text-body-sm text-tinta-2">
              <Checkbox
                checked={field.value}
                onCheckedChange={(valor) => field.onChange(valor)}
                onBlur={field.onBlur}
                aria-invalid={errors.aceptaPolitica ? true : undefined}
                aria-describedby={errors.aceptaPolitica ? "politica-error" : undefined}
                className="mt-0.5"
              />
              <span>
                Acepto la{" "}
                <Link
                  href="/politica-datos"
                  target="_blank"
                  className="text-tinta underline underline-offset-4"
                >
                  política de tratamiento de datos personales
                  <span className="sr-only"> (se abre en una pestaña nueva)</span>
                </Link>{" "}
                (Ley 1581 de 2012).
              </span>
            </label>
          )}
        />
        {errors.aceptaPolitica && (
          <p id="politica-error" className="flex items-start gap-2 text-body-sm text-tinta">
            <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {errors.aceptaPolitica.message}
          </p>
        )}
      </div>

      <div className="space-y-3">
        <Button type="submit" disabled={enviando} className="w-full sm:w-auto">
          {enviando ? "Enviando pedido…" : "Enviar pedido"}
        </Button>
        <p className="text-body-sm text-tinta-3">
          No se hace ningún cobro en línea. Te contactaremos por WhatsApp para coordinar el pago y
          el envío.
        </p>
      </div>
    </form>
  );
}
