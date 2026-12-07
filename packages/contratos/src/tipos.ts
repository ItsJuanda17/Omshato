/**
 * Tipos de dominio de Omshato, alineados con el modelo relacional
 * (docs/architecture/03_base_de_datos). Los nombres siguen el dominio en español.
 *
 * Las fechas viajan como texto ISO 8601, que es lo que devolverá la API real.
 */

import type { DescuentoAplicado } from "./descuentos.js";

/** RN-1: un reloj está en exactamente uno de dos modos. */
export const MODOS_RELOJ = ["DISPONIBLE", "BAJO_PEDIDO"] as const;
export type ModoReloj = (typeof MODOS_RELOJ)[number];

export interface Marca {
  id: number;
  nombre: string;
}

export interface ImagenReloj {
  id: number;
  /** Ruta o clave de la imagen en el almacenamiento. */
  archivo: string;
  /** Posición en la galería, desde 1. */
  orden: number;
  esPrincipal: boolean;
}

export interface Reloj {
  id: number;
  marca: Marca;
  nombre: string;
  /** Texto libre. Los valores posibles están por definir (TBD-5). */
  genero: string;
  /** El precio base: entero positivo en pesos colombianos, sin descuento. */
  precioCop: number;
  /** Lo que se paga: el precio base con el descuento aplicado. Igual al base si no hay. */
  precioFinalCop: number;
  /** El descuento vigente y de dónde viene; nulo si el reloj no tiene. */
  descuento: DescuentoAplicado | null;
  /** Unidades en mano. Nulo cuando el reloj es Bajo pedido (TBD-2). */
  cantidad: number | null;
  garantia: string;
  /**
   * Un solo campo de texto (TBD-6). Por convención, una línea por dato con el
   * formato "Clave: valor", por ejemplo "Calibre: Powermatic 80.111".
   */
  detalleMecanica: string | null;
  descripcion: string | null;
  modo: ModoReloj;
  /** Solo los relojes visibles aparecen en el catálogo y se pueden pedir. */
  visible: boolean;
  /** Solo aplica a Bajo pedido. Texto libre, por ejemplo "8 a 15 días hábiles" (TBD-7). */
  plazoEstimado: string | null;
  /** Segmento propio y estable de la URL (REQ-CAT-7). */
  urlAmigable: string;
  /** Ordenadas por `orden`. Siempre hay una principal. */
  imagenes: ImagenReloj[];
  fechaPublicacion: string;
  fechaActualizacion: string;
}

/** Lo que muestra cada tarjeta del catálogo (REQ-CAT-2). */
export interface RelojResumen {
  id: number;
  marca: Marca;
  nombre: string;
  precioCop: number;
  precioFinalCop: number;
  descuento: DescuentoAplicado | null;
  modo: ModoReloj;
  urlAmigable: string;
  imagenPrincipal: ImagenReloj;
}

export interface Departamento {
  id: number;
  codigoDane: string;
  nombre: string;
}

export interface Ciudad {
  id: number;
  idDepartamento: number;
  codigoDane: string;
  nombre: string;
}

/** Estados de la Tabla 2 del SRS. */
export const CODIGOS_ESTADO_PEDIDO = [
  "RECIBIDO",
  "POR_CONSEGUIR_CON_PROVEEDOR",
  "CONFIRMADO",
  "ENVIADO",
  "ENTREGADO",
  "CANCELADO",
] as const;
export type EstadoPedido = (typeof CODIGOS_ESTADO_PEDIDO)[number];

/** Una fila por cada estado por el que pasa el pedido, incluida la inicial. */
export interface HistorialEstado {
  id: number;
  /** El estado nuevo. El anterior es la fila previa. */
  estado: EstadoPedido;
  /** Nulo en la fila inicial, que registra el sistema. */
  idAdministrador: number | null;
  fechaHora: string;
}

export interface Pedido {
  id: number;
  /** Número visible para el comprador, por ejemplo "OMS-0843" (REQ-PED-8). */
  numeroPedido: string;
  idReloj: number;
  estado: EstadoPedido;
  departamento: Departamento;
  ciudad: Ciudad;
  /**
   * Copia del reloj al momento de la compra: no cambia si luego se edita (RN-7). El precio ya
   * lleva el descuento que había en ese momento; si después cambia o se quita, este no se mueve.
   */
  nombreReloj: string;
  precioReloj: number;
  modoReloj: ModoReloj;
  nombreComprador: string;
  /** Exactamente 10 dígitos (TBD-21). */
  telefonoComprador: string;
  /** La calle y el número. */
  direccion: string;
  /** Nulo en los pedidos antiguos, que lo llevaban dentro de la dirección. */
  barrio: string | null;
  /** Casa o apartamento, piso, color de la fachada; opcional. */
  informacionAdicional: string | null;
  /** Evidencia de la autorización de datos personales, Ley 1581 de 2012. */
  fechaAutorizacionDatos: string;
  motivoCancelacion: string | null;
  fechaCreacion: string;
  historial: HistorialEstado[];
  notas: NotaPedido[];
}

/**
 * El pedido como lo recibe el comprador al registrarlo: sin las notas internas del
 * administrador, que son suyas (REQ-GPE-11).
 */
export type PedidoPublico = Omit<Pedido, "notas">;

/** Nota interna del administrador sobre un pedido. El comprador no la ve. */
export interface NotaPedido {
  id: number;
  idAdministrador: number;
  texto: string;
  fechaHora: string;
}

/** Reloj tal como lo ve el administrador, con el conteo que decide si se puede eliminar (RN-8). */
export interface RelojAdmin extends Reloj {
  cantidadPedidos: number;
}

export const TIPOS_ENLACE = ["WHATSAPP", "INSTAGRAM", "TIKTOK"] as const;
export type TipoEnlace = (typeof TIPOS_ENLACE)[number];

/** Si un tipo no tiene enlace activo, el sitio no muestra su icono (REQ-CON-4). */
export interface EnlaceContacto {
  id: number;
  tipo: TipoEnlace;
  /** Número para WhatsApp, o dirección del perfil para Instagram y TikTok. */
  valor: string;
  activo: boolean;
}

/** Los enlaces ya resueltos para mostrarlos en el sitio público. Nulo si no hay enlace activo. */
export interface ContactoPublico {
  whatsapp: { numero: string; visible: string } | null;
  instagram: { url: string; usuario: string } | null;
  tiktok: { url: string; usuario: string } | null;
}

/** El cuerpo de todos los errores del API. El front se apoya en `codigo`, no en el texto. */
export interface ErrorApi {
  estado: number;
  codigo: string;
  mensaje: string;
  /** Detalle por campo cuando falla la validación. */
  detalles?: { campo: string; mensaje: string }[];
  ruta: string;
  fecha: string;
}

/** El resumen de pedidos del panel: para el contador del menú y las tarjetas de la lista. */
export interface ResumenPedidos {
  /** Cuántos pedidos hay en cada estado. */
  porEstado: Record<EstadoPedido, number>;
  /** Los que esperan que el vendedor los atienda: recibidos y por conseguir con proveedor. */
  porAtender: number;
  /** Los creados en el mes en curso (hora de Colombia), sin contar los cancelados. */
  mes: { pedidos: number; valorCop: number };
}
