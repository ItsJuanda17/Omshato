import { PasswordHasher } from "@nestjs/authentication";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import type { App } from "supertest/types.js";
import type { DataSource } from "typeorm";

import { AppModule } from "../../src/app.module.js";
import { configurarApp } from "../../src/configurar-app.js";
import { AlertasSeguridadService } from "../../src/modules/auth/alertas-seguridad.service.js";
import { AccesoAdministrador } from "../../src/modules/auth/entities/acceso-administrador.entity.js";
import { Administrador } from "../../src/modules/auth/entities/administrador.entity.js";
import { crearBaseDePrueba } from "../ayudantes/base-de-datos.js";

const CLAVE = "clave-de-prueba-123";
const hasher = new PasswordHasher({ logN: 10 });
const NAVEGADOR = "Mozilla/5.0 (pruebas) Chrome/140";

let app: INestApplication<App>;
let bd: DataSource;
let contador = 0;
// El correo no se envía de verdad: se vigila qué alertas se piden.
const alertas = {
  accesoDesdeLugarNuevo: vi.fn(),
  cuentaBloqueada: vi.fn(),
};

beforeAll(async () => {
  bd = await crearBaseDePrueba();
  const modulo = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PasswordHasher)
    .useValue(hasher)
    .overrideProvider(AlertasSeguridadService)
    .useValue(alertas)
    .compile();
  app = modulo.createNestApplication();
  configurarApp(app);
  await app.init();
});

afterAll(async () => {
  await app.close();
  await bd.destroy();
});

beforeEach(() => {
  alertas.accesoDesdeLugarNuevo.mockClear();
  alertas.cuentaBloqueada.mockClear();
});

async function crearAdmin() {
  contador += 1;
  return bd.getRepository(Administrador).save({
    nombre: "Administradora de prueba",
    correo: `accesos${contador}@omshato.test`,
    contrasenaHash: await hasher.hash(CLAVE),
  });
}

const entrar = (correo: string, contrasena = CLAVE) =>
  request(app.getHttpServer())
    .post("/api/auth/login")
    .set("User-Agent", NAVEGADOR)
    .send({ correo, contrasena });

const accesosDe = (idAdministrador: number) =>
  bd.getRepository(AccesoAdministrador).find({ where: { idAdministrador }, order: { id: "ASC" } });

describe("registro de accesos", () => {
  it("anota un inicio de sesión exitoso con la IP y el dispositivo", async () => {
    const admin = await crearAdmin();

    await entrar(admin.correo).expect(200);

    const [acceso] = await accesosDe(admin.id);
    expect(acceso).toMatchObject({ idAdministrador: admin.id, resultado: "EXITOSO" });
    expect(acceso.ip).toMatch(/127\.0\.0\.1|::1/);
    expect(acceso.dispositivo).toBe(NAVEGADOR);
  });

  it("anota una contraseña equivocada, pero no un correo que no existe", async () => {
    const admin = await crearAdmin();
    const [{ antes }] = await bd.query("SELECT count(*)::int AS antes FROM acceso_administrador");

    await entrar(admin.correo, "equivocada").expect(401);
    await entrar("nadie@omshato.test").expect(401);

    expect((await accesosDe(admin.id)).map((a) => a.resultado)).toEqual(["CREDENCIALES"]);
    const [{ despues }] = await bd.query(
      "SELECT count(*)::int AS despues FROM acceso_administrador",
    );
    expect(despues).toBe(antes + 1);
  });

  it("no guarda la contraseña en ningún campo del registro", async () => {
    const admin = await crearAdmin();

    await entrar(admin.correo, "mi-clave-secreta-777").expect(401);

    const filas = await bd.query("SELECT * FROM acceso_administrador WHERE id_administrador = $1", [
      admin.id,
    ]);
    expect(JSON.stringify(filas)).not.toContain("mi-clave-secreta-777");
  });

  it("limpia el dispositivo: sin saltos de línea y con un largo acotado", async () => {
    const admin = await crearAdmin();

    await request(app.getHttpServer())
      .post("/api/auth/login")
      .set("User-Agent", `Navegador${"x".repeat(500)}`)
      .send({ correo: admin.correo, contrasena: CLAVE })
      .expect(200);

    const [acceso] = await accesosDe(admin.id);
    expect(acceso.dispositivo).toHaveLength(200);
  });

  it("borra los registros de más de 90 días al iniciar sesión", async () => {
    const admin = await crearAdmin();
    await bd.query(
      "INSERT INTO acceso_administrador (id_administrador, resultado, fecha) VALUES ($1, 'EXITOSO', now() - interval '100 days')",
      [admin.id],
    );

    await entrar(admin.correo).expect(200);

    await vi.waitFor(async () => {
      const viejos = await bd.query(
        "SELECT 1 FROM acceso_administrador WHERE id_administrador = $1 AND fecha < now() - interval '90 days'",
        [admin.id],
      );
      expect(viejos).toHaveLength(0);
    });
  });
});

