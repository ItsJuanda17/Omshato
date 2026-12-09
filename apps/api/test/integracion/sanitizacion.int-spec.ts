import { randomUUID } from "node:crypto";
import request from "supertest";

import {
  CLAVE,
  type ContextoIntegracion,
  crearAppConBaseDeDatos,
  sesionDeAdministrador,
  subirFoto,
} from "../ayudantes/app-integracion.js";

let contexto: ContextoIntegracion;
let cookie: string;
let foto: string;
let idReloj: number;
let contador = 0;

beforeAll(async () => {
  contexto = await crearAppConBaseDeDatos();
  ({ cookie } = await sesionDeAdministrador(contexto));
  foto = await subirFoto(contexto, cookie);
  idReloj = (await crearReloj()).id;
});

afterAll(async () => {
  await contexto.cerrar();
});

const http = () => request(contexto.app.getHttpServer());

function datosReloj(cambios: Record<string, unknown> = {}) {
  contador += 1;
  return {
    nombre: `Reloj de pruebas ${contador}`,
    marcaNueva: "Seiko",
    genero: "Hombre",
    precioCop: 100_000,
    modo: "DISPONIBLE",
    cantidad: 1,
    garantia: "12 meses",
    visible: true,
    fotos: [foto],
    ...cambios,
  };
}

async function crearReloj(cambios: Record<string, unknown> = {}) {
  const respuesta = await http()
    .post("/api/admin/relojes")
    .set("Cookie", cookie)
    .send(datosReloj(cambios))
    .expect(201);
  return respuesta.body as { id: number; nombre: string; descripcion: string | null };
}

function datosPedido(cambios: Record<string, unknown> = {}) {
  return {
    idReloj,
    nombreComprador: "Ana María Pérez",
    telefonoComprador: "3001234567",
    idCiudad: 5001,
    direccion: "Cra 49A # 48-87",
    barrio: "Ciudad Córdoba",
    informacionAdicional: "Casa, piso 03, de color blanco",
    aceptaPolitica: true,
    claveIdempotencia: randomUUID(),
    ...cambios,
  };
}

const totalPedidos = async () =>
  (await contexto.bd.query("SELECT count(*)::int AS total FROM pedido"))[0].total as number;

const camposRechazados = (cuerpo: { detalles?: { campo: string }[] }) =>
  (cuerpo.detalles ?? []).map((d) => d.campo);

describe("pedido: lo hostil se rechaza y no se guarda nada", () => {
  it.each([
    [
      "nombre con etiqueta HTML",
      { nombreComprador: "<script>alert(1)</script>" },
      "nombreComprador",
    ],
    ["nombre con dígitos", { nombreComprador: "Ana 123" }, "nombreComprador"],
    ["nombre con SQL", { nombreComprador: "Ana'; DROP TABLE pedido;--" }, "nombreComprador"],
    ["dirección con etiqueta", { direccion: "<img src=x onerror=alert(1)>" }, "direccion"],
    ["dirección con comillas y punto y coma", { direccion: 'Calle 1"; --' }, "direccion"],
    ["barrio con símbolos de plantilla", { barrio: "{{7*7}}" }, "barrio"],
    ["información con etiqueta", { informacionAdicional: "<b>hola</b>" }, "informacionAdicional"],
    ["nombre que no es texto", { nombreComprador: { $ne: null } }, "nombreComprador"],
    ["dirección que es una lista", { direccion: ["Calle 1"] }, "direccion"],
    ["barrio gigante", { barrio: "a".repeat(100_000) }, "barrio"],
  ])("%s", async (_caso, cambios, campo) => {
    const antes = await totalPedidos();

    const respuesta = await http().post("/api/pedidos").send(datosPedido(cambios)).expect(400);

    expect(respuesta.body.codigo).toBe("DATOS_INVALIDOS");
    expect(camposRechazados(respuesta.body)).toContain(campo);
    expect(await totalPedidos()).toBe(antes);
  });

  it.each([
    ["idReloj", { idReloj: 99_999_999_999 }],
    ["idCiudad", { idCiudad: 99_999_999_999 }],
    ["idReloj negativo", { idReloj: -1 }],
    ["idCiudad decimal", { idCiudad: 5001.5 }],
    ["idReloj como texto", { idReloj: "1" }],
  ])("un %s fuera de rango da 400, no 500", async (_caso, cambios) => {
    await http().post("/api/pedidos").send(datosPedido(cambios)).expect(400);
  });
});

describe("pedido: lo válido se guarda limpio", () => {
  it("quita caracteres invisibles y espacios de más antes de guardar", async () => {
    const respuesta = await http()
      .post("/api/pedidos")
      .send(
        datosPedido({
          nombreComprador: "  Ana​   María\t Pérez ",
          direccion: "Cra   49A‍ # 48-87",
          barrio: " Ciudad‮  Córdoba ",
          informacionAdicional: "  Casa,\u0000 piso 03 \n\n\n\n de color blanco ",
        }),
      )
      .expect(201);

    expect(respuesta.body).toMatchObject({
      nombreComprador: "Ana María Pérez",
      direccion: "Cra 49A # 48-87",
      barrio: "Ciudad Córdoba",
      informacionAdicional: "Casa, piso 03\n\nde color blanco",
    });
    const [fila] = await contexto.bd.query(
      "SELECT nombre_comprador, direccion, barrio FROM pedido WHERE id_pedido = $1",
      [respuesta.body.id],
    );
    expect(fila).toEqual({
      nombre_comprador: "Ana María Pérez",
      direccion: "Cra 49A # 48-87",
      barrio: "Ciudad Córdoba",
    });
  });

  it("guarda una letra con tilde siempre igual, venga compuesta o descompuesta", async () => {
    const respuesta = await http()
      .post("/api/pedidos")
      .send(datosPedido({ nombreComprador: "María Pérez" }))
      .expect(201);

    expect(respuesta.body.nombreComprador).toBe("María Pérez");
  });

  it("ignora los campos que el comprador no debe poder poner (precio, estado, número)", async () => {
    const respuesta = await http()
      .post("/api/pedidos")
      .send(
        datosPedido({
          precioReloj: 1,
          precioFinalCop: 1,
          idEstado: 6,
          estado: "ENTREGADO",
          numeroPedido: "OMS-9999",
          fechaAutorizacionDatos: "2000-01-01T00:00:00Z",
        }),
      )
      .expect(201);

    expect(respuesta.body).toMatchObject({ estado: "RECIBIDO", precioReloj: 100_000 });
    expect(respuesta.body.numeroPedido).not.toBe("OMS-9999");
    expect(new Date(respuesta.body.fechaAutorizacionDatos).getFullYear()).toBeGreaterThan(2020);
  });
});

