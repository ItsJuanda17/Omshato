import { randomUUID } from "node:crypto";
import request from "supertest";

import {
  type ContextoIntegracion,
  crearAppConBaseDeDatos,
  sesionDeAdministrador,
  subirFoto,
} from "../ayudantes/app-integracion.js";

let contexto: ContextoIntegracion;
let cookie: string;
let foto: string;
let contador = 0;

beforeAll(async () => {
  contexto = await crearAppConBaseDeDatos();
  ({ cookie } = await sesionDeAdministrador(contexto));
  foto = await subirFoto(contexto, cookie);
});

afterAll(async () => {
  await contexto.cerrar();
});

// Cada prueba parte sin descuentos; los relojes y las marcas sí se acumulan.
afterEach(async () => {
  await contexto.bd.query("DELETE FROM descuento");
});

const http = () => request(contexto.app.getHttpServer());

interface RelojCreado {
  id: number;
  urlAmigable: string;
  marca: { id: number; nombre: string };
  precioCop: number;
}

async function crearReloj(marca: string, precioCop = 100_000) {
  contador += 1;
  const respuesta = await http()
    .post("/api/admin/relojes")
    .set("Cookie", cookie)
    .send({
      nombre: `Reloj ${contador}`,
      marcaNueva: marca,
      genero: "Hombre",
      precioCop,
      modo: "DISPONIBLE",
      cantidad: 1,
      garantia: "12 meses",
      visible: true,
      fotos: [foto],
    })
    .expect(201);
  return respuesta.body as RelojCreado;
}

const poner = (ruta: string, porcentaje: unknown) =>
  http().put(`/api/admin/descuentos/${ruta}`).set("Cookie", cookie).send({ porcentaje });
const quitar = (ruta: string) =>
  http().delete(`/api/admin/descuentos/${ruta}`).set("Cookie", cookie);

/** El reloj como lo ve el comprador en su ficha. */
const ficha = async (reloj: RelojCreado) =>
  (await http().get(`/api/relojes/${reloj.urlAmigable}`).expect(200)).body as {
    precioCop: number;
    precioFinalCop: number;
    descuento: { porcentaje: number; alcance: string } | null;
  };

async function pedir(reloj: RelojCreado) {
  const respuesta = await http()
    .post("/api/pedidos")
    .send({
      idReloj: reloj.id,
      nombreComprador: "Ana María Pérez",
      telefonoComprador: "3001234567",
      idCiudad: 5001,
      direccion: "Calle 10 # 20-30",
      barrio: "Laureles",
      aceptaPolitica: true,
      claveIdempotencia: randomUUID(),
    })
    .expect(201);
  return respuesta.body as { precioReloj: number };
}

describe("sin descuentos", () => {
  it("el precio final es el precio base", async () => {
    const reloj = await crearReloj("Seiko");

    expect(await ficha(reloj)).toMatchObject({
      precioCop: 100_000,
      precioFinalCop: 100_000,
      descuento: null,
    });
  });
});

describe("acceso y validación", () => {
  it("exige sesión para ver y cambiar descuentos", async () => {
    await http().get("/api/admin/descuentos").expect(401);
    await http().put("/api/admin/descuentos/catalogo").send({ porcentaje: 10 }).expect(401);
    await http().delete("/api/admin/descuentos/catalogo").expect(401);
  });

  it.each([0, -5, 91, 100, 12.5, "15", null])("rechaza el porcentaje %j", async (porcentaje) => {
    const respuesta = await poner("catalogo", porcentaje).expect(400);
    expect(respuesta.body.detalles?.[0]?.campo).toBe("porcentaje");
  });

  it("responde 404 si el reloj o la marca no existen", async () => {
    await poner("relojes/999999", 10).expect(404);
    await poner("marcas/999999", 10).expect(404);
  });

  it("quitar un descuento que no existe no falla", async () => {
    await quitar("catalogo").expect(204);
    await quitar("relojes/999999").expect(204);
  });
});

