import { NextResponse, type NextRequest } from "next/server";

/**
 * Entorno de pruebas: si `ACCESO_PRUEBAS` tiene el valor `usuario:clave`, todo el sitio (público
 * y panel) pide ese usuario y clave del navegador antes de mostrar nada. Así solo entra quien
 * recibió el acceso, y los buscadores no ven nada. Sin la variable no hace nada: en producción y
 * en desarrollo el sitio es el de siempre.
 *
 * La variable se lee en cada solicitud (no al compilar), así se cambia sin volver a desplegar.
 */
function esIgual(a: string, b: string) {
  // Recorre todo aunque encuentre una diferencia: el tiempo no delata cuántos caracteres acertó.
  let diferencia = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    diferencia |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diferencia === 0;
}

function credencialesDe(request: NextRequest) {
  const [tipo, valor] = (request.headers.get("authorization") ?? "").split(" ");
  if (tipo?.toLowerCase() !== "basic" || !valor) return "";
  try {
    return new TextDecoder().decode(Uint8Array.from(atob(valor), (c) => c.charCodeAt(0)));
  } catch {
    return "";
  }
}

export function proxy(request: NextRequest) {
  const acceso = process.env.ACCESO_PRUEBAS;
  if (!acceso) return NextResponse.next();

  const encabezados = { "X-Robots-Tag": "noindex, nofollow, noarchive" };
  if (esIgual(credencialesDe(request), acceso)) {
    const respuesta = NextResponse.next();
    for (const [nombre, valor] of Object.entries(encabezados)) respuesta.headers.set(nombre, valor);
    return respuesta;
  }
  return new NextResponse("Entorno de pruebas de Omshato. Pide el acceso a quien lo administra.", {
    status: 401,
    headers: {
      ...encabezados,
      "WWW-Authenticate": 'Basic realm="Omshato (pruebas)", charset="UTF-8"',
    },
  });
}

export const config = {
  // Todo menos los archivos estáticos de Next y las fotos del catálogo (públicas de todos modos): el
  // optimizador de imágenes las pide por dentro, sin las credenciales del navegador.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|fotos/).*)"],
};
