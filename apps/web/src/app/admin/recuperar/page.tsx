import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { FormularioRecuperar } from "@/components/admin/sesion/formulario-recuperar";
import { MarcoSesion } from "@/components/admin/sesion/marco-sesion";
import { obtenerSesion } from "@/lib/auth/sesion";

export const metadata: Metadata = { title: "Recuperar contraseña" };
export const dynamic = "force-dynamic";

export default async function PaginaRecuperar() {
  if (await obtenerSesion()) redirect("/admin/pedidos");

  return (
    <MarcoSesion>
      <FormularioRecuperar claveTurnstile={process.env.TURNSTILE_SITE_KEY || undefined} />
    </MarcoSesion>
  );
}
