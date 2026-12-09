"use client";

import { useEffect, useRef } from "react";

/** Lo mínimo que usamos del script de Cloudflare Turnstile. */
interface ApiTurnstile {
  render: (
    contenedor: HTMLElement,
    opciones: {
      sitekey: string;
      language: string;
      theme: "light" | "dark" | "auto";
      callback: (token: string) => void;
      "expired-callback": () => void;
      "error-callback": () => void;
    },
  ) => string;
  reset: (idWidget: string) => void;
  remove: (idWidget: string) => void;
}

declare global {
  interface Window {
    turnstile?: ApiTurnstile;
  }
}

const URL_SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let cargaDelScript: Promise<void> | null = null;

/** Carga el script una sola vez por página, aunque el formulario se monte varias veces. */
function cargarScript() {
  cargaDelScript ??= new Promise<void>((resolver, rechazar) => {
    const script = document.createElement("script");
    script.src = URL_SCRIPT;
    script.async = true;
    script.onload = () => resolver();
    script.onerror = () => {
      // Si falla (red, bloqueador), el siguiente intento vuelve a cargarlo.
      cargaDelScript = null;
      script.remove();
      rechazar(new Error("No se pudo cargar Turnstile"));
    };
    document.head.appendChild(script);
  });
  return cargaDelScript;
}

interface Props {
  /** La clave pública del sitio (no es secreta). */
  claveSitio: string;
  /** Recibe el token cuando la persona pasa el reto, y `null` cuando vence o falla. */
  alCambiar: (token: string | null) => void;
  /** Súbelo para pedir un reto nuevo: el token es de un solo uso, así que tras enviarlo no sirve. */
  reinicio?: number;
}

/** El reto de Cloudflare Turnstile: comprueba que quien escribe es una persona y no un bot. */
export function Turnstile({ claveSitio, alCambiar, reinicio = 0 }: Props) {
  const contenedor = useRef<HTMLDivElement>(null);
  const idWidget = useRef<string | null>(null);
  const alCambiarActual = useRef(alCambiar);

  useEffect(() => {
    alCambiarActual.current = alCambiar;
  });

  useEffect(() => {
    let cancelado = false;
    cargarScript()
      .then(() => {
        if (cancelado || !contenedor.current || !window.turnstile) return;
        idWidget.current = window.turnstile.render(contenedor.current, {
          sitekey: claveSitio,
          language: "es",
          theme: "light",
          callback: (token) => alCambiarActual.current(token),
          "expired-callback": () => alCambiarActual.current(null),
          "error-callback": () => alCambiarActual.current(null),
        });
      })
      .catch(() => alCambiarActual.current(null));

    return () => {
      cancelado = true;
      if (idWidget.current) window.turnstile?.remove(idWidget.current);
      idWidget.current = null;
    };
  }, [claveSitio]);

  useEffect(() => {
    if (reinicio > 0 && idWidget.current) {
      window.turnstile?.reset(idWidget.current);
      alCambiarActual.current(null);
    }
  }, [reinicio]);

  return <div ref={contenedor} className="flex min-h-[65px] justify-center" />;
}
