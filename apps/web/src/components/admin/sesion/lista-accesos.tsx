import type { AccesoAdministrador, ResultadoAcceso } from "@/lib/api/accesos";
import { formatoFechaHora, resumirDispositivo } from "@/lib/formato";

const etiquetas: Record<ResultadoAcceso, string> = {
  EXITOSO: "Entró",
  CREDENCIALES: "Contraseña incorrecta",
  BLOQUEADA: "Cuenta bloqueada",
};

/** Los últimos intentos de entrar a la cuenta, para que el administrador reconozca los suyos. */
export function ListaAccesos({ accesos }: { accesos: AccesoAdministrador[] }) {
  return (
    <section aria-labelledby="titulo-accesos" className="space-y-4">
      <header className="space-y-1">
        <h2 id="titulo-accesos" className="font-display text-headline-md uppercase">
          Accesos recientes
        </h2>
        <p className="text-body-md text-tinta-2">
          Los últimos intentos de entrar a tu cuenta. Si ves uno que no reconoces, cambia la
          contraseña.
        </p>
      </header>

      {accesos.length === 0 ? (
        <p className="border border-linea bg-superficie p-5 text-body-md text-tinta-2">
          Todavía no hay accesos registrados.
        </p>
      ) : (
        <ul className="divide-y divide-linea border border-linea bg-superficie">
          {accesos.map((acceso) => (
            <li
              key={acceso.id}
              className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 p-4"
            >
              <div>
                <p
                  className={acceso.resultado === "EXITOSO" ? "font-medium" : "font-medium italic"}
                >
                  {etiquetas[acceso.resultado]}
                </p>
                <p className="text-body-sm text-tinta-2">
                  {resumirDispositivo(acceso.dispositivo)}
                  {acceso.ip ? ` · IP ${acceso.ip}` : ""}
                </p>
              </div>
              <time dateTime={acceso.fecha} className="text-body-sm text-tinta-2">
                {formatoFechaHora(acceso.fecha)}
              </time>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
