import { PasswordHasher } from "@nestjs/authentication";
import { BadRequestException, type INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import type { App } from "supertest/types.js";
import type { DataSource } from "typeorm";

import { AppModule } from "../../src/app.module.js";
import { TurnstileService } from "../../src/common/captcha/turnstile.service.js";
import { configurarApp } from "../../src/configurar-app.js";
import { Administrador } from "../../src/modules/auth/entities/administrador.entity.js";
import { crearBaseDePrueba } from "../ayudantes/base-de-datos.js";

const CLAVE = "clave-de-prueba-123";
const hasher = new PasswordHasher({ logN: 10 });

let app: INestApplication<App>;
let bd: DataSource;
let correo: string;
// Cloudflare no se llama de verdad: se reemplaza por un servicio que acepta solo "token-bueno".
const verificar = vi.fn((token: string | undefined) => {
  if (token !== "token-bueno") {
    throw new BadRequestException("No pudimos comprobar que eres una persona.", {
      errorCode: "CAPTCHA_INVALIDO",
    });
  }
  return Promise.resolve();
});

beforeAll(async () => {
  bd = await crearBaseDePrueba();
  const modulo = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PasswordHasher)
    .useValue(hasher)
    .overrideProvider(TurnstileService)
    .useValue({ verificar, activo: true })
    .compile();
  app = modulo.createNestApplication();
  configurarApp(app);
  await app.init();

  correo = "turnstile@omshato.test";
  await bd.getRepository(Administrador).save({
    nombre: "Administradora de prueba",
    correo,
    contrasenaHash: await hasher.hash(CLAVE),
  });
});

afterAll(async () => {
  await app.close();
  await bd.destroy();
});

const entrar = (cuerpo: Record<string, unknown>) =>
  request(app.getHttpServer())
    .post("/api/auth/login")
    .send({ correo, ...cuerpo });

const intentosFallidos = async () =>
  (await bd.query("SELECT intentos_fallidos FROM administrador WHERE correo = $1", [correo]))[0]
    .intentos_fallidos as number;

describe("inicio de sesión con Turnstile", () => {
  it("sin token válido responde 400 CAPTCHA_INVALIDO", async () => {
    const respuesta = await entrar({ contrasena: CLAVE }).expect(400);

    expect(respuesta.body.codigo).toBe("CAPTCHA_INVALIDO");
    expect(respuesta.headers["set-cookie"]).toBeUndefined();
  });

  it("con un token falso tampoco entra, aunque la contraseña sea correcta", async () => {
    await entrar({ contrasena: CLAVE, tokenTurnstile: "token-falso" }).expect(400);
  });

  it("el reto se comprueba antes que la contraseña: un bot no gasta intentos de la cuenta", async () => {
    for (let i = 0; i < 8; i += 1) {
      await entrar({ contrasena: "equivocada", tokenTurnstile: "token-falso" }).expect(400);
    }

    expect(await intentosFallidos()).toBe(0);
  });

  it("con un token bueno entra, y el API manda el token y la IP a la comprobación", async () => {
    verificar.mockClear();

    await entrar({ contrasena: CLAVE, tokenTurnstile: "token-bueno" }).expect(200);

    expect(verificar).toHaveBeenCalledWith("token-bueno", expect.any(String));
  });

  it("con un token bueno y contraseña equivocada responde 401 y cuenta el intento", async () => {
    await entrar({ contrasena: "equivocada", tokenTurnstile: "token-bueno" }).expect(401);

    expect(await intentosFallidos()).toBe(1);
  });

  it("rechaza un token desmesurado antes de llegar a Cloudflare", async () => {
    verificar.mockClear();

    await entrar({ contrasena: CLAVE, tokenTurnstile: "a".repeat(5000) }).expect(400);

    expect(verificar).not.toHaveBeenCalled();
  });
});
