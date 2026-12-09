import type { ConfigService } from "@nestjs/config";

const sendMail = vi.fn();
const createTransport = vi.fn((_opciones: unknown) => ({ sendMail }));
vi.mock("nodemailer", () => ({ default: { createTransport } }));

const { CorreoService } = await import("./correo.service.js");

function crearServicio(entorno: Record<string, string | undefined>) {
  const config = { get: (clave: string) => entorno[clave] } as unknown as ConfigService<
    never,
    true
  >;
  return new CorreoService(config as never);
}

const SMTP = { SMTP_URL: "smtps://u:p@correo.test:465" };

beforeEach(() => {
  sendMail.mockReset();
  sendMail.mockResolvedValue(undefined);
  createTransport.mockClear();
});

describe("CorreoService", () => {
  it("sin SMTP no envía nada, no falla y dice que no salió", async () => {
    const servicio = crearServicio({});

    expect(servicio.activo).toBe(false);
    await expect(
      servicio.enviar({ para: "ana@omshato.test", asunto: "x", texto: "y" }),
    ).resolves.toBe(false);
    expect(createTransport).not.toHaveBeenCalled();
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("envía texto plano con el remitente configurado y el prefijo Omshato", async () => {
    const servicio = crearServicio({
      ...SMTP,
      CORREO_REMITENTE: "Omshato <tienda@omshato.test>",
    });

    const salio = await servicio.enviar({
      para: ["ana@omshato.test", "luis@omshato.test"],
      asunto: "Pedido nuevo",
      texto: "Hola",
    });

    expect(salio).toBe(true);
    expect(sendMail).toHaveBeenCalledWith({
      from: "Omshato <tienda@omshato.test>",
      to: ["ana@omshato.test", "luis@omshato.test"],
      subject: "Omshato: Pedido nuevo",
      text: "Hola",
    });
  });

  it("pone tiempos máximos a la conexión para no dejar tareas colgadas", () => {
    crearServicio(SMTP);

    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        url: SMTP.SMTP_URL,
        connectionTimeout: expect.any(Number),
        socketTimeout: expect.any(Number),
      }),
    );
  });

  it("sin destinatarios no intenta enviar", async () => {
    const servicio = crearServicio(SMTP);

    await expect(servicio.enviar({ para: [], asunto: "x", texto: "y" })).resolves.toBe(false);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("si el SMTP falla no lanza: devuelve false", async () => {
    sendMail.mockRejectedValue(new Error("SMTP caído"));
    const servicio = crearServicio(SMTP);

    await expect(
      servicio.enviar({ para: "ana@omshato.test", asunto: "x", texto: "y" }),
    ).resolves.toBe(false);
  });
});
