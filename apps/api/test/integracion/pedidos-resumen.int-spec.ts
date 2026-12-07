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
let idDisponible: number;
let idBajoPedido: number;

beforeAll(async () => {
  contexto = await crearAppConBaseDeDatos();
  ({ cookie } = await sesionDeAdministrador(contexto));
  const foto = await subirFoto(contexto, cookie);
  const crear = async (nombre: string, modo: string, precioCop: number) =>
    (
      await request(contexto.app.getHttpServer())
        .post("/api/admin/relojes")
        .set("Cookie", cookie)
        .send({
          nombre,
          marcaNueva: "Seiko",
          genero: "Hombre",
          precioCop,
          modo,
          cantidad: 1,
          garantia: "12 meses",
          visible: true,
          fotos: [foto],
        })
        .expect(201)
    ).body.id as number;
  idDisponible = await crear("Presage", "DISPONIBLE", 1_000_000);
  idBajoPedido = await crear("Alpinist", "BAJO_PEDIDO", 2_500_000);
});

afterAll(async () => {
  await contexto.cerrar();
});

const http = () => request(contexto.app.getHttpServer());

async function pedir(idReloj: number) {
  const respuesta = await http()
    .post("/api/pedidos")
    .send({
      idReloj,
      nombreComprador: "Ana María Pérez",
      telefonoComprador: "3001234567",
      idCiudad: 5001,
      direccion: "Cra 49A # 48-87",
      barrio: "Ciudad Córdoba",
      aceptaPolitica: true,
      claveIdempotencia: randomUUID(),
    })
    .expect(201);
  return respuesta.body.id as number;
}

const resumen = async () =>
  (await http().get("/api/admin/pedidos/resumen").set("Cookie", cookie).expect(200)).body;

describe("GET /api/admin/pedidos/resumen", () => {
  it("exige sesión", async () => {
    await http().get("/api/admin/pedidos/resumen").expect(401);
  });

  it("sin pedidos: todo en cero y los seis estados presentes", async () => {
    expect(await resumen()).toEqual({
      porEstado: {
        RECIBIDO: 0,
        POR_CONSEGUIR_CON_PROVEEDOR: 0,
        CONFIRMADO: 0,
        ENVIADO: 0,
        ENTREGADO: 0,
        CANCELADO: 0,
      },
      porAtender: 0,
      mes: { pedidos: 0, valorCop: 0 },
    });
  });

  it("cuenta por estado, los por atender y el mes sin los cancelados", async () => {
    const recibido = await pedir(idDisponible);
    await pedir(idDisponible);
    await pedir(idBajoPedido);
    const aConfirmar = await pedir(idDisponible);
    const aCancelar = await pedir(idBajoPedido);

    await http()
      .post(`/api/admin/pedidos/${aConfirmar}/estado`)
      .set("Cookie", cookie)
      .send({ estado: "CONFIRMADO" })
      .expect(201);
    await http()
      .post(`/api/admin/pedidos/${aCancelar}/estado`)
      .set("Cookie", cookie)
      .send({ estado: "CANCELADO", motivo: "El cliente ya no lo quiso" })
      .expect(201);

    const datos = await resumen();

    expect(datos.porEstado).toMatchObject({
      RECIBIDO: 2,
      POR_CONSEGUIR_CON_PROVEEDOR: 1,
      CONFIRMADO: 1,
      CANCELADO: 1,
    });
    // Recibidos más por conseguir con proveedor: lo que espera al vendedor.
    expect(datos.porAtender).toBe(3);
    // 4 pedidos vivos: 3 de 1.000.000 y 1 de 2.500.000 (el otro de 2.500.000 está cancelado).
    expect(datos.mes).toEqual({ pedidos: 4, valorCop: 3 * 1_000_000 + 2_500_000 });
    expect(recibido).toBeGreaterThan(0);
  });

  it("un pedido de otro mes no cuenta para el mes, pero sí por estado", async () => {
    const antes = await resumen();
    const viejo = await pedir(idDisponible);
    await contexto.bd.query(
      "UPDATE pedido SET fecha_creacion = now() - interval '70 days' WHERE id_pedido = $1",
      [viejo],
    );

    const despues = await resumen();

    expect(despues.porEstado.RECIBIDO).toBe(antes.porEstado.RECIBIDO + 1);
    expect(despues.mes).toEqual(antes.mes);
  });
});
