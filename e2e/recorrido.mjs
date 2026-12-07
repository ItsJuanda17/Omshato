// Recorrido de extremo a extremo: el sitio y el panel en un navegador real, contra el API real y
// una base de datos recién creada con los datos de demostración. Depende de ese estado inicial
// (números de pedido, relojes de ejemplo), por eso lo prepara `correr.mjs`.

/**
 * @param {object} contexto
 * @param {Awaited<ReturnType<typeof import("./navegador.mjs").abrirNavegador>>} contexto.nav
 * @param {ReturnType<typeof import("./navegador.mjs").crearInforme>} contexto.informe
 * @param {string} contexto.base      Dirección del sitio (Next).
 * @param {string} contexto.api       Dirección del API, con `/api`.
 * @param {string} contexto.foto      Ruta de una imagen para subir como foto de un reloj.
 * @param {{ prueba: Cuenta, bloqueo: Cuenta, nuevaContrasena: string }} contexto.cuentas
 *
 * @typedef {{ correo: string, contrasena: string }} Cuenta
 */
export async function recorrido({ nav, informe, base, api, foto, cuentas }) {
  const { ev, ir, ruta, texto, clic, escribir, esperar, cuenta: contar } = nav;
  const ok = informe.verificar;
  const publico = async (ruta) => (await fetch(base + ruta)).text();
  const estadoPublico = async (ruta) => (await fetch(base + ruta)).status;

  // ---------- Cabeceras de seguridad ----------
  for (const ruta of ["/", "/admin/login"]) {
    const { headers } = await fetch(base + ruta);
    const politica = headers.get("content-security-policy") ?? "";
    ok(
      `[${ruta}] la política de contenido no deja incrustar el sitio`,
      politica.includes("frame-ancestors 'none'"),
    );
    ok(
      `[${ruta}] la política solo carga scripts propios y de Turnstile`,
      politica.includes("script-src 'self'") &&
        politica.includes("https://challenges.cloudflare.com") &&
        !politica.includes("unsafe-eval"),
    );
    ok(
      `[${ruta}] la política prohíbe objetos y formularios hacia fuera`,
      politica.includes("object-src 'none'") && politica.includes("form-action 'self'"),
    );
    ok(
      `[${ruta}] X-Frame-Options y nosniff`,
      headers.get("x-frame-options") === "DENY" &&
        headers.get("x-content-type-options") === "nosniff",
    );
    ok(`[${ruta}] no anuncia con qué está hecho`, !headers.has("x-powered-by"));
    ok(
      `[${ruta}] sin HTTPS configurado no manda HSTS ni fuerza la redirección`,
      !headers.has("strict-transport-security") && !politica.includes("upgrade-insecure-requests"),
    );
  }
  ok(
    "una visita con X-Forwarded-Proto http no se redirige cuando el sitio no es https",
    (await fetch(base + "/", { headers: { "x-forwarded-proto": "http" }, redirect: "manual" }))
      .status === 200,
  );

  // ---------- Sitio público ----------
  let html = await publico("/");
  ok(
    "catálogo muestra relojes del API",
    html.includes("PRX Powermatic") && html.includes("Heritage Skeleton"),
  );
  ok(
    "catálogo oculta los relojes ocultos",
    !html.includes("Promaster Dive") && !html.includes("Aquis Date"),
  );

  // ---------- Catálogo: orden ----------
  const preciosDelCatalogo = () =>
    ev(`[...document.querySelectorAll('main ul li')]
      .map((li) => (li.textContent.match(/\\$\\s?([\\d.]+)/) ?? [])[1])
      .filter(Boolean)
      .map((p) => Number(p.replace(/\\./g, '')))`);
  const estaOrdenado = (lista, sentido) =>
    lista.length > 2 &&
    lista.every((p, i) => i === 0 || (sentido === "asc" ? lista[i - 1] <= p : lista[i - 1] >= p));

  await ir("/?orden=precio-asc", 2500);
  const ascendente = await preciosDelCatalogo();
  ok("orden por menor precio", estaOrdenado(ascendente, "asc"), ascendente.join(","));
  await ir("/?orden=precio-desc", 2500);
  const descendente = await preciosDelCatalogo();
  ok("orden por mayor precio", estaOrdenado(descendente, "desc"), descendente.join(","));
  ok(
    "el orden por mayor precio es el inverso del de menor precio",
    ascendente.join() === descendente.toReversed().join(),
  );
  await ir("/?orden=cualquier-cosa", 2500);
  ok(
    "un orden inválido en la URL se ignora (no rompe la página)",
    (await contar("main ul li")) > 2,
  );
  await ir("/", 2500);
  await clic("Menor precio", "button");
  await esperar(500);
  ok(
    "elegir 'Menor precio' lo deja en la URL",
    (await ev("location.search")) === "?orden=precio-asc",
    await ev("location.search"),
  );
  ok(
    "el orden elegido no cuenta como filtro (no aparece 'Limpiar filtros')",
    !(await texto()).includes("limpiar filtros"),
  );

  await ir("/relojes/tissot-prx-powermatic-80", 2500);
  let t = await texto();
  ok("ficha muestra nombre y precio", t.includes("PRX Powermatic 80") && t.includes("3.450.000"));
  ok("ficha muestra la mecánica", t.includes("Powermatic 80.111"));
  ok(
    "la foto de la ficha carga (API → Next → navegador)",
    (await ev(
      `[...document.querySelectorAll('main img')].some(i => i.complete && i.naturalWidth > 0)`,
    )) === true,
  );
  await nav.captura("ficha");
  ok(
    "ficha oculta da 404",
    (await estadoPublico("/relojes/citizen-promaster-dive-automatic")) === 404,
  );
  ok("ficha inexistente da 404", (await estadoPublico("/relojes/no-existe")) === 404);

  // ---------- Pedido ----------
  // Departamento y ciudad son campos con búsqueda: se escribe parte del nombre y se elige de la lista.
  const MEDELLIN = { departamento: ["antio", "Antioquia"], ciudad: ["medel", "Medellín"] };
  const BOGOTA = { departamento: ["bogota", "Bogotá, D.C."], ciudad: ["bogota", "Bogotá, D.C."] };

  async function hacerPedido(slug, lugar, telefono, nombre) {
    await ir(`/pedido/${slug}`, 2500);
    await ev(`document.querySelector('button[type=submit]').click()`);
    await esperar(500);
    const errores = await contar('[id$="-error"]');
    ok(`[${slug}] el envío vacío muestra errores`, errores >= 4, String(errores));
    await escribir("#nombre", nombre);
    await escribir("#telefono", telefono);
    await escribir("#direccion", "Calle 10 # 5-20");
    await escribir("#barrio", "Laureles");
    await escribir("#informacion-adicional", "Casa, piso 03, de color blanco");
    await nav.seleccionar("#departamento", ...lugar.departamento);
    await nav.seleccionar("#ciudad", ...lugar.ciudad);
    await ev(`document.querySelector('[role=checkbox]').click()`);
    await esperar(300);
    await ev(`document.querySelector('button[type=submit]').click()`);
    await esperar(3000);
    const crudo = (await texto()).raw;
    return { ruta: await ruta(), numero: crudo.match(/oms-\d+/)?.[0], texto: crudo };
  }

  // Validación y sanitización de los campos, y búsqueda en departamento y ciudad
  await ir("/pedido/tissot-prx-powermatic-80", 2500);
  ok(
    "la ciudad espera a que se elija el departamento",
    await ev(`document.querySelector('#ciudad').disabled`),
  );
  let lista = await nav.buscar("#departamento", "antio");
  ok(
    "escribir filtra los departamentos",
    lista.length === 1 && lista[0] === "Antioquia",
    lista.join(","),
  );
  ok(
    "la búsqueda ignora tildes y mayúsculas",
    (await nav.buscar("#departamento", "BOGOTA")).includes("Bogotá, D.C."),
  );
  await nav.buscar("#departamento", "zzzz");
  ok(
    "sin coincidencias lo dice",
    (await texto()).includes("No hay ningún departamento con ese nombre"),
  );
  await nav.tecla("Tab", "Tab", 9);
  await esperar(500);
  ok(
    "un texto que no es de la lista no queda escrito",
    (await ev(`document.querySelector('#departamento').value`)) === "",
  );
  ok(
    "y pide elegir uno de la lista",
    (await texto()).includes("Elige un departamento de la lista"),
  );
  await nav.seleccionar("#departamento", "antio", "Antioquia");
  ok(
    "al elegir el departamento se habilita la ciudad",
    !(await ev(`document.querySelector('#ciudad').disabled`)),
  );
  lista = await nav.buscar("#ciudad", "medellin");
  ok("la ciudad se filtra sin importar la tilde", lista.includes("Medellín"), lista.join(","));
  await nav.seleccionar("#ciudad", "medel", "Medellín");
  await nav.seleccionar("#departamento", "valle", "Valle del Cauca");
  ok(
    "cambiar de departamento borra la ciudad",
    (await ev(`document.querySelector('#ciudad').value`)) === "",
  );

  const rechazar = async (campo, valor, fragmento, nombreCaso) => {
    await nav.teclear(campo, valor);
    await ev(`document.querySelector(${JSON.stringify(campo)}).blur()`);
    await esperar(500);
    ok(nombreCaso, (await texto()).includes(fragmento));
  };
  await rechazar(
    "#nombre",
    "<script>alert(1)</script>",
    "No uses los símbolos < ni >",
    "rechaza un nombre con etiquetas",
  );
  await rechazar(
    "#nombre",
    "Ana 123",
    "Escribe tu nombre con letras",
    "rechaza un nombre con números",
  );
  await rechazar(
    "#direccion",
    "<img src=x onerror=alert(1)>",
    "No uses los símbolos < ni >",
    "rechaza una dirección con etiquetas",
  );
  await rechazar(
    "#barrio",
    "Laureles; DROP TABLE pedido",
    "caracteres que no podemos aceptar",
    "rechaza un barrio con símbolos raros",
  );
  await rechazar(
    "#informacion-adicional",
    "<b>hola</b>",
    "No uses los símbolos < ni >",
    "rechaza etiquetas en la información adicional",
  );

  const p1 = await hacerPedido(
    "tissot-prx-powermatic-80",
    MEDELLIN,
    "300-123-4567",
    "Ana María Pérez",
  );
  ok(
    "pedido bajo pedido → confirmación con número",
    p1.ruta === "/confirmacion" && p1.numero === "oms-0001",
    `${p1.ruta} ${p1.numero}`,
  );
  ok("la confirmación habla del proveedor", p1.texto.includes("proveedor"));
  ok(
    "la confirmación muestra dirección, barrio e información adicional",
    p1.texto.includes("calle 10 # 5-20, laureles") &&
      p1.texto.includes("casa, piso 03, de color blanco"),
  );
  await nav.captura("confirmacion");

  const p2 = await hacerPedido("seiko-5-sports-suit-style", BOGOTA, "3109998877", "Luis Gómez");
  ok(
    "pedido disponible → OMS-0002",
    p2.ruta === "/confirmacion" && p2.numero === "oms-0002",
    `${p2.ruta} ${p2.numero}`,
  );

  // ---------- Panel: acceso ----------
  await ir("/admin/pedidos");
  ok("sin sesión redirige al login", (await ruta()) === "/admin/login", await ruta());

  // ---------- Recuperar la contraseña ----------
  // El flujo completo, con el código real del correo, lo prueba la integración del API; aquí se
  // comprueba lo que se ve en el navegador.
  await ir("/admin/login", 1500);
  ok(
    "el login ofrece recuperar la contraseña",
    (await ev(`document.querySelector('a[href="/admin/recuperar"]')?.textContent ?? ""`)).includes(
      "Olvidaste",
    ),
  );

  const mensajeDeRecuperacion = async (correo) => {
    await ir("/admin/recuperar", 1500);
    await escribir("#correo", correo);
    await clic("Enviarme el enlace");
    await esperar(1500);
    return ev(
      `document.querySelector("[data-recuperacion-enviada]")?.textContent?.replace(/\\s+/g, " ") ?? ""`,
    );
  };
  const paraDesconocido = await mensajeDeRecuperacion("nadie@omshato.com");
  const paraReal = await mensajeDeRecuperacion(cuentas.prueba.correo);
  ok(
    "pedir el enlace confirma sin revelar si la cuenta existe",
    paraDesconocido.includes("Si nadie@omshato.com es la cuenta") &&
      paraDesconocido.replace("nadie@omshato.com", "X") ===
        paraReal.replace(cuentas.prueba.correo, "X"),
    `${paraDesconocido} | ${paraReal}`,
  );

  await ir("/admin/restablecer", 1500);
  ok(
    "sin código en la dirección, el enlace se rechaza",
    (await texto()).includes("Este enlace no es válido"),
  );

  await ir(`/admin/restablecer?token=${"a".repeat(43)}`, 1500);
  ok(
    "la página del enlace no filtra el código en el Referer",
    (await ev(`document.querySelector('meta[name="referrer"]')?.content ?? ""`)) === "no-referrer",
  );
  await escribir("#contrasenaNueva", "una-clave-nueva-123");
  await escribir("#confirmacion", "otra-clave-distinta-1");
  await clic("Cambiar contraseña");
  await esperar(600);
  ok("pide repetir la misma contraseña", (await texto()).includes("Las contraseñas no coinciden"));
  await escribir("#confirmacion", "una-clave-nueva-123");
  await clic("Cambiar contraseña");
  await esperar(1500);
  t = await texto();
  ok(
    "un enlace inventado no cambia nada y ofrece pedir otro",
    t.includes("ya no sirve") && t.includes("Pedir un enlace nuevo"),
  );

  async function entrar(correo, contrasena, espera = 3000) {
    await ir("/admin/login", 1500);
    await escribir("#correo", correo);
    await escribir("#contrasena", contrasena);
    await clic("Ingresar al panel");
    await esperar(espera);
  }

  await entrar(cuentas.prueba.correo, "incorrecta", 1500);
  t = await texto();
  ok("credenciales incorrectas: mensaje genérico", t.includes("Correo o contraseña incorrectos"));
  ok(
    "conserva el correo",
    (await ev("document.querySelector('#correo').value")) === cuentas.prueba.correo,
  );

  await escribir("#contrasena", cuentas.prueba.contrasena);
  await clic("Ingresar al panel");
  await esperar(3000);
  ok("entra al panel", (await ruta()) === "/admin/pedidos", await ruta());
  const cookies = await nav.cookies();
  ok(
    "la cookie de sesión es HttpOnly",
    cookies.find((c) => c.name === "omshato_sesion")?.httpOnly === true,
  );
  ok(
    "la cookie de sesión es SameSite=Strict",
    cookies.find((c) => c.name === "omshato_sesion")?.sameSite === "Strict",
  );
  ok("el navegador no recibe la cookie del API", !cookies.some((c) => c.name === "__Host-sid"));

  // ---------- Panel: pedidos ----------
  await esperar(800);
  const filas = await contar('main ul a[href^="/admin/pedidos/"]');
  ok("lista los 2 pedidos hechos", filas === 2, String(filas));
  const contador = await ev(
    `document.querySelector("[data-contador-pedidos]")?.textContent?.trim() ?? ""`,
  );
  ok(
    "el menú avisa que hay 2 pedidos por atender",
    contador.startsWith("2") && contador.includes("por atender"),
    contador,
  );
  const tarjetas = await ev(
    `document.querySelector("[data-resumen-pedidos]")?.textContent?.replace(/\\s+/g, " ") ?? ""`,
  );
  ok(
    "la lista resume por atender, pedidos y valor del mes",
    /Por atender\s*2/.test(tarjetas) &&
      /Pedidos del mes\s*2/.test(tarjetas) &&
      /Valor del mes\s*\$[\d.]+/.test(tarjetas),
    tarjetas,
  );
  await nav.captura("pedidos");

  await ir("/admin/pedidos/1", 2500);
  t = await texto();
  ok(
    "detalle del pedido 1",
    t.includes("OMS-0001") && t.includes("Por conseguir con proveedor") && t.includes("Medellín"),
  );
  ok(
    "el detalle muestra dirección, barrio e información adicional por separado",
    t.includes("Barrio") &&
      t.includes("Laureles") &&
      t.includes("Información adicional") &&
      t.includes("Casa, piso 03, de color blanco"),
  );
  ok(
    "enlace de WhatsApp al comprador",
    await ev(`document.querySelector('a[href^="https://wa.me/573001234567"]') !== null`),
  );
  await escribir("#nota-interna", "Proveedor respondió: sí hay stock.");
  await clic("Agregar nota");
  await esperar(1200);
  ok("agrega una nota interna", (await texto()).includes("Proveedor respondió: sí hay stock."));
  await clic("Confirmar pedido");
  await esperar(500);
  await clic("Sí, cambiar estado");
  await esperar(1500);
  t = await texto();
  ok("pasa a confirmado", t.includes("Marcar como enviado") && !t.includes("Confirmar pedido"));
  ok("el historial crece", (await contar("ol li")) >= 2);
  await nav.captura("detalle-pedido");

  await ir("/admin/pedidos/2", 2500);
  await clic("Cancelar pedido");
  await esperar(500);
  await clic("Sí, cancelar el pedido");
  await esperar(700);
  ok(
    "cancelar sin motivo da error",
    (await texto()).includes("Escribe el motivo de la cancelación"),
  );
  await escribir("#motivo-cancelacion", "El comprador no respondió.");
  await clic("Sí, cancelar el pedido");
  await esperar(1500);
  t = await texto();
  ok("queda cancelado", t.includes("estado final") && t.includes("El comprador no respondió."));

  // ---------- Panel: relojes ----------
  const reloj = (nombre) =>
    `[...document.querySelectorAll('main ul > li')].find(li => li.textContent.includes(${JSON.stringify(nombre)}))`;

  await ir("/admin/relojes", 2500);
  let relojes = await contar("main ul > li");
  ok("lista los 8 relojes (visibles y ocultos)", relojes === 8, String(relojes));
  await ev(`${reloj("PRX Powermatic")}.querySelector('button:last-child').click()`);
  await esperar(600);
  t = await texto();
  ok(
    "no deja eliminar un reloj con pedidos",
    t.includes("no se puede eliminar") && t.includes("Ocultar reloj"),
  );
  await clic("Cerrar", "dialog button");
  await esperar(300);

  await ev(`${reloj("G-Shock")}.querySelector('button:last-child').click()`);
  await esperar(500);
  await clic("Sí, eliminar");
  await esperar(1800);
  relojes = await contar("main ul > li");
  ok("elimina un reloj sin pedidos", relojes === 7, String(relojes));
  ok("el eliminado ya no está en el catálogo", !(await publico("/")).includes("G-Shock GA-2100"));

  ok("Gentleman visible", (await publico("/")).includes("Gentleman Powermatic"));
  await ev(`${reloj("Gentleman")}.querySelectorAll('button')[1].click()`);
  await esperar(1500);
  ok("ocultar lo saca del catálogo", !(await publico("/")).includes("Gentleman Powermatic"));
  ok(
    "su ficha da 404",
    (await estadoPublico("/relojes/tissot-gentleman-powermatic-80-silicium")) === 404,
  );

  await ev(`${reloj("HydroConquest")}.querySelectorAll('button')[0].click()`);
  await esperar(1500);
  ok("cambia el modo", /hydroconquest[\s\S]{0,160}bajo pedido/.test((await texto()).raw));

  // Crear un reloj subiendo una foto de verdad
  await ir("/admin/relojes/nuevo", 2500);
  await escribir("#nombre", "Aquatimer Automatic");
  await escribir("#precio", "3.5");
  await clic("Agregar reloj", "button[type=submit]");
  await esperar(700);
  t = await texto();
  ok(
    "valida precio, marca y foto",
    t.includes("número entero mayor que cero") &&
      t.includes("Elige una marca") &&
      t.includes("Agrega al menos una foto"),
  );
  await escribir("#marca", "nueva");
  await esperar(300);
  await escribir("#marcaNueva", "IWC");
  await escribir("#genero", "Hombre");
  await escribir("#precio", "15900000");
  await escribir("#garantia", "24 meses");
  await nav.subirArchivo("input[type=file]", foto);
  await esperar(3000);
  t = await texto();
  ok("sube la foto y la muestra como principal", t.includes("Principal") && t.includes("Foto 1"));
  ok(
    "la miniatura de la foto subida carga",
    (await ev(
      `[...document.querySelectorAll('ol li img')].some(i => i.complete && i.naturalWidth > 0)`,
    )) === true,
  );
  await nav.captura("reloj-formulario");

  // Ordenar las fotos arrastrando: se sube una segunda y se lleva al primer lugar.
  const fuentes = () =>
    ev(
      `[...document.querySelectorAll('ol li[draggable="true"] img')].map((i) => i.getAttribute('src'))`,
    );
  const arrastrar = (desde, hasta) =>
    ev(`(() => {
      const filas = document.querySelectorAll('ol li[draggable="true"]');
      const transporte = new DataTransfer();
      const lanzar = (fila, tipo) =>
        fila.dispatchEvent(new DragEvent(tipo, { bubbles: true, cancelable: true, dataTransfer: transporte }));
      lanzar(filas[${desde}], 'dragstart');
      lanzar(filas[${hasta}], 'dragover');
      lanzar(filas[${hasta}], 'drop');
      lanzar(filas[${desde}], 'dragend');
    })()`);
  await nav.subirArchivo("input[type=file]", foto);
  await esperar(3000);
  const antesDeArrastrar = await fuentes();
  ok(
    "se pueden subir varias fotos",
    antesDeArrastrar.length === 2,
    String(antesDeArrastrar.length),
  );
  await arrastrar(1, 0);
  await esperar(500);
  const despuesDeArrastrar = await fuentes();
  ok(
    "arrastrar la segunda foto sobre la primera cambia el orden",
    despuesDeArrastrar[0] === antesDeArrastrar[1] && despuesDeArrastrar[1] === antesDeArrastrar[0],
    `${antesDeArrastrar} → ${despuesDeArrastrar}`,
  );
  await ev(`document.querySelector('button[aria-label="Quitar la foto 2"]').click()`);
  await esperar(500);
  ok("quitar una foto deja solo la otra", (await fuentes()).length === 1);

  await clic("Agregar reloj", "button[type=submit]");
  await esperar(3000);
  ok("vuelve a la lista", (await ruta()) === "/admin/relojes", await ruta());
  html = await publico("/");
  ok(
    "el reloj nuevo ya está en el catálogo",
    html.includes("Aquatimer Automatic") && html.includes("IWC"),
  );
  const nuevo = (await fetch(`${api}/relojes`).then((r) => r.json())).find(
    (r) => r.nombre === "Aquatimer Automatic",
  );
  const respuestaFoto = await fetch(`${base}/fotos/${nuevo.imagenPrincipal.archivo}`);
  ok(
    "la foto subida se sirve",
    respuestaFoto.status === 200 && respuestaFoto.headers.get("content-type") === "image/png",
  );

  // Editar: el formulario carga lo guardado
  await ev(`${reloj("Aquatimer")}.querySelector('a').click()`);
  await esperar(2500);
  ok(
    "la edición carga los datos",
    (await ev("document.querySelector('#nombre')?.value")) === "Aquatimer Automatic",
  );

  // ---------- Panel: enlaces ----------
  await ir("/admin/enlaces", 2500);
  ok("Instagram visible en el pie", (await publico("/ayuda")).includes("instagram.com/omsha_to"));
  await ev(`document.querySelectorAll('[role=checkbox]')[1].click()`);
  await esperar(300);
  await clic("Guardar cambios");
  await esperar(1800);
  ok("guarda los enlaces", (await texto()).includes("Cambios guardados"));
  ok("Instagram desaparece del pie", !(await publico("/ayuda")).includes("instagram.com/omsha_to"));
  await escribir("#whatsapp-valor", "abc");
  await clic("Guardar cambios");
  await esperar(900);
  ok("rechaza un WhatsApp inválido", (await texto()).includes("número válido"));

  // ---------- Panel: descuentos ----------
  const campoDescuento = (nombre) => `input[aria-label="Porcentaje de descuento para ${nombre}"]`;
  const botonAplicar = (nombre) =>
    `document.querySelector(${JSON.stringify(campoDescuento(nombre))}).closest('form').querySelector('button[type=submit]')`;
  const aplicarDescuento = async (nombre, porcentaje) => {
    await escribir(campoDescuento(nombre), String(porcentaje));
    await esperar(250);
    await ev(`${botonAplicar(nombre)}.click()`);
    await esperar(1600);
  };
  const quitarDescuento = async (nombre) => {
    await ev(
      `document.querySelector('button[aria-label="Quitar el descuento de ${nombre}"]').click()`,
    );
    await esperar(1600);
  };
  /** Lo que el comprador ve en la ficha de un reloj. */
  const verFicha = async (slug) => {
    await ir(`/relojes/${slug}`, 2200);
    return (await texto()).raw;
  };

  await ir("/admin/descuentos", 3000);
  t = await texto();
  ok(
    "la pantalla de descuentos tiene las tres secciones",
    t.includes("Todo el catálogo") && t.includes("Por marca") && t.includes("Por reloj"),
  );
  await nav.captura("descuentos");

  await escribir(campoDescuento("Catálogo completo"), "150");
  await esperar(300);
  ok("rechaza un porcentaje mayor que 90", (await texto()).includes("máximo es 90"));
  ok("no deja aplicarlo", (await ev(`${botonAplicar("Catálogo completo")}.disabled`)) === true);

  // Catálogo completo: 10 %
  await aplicarDescuento("Catálogo completo", 10);
  let ficha = await verFicha("tissot-prx-powermatic-80");
  ok(
    "descuento del catálogo: la ficha muestra el precio con descuento, el anterior y el porcentaje",
    ficha.includes("3.105.000") && ficha.includes("3.450.000") && ficha.includes("-10%"),
  );
  await nav.captura("ficha-con-descuento");
  await ir("/", 2500);
  t = await texto();
  ok(
    "el catálogo muestra el descuento en las tarjetas",
    t.includes("-10%") && t.includes("7.155.000") && t.includes("7.950.000"),
  );
  await nav.captura("catalogo-con-descuento");

  // Por marca: Tissot 20 %, manda sobre el del catálogo
  await ir("/admin/descuentos", 3000);
  await aplicarDescuento("Tissot", 20);
  ficha = await verFicha("tissot-prx-powermatic-80");
  ok(
    "descuento de marca: reemplaza al del catálogo",
    ficha.includes("2.760.000") && ficha.includes("-20%"),
  );
  ok("no se suman", !ficha.includes("-10%") && !ficha.includes("2.484.000"));
  // El otro Tissot está oculto en el catálogo: se ve en la lista del panel.
  await ir("/admin/relojes", 2500);
  t = await texto();
  ok("alcanza a toda la marca (también al reloj oculto)", t.includes("3.320.000"));

  // Por reloj: Seiko 15 %, manda sobre el del catálogo y solo toca ese reloj
  await ir("/admin/descuentos", 3000);
  await aplicarDescuento("Seiko 5 Sports Suit Style", 15);
  ficha = await verFicha("seiko-5-sports-suit-style");
  ok(
    "descuento de reloj: 15 % sobre 1.380.000",
    ficha.includes("1.173.000") && ficha.includes("-15%"),
  );
  ok(
    "otro reloj sigue con el del catálogo",
    (await verFicha("orient-star-heritage-skeleton")).includes("3.501.000"),
  );

  // Pedido con descuento: guarda el precio con que se pidió
  const p3 = await hacerPedido("tissot-prx-powermatic-80", MEDELLIN, "3001112233", "Camila Torres");
  ok(
    "pedido con descuento → OMS-0003",
    p3.ruta === "/confirmacion" && p3.numero === "oms-0003",
    `${p3.ruta} ${p3.numero}`,
  );
  ok(
    "la confirmación muestra el precio con descuento",
    p3.texto.includes("2.760.000") && !p3.texto.includes("3.450.000"),
  );
  await ir("/admin/pedidos/3", 2500);
  ok("el panel muestra el precio con descuento del pedido", (await texto()).includes("2.760.000"));
  await ir("/admin/pedidos/1", 2500);
  ok(
    "un pedido hecho antes de los descuentos conserva su precio",
    (await texto()).includes("3.450.000"),
  );

  // Quitar los descuentos devuelve cada precio, pero el pedido ya hecho no se mueve
  await ir("/admin/descuentos", 3000);
  await quitarDescuento("Seiko 5 Sports Suit Style");
  await quitarDescuento("Tissot");
  await quitarDescuento("Catálogo completo");
  ficha = await verFicha("tissot-prx-powermatic-80");
  ok(
    "sin descuentos vuelve el precio base, sin etiqueta",
    ficha.includes("3.450.000") && !ficha.includes("2.760.000") && !ficha.includes("-20%"),
  );
  await ir("/admin/pedidos/3", 2500);
  ok(
    "el pedido con descuento conserva el precio con que se pidió",
    (await texto()).includes("2.760.000"),
  );

  // ---------- Panel: cambio de contraseña (CU-12) ----------
  const iniciarOtraSesion = async () => {
    const respuesta = await fetch(`${api}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cuentas.prueba),
    });
    return respuesta.headers
      .getSetCookie()
      .find((c) => c.startsWith("__Host-sid="))
      ?.split(";")[0];
  };
  const yoConCookie = async (cookie) =>
    (await fetch(`${api}/auth/yo`, { headers: { Cookie: cookie } })).status;
  const llenarCambio = async (actual, nueva, confirmacion) => {
    await escribir("#contrasena-actual", actual);
    await escribir("#contrasena-nueva", nueva);
    await escribir("#contrasena-confirmacion", confirmacion);
    await clic("Cambiar contraseña", "button[type=submit]");
    await esperar(1500);
  };

  const otroDispositivo = await iniciarOtraSesion();
  ok(
    "hay una segunda sesión abierta (otro dispositivo)",
    Boolean(otroDispositivo) && (await yoConCookie(otroDispositivo)) === 200,
  );

  await ir("/admin/pedidos", 2000);
  await clic("Mi cuenta", "a");
  await esperar(2200);
  ok("el menú lleva a Mi cuenta", (await ruta()) === "/admin/cuenta", await ruta());
  ok("Mi cuenta muestra el correo", (await texto()).includes(cuentas.prueba.correo));
  t = await texto();
  ok("Mi cuenta lista los accesos recientes", t.includes("Accesos recientes"));
  ok(
    "los accesos incluyen el intento fallido y la entrada",
    t.includes("Contraseña incorrecta") && t.includes("Entró"),
  );
  ok(
    "los accesos dicen desde qué navegador se entró",
    t.includes("Chrome en"),
    t.raw.slice(t.raw.indexOf("accesos recientes"), t.raw.indexOf("accesos recientes") + 200),
  );
  await nav.captura("cuenta");

  await clic("Cambiar contraseña", "button[type=submit]");
  await esperar(600);
  ok(
    "el envío vacío pide la contraseña actual",
    (await texto()).includes("Escribe tu contraseña actual"),
  );

  await llenarCambio(cuentas.prueba.contrasena, "corta", "corta");
  ok("rechaza una contraseña nueva corta", (await texto()).includes("al menos 10 caracteres"));
  await llenarCambio(cuentas.prueba.contrasena, cuentas.nuevaContrasena, "otra-distinta-123");
  ok("exige repetirla igual", (await texto()).includes("no coinciden"));
  await llenarCambio(
    cuentas.prueba.contrasena,
    cuentas.prueba.contrasena,
    cuentas.prueba.contrasena,
  );
  ok("rechaza una nueva igual a la actual", (await texto()).includes("distinta de la actual"));
  await llenarCambio("no-es-la-actual-123", cuentas.nuevaContrasena, cuentas.nuevaContrasena);
  ok("rechaza la contraseña actual equivocada", (await texto()).includes("actual no es correcta"));
  ok("sigue en la misma pantalla", (await ruta()) === "/admin/cuenta");

  const antes = (await nav.cookies()).find((c) => c.name === "omshato_sesion")?.value;
  await llenarCambio(cuentas.prueba.contrasena, cuentas.nuevaContrasena, cuentas.nuevaContrasena);
  ok("confirma el cambio", (await texto()).includes("Contraseña actualizada"));
  ok("vacía el formulario", (await ev("document.querySelector('#contrasena-nueva').value")) === "");
  const despues = (await nav.cookies()).find((c) => c.name === "omshato_sesion")?.value;
  ok("guarda el token nuevo de la sesión", Boolean(despues) && despues !== antes);
  await ir("/admin/pedidos", 2200);
  ok(
    "el panel sigue abierto con la sesión nueva",
    (await ruta()) === "/admin/pedidos",
    await ruta(),
  );
  ok("la sesión del otro dispositivo se cerró", (await yoConCookie(otroDispositivo)) === 401);

  // ---------- Cierre de sesión y claves ----------
  await clic("Cerrar sesión");
  await esperar(2500);
  ok("cerrar sesión lleva al login", (await ruta()) === "/admin/login", await ruta());
  await ir("/admin/pedidos");
  ok("tras salir, el panel pide iniciar sesión", (await ruta()) === "/admin/login");
  ok(
    "la cookie de sesión se borró",
    !(await nav.cookies()).some((c) => c.name === "omshato_sesion"),
  );

  await entrar(cuentas.prueba.correo, cuentas.prueba.contrasena, 2000);
  ok(
    "la contraseña anterior ya no sirve",
    (await ruta()) === "/admin/login" &&
      (await texto()).includes("Correo o contraseña incorrectos"),
  );
  await entrar(cuentas.prueba.correo, cuentas.nuevaContrasena);
  ok("la contraseña nueva sí entra", (await ruta()) === "/admin/pedidos", await ruta());
  await clic("Cerrar sesión");
  await esperar(2500);

  // ---------- Bloqueo por intentos (otra cuenta, para no bloquear la de pruebas) ----------
  let ultimo = "";
  for (let intento = 1; intento <= 5; intento += 1) {
    await entrar(cuentas.bloqueo.correo, "clave-equivocada", 1500);
    ultimo = (await texto()).raw;
  }
  ok("los 5 primeros fallos dicen lo mismo", ultimo.includes("correo o contraseña incorrectos"));
  await entrar(cuentas.bloqueo.correo, cuentas.bloqueo.contrasena, 1800);
  ok(
    "al sexto intento la cuenta está bloqueada, aun con la clave correcta",
    (await texto()).includes("demasiados intentos") && (await ruta()) === "/admin/login",
  );
  await nav.captura("bloqueo");
}