describe("descuento por reloj", () => {
  it("baja solo el precio de ese reloj, en la ficha, el catálogo y el panel", async () => {
    const con = await crearReloj("Seiko");
    const sin = await crearReloj("Seiko");

    const guardado = await poner(`relojes/${con.id}`, 15).expect(200);
    expect(guardado.body).toMatchObject({ alcance: "RELOJ", idReloj: con.id, porcentaje: 15 });

    expect(await ficha(con)).toMatchObject({
      precioCop: 100_000,
      precioFinalCop: 85_000,
      descuento: { porcentaje: 15, alcance: "RELOJ" },
    });
    expect(await ficha(sin)).toMatchObject({ precioFinalCop: 100_000, descuento: null });

    const catalogo = (await http().get("/api/relojes").expect(200)).body as {
      id: number;
      precioFinalCop: number;
      descuento: unknown;
    }[];
    expect(catalogo.find((r) => r.id === con.id)).toMatchObject({
      precioFinalCop: 85_000,
      descuento: { porcentaje: 15, alcance: "RELOJ" },
    });
    expect(catalogo.find((r) => r.id === sin.id)).toMatchObject({
      precioFinalCop: 100_000,
      descuento: null,
    });

    const admin = (await http().get(`/api/admin/relojes/${con.id}`).set("Cookie", cookie)).body;
    expect(admin).toMatchObject({ precioCop: 100_000, precioFinalCop: 85_000 });
  });

  it("cambiar el porcentaje reemplaza el anterior en vez de sumarse", async () => {
    const reloj = await crearReloj("Seiko");

    await poner(`relojes/${reloj.id}`, 10).expect(200);
    await poner(`relojes/${reloj.id}`, 30).expect(200);

    expect(await ficha(reloj)).toMatchObject({ precioFinalCop: 70_000 });
    const todos = (await http().get("/api/admin/descuentos").set("Cookie", cookie)).body;
    expect(todos).toHaveLength(1);
  });

  it("quitarlo devuelve el precio base", async () => {
    const reloj = await crearReloj("Seiko");
    await poner(`relojes/${reloj.id}`, 20).expect(200);

    await quitar(`relojes/${reloj.id}`).expect(204);

    expect(await ficha(reloj)).toMatchObject({ precioFinalCop: 100_000, descuento: null });
  });

  it("si se edita el precio base, el porcentaje se mantiene sobre el nuevo precio", async () => {
    const reloj = await crearReloj("Seiko");
    await poner(`relojes/${reloj.id}`, 10).expect(200);

    const actual = (await http().get(`/api/admin/relojes/${reloj.id}`).set("Cookie", cookie)).body;
    await http()
      .put(`/api/admin/relojes/${reloj.id}`)
      .set("Cookie", cookie)
      .send({
        nombre: actual.nombre,
        idMarca: actual.marca.id,
        genero: actual.genero,
        precioCop: 200_000,
        modo: actual.modo,
        cantidad: actual.cantidad,
        garantia: actual.garantia,
        visible: true,
        fotos: actual.imagenes.map((imagen: { archivo: string }) => imagen.archivo),
      })
      .expect(200);

    expect(await ficha(reloj)).toMatchObject({ precioCop: 200_000, precioFinalCop: 180_000 });
  });

  it("se va con el reloj si se elimina", async () => {
    const reloj = await crearReloj("Seiko");
    await poner(`relojes/${reloj.id}`, 10).expect(200);

    await http().delete(`/api/admin/relojes/${reloj.id}`).set("Cookie", cookie).expect(204);

    expect((await http().get("/api/admin/descuentos").set("Cookie", cookie)).body).toEqual([]);
  });
});

describe("descuento por marca", () => {
  it("baja todos los relojes de esa marca y ninguno de otra", async () => {
    const delaMarca1 = await crearReloj("Orient");
    const delaMarca2 = await crearReloj("Orient");
    const deOtra = await crearReloj("Casio");

    const guardado = await poner(`marcas/${delaMarca1.marca.id}`, 25).expect(200);
    expect(guardado.body).toMatchObject({ alcance: "MARCA", idMarca: delaMarca1.marca.id });

    for (const reloj of [delaMarca1, delaMarca2]) {
      expect(await ficha(reloj)).toMatchObject({
        precioFinalCop: 75_000,
        descuento: { porcentaje: 25, alcance: "MARCA" },
      });
    }
    expect(await ficha(deOtra)).toMatchObject({ precioFinalCop: 100_000, descuento: null });
  });

  it("también alcanza a los relojes que se publiquen después", async () => {
    const primero = await crearReloj("Orient");
    await poner(`marcas/${primero.marca.id}`, 10).expect(200);

    const nuevo = await crearReloj("Orient");

    expect(await ficha(nuevo)).toMatchObject({ precioFinalCop: 90_000 });
  });
});

