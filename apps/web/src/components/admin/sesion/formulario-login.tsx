"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlertIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Campo } from "@/components/ui/campo";
import { Input } from "@/components/ui/input";
import { iniciarSesion } from "@/lib/api/auth";
import { esquemaInicioSesion, type DatosInicioSesion } from "@/lib/validaciones/auth";

import { Turnstile } from "./turnstile";

interface Props {
  /** La clave pública de Turnstile. Sin ella (desarrollo) el formulario no pide el reto. */
  claveTurnstile?: string;
}

export function FormularioLogin({ claveTurnstile }: Props) {
  const router = useRouter();
  const [errorSesion, setErrorSesion] = useState<string | null>(null);
  const [entrando, setEntrando] = useState(false);
  const [tokenTurnstile, setTokenTurnstile] = useState<string | null>(null);
  const [reinicioTurnstile, setReinicioTurnstile] = useState(0);
  const faltaVerificacion = Boolean(claveTurnstile) && !tokenTurnstile;

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<DatosInicioSesion>({
    resolver: zodResolver(esquemaInicioSesion),
    defaultValues: { correo: "", contrasena: "" },
  });

  async function enviar(datos: DatosInicioSesion) {
    setErrorSesion(null);
    try {
      const resultado = await iniciarSesion({
        ...datos,
        tokenTurnstile: tokenTurnstile ?? undefined,
      });
      if (!resultado.ok) {
        // El mensaje es genérico: no dice cuál de los dos datos falló (REQ-AUT-3).
        setErrorSesion(resultado.mensaje);
        // El token es de un solo uso: tras un intento, haya fallado o no, hay que pedir otro.
        setReinicioTurnstile((n) => n + 1);
        return;
      }
      setEntrando(true);
      router.replace("/admin/pedidos");
    } catch {
      setErrorSesion("No pudimos iniciar sesión. Inténtalo de nuevo.");
      setReinicioTurnstile((n) => n + 1);
    }
  }

  return (
    <form
      onSubmit={handleSubmit(enviar)}
      noValidate
      className="space-y-6 border border-linea bg-superficie p-6"
    >
      {errorSesion && (
        <div role="alert" className="flex items-start gap-3 border border-tinta p-4">
          <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p className="text-body-md text-tinta">{errorSesion}</p>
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

      <Campo id="contrasena" etiqueta="Contraseña" error={errors.contrasena?.message}>
        {(atributos) => (
          <Input
            {...atributos}
            {...register("contrasena")}
            type="password"
            autoComplete="current-password"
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

      <Button
        type="submit"
        disabled={isSubmitting || entrando || faltaVerificacion}
        className="w-full"
      >
        {isSubmitting || entrando ? "Entrando…" : "Ingresar al panel"}
      </Button>
    </form>
  );
}