describe("alertas de seguridad", () => {
  it("el primer acceso de una cuenta no genera alerta: no hay con qué compararlo", async () => {
    const admin = await crearAdmin();

    await entrar(admin.correo).expect(200);
    await entrar(admin.correo).expect(200);

    expect(alertas.accesoDesdeLugarNuevo).not.toHaveBeenCalled();
  });

  it("avisa cuando la cuenta entra desde una IP donde nunca había entrado", async () => {
    const admin = await crearAdmin();
    await bd.query(
      "INSERT INTO acceso_administrador (id_administrador, resultado, ip) VALUES ($1, 'EXITOSO', '198.51.100.9')",
      [admin.id],
    );

    await entrar(admin.correo).expect(200);

    expect(alertas.accesoDesdeLugarNuevo).toHaveBeenCalledTimes(1);
    expect(alertas.accesoDesdeLugarNuevo).toHaveBeenCalledWith(
      expect.objectContaining({ correo: admin.correo }),
      expect.objectContaining({ dispositivo: NAVEGADOR }),
    );
  });

  it("no avisa si el intento fallido viene de una IP nueva: solo cuentan los accesos que entran", async () => {
    const admin = await crearAdmin();
    await bd.query(
      "INSERT INTO acceso_administrador (id_administrador, resultado, ip) VALUES ($1, 'EXITOSO', '198.51.100.9')",
      [admin.id],
    );

    await entrar(admin.correo, "equivocada").expect(401);

    expect(alertas.accesoDesdeLugarNuevo).not.toHaveBeenCalled();
  });

  it("avisa una sola vez cuando los intentos fallidos bloquean la cuenta", async () => {
    const admin = await crearAdmin();

    for (let i = 0; i < 5; i += 1) {
      await entrar(admin.correo, "equivocada").expect(401);
    }
    expect(alertas.cuentaBloqueada).toHaveBeenCalledTimes(1);
    expect(alertas.cuentaBloqueada).toHaveBeenCalledWith(
      expect.objectContaining({ correo: admin.correo }),
      expect.anything(),
      15,
    );

    // Con la cuenta ya bloqueada, otro intento se anota como BLOQUEADA y no repite el aviso.
    await entrar(admin.correo, "equivocada").expect(429);
    await entrar(admin.correo).expect(429);
    expect(alertas.cuentaBloqueada).toHaveBeenCalledTimes(1);
    expect((await accesosDe(admin.id)).map((a) => a.resultado)).toEqual([
      "CREDENCIALES",
      "CREDENCIALES",
      "CREDENCIALES",
      "CREDENCIALES",
      "CREDENCIALES",
      "BLOQUEADA",
      "BLOQUEADA",
    ]);
  });

  it("un fallo al enviar el correo no impide entrar", async () => {
    const admin = await crearAdmin();
    await bd.query(
      "INSERT INTO acceso_administrador (id_administrador, resultado, ip) VALUES ($1, 'EXITOSO', '198.51.100.9')",
      [admin.id],
    );
    alertas.accesoDesdeLugarNuevo.mockRejectedValueOnce(new Error("SMTP caído"));

    await entrar(admin.correo).expect(200);
  });
});

describe("GET /api/auth/accesos", () => {
  it("exige sesión", async () => {
    await request(app.getHttpServer()).get("/api/auth/accesos").expect(401);
  });

  it("devuelve los intentos de la propia cuenta, del más reciente al más antiguo, sin los de otras", async () => {
    const admin = await crearAdmin();
    const otra = await crearAdmin();
    await entrar(otra.correo, "equivocada").expect(401);
    await entrar(admin.correo, "equivocada").expect(401);
    const sesion = await entrar(admin.correo).expect(200);
    const cookie = (sesion.headers["set-cookie"] as unknown as string[])[0].split(";")[0];

    const respuesta = await request(app.getHttpServer())
      .get("/api/auth/accesos")
      .set("Cookie", cookie)
      .expect(200);

    expect(respuesta.body.accesos.map((a: { resultado: string }) => a.resultado)).toEqual([
      "EXITOSO",
      "CREDENCIALES",
    ]);
    expect(Object.keys(respuesta.body.accesos[0]).sort()).toEqual([
      "dispositivo",
      "fecha",
      "id",
      "ip",
      "resultado",
    ]);
  });
});
