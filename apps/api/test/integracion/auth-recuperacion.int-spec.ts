import { PasswordHasher } from "@nestjs/authentication";
import request from "supertest";

import { CorreoService } from "../../src/common/correo/correo.service.js";
import { Administrador } from "../../src/modules/auth/entities/administrador.entity.js";
import { RecuperacionContrasena } from "../../src/modules/auth/entities/recuperacion-contrasena.entity.js";
import { hashDeCodigo } from "../../src/modules/auth/recuperacion.service.js";
import {
  CLAVE,
  type ContextoIntegracion,
  crearAppConBaseDeDatos,
} from "../ayudantes/app-integracion.js";

const NUEVA = "clave-nueva-de-prueba-987";

let contexto: ContextoIntegracion;
let contador = 0;
// El correo no sale de verdad: se guardan los que se piden.
const enviar = vi.fn<
  (correo: { para: string | string[]; asunto: string; texto: string }) => Promise<boolean>
>(() => Promise.resolve(true));

beforeAll(async () => {
  contexto = await crearAppConBaseDeDatos((constructor) =>
    constructor.overrideProvider(CorreoService).useValue({ enviar, activo: true }),
  );
});

afterAll(async () => {
  await contexto.cerrar();
});

beforeEach(() => {
  enviar.mockClear();
});

const http = () => request(contexto.app.getHttpServer());
const administradores = () => contexto.bd.getRepository(Administrador);
const enlaces = () => contexto.bd.getRepository(RecuperacionContrasena);

async function crearAdmin() {
  contador += 1;
  const correo = `recupera${contador}@omshato.test`;
  const administrador = await administradores().save({
    nombre: "Administradora de prueba",
    correo,
    // El mismo hash barato que usa el API en las pruebas.
    contrasenaHash: await contexto.app.get(PasswordHasher).hash(CLAVE),
  });
  return { correo, id: administrador.id };
}

const pedirEnlace = (correo: string) => http().post("/api/auth/recuperar").send({ correo });
const restablecer = (token: string, contrasenaNueva = NUEVA) =>
  http().post("/api/auth/restablecer").send({ token, contrasenaNueva });
const entrar = (correo: string, contrasena: string) =>
  http().post("/api/auth/login").send({ correo, contrasena });

/** El enlace sale en segundo plano: se espera a que el correo se haya pedido y se lee su código. */
async function codigoEnviado(correo: string) {
  await vi.waitFor(() => {
    expect(enviar.mock.calls.some(([c]) => c.para === correo)).toBe(true);
  });
  const llamada = enviar.mock.calls.find(([c]) => c.para === correo && /token=/.test(c.texto));
  const coincidencia = /\/admin\/restablecer\?token=([\w-]+)/.exec(llamada?.[0].texto ?? "");
  expect(coincidencia).not.toBeNull();
  return coincidencia![1];
}

describe("recuperar la contraseña", () => {
  it("manda el enlace por correo y guarda solo el hash del código", async () => {
    const { correo, id } = await crearAdmin();

    await pedirEnlace(correo).expect(204);
    const codigo = await codigoEnviado(correo);

    const [guardado] = await enlaces().find({ where: { idAdministrador: id } });
    expect(guardado.tokenHash).toBe(hashDeCodigo(codigo));
    expect(guardado.tokenHash).not.toContain(codigo);
    expect(guardado.fechaUsado).toBeNull();
    const minutos = (guardado.fechaExpira.getTime() - guardado.fechaCreacion.getTime()) / 60_000;
    expect(minutos).toBeGreaterThan(29);
    expect(minutos).toBeLessThanOrEqual(30.1);
  });

  it("responde lo mismo si el correo no existe y no manda nada", async () => {
    const existente = await crearAdmin();
    const real = await pedirEnlace(existente.correo);
    const falso = await pedirEnlace("nadie@omshato.test");

    expect(falso.status).toBe(204);
    expect(falso.status).toBe(real.status);
    expect(falso.text).toBe(real.text);
    await codigoEnviado(existente.correo);
    expect(enviar.mock.calls.some(([c]) => c.para === "nadie@omshato.test")).toBe(false);
    expect(await enlaces().count()).toBeGreaterThan(0);
  });

  it("no manda un segundo enlace si se pide otro enseguida", async () => {
    const { correo, id } = await crearAdmin();

    await pedirEnlace(correo).expect(204);
    await codigoEnviado(correo);
    await pedirEnlace(correo).expect(204);
    // Da tiempo a que el segundo, si existiera, ya se hubiera enviado.
    await new Promise((resolver) => setTimeout(resolver, 300));

    expect(enviar.mock.calls.filter(([c]) => c.para === correo)).toHaveLength(1);
    expect(await enlaces().countBy({ idAdministrador: id })).toBe(1);
  });

  it("un enlace nuevo deja sin efecto el anterior", async () => {
    const { correo, id } = await crearAdmin();
    await pedirEnlace(correo).expect(204);
    const primero = await codigoEnviado(correo);

    // Pasa el tiempo de espera entre un enlace y otro.
    await enlaces().update(
      { idAdministrador: id },
      { fechaCreacion: new Date(Date.now() - 120_000) },
    );
    enviar.mockClear();
    await pedirEnlace(correo).expect(204);
    const segundo = await codigoEnviado(correo);

    expect(segundo).not.toBe(primero);
    await restablecer(primero).expect(400);
    await restablecer(segundo).expect(204);
  });

  it("exige un correo bien formado en el cuerpo", async () => {
    await http().post("/api/auth/recuperar").send({}).expect(400);
  });
});

