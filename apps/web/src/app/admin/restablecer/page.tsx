import type { Metadata } from "next";
import Link from "next/link";

import { FormularioRestablecer } from "@/components/admin/sesion/formulario-restablecer";
import { MarcoSesion } from "@/components/admin/sesion/marco-sesion";

export const metadata: Metadata = {
  title: "Elegir contraseña nueva",
  // El código del enlace va en la dirección: que no salga en el Referer hacia ningún sitio.
  referrer: "no-referrer",
};
export const dynamic = "force-dynamic";

export default async function PaginaRestablecer({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;

  return (
    <MarcoSesion>
      {token ? (
        <FormularioRestablecer token={token} />
      ) : (
        <div className="space-y-6 border border-linea bg-superficie p-6">
          <p role="alert" className="text-body-md text-tinta">
            Este enlace no es válido. Pide uno nuevo desde el inicio de sesión.
          </p>
          <Link href="/admin/recuperar" className="etiqueta underline underline-offset-4">
            Pedir un enlace nuevo
          </Link>
        </div>
      )}
    </MarcoSesion>
  );
}
