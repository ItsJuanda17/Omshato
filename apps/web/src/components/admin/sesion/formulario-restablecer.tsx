"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlertIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Campo } from "@/components/ui/campo";
import { Input } from "@/components/ui/input";
import { restablecerContrasena } from "@/lib/api/auth";
import { LARGO_MINIMO_CONTRASENA } from "@/lib/api/tipos";
import { esquemaFormularioRestablecer, type DatosRestablecer } from "@/lib/validaciones/auth";

export function FormularioRestablecer({ token }: { token: string }) {
  const router = useRouter();
  const [error, setError] = useState<{ mensaje: string; enlaceInvalido: boolean } | null>(null);
  const [listo, setListo] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<DatosRestablecer>({
    resolver: zodResolver(esquemaFormularioRestablecer),
    defaultValues: { contrasenaNueva: "", confirmacion: "" },
  });

  async function enviar(datos: DatosRestablecer) {
    setError(null);
    try {
      const resultado = await restablecerContrasena({
        token,
        contrasenaNueva: datos.contrasenaNueva,
      });
      if (!resultado.ok) {
        setError({ mensaje: resultado.mensaje, enlaceInvalido: Boolean(resultado.enlaceInvalido) });
        return;
      }
      setListo(true);
      router.replace("/admin/login?restablecida=1");
    } catch {
      setError({
        mensaje: "No pudimos cambiar la contraseña. Inténtalo de nuevo.",
        enlaceInvalido: false,
      });
    }
  }

  return (
    <form
      onSubmit={handleSubmit(enviar)}
      noValidate
      className="space-y-6 border border-linea bg-superficie p-6"
    >
      <p className="text-body-md text-tinta-2">
        Elige una contraseña nueva para tu cuenta. Al cambiarla se cerrarán las sesiones abiertas.
      </p>

      {error && (
        <div role="alert" className="space-y-3 border border-tinta p-4">
          <div className="flex items-start gap-3">
            <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p className="text-body-md text-tinta">{error.mensaje}</p>
          </div>
          {error.enlaceInvalido && (
            <Link href="/admin/recuperar" className="etiqueta underline underline-offset-4">
              Pedir un enlace nuevo
            </Link>
          )}
        </div>
      )}

      <Campo
        id="contrasenaNueva"
        etiqueta="Contraseña nueva"
        error={errors.contrasenaNueva?.message}
        ayuda={`Mínimo ${LARGO_MINIMO_CONTRASENA} caracteres.`}
      >
        {(atributos) => (
          <Input
            {...atributos}
            {...register("contrasenaNueva")}
            type="password"
            autoComplete="new-password"
            autoFocus
          />
        )}
      </Campo>

      <Campo id="confirmacion" etiqueta="Repite la contraseña" error={errors.confirmacion?.message}>
        {(atributos) => (
          <Input
            {...atributos}
            {...register("confirmacion")}
            type="password"
            autoComplete="new-password"
          />
        )}
      </Campo>

      <Button type="submit" disabled={isSubmitting || listo} className="w-full">
        {isSubmitting || listo ? "Guardando…" : "Cambiar contraseña"}
      </Button>
    </form>
  );
}
