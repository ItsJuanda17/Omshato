import { ConfigService } from "@nestjs/config";

import { TurnstileService } from "./turnstile.service.js";

function crearServicio(secreto?: string) {
  const config = { get: () => secreto } as unknown as ConfigService<never, true>;
  return new TurnstileService(config as never);
}

function responder(cuerpo: unknown, estado = 200) {
  return vi.fn().mockResolvedValue(new Response(JSON.stringify(cuerpo), { status: estado }));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("TurnstileService", () => {
  it("sin clave secreta no comprueba nada ni llama a Cloudflare", async () => {
    const fetchFalso = responder({ success: false });
    vi.stubGlobal("fetch", fetchFalso);
    const servicio = crearServicio(undefined);

    await expect(servicio.verificar(undefined)).resolves.toBeUndefined();
    expect(servicio.activo).toBe(false);
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it("con clave secreta, un token ausente se rechaza sin llamar a Cloudflare", async () => {
    const fetchFalso = responder({ success: true });
    vi.stubGlobal("fetch", fetchFalso);

    await expect(crearServicio("secreto").verificar(undefined)).rejects.toMatchObject({
      status: 400,
      response: { errorCode: "CAPTCHA_INVALIDO" },
    });
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it("acepta un token que Cloudflare da por bueno y le manda secreto, token e IP", async () => {
    const fetchFalso = responder({ success: true });
    vi.stubGlobal("fetch", fetchFalso);

    await crearServicio("secreto").verificar("token-bueno", "203.0.113.7");

    const [url, opciones] = fetchFalso.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://challenges.cloudflare.com/turnstile/v0/siteverify");
    const enviado = opciones.body as URLSearchParams;
    expect(enviado.get("secret")).toBe("secreto");
    expect(enviado.get("response")).toBe("token-bueno");
    expect(enviado.get("remoteip")).toBe("203.0.113.7");
  });

  it("rechaza un token que Cloudflare no acepta", async () => {
    vi.stubGlobal("fetch", responder({ success: false, "error-codes": ["timeout-or-duplicate"] }));

    await expect(crearServicio("secreto").verificar("token-viejo")).rejects.toMatchObject({
      status: 400,
      response: { errorCode: "CAPTCHA_INVALIDO" },
    });
  });

  it("si Cloudflare no responde, rechaza con 503 en lugar de dejar pasar", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("sin red")));

    await expect(crearServicio("secreto").verificar("token")).rejects.toMatchObject({
      status: 503,
      response: { errorCode: "CAPTCHA_NO_DISPONIBLE" },
    });
  });

  it("si Cloudflare responde con un error HTTP, también rechaza con 503", async () => {
    vi.stubGlobal("fetch", responder({}, 500));

    await expect(crearServicio("secreto").verificar("token")).rejects.toMatchObject({
      status: 503,
    });
  });
});
