"use client";

import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlertIcon, MailCheckIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Campo } from "@/components/ui/campo";
import { Input } from "@/components/ui/input";
import { solicitarRecuperacion } from "@/lib/api/auth";
import { esquemaFormularioRecuperar, type DatosRecuperar } from "@/lib/validaciones/auth";

import { Turnstile } from "./turnstile";

interface Props {
  /** La clave pública de Turnstile. Sin ella (desarrollo) el formulario no pide el reto. */
  claveTurnstile?: string;
}

export function FormularioRecuperar({ claveTurnstile }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [correoEnviado, setCorreoEnviado] = useState<string | null>(null);
  const [tokenTurnstile, setTokenTurnstile] = useState<string | null>(null);
  const [reinicioTurnstile, setReinicioTurnstile] = useState(0);
  const faltaVerificacion = Boolean(claveTurnstile) && !tokenTurnstile;

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<DatosRecuperar>({
    resolver: zodResolver(esquemaFormularioRecuperar),
    defaultValues: { correo: "" },
  });

  async function enviar(datos: DatosRecuperar) {
    setError(null);
    try {
      const resultado = await solicitarRecuperacion({
        ...datos,
        tokenTurnstile: tokenTurnstile ?? undefined,
      });
      if (!resultado.ok) {
        setError(resultado.mensaje);
        // El token es de un solo uso: tras un intento hay que pedir otro.
        setReinicioTurnstile((n) => n + 1);
        return;
      }
      setCorreoEnviado(datos.correo);
    } catch {
      setError("No pudimos enviar el enlace. Inténtalo de nuevo.");
      setReinicioTurnstile((n) => n + 1);
    }
  }

  if (correoEnviado) {
    return (
      <div
        role="status"
        data-recuperacion-enviada
        className="space-y-6 border border-linea bg-superficie p-6"
      >
        <div className="flex items-start gap-3">
          <MailCheckIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div className="space-y-3 text-body-md text-tinta">
            {/* Es la misma respuesta exista o no la cuenta: no se revela cuáles están registradas. */}
            <p>
              Si <strong className="font-medium">{correoEnviado}</strong> es la cuenta del panel, te
              enviamos un enlace para elegir una contraseña nueva.
            </p>
            <p className="text-tinta-3">
              Revisa también la carpeta de correo no deseado. El enlace sirve una sola vez y vence
              en 30 minutos.
            </p>
          </div>
        </div>
        <Link href="/admin/login" className="etiqueta underline underline-offset-4">
          Volver al inicio de sesión
        </Link>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit(enviar)}
      noValidate
      className="space-y-6 border border-linea bg-superficie p-6"
    >
      <p className="text-body-md text-tinta-2">
        Escribe el correo de tu cuenta y te enviaremos un enlace para elegir una contraseña nueva.
      </p>

      {error && (
        <div role="alert" className="flex items-start gap-3 border border-tinta p-4">
          <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p className="text-body-md text-tinta">{error}</p>
        </div>
      )}

      <Campo id="correo" etiqueta="Correo electrónico" error={errors.correo?.message}>
        {(atributos) => (
          <Input
            {...atributos}
            {...register("correo")}
            type="email"
            autoComplete="username"
            autoFocus
          />
        )}
      </Campo>

      {claveTurnstile && (
        <Turnstile
          claveSitio={claveTurnstile}
          alCambiar={setTokenTurnstile}
          reinicio={reinicioTurnstile}
        />
      )}

      <Button type="submit" disabled={isSubmitting || faltaVerificacion} className="w-full">
        {isSubmitting ? "Enviando…" : "Enviarme el enlace"}
      </Button>

      <Link href="/admin/login" className="etiqueta block text-center underline underline-offset-4">
        Volver al inicio de sesión
      </Link>
    </form>
  );
}
