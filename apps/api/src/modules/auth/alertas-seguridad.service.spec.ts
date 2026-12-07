import type { CorreoService } from "../../common/correo/correo.service.js";
import { AlertasSeguridadService } from "./alertas-seguridad.service.js";

const enviar = vi.fn();
const servicio = new AlertasSeguridadService({ enviar } as unknown as CorreoService);

const administrador = { nombre: "Ana", correo: "ana@omshato.test" };
const contexto = { ip: "203.0.113.7", dispositivo: "Chrome 140 en Windows" };

beforeEach(() => {
  enviar.mockReset();
  enviar.mockResolvedValue(true);
});

describe("AlertasSeguridadService", () => {
  it("avisa de un acceso nuevo a la cuenta, con la IP y el dispositivo", async () => {
    await servicio.accesoDesdeLugarNuevo(administrador, contexto);

    expect(enviar).toHaveBeenCalledTimes(1);
    const correo = enviar.mock.calls[0][0];
    expect(correo.para).toBe("ana@omshato.test");
    expect(correo.asunto).toBe("Nuevo inicio de sesión en el panel");
    expect(correo.texto).toContain("Hola Ana");
    expect(correo.texto).toContain("203.0.113.7");
    expect(correo.texto).toContain("Chrome 140 en Windows");
  });

  it("dice 'desconocido' cuando no hay IP ni dispositivo", async () => {
    await servicio.accesoDesdeLugarNuevo(administrador, {});

    expect(enviar.mock.calls[0][0].texto).toContain("Dirección IP: desconocida");
    expect(enviar.mock.calls[0][0].texto).toContain("Dispositivo: desconocido");
  });

  it("avisa del bloqueo con los minutos y sin decir que alguien entró", async () => {
    await servicio.cuentaBloqueada(administrador, contexto, 15);

    const { asunto, texto } = enviar.mock.calls[0][0];
    expect(asunto).toContain("bloqueó");
    expect(texto).toContain("15 minutos");
    expect(texto).toContain("Nadie entró");
  });
});
