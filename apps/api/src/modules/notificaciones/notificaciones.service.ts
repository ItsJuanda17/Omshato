import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import { etiquetasEstado, type EstadoPedido } from "@omshato/contratos";
import { Repository } from "typeorm";

import { CorreoService } from "../../common/correo/correo.service.js";
import type { Env } from "../../config/env.schema.js";
import { Administrador } from "../auth/entities/administrador.entity.js";

/** Lo que el aviso necesita saber de un pedido. */
export interface PedidoParaAviso {
  id: number;
  numeroPedido: string;
  nombreReloj: string;
  precioReloj: number;
  estado: EstadoPedido;
  nombreComprador: string;
  telefonoComprador: string;
}

const formatoPesos = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 });

/** "3001234567" pasa a "300 123 4567"; cualquier otra cosa se deja como llegó. */
function formatearTelefono(telefono: string) {
  return /^\d{10}$/.test(telefono)
    ? `${telefono.slice(0, 3)} ${telefono.slice(3, 6)} ${telefono.slice(6)}`
    : telefono;
}

/**
 * Avisos al vendedor. Hoy: un correo cuando entra un pedido nuevo (TBD-9), con lo necesario para
 * reaccionar —número, reloj, precio, cliente y su celular— y un enlace al pedido en el panel. La
 * dirección de entrega no viaja por correo: se ve en el panel, que exige sesión.
 *
 * Nunca lanza ni se espera: el pedido ya está guardado y el panel es la fuente de verdad, así que
 * un correo que no sale se anota en el log y nada más.
 */
@Injectable()
export class NotificacionesService {
  private readonly logger = new Logger(NotificacionesService.name);

  constructor(
    private readonly correo: CorreoService,
    private readonly config: ConfigService<Env, true>,
    @InjectRepository(Administrador) private readonly administradores: Repository<Administrador>,
  ) {}

  async pedidoNuevo(pedido: PedidoParaAviso) {
    try {
      const para = await this.destinatarios();
      const origen = this.config.get("CORS_ORIGIN", { infer: true }).replace(/\/+$/, "");
      const whatsapp = /^3\d{9}$/.test(pedido.telefonoComprador)
        ? `https://wa.me/57${pedido.telefonoComprador}`
        : null;

      await this.correo.enviar({
        para,
        asunto: `Pedido nuevo ${pedido.numeroPedido} · ${pedido.nombreReloj}`,
        texto: [
          "Entró un pedido nuevo en Omshato.",
          "",
          `Pedido: ${pedido.numeroPedido}`,
          `Reloj: ${pedido.nombreReloj}`,
          `Precio: $${formatoPesos.format(pedido.precioReloj)} COP`,
          `Estado: ${etiquetasEstado[pedido.estado]}`,
          "",
          `Cliente: ${pedido.nombreComprador}`,
          `Celular: ${formatearTelefono(pedido.telefonoComprador)}`,
          ...(whatsapp ? [`WhatsApp: ${whatsapp}`] : []),
          "",
          `Ver el pedido en el panel: ${origen}/admin/pedidos/${pedido.id}`,
        ].join("\n"),
      });
    } catch (error) {
      this.logger.error(
        `No se pudo avisar del pedido ${pedido.numeroPedido}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  /** `CORREO_PEDIDOS` si está definido; si no, las cuentas del panel (su correo de acceso). */
  private async destinatarios() {
    const fijos = this.config.get("CORREO_PEDIDOS", { infer: true });
    if (fijos?.length) {
      return fijos;
    }
    return (await this.administradores.find({ select: { correo: true } })).map((a) => a.correo);
  }
}
