import type { ConfigService } from "@nestjs/config";
import type { Repository } from "typeorm";

import type { CorreoService } from "../../common/correo/correo.service.js";
import type { Administrador } from "../auth/entities/administrador.entity.js";
import { NotificacionesService, type PedidoParaAviso } from "./notificaciones.service.js";

const enviar = vi.fn();
const buscarAdministradores = vi.fn();

function crearServicio(entorno: Record<string, unknown> = {}) {
  const config = {
    get: (clave: string) => ({ CORS_ORIGIN: "http://localhost:3000", ...entorno })[clave],
  } as unknown as ConfigService<never, true>;
  return new NotificacionesService(
    { enviar } as unknown as CorreoService,
    config as never,
    { find: buscarAdministradores } as unknown as Repository<Administrador>,
  );
}

const pedido: PedidoParaAviso = {
  id: 7,
  numeroPedido: "OMS-0007",
  nombreReloj: "Seiko Presage Cocktail",
  precioReloj: 3_450_000,
  estado: "RECIBIDO",
  nombreComprador: "Ana María Pérez",
  telefonoComprador: "3001234567",
};

beforeEach(() => {
  enviar.mockReset();
  enviar.mockResolvedValue(true);
  buscarAdministradores.mockReset();
  buscarAdministradores.mockResolvedValue([{ correo: "omshato1@gmail.com" }]);
});

describe("NotificacionesService.pedidoNuevo", () => {
  it("avisa con número, reloj, precio, estado, cliente y celular", async () => {
    await crearServicio().pedidoNuevo(pedido);

    const correo = enviar.mock.calls[0][0];
    expect(correo.asunto).toBe("Pedido nuevo OMS-0007 · Seiko Presage Cocktail");
    expect(correo.texto).toContain("Pedido: OMS-0007");
    expect(correo.texto).toContain("Reloj: Seiko Presage Cocktail");
    expect(correo.texto).toContain("Precio: $3.450.000 COP");
    expect(correo.texto).toContain("Estado: Recibido");
    expect(correo.texto).toContain("Cliente: Ana María Pérez");
    expect(correo.texto).toContain("Celular: 300 123 4567");
    expect(correo.texto).toContain("WhatsApp: https://wa.me/573001234567");
    expect(correo.texto).toContain("http://localhost:3000/admin/pedidos/7");
  });

  it("no manda la dirección de entrega por correo", async () => {
    await crearServicio().pedidoNuevo({
      ...pedido,
      direccion: "Cra 49A # 48-87",
      barrio: "Ciudad Córdoba",
    } as PedidoParaAviso);

    expect(enviar.mock.calls[0][0].texto).not.toContain("Cra 49A");
    expect(enviar.mock.calls[0][0].texto).not.toContain("Ciudad Córdoba");
  });

  it("sin CORREO_PEDIDOS avisa a las cuentas del panel", async () => {
    await crearServicio().pedidoNuevo(pedido);

    expect(enviar.mock.calls[0][0].para).toEqual(["omshato1@gmail.com"]);
  });

  it("con CORREO_PEDIDOS avisa solo a esos correos, sin consultar el panel", async () => {
    await crearServicio({ CORREO_PEDIDOS: ["a@omshato.test", "b@omshato.test"] }).pedidoNuevo(
      pedido,
    );

    expect(enviar.mock.calls[0][0].para).toEqual(["a@omshato.test", "b@omshato.test"]);
    expect(buscarAdministradores).not.toHaveBeenCalled();
  });

  it("un celular raro se muestra tal cual y sin enlace de WhatsApp", async () => {
    await crearServicio().pedidoNuevo({ ...pedido, telefonoComprador: "12345" });

    expect(enviar.mock.calls[0][0].texto).toContain("Celular: 12345");
    expect(enviar.mock.calls[0][0].texto).not.toContain("wa.me");
  });

  it("si algo falla no lanza: el pedido ya está guardado", async () => {
    buscarAdministradores.mockRejectedValue(new Error("base caída"));

    await expect(crearServicio().pedidoNuevo(pedido)).resolves.toBeUndefined();
    expect(enviar).not.toHaveBeenCalled();
  });
});
