import type { ConfigService } from "@nestjs/config";

const sendMail = vi.fn();
vi.mock("nodemailer", () => ({
  default: { createTransport: vi.fn(() => ({ sendMail })) },
}));

const { AlertasSeguridadService } = await import("./alertas-seguridad.service.js");

function crearServicio(entorno: Record<string, string | undefined>) {
  const config = { get: (clave: string) => entorno[clave] } as unknown as ConfigService<
    never,
    true
  >;
  return new AlertasSeguridadService(config as never);
}

const administrador = { nombre: "Ana", correo: "ana@omshato.test" };
const contexto = { ip: "203.0.113.7", dispositivo: "Chrome 140 en Windows" };

beforeEach(() => {
  sendMail.mockReset();
  sendMail.mockResolvedValue(undefined);
});

describe("AlertasSeguridadService", () => {
  it("sin SMTP no envía nada ni falla", async () => {
    const servicio = crearServicio({});

    await expect(servicio.accesoDesdeLugarNuevo(administrador, contexto)).resolves.toBeUndefined();
    await expect(servicio.cuentaBloqueada(administrador, contexto, 15)).resolves.toBeUndefined();
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("avisa de un acceso nuevo con la IP y el dispositivo, en texto plano", async () => {
    const servicio = crearServicio({
      SMTP_URL: "smtps://u:p@correo.test:465",
      CORREO_REMITENTE: "Omshato <alertas@omshato.test>",
    });

    await servicio.accesoDesdeLugarNuevo(administrador, contexto);

    expect(sendMail).toHaveBeenCalledTimes(1);
    const correo = sendMail.mock.calls[0][0];
    expect(correo).toMatchObject({
      from: "Omshato <alertas@omshato.test>",
      to: "ana@omshato.test",
      subject: "Omshato: Nuevo inicio de sesión en el panel",
    });
    expect(correo.text).toContain("Hola Ana");
    expect(correo.text).toContain("203.0.113.7");
    expect(correo.text).toContain("Chrome 140 en Windows");
    expect(correo.html).toBeUndefined();
  });

  it("avisa del bloqueo con los minutos y sin decir que alguien entró", async () => {
    const servicio = crearServicio({ SMTP_URL: "smtps://u:p@correo.test:465" });

    await servicio.cuentaBloqueada(administrador, contexto, 15);

    const { subject, text } = sendMail.mock.calls[0][0];
    expect(subject).toContain("bloqueó");
    expect(text).toContain("15 minutos");
    expect(text).toContain("Nadie entró");
  });

  it("si el correo falla no lanza: un SMTP caído no puede impedir entrar", async () => {
    sendMail.mockRejectedValue(new Error("SMTP caído"));
    const servicio = crearServicio({ SMTP_URL: "smtps://u:p@correo.test:465" });

    await expect(servicio.accesoDesdeLugarNuevo(administrador, contexto)).resolves.toBeUndefined();
  });
});
