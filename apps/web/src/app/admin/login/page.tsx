import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { FormularioLogin } from "@/components/admin/sesion/formulario-login";
import { MarcoSesion } from "@/components/admin/sesion/marco-sesion";
import { obtenerSesion } from "@/lib/auth/sesion";

export const metadata: Metadata = { title: "Iniciar sesión" };
export const dynamic = "force-dynamic";

export default async function PaginaLogin({
  searchParams,
}: {
  searchParams: Promise<{ restablecida?: string }>;
}) {
  // Quien ya tiene sesión no necesita ver el formulario.
  if (await obtenerSesion()) redirect("/admin/pedidos");
  const { restablecida } = await searchParams;

  return (
    <MarcoSesion>
      {/* Se lee aquí, en el servidor y al momento de la solicitud: la clave del sitio es pública. */}
      <FormularioLogin
        claveTurnstile={process.env.TURNSTILE_SITE_KEY || undefined}
        contrasenaRestablecida={restablecida === "1"}
      />
    </MarcoSesion>
  );
}