describe("descuento del catálogo", () => {
  it("baja todos los relojes", async () => {
    const a = await crearReloj("Orient");
    const b = await crearReloj("Casio", 250_000);

    const guardado = await poner("catalogo", 10).expect(200);
    expect(guardado.body).toMatchObject({ alcance: "CATALOGO", idMarca: null, idReloj: null });

    expect(await ficha(a)).toMatchObject({
      precioFinalCop: 90_000,
      descuento: { porcentaje: 10, alcance: "CATALOGO" },
    });
    expect(await ficha(b)).toMatchObject({ precioCop: 250_000, precioFinalCop: 225_000 });
  });

  it("cambiarlo no crea un segundo descuento general", async () => {
    await poner("catalogo", 10).expect(200);
    await poner("catalogo", 20).expect(200);

    expect((await http().get("/api/admin/descuentos").set("Cookie", cookie)).body).toHaveLength(1);
  });
});

describe("cuando se juntan varios", () => {
  it("gana el más específico: reloj, luego marca, luego catálogo; no se suman", async () => {
    const reloj = await crearReloj("Orient");
    const hermano = await crearReloj("Orient");
    const ajeno = await crearReloj("Casio");

    await poner("catalogo", 5).expect(200);
    await poner(`marcas/${reloj.marca.id}`, 10).expect(200);
    await poner(`relojes/${reloj.id}`, 2).expect(200);

    // El del reloj manda aunque sea el menor de los tres.
    expect(await ficha(reloj)).toMatchObject({
      precioFinalCop: 98_000,
      descuento: { porcentaje: 2, alcance: "RELOJ" },
    });
    expect(await ficha(hermano)).toMatchObject({
      precioFinalCop: 90_000,
      descuento: { porcentaje: 10, alcance: "MARCA" },
    });
    expect(await ficha(ajeno)).toMatchObject({
      precioFinalCop: 95_000,
      descuento: { porcentaje: 5, alcance: "CATALOGO" },
    });
  });

  it("al quitar el más específico, vuelve el siguiente", async () => {
    const reloj = await crearReloj("Orient");
    await poner(`marcas/${reloj.marca.id}`, 10).expect(200);
    await poner(`relojes/${reloj.id}`, 30).expect(200);

    await quitar(`relojes/${reloj.id}`).expect(204);

    expect(await ficha(reloj)).toMatchObject({
      precioFinalCop: 90_000,
      descuento: { alcance: "MARCA" },
    });
  });

  it("lista todos los descuentos guardados", async () => {
    const reloj = await crearReloj("Orient");
    await poner("catalogo", 5).expect(200);
    await poner(`marcas/${reloj.marca.id}`, 10).expect(200);
    await poner(`relojes/${reloj.id}`, 15).expect(200);

    const todos = (await http().get("/api/admin/descuentos").set("Cookie", cookie).expect(200))
      .body as { alcance: string; porcentaje: number }[];

    expect(todos.map((d) => [d.alcance, d.porcentaje])).toEqual([
      ["CATALOGO", 5],
      ["MARCA", 10],
      ["RELOJ", 15],
    ]);
  });
});

describe("pedidos y descuentos", () => {
  it("un pedido guarda el precio con el descuento de ese momento", async () => {
    const reloj = await crearReloj("Orient");
    await poner(`relojes/${reloj.id}`, 20).expect(200);

    expect((await pedir(reloj)).precioReloj).toBe(80_000);
  });

  it("un pedido hecho antes del descuento conserva el precio de entonces", async () => {
    const reloj = await crearReloj("Orient");
    const antes = await pedir(reloj);
    expect(antes.precioReloj).toBe(100_000);

    await poner("catalogo", 50).expect(200);

    const [{ precio }] = await contexto.bd.query(
      "SELECT precio_reloj::int AS precio FROM pedido WHERE id_reloj = $1",
      [reloj.id],
    );
    expect(precio).toBe(100_000);
    expect((await pedir(reloj)).precioReloj).toBe(50_000);
  });

  it("al cambiar o quitar el descuento, el pedido ya hecho no se mueve", async () => {
    const reloj = await crearReloj("Orient");
    await poner(`relojes/${reloj.id}`, 40).expect(200);
    await pedir(reloj);

    await poner(`relojes/${reloj.id}`, 10).expect(200);
    await quitar(`relojes/${reloj.id}`).expect(204);

    const [{ precio }] = await contexto.bd.query(
      "SELECT precio_reloj::int AS precio FROM pedido WHERE id_reloj = $1",
      [reloj.id],
    );
    expect(precio).toBe(60_000);
    expect((await pedir(reloj)).precioReloj).toBe(100_000);
  });
});