describe("panel: relojes, notas y motivos", () => {
  it("rechaza etiquetas HTML en los textos del reloj", async () => {
    for (const cambios of [
      { nombre: "<script>alert(1)</script>" },
      { descripcion: "<img src=x onerror=alert(1)>" },
      { detalleMecanica: "Calibre: <b>4R35</b>" },
      { garantia: "12 meses <i>" },
      { marcaNueva: "<Marca>" },
    ]) {
      const respuesta = await http()
        .post("/api/admin/relojes")
        .set("Cookie", cookie)
        .send(datosReloj(cambios))
        .expect(400);
      expect(respuesta.body.codigo).toBe("DATOS_INVALIDOS");
    }
  });

  it("guarda limpios los textos del reloj", async () => {
    const reloj = await crearReloj({
      nombre: "  Presage​   Cocktail ",
      descripcion: "  Esfera  azul\n\n\n\nbisel negro\u0000 ",
    });

    expect(reloj).toMatchObject({
      nombre: "Presage Cocktail",
      descripcion: "Esfera azul\n\nbisel negro",
    });
  });

  it("una descripción en blanco o solo de invisibles se guarda como nula", async () => {
    const reloj = await crearReloj({ descripcion: " ​\n " });

    expect(reloj.descripcion).toBeNull();
  });

  it("rechaza un id de ruta fuera de rango con 400, no 500", async () => {
    await http().get("/api/admin/relojes/99999999999").set("Cookie", cookie).expect(400);
    await http().get("/api/admin/pedidos/99999999999").set("Cookie", cookie).expect(400);
    await http()
      .put("/api/admin/descuentos/relojes/99999999999")
      .set("Cookie", cookie)
      .send({ porcentaje: 10 })
      .expect(400);
  });

  it("rechaza etiquetas en una nota y guarda la nota limpia", async () => {
    const { body: pedido } = await http().post("/api/pedidos").send(datosPedido()).expect(201);

    await http()
      .post(`/api/admin/pedidos/${pedido.id}/notas`)
      .set("Cookie", cookie)
      .send({ texto: "<script>alert(1)</script>" })
      .expect(400);

    const nota = await http()
      .post(`/api/admin/pedidos/${pedido.id}/notas`)
      .set("Cookie", cookie)
      .send({ texto: "  Llamar​   mañana \n\n\n\n a las 3 " })
      .expect(201);
    expect(JSON.stringify(nota.body)).toContain("Llamar mañana\\n\\na las 3");
  });
});

describe("contacto: direcciones de perfil", () => {
  const enviar = (instagram: string) =>
    http()
      .put("/api/admin/contacto")
      .set("Cookie", cookie)
      .send({
        whatsapp: { valor: "3052088279", activo: true },
        instagram: { valor: instagram, activo: true },
        tiktok: { valor: "", activo: false },
      });

  it.each([
    "javascript:alert(1)",
    "https://sitio-malo.com/?x=instagram.com/",
    "https://instagram.com.sitio-malo.com/omsha_to",
    "https://usuario:clave@www.instagram.com/omsha_to",
    "http://www.instagram.com/omsha_to",
  ])("rechaza %s", async (url) => {
    await enviar(url).expect(400);
  });

  it("acepta un perfil verdadero", async () => {
    await enviar("https://www.instagram.com/omsha_to/").expect(200);
  });
});

describe("inicio de sesión", () => {
  const entrar = (correo: string, contrasena: string) =>
    http().post("/api/auth/login").send({ correo, contrasena });

  it("el correo se limpia: mayúsculas, espacios y caracteres invisibles no importan", async () => {
    const [{ correo }] = await contexto.bd.query("SELECT correo FROM administrador LIMIT 1");

    await entrar(`  ${correo.toUpperCase()}​ `, CLAVE).expect(200);
  });

  it("la contraseña no se limpia: un espacio de más la vuelve incorrecta", async () => {
    const [{ correo }] = await contexto.bd.query("SELECT correo FROM administrador LIMIT 1");

    await entrar(correo, `${CLAVE} `).expect(401);
    await entrar(correo, ` ${CLAVE}`).expect(401);
  });

  it("rechaza datos que no son texto o que vienen vacíos con 400", async () => {
    await http()
      .post("/api/auth/login")
      .send({ correo: { $ne: null }, contrasena: CLAVE })
      .expect(400);
    await http()
      .post("/api/auth/login")
      .send({ correo: "a@b.co", contrasena: ["x"] })
      .expect(400);
    await http().post("/api/auth/login").send({ correo: "  ​ ", contrasena: CLAVE }).expect(400);
  });
});
