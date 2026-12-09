import { StorageDisk } from "@nestjs/storage";
import request from "supertest";

import { CONTACTO_DEL_CLIENTE, poblarContacto } from "../../src/database/stock/poblar-contacto.js";
import { poblarStock } from "../../src/database/stock/poblar-stock.js";
import { RELOJES_STOCK } from "../../src/database/stock/relojes-stock.js";
import { CatalogoAdminService } from "../../src/modules/catalogo/catalogo-admin.service.js";
import { ContactoService } from "../../src/modules/contacto/contacto.service.js";
import { type ContextoIntegracion, crearAppConBaseDeDatos } from "../ayudantes/app-integracion.js";

let contexto: ContextoIntegracion;
let catalogo: CatalogoAdminService;

beforeAll(async () => {
  contexto = await crearAppConBaseDeDatos();
  catalogo = contexto.app.get(CatalogoAdminService);
});

afterAll(async () => {
  await contexto.cerrar();
});

const publico = () => request(contexto.app.getHttpServer());

describe("poblarStock", () => {
  it("carga las 12 publicaciones con precio, marca, género y fotos", async () => {
    const resultado = await poblarStock(catalogo, contexto.disco);

    expect(resultado).toEqual({ creados: 12, omitidos: 0 });
    const lista = (await publico().get("/api/relojes").expect(200)).body;
    expect(lista).toHaveLength(12);

    const todos = await catalogo.listar();
    const kairos = todos.find((r) => r.marca.nombre === "Kairos");
    expect(kairos).toMatchObject({
      nombre: "Original Caballero brazalete metálico",
      precioCop: 160_000,
      genero: "Hombre",
      modo: "DISPONIBLE",
      visible: true,
      detalleMecanica: "Movimiento: Cuarzo",
    });
    const patek = todos.find((r) => r.marca.nombre === "Patek Philippe");
    expect(patek).toMatchObject({ genero: "Mujer", precioCop: 120_000 });
  });

  it("guarda todas las fotos en el disco, con la principal primero", async () => {
    const todos = await catalogo.listar();
    const archivos = todos.flatMap((reloj) => reloj.imagenes.map((imagen) => imagen.archivo));

    expect(archivos).toHaveLength(RELOJES_STOCK.flatMap((reloj) => reloj.fotos).length);
    for (const archivo of archivos) {
      expect(await contexto.disco.exists(archivo)).toBe(true);
      const foto = await publico().get(`/api/fotos/${archivo}`).expect(200);
      expect(foto.headers["content-type"]).toBe("image/jpeg");
    }
    const hublot = todos.find((reloj) => reloj.marca.nombre === "Hublot");
    expect(hublot?.imagenes[0]).toMatchObject({ esPrincipal: true });
  });

  it("separa los tres Rolex con el mismo nombre con una URL propia cada uno", async () => {
    const urls = (await catalogo.listar())
      .filter(
        (reloj) => reloj.marca.nombre === "Rolex" && reloj.nombre === "Caballero brazalete jubilee",
      )
      .map((reloj) => reloj.urlAmigable)
      .sort();

    expect(urls).toEqual([
      "rolex-caballero-brazalete-jubilee",
      "rolex-caballero-brazalete-jubilee-2",
      "rolex-caballero-brazalete-jubilee-3",
    ]);
  });

  it("deja el catálogo en el mismo orden que el del cliente", async () => {
    const orden = (await publico().get("/api/relojes").expect(200)).body.map(
      (r: { marca: { nombre: string } }) => r.marca.nombre,
    );

    expect(orden[0]).toBe("Hublot");
    expect(orden[orden.length - 1]).toBe("Patek Philippe");
  });

  it("se puede repetir sin duplicar nada", async () => {
    const antes = contexto.app.get(StorageDisk);
    const resultado = await poblarStock(catalogo, antes);

    expect(resultado).toEqual({ creados: 0, omitidos: 12 });
    expect(await catalogo.listar()).toHaveLength(12);
  });

  it("completa solo lo que falta si se borró uno", async () => {
    const rolexNegro = (await catalogo.listar()).find((r) => r.nombre.endsWith("jubilee Negro"));
    await catalogo.eliminar(rolexNegro!.id);

    const resultado = await poblarStock(catalogo, contexto.disco);

    expect(resultado).toEqual({ creados: 1, omitidos: 11 });
    expect(await catalogo.listar()).toHaveLength(12);
  });
});

describe("poblarContacto", () => {
  it("carga los enlaces del cliente y el sitio los muestra", async () => {
    const contacto = contexto.app.get(ContactoService);

    expect(await poblarContacto(contacto)).toBe(true);

    const publico = (await request(contexto.app.getHttpServer()).get("/api/contacto").expect(200))
      .body;
    expect(publico).toEqual({
      whatsapp: { numero: "573052088279", visible: "+57 305 208 8279" },
      instagram: { url: "https://www.instagram.com/omsha_to/", usuario: "omsha_to" },
      tiktok: { url: "https://www.tiktok.com/@omsha_to", usuario: "omsha_to" },
    });
  });

  it("no pisa lo que el administrador ya escribió", async () => {
    const contacto = contexto.app.get(ContactoService);
    await contacto.actualizar({
      ...CONTACTO_DEL_CLIENTE,
      whatsapp: { valor: "3001234567", activo: true },
    });

    expect(await poblarContacto(contacto)).toBe(false);

    const [whatsapp] = await contacto.listar();
    expect(whatsapp.valor).toBe("3001234567");
  });
});