describe("restablecer la contraseña", () => {
  it("cambia la contraseña, gasta el enlace y avisa por correo", async () => {
    const { correo } = await crearAdmin();
    await pedirEnlace(correo).expect(204);
    const codigo = await codigoEnviado(correo);
    enviar.mockClear();

    await restablecer(codigo).expect(204);

    await entrar(correo, NUEVA).expect(200);
    await entrar(correo, CLAVE).expect(401);
    const reuso = await restablecer(codigo, "otra-clave-distinta-1").expect(400);
    expect(reuso.body.codigo).toBe("ENLACE_INVALIDO");
    await vi.waitFor(() => {
      expect(enviar).toHaveBeenCalledWith(
        expect.objectContaining({ para: correo, asunto: expect.stringContaining("cambió") }),
      );
    });
  });

  it("cierra las sesiones abiertas de la cuenta", async () => {
    const { correo } = await crearAdmin();
    const abierta = await entrar(correo, CLAVE).expect(200);
    const cookie = (abierta.headers["set-cookie"] as unknown as string[])[0].split(";")[0];
    await http().get("/api/auth/yo").set("Cookie", cookie).expect(200);

    await pedirEnlace(correo).expect(204);
    await restablecer(await codigoEnviado(correo)).expect(204);

    await http().get("/api/auth/yo").set("Cookie", cookie).expect(401);
  });

  it("levanta el bloqueo por intentos fallidos", async () => {
    const { correo, id } = await crearAdmin();
    await administradores().update(
      { id },
      { intentosFallidos: 5, bloqueadoHasta: new Date(Date.now() + 10 * 60_000) },
    );
    await entrar(correo, CLAVE).expect(429);

    await pedirEnlace(correo).expect(204);
    await restablecer(await codigoEnviado(correo)).expect(204);

    await entrar(correo, NUEVA).expect(200);
  });

  it("rechaza un enlace vencido", async () => {
    const { correo, id } = await crearAdmin();
    await pedirEnlace(correo).expect(204);
    const codigo = await codigoEnviado(correo);
    await enlaces().update({ idAdministrador: id }, { fechaExpira: new Date(Date.now() - 1000) });

    const respuesta = await restablecer(codigo).expect(400);

    expect(respuesta.body.codigo).toBe("ENLACE_INVALIDO");
    await entrar(correo, CLAVE).expect(200);
  });

  it("rechaza un código que nunca se emitió", async () => {
    const respuesta = await restablecer("a".repeat(43)).expect(400);
    expect(respuesta.body.codigo).toBe("ENLACE_INVALIDO");
  });

  it("rechaza una contraseña nueva corta sin gastar el enlace", async () => {
    const { correo } = await crearAdmin();
    await pedirEnlace(correo).expect(204);
    const codigo = await codigoEnviado(correo);

    await restablecer(codigo, "corta").expect(400);

    await restablecer(codigo).expect(204);
  });

  it("si el mismo enlace llega dos veces a la vez, solo uno gana", async () => {
    const { correo } = await crearAdmin();
    await pedirEnlace(correo).expect(204);
    const codigo = await codigoEnviado(correo);

    const [a, b] = await Promise.all([
      restablecer(codigo, NUEVA),
      restablecer(codigo, `${NUEVA}-2`),
    ]);

    expect([a.status, b.status].toSorted((x, y) => x - y)).toEqual([204, 400]);
  });
});
