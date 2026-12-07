import { randomUUID } from "node:crypto";
import request from "supertest";

import { NotificacionesService } from "../../src/modules/notificaciones/notificaciones.service.js";
import {
  type ContextoIntegracion,
  crearAppConBaseDeDatos,
  sesionDeAdministrador,
  subirFoto,
} from "../ayudantes/app-integracion.js";

let contexto: ContextoIntegracion;
let idReloj: number;
// El correo no se envía de verdad: se vigila qué avisos se piden.
const pedidoNuevo = vi.fn();

beforeAll(async () => {
  contexto = await crearAppConBaseDeDatos((constructor) =>
    constructor.overrideProvider(NotificacionesService).useValue({ pedidoNuevo }),
  );
  const { cookie } = await sesionDeAdministrador(contexto);
  const foto = await subirFoto(contexto, cookie);
  const respuesta = await request(contexto.app.getHttpServer())
    .post("/api/admin/relojes")
    .set("Cookie", cookie)
    .send({
      nombre: "Presage Cocktail",
      marcaNueva: "Seiko",
      genero: "Hombre",
      precioCop: 1_000_000,
      modo: "DISPONIBLE",
      cantidad: 1,
      garantia: "12 meses",
      visible: true,
      fotos: [foto],
    })
    .expect(201);
  idReloj = respuesta.body.id;
});

afterAll(async () => {
  await contexto.cerrar();
});

beforeEach(() => {
  pedidoNuevo.mockReset();
});

const datosPedido = (cambios: Record<string, unknown> = {}) => ({
  idReloj,
  nombreComprador: "Ana María Pérez",
  telefonoComprador: "3001234567",
  idCiudad: 5001,
  direccion: "Cra 49A # 48-87",
  barrio: "Ciudad Córdoba",
  aceptaPolitica: true,
  claveIdempotencia: randomUUID(),
  ...cambios,
});

const pedir = (cuerpo: Record<string, unknown>) =>
  request(contexto.app.getHttpServer()).post("/api/pedidos").send(cuerpo);

describe("aviso de pedido nuevo", () => {
  it("avisa una vez con los datos del pedido", async () => {
    const respuesta = await pedir(datosPedido()).expect(201);

    expect(pedidoNuevo).toHaveBeenCalledTimes(1);
    expect(pedidoNuevo).toHaveBeenCalledWith(
      expect.objectContaining({
        id: respuesta.body.id,
        numeroPedido: respuesta.body.numeroPedido,
        nombreReloj: "Seiko Presage Cocktail",
        nombreComprador: "Ana María Pérez",
        telefonoComprador: "3001234567",
        estado: "RECIBIDO",
      }),
    );
  });

  it("reenviar el mismo pedido (misma clave) no avisa otra vez", async () => {
    const cuerpo = datosPedido();

    await pedir(cuerpo).expect(201);
    await pedir(cuerpo).expect(200);

    expect(pedidoNuevo).toHaveBeenCalledTimes(1);
  });

  it("un pedido rechazado no avisa", async () => {
    await pedir(datosPedido({ nombreComprador: "<script>" })).expect(400);

    expect(pedidoNuevo).not.toHaveBeenCalled();
  });

  it("si el aviso falla, el pedido se guarda y se responde igual", async () => {
    pedidoNuevo.mockRejectedValue(new Error("SMTP caído"));

    const respuesta = await pedir(datosPedido()).expect(201);

    const [{ total }] = await contexto.bd.query(
      "SELECT count(*)::int AS total FROM pedido WHERE numero_pedido = $1",
      [respuesta.body.numeroPedido],
    );
    expect(total).toBe(1);
  });
});
