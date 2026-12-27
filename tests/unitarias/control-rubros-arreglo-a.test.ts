/**
 * Cada rubro separado (25/12) en las rutas que le escriben a una persona o llaman a un proveedor: chats, plantillas
 * de Meta, números de línea, búsqueda de negocios, publicaciones y turno del bot. Los pedidos salen como los manda
 * el panel: con la página de origen y sin nada más. Red siempre falsa y datos inventados.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { POST as turnoPOST } from "@/app/api/agent/process/route";
import { GET as mensajesGET, POST as mensajesPOST } from "@/app/api/conversations/[id]/messages/route";
import { GET as plantillaGET, POST as plantillaPOST } from "@/app/api/conversations/[id]/plantilla/route";
import { GET as numeroGET, POST as numeroPOST } from "@/app/api/lineas/numero/route";
import { POST as scrapingPOST } from "@/app/api/marketing/scraping/route";
import { POST as archivoPOST } from "@/app/api/plantillas/archivo/route";
import { POST as enviarAMetaPOST } from "@/app/api/plantillas/enviar-a-meta/route";
import { POST as sincronizarPOST } from "@/app/api/plantillas/sincronizar/route";
import { DELETE as piezaDELETE } from "@/app/api/redes/piezas/[id]/route";
import { SESSION_COOKIE, signSession } from "@/lib/acceso/session";
import { TEXTO_DE_OTRO_PERFIL } from "@/lib/separacion-perfiles";
import { rechazoPorFila } from "@/lib/separacion-personas";
import { REGLAS_CHAT, type Fila, type Pedido } from "./soporte/base-memoria";
import { DE, PERFILES, marca, marcaDe, otrosPerfiles, tablasDeRubros } from "./soporte/rubros-rutas-envios";
import { JUR, MKT, datos as datosDelBot, entrar, uid, type Rubro } from "./soporte/rubros-rutas-resto";
import { PANEL, conSesion, nadaDelOtro, type Contexto, type Perfil } from "./soporte/separacion";

type Manejador = (request: any, contexto: any) => Response | Promise<Response>;

interface Llamada {
  ruta: string;
  /** Página del panel desde la que se pide; `null` = el pedido no viene de ninguna. */
  pagina: string | null;
  metodo?: string;
  id?: string;
  cuerpo?: Record<string, unknown>;
}

/** El pedido tal como sale del navegador: sesión y, si hay, la página de origen. */
async function llamar(manejador: Manejador, p: Llamada) {
  const token = await signSession({ v: 1, iat: Math.floor(Date.now() / 1000), sid: "prueba-separacion" });
  const metodo = p.metodo ?? (p.cuerpo ? "POST" : "GET");
  const headers: Record<string, string> = { cookie: `${SESSION_COOKIE}=${token}`, "content-type": "application/json" };
  if (p.pagina) headers.referer = `${PANEL}${p.pagina}`;
  const request = new Request(new URL(p.ruta, PANEL), { method: metodo, headers, body: p.cuerpo ? JSON.stringify(p.cuerpo) : undefined });
  const params = { id: p.id ?? "" };
  const r = await manejador(request, { params: Object.assign(Promise.resolve(params), params) });
  return { status: r.status, texto: await r.text() };
}

/** La pantalla de cada perfil donde vive el botón. Jurídico está en la raíz. */
const paginaDeChats = (p: Perfil) => (p === "juridico" ? "/inbox" : `/panel/${p}/chats`);
const paginaDeAjustes = (p: Perfil) => (p === "juridico" ? "/configuracion" : `/panel/${p}/configuracion`);

async function rechazado(c: Contexto, antes: Record<string, Fila[]>, r: { status: number; texto: string }, dueno: Perfil) {
  assert.equal(r.status, 403, r.texto.slice(0, 200));
  assert.equal(JSON.parse(r.texto).error, TEXTO_DE_OTRO_PERFIL);
  nadaDelOtro(c, antes, r, [marcaDe(dueno)]);
}

const uuid = (tipo: string, n: number) => `${tipo}000000-0000-4000-8000-00000000000${n}`;
const chatDe = (p: Perfil) => uuid("ab", PERFILES.indexOf(p) + 1);
const piezaDe = (p: Perfil) => uuid("d3", PERFILES.indexOf(p) + 1);
const credencialDe = (p: Perfil) => `PRUEBA_${PERFILES.indexOf(p)}`;
const hace = (horas: number) => new Date(Date.now() - horas * 3_600_000).toISOString();

function tablas(horasDesdeElEntrante: number): Record<string, Fila[]> {
  const t = tablasDeRubros();
  // Para reabrir hace falta el texto de la plantilla también en sus variables, como lo deja la lectura de Meta.
  for (const tpl of t.whatsapp_templates) tpl.variables = { bodyText: tpl.body_text, bodyVariables: [], format: "POSITIONAL", buttons: [] };
  for (const [i, p] of PERFILES.entries()) {
    const d = DE[p];
    const n = i + 1;
    const contacto = uuid("aa", n);
    const canal = uuid("ca", n);
    (t.contacts ??= []).push({ id: contacto, area: d.area, rubro_id: d.rubroId, full_name: marca(p, "persona"), phone: `549110000030${n}`, qualification_data: {} });
    (t.channels ??= []).push({ id: canal, area: d.area, type: "whatsapp", label: marca(p, "canal") });
    (t.conversations ??= []).push({ id: chatDe(p), contact_id: contacto, channel_id: canal, area: d.area, status: "en_conversacion", ai_enabled: true, line_id: d.lineaMeta, profile_line_id: d.lineaMeta });
    (t.messages ??= []).push({ id: uuid("ad", n), conversation_id: chatDe(p), direction: "entrante", sender_type: "prospecto", body: marca(p, "mensaje"), message_type: "text", metadata: {}, created_at: hace(horasDesdeElEntrante) });
    (t.content_pieces ??= []).push({ id: piezaDe(p), rubro_id: d.rubroId, canal: "instagram", formato: "imagen", titulo: marca(p, "pieza"), texto: marca(p, "texto-pieza"), estado: "programada", proveedor: "metricool", proveedor_id: `ext-${n}` });
    (t.content_policies ??= []).push({ id: uuid("d2", n), rubro_id: d.rubroId, canal: "instagram", destino_ref: `90000${n}`, proveedor: "metricool" });
  }
  t.rubros = PERFILES.map((p) => ({ id: DE[p].rubroId, slug: p, name: marca(p, "rubro"), brand_name: marca(p, "marca"), agent_presentation_name: marca(p, "agente") }));
  t.ops_change_log = [];
  return t;
}

/** Meta, Metricool y Outscraper de mentira. */
function afuera(x: Pedido): Response {
  if (x.url.host.includes("outscraper")) return Response.json({ status: "Success", data: [[{ place_id: "lugar-1", name: "Negocio Inventado", phone: "+54 9 11 0000 0997" }]] });
  if (x.url.pathname.endsWith("/phone_numbers")) return Response.json({ data: [{ id: "100000000000001", display_phone_number: "+54 9 11 0000 0996", verified_name: "Nombre Inventado" }] });
  if (x.url.pathname.endsWith("/message_templates")) {
    const nombre = x.url.searchParams.get("name");
    return Response.json({ data: PERFILES.filter((p) => nombre === marca(p, "plantilla_meta")).map((p) => ({ id: "1", name: nombre, language: "es_AR", status: "APPROVED", category: "MARKETING", components: [{ type: "BODY", text: `Hola, ${marca(p, "texto-meta")}` }] })) });
  }
  return Response.json({ success: true, messages: [{ id: "wamid.inventado" }], id: "1" });
}

const ENTORNO: Record<string, string> = {
  OUTSCRAPER_API_KEY: "clave-inventada",
  METRICOOL_USER_TOKEN: "valor-de-prueba",
  METRICOOL_USER_ID: "1",
  ...Object.fromEntries(
    PERFILES.flatMap((p) => [
      [`${credencialDe(p)}_ACCESS_TOKEN`, "token-inventado"],
      [`${credencialDe(p)}_WABA_ID`, "waba-inventada"],
      [`${credencialDe(p)}_PHONE_NUMBER_ID`, "100000000000001"],
    ])
  ),
};

/** `horas` desde el último mensaje de la persona: con 1 se puede escribir libre; con 48 hace falta plantilla. */
function montar(t: TestContext, horas = 1) {
  return conSesion(t, {
    tablas: tablas(horas),
    unicos: REGLAS_CHAT.unicos,
    porDefecto: { ops_change_log: { at: new Date().toISOString() } },
    funciones: {
      claim_manual_send: () => null,
      contact_detention: () => [],
      detained_contact_ids: () => [],
      detained_phones: () => [],
    },
    entorno: ENTORNO,
    externo: afuera,
  });
}

// ---------------------------------------------------------------------------
// Chat: leer y responder
// ---------------------------------------------------------------------------

const rutaMensajes = (p: Perfil) => `/api/conversations/${chatDe(p)}/messages`;

for (const dueno of PERFILES) {
  test(`mensajes del chat de ${dueno} · GET: otro perfil recibe 403 y nada`, async (t) => {
    const c = await montar(t);
    const antes = c.foto();
    for (const otro of otrosPerfiles(dueno)) {
      const r = await llamar(mensajesGET, { ruta: `${rutaMensajes(dueno)}?bot=1&ventana=1`, id: chatDe(dueno), pagina: paginaDeChats(otro) });
      await rechazado(c, antes, r, dueno);
    }
    assert.ok(!c.base.pedidos.some((p) => p.tabla === "messages"), "no llega a leer los mensajes");
  });

  test(`mensajes del chat de ${dueno} · GET: desde sus pantallas y sin página de origen, se leen`, async (t) => {
    const c = await montar(t);
    const paginas = [`${paginaDeChats(dueno)}/${chatDe(dueno)}`, `/conversacion/${chatDe(dueno)}`, null];
    for (const pagina of paginas) {
      const r = await llamar(mensajesGET, { ruta: `${rutaMensajes(dueno)}?bot=1&after=${encodeURIComponent(hace(5))}`, id: chatDe(dueno), pagina });
      assert.equal(r.status, 200, `${pagina}: ${r.texto.slice(0, 200)}`);
      assert.ok(r.texto.includes(marca(dueno, "mensaje")), String(pagina));
    }
  });

  test(`mensajes del chat de ${dueno} · POST: otro perfil recibe 403 y no sale nada`, async (t) => {
    const c = await montar(t);
    const antes = c.foto();
    for (const otro of otrosPerfiles(dueno)) {
      for (const cuerpo of [{ body: "Hola" }, { body: "", adjunto: { path: `${chatDe(dueno)}/foto.jpg`, nombre: "foto.jpg" } }]) {
        const r = await llamar(mensajesPOST, { ruta: rutaMensajes(dueno), id: chatDe(dueno), pagina: paginaDeChats(otro), cuerpo });
        await rechazado(c, antes, r, dueno);
      }
    }
  });

  test(`mensajes del chat de ${dueno} · POST: desde su pantalla y sin página de origen, sale`, async (t) => {
    const c = await montar(t);
    for (const pagina of [`${paginaDeChats(dueno)}/${chatDe(dueno)}`, null]) {
      const salidas = c.base.externos().length;
      const r = await llamar(mensajesPOST, { ruta: rutaMensajes(dueno), id: chatDe(dueno), pagina, cuerpo: { body: "Hola" } });
      assert.equal(r.status, 200, `${pagina}: ${r.texto.slice(0, 300)} ${c.base.sinSimular.join(",")}`);
      assert.equal(c.base.externos().length, salidas + 1, String(pagina));
    }
  });
}

test("mensajes del chat · desde la ficha de un prospecto de Marketing se leen", async (t) => {
  const c = await montar(t);
  const r = await llamar(mensajesGET, { ruta: rutaMensajes("marketing"), id: chatDe("marketing"), pagina: `/panel/marketing/lead/${uuid("1e", 1)}` });
  assert.equal(r.status, 200, r.texto.slice(0, 200));
});

test("mensajes del chat · un chat de Civil se atiende desde Jurídico", async (t) => {
  const c = await montar(t);
  c.base.filas("conversations").find((f) => f.id === chatDe("juridico"))!.area = "civil";
  const r = await llamar(mensajesGET, { ruta: rutaMensajes("juridico"), id: chatDe("juridico"), pagina: "/inbox" });
  assert.equal(r.status, 200, r.texto.slice(0, 200));
});

test("mensajes del chat · un chat cargado con otra área es del perfil de la persona, como lo abren las pantallas", async (t) => {
  const c = await montar(t);
  c.base.filas("conversations").find((f) => f.id === chatDe("juridico"))!.area = "marketing";
  const pedir = (pagina: string) => llamar(mensajesGET, { ruta: rutaMensajes("juridico"), id: chatDe("juridico"), pagina });
  assert.equal((await pedir("/inbox")).status, 200);
  assert.equal((await pedir("/panel/marketing/chats")).status, 403);
  // Lo mismo para lo que se pide por el mensaje (audios y adjuntos).
  const porMensaje = (pagina: string) => rechazoPorFila(new Request(`${PANEL}/api/audios`, { headers: { referer: `${PANEL}${pagina}` } }), "messages", uuid("ad", 1));
  assert.equal(await porMensaje("/inbox"), null);
  assert.equal((await porMensaje("/panel/marketing/chats"))?.status, 403);
});

test("una fila vieja con área de un perfil y rubro de otro se abre desde esos dos y desde ningún otro", async (t) => {
  const c = await montar(t);
  const id = uuid("aa", PERFILES.indexOf("marketing") + 1);
  c.base.filas("contacts").find((f) => f.id === id)!.rubro_id = DE.juridico.rubroId;
  const pedir = (pagina: string) => rechazoPorFila(new Request(`${PANEL}/api/contacts/x`, { headers: { referer: `${PANEL}${pagina}` } }), "contacts", id);
  assert.equal(await pedir("/panel/marketing/contactos"), null);
  assert.equal(await pedir("/inbox"), null);
  assert.equal((await pedir("/panel/coberturas_medicas/contactos"))?.status, 403);
});

// ---------------------------------------------------------------------------
// Reabrir con plantilla
// ---------------------------------------------------------------------------

const rutaPlantilla = (p: Perfil) => `/api/conversations/${chatDe(p)}/plantilla`;
const pedidoDePlantilla = (p: Perfil) => ({ template_id: DE[p].plantillaMeta, valores: [], confirmar: true });

for (const dueno of PERFILES) {
  test(`plantilla del chat de ${dueno} · GET y POST: otro perfil recibe 403, sin datos ni envío`, async (t) => {
    const c = await montar(t, 48);
    const antes = c.foto();
    for (const otro of otrosPerfiles(dueno)) {
      const base = { ruta: rutaPlantilla(dueno), id: chatDe(dueno), pagina: paginaDeChats(otro) };
      await rechazado(c, antes, await llamar(plantillaGET, base), dueno);
      await rechazado(c, antes, await llamar(plantillaPOST, { ...base, cuerpo: pedidoDePlantilla(dueno) }), dueno);
    }
  });

  test(`plantilla del chat de ${dueno} · GET: desde el chat, la ficha y sin página de origen, se ofrecen`, async (t) => {
    const c = await montar(t, 48);
    for (const pagina of [`${paginaDeChats(dueno)}/${chatDe(dueno)}`, `/ficha/${uuid("aa", 1)}`, `/prospectos/${uuid("aa", 1)}`, null]) {
      const r = await llamar(plantillaGET, { ruta: rutaPlantilla(dueno), id: chatDe(dueno), pagina });
      assert.equal(r.status, 200, `${pagina}: ${r.texto.slice(0, 200)}`);
      assert.ok(r.texto.includes(marca(dueno, "plantilla_meta")), `${pagina}: ${r.texto.slice(0, 300)}`);
    }
  });

  for (const [nombre, pagina] of [["desde su pantalla", `${paginaDeChats(dueno)}/${chatDe(dueno)}`], ["sin página de origen", null]] as const) {
    test(`plantilla del chat de ${dueno} · POST ${nombre}: sale`, async (t) => {
      const c = await montar(t, 48);
      const r = await llamar(plantillaPOST, { ruta: rutaPlantilla(dueno), id: chatDe(dueno), pagina, cuerpo: pedidoDePlantilla(dueno) });
      assert.equal(r.status, 200, `${r.texto.slice(0, 300)} ${c.base.sinSimular.join(",")}`);
      assert.ok(c.base.externos().some((x) => x.metodo === "POST" && x.url.pathname.endsWith("/messages")), "sale por Meta");
    });
  }
}

// ---------------------------------------------------------------------------
// Plantillas de Meta y número de la línea
// ---------------------------------------------------------------------------

interface CasoDeLinea {
  nombre: string;
  manejador: Manejador;
  pedido: (dueno: Perfil) => Omit<Llamada, "pagina">;
}

const DE_LINEA: CasoDeLinea[] = [
  { nombre: "plantillas/enviar-a-meta POST (mirar)", manejador: enviarAMetaPOST, pedido: (d) => ({ ruta: "/api/plantillas/enviar-a-meta", cuerpo: { line_id: DE[d].lineaMeta, confirmar: false } }) },
  { nombre: "plantillas/enviar-a-meta POST (enviar)", manejador: enviarAMetaPOST, pedido: (d) => ({ ruta: "/api/plantillas/enviar-a-meta", cuerpo: { line_id: DE[d].lineaMeta, confirmar: true } }) },
  { nombre: "plantillas/sincronizar POST", manejador: sincronizarPOST, pedido: (d) => ({ ruta: "/api/plantillas/sincronizar", cuerpo: { line_id: DE[d].lineaMeta } }) },
  { nombre: "lineas/numero GET", manejador: numeroGET, pedido: (d) => ({ ruta: `/api/lineas/numero?line_id=${DE[d].lineaMeta}` }) },
  { nombre: "lineas/numero POST", manejador: numeroPOST, pedido: (d) => ({ ruta: "/api/lineas/numero", cuerpo: { line_id: DE[d].lineaMeta, numero_id: "100000000000001", accion: "pedir_codigo" } }) },
];

for (const caso of DE_LINEA) {
  test(`${caso.nombre}: la línea de otro perfil responde 403, sin llamar a Meta`, async (t) => {
    const c = await montar(t);
    const antes = c.foto();
    for (const dueno of PERFILES) {
      for (const otro of otrosPerfiles(dueno)) {
        for (const pagina of [paginaDeAjustes(otro), `/meta/lineas?perfil=${otro}`, `/redes/plantillas?perfil=${otro}`]) {
          await rechazado(c, antes, await llamar(caso.manejador, { ...caso.pedido(dueno), pagina }), dueno);
        }
      }
    }
  });

  test(`${caso.nombre}: desde las pantallas del perfil y sin página de origen, anda`, async (t) => {
    const c = await montar(t);
    for (const dueno of PERFILES) {
      for (const pagina of [paginaDeAjustes(dueno), `/meta/lineas?perfil=${dueno}`, "/meta/lineas", `/redes/plantillas?perfil=${dueno}`, null]) {
        const salidas = c.base.externos().length;
        const r = await llamar(caso.manejador, { ...caso.pedido(dueno), pagina });
        assert.equal(r.status, 200, `${dueno} ${pagina}: ${r.texto.slice(0, 300)} ${c.base.sinSimular.join(",")}`);
        assert.ok(c.base.externos().length > salidas, `${dueno} ${pagina}: llega a Meta`);
      }
    }
  });
}

/** La base falla al leer la línea: solo cuando lo pedido cumple `cual`; lo demás sigue igual. */
function fallarLineas(t: TestContext, cual: (select: string) => boolean) {
  const seguir = globalThis.fetch;
  t.mock.method(console, "error", () => {});
  t.mock.method(globalThis, "fetch", async (entrada: any, opciones?: any) => {
    const url = new URL(entrada instanceof Request ? entrada.url : String(entrada));
    if (url.pathname.endsWith("/profile_lines") && cual(url.searchParams.get("select") ?? "")) {
      return new Response(JSON.stringify({ code: "XX000", message: "falla inventada" }), { status: 500, headers: { "content-type": "application/json" } });
    }
    return seguir(entrada, opciones);
  });
}

for (const caso of DE_LINEA) {
  test(`${caso.nombre}: si no se puede leer de quién es la línea, 500 y nada sale`, async (t) => {
    const c = await montar(t);
    // En números de línea la ruta lee la línea de una vez; en las demás, el control hace su propia lectura.
    fallarLineas(t, (select) => caso.nombre.startsWith("lineas/numero") || select === "rubro_id,area");
    const antes = c.foto();
    const r = await llamar(caso.manejador, { ...caso.pedido("juridico"), pagina: paginaDeAjustes("juridico") });
    assert.equal(r.status, 500, r.texto.slice(0, 200));
    assert.deepEqual(c.base.tablas, antes);
    assert.equal(c.base.externos().length, 0);
  });
}

const FILA = (rubro: Perfil) => ({ perfil: rubro, nombre: `aviso_de_prueba_${PERFILES.indexOf(rubro)}`, cuerpo: "Hola, esto es una prueba." });
const subirArchivo = (perfil: Perfil, filas: Perfil[], confirmar = true) =>
  llamar(archivoPOST, { ruta: "/api/plantillas/archivo", pagina: "/redes/plantillas", cuerpo: { filas: filas.map(FILA), confirmar, perfil } });

test("plantillas desde un archivo: desde un perfil salen solo las suyas y las demás se informan", async (t) => {
  for (const confirmar of [false, true]) {
    const c = await montar(t);
    const r = await subirArchivo("marketing", ["juridico", "marketing", "agencia_0km"], confirmar);
    assert.equal(r.status, 200, r.texto.slice(0, 300));
    const data = JSON.parse(r.texto);
    assert.deepEqual(data.envios.map((e: { rubro: string }) => e.rubro), ["marketing"]);
    assert.deepEqual(data.deOtroRubro.map((d: { rubro: string }) => d.rubro), ["juridico", "agencia_0km"]);
    const nuevas = c.base.filas("whatsapp_templates").filter((f) => String(f.name).startsWith("aviso_de_prueba"));
    assert.deepEqual(Array.from(new Set(nuevas.map((f) => f.name))).filter((n) => n !== FILA("marketing").nombre), []);
  }
});

test("plantillas desde un archivo: si no hay ninguna del perfil abierto, 403 y no sale nada", async (t) => {
  const c = await montar(t);
  const antes = c.foto();
  const r = await subirArchivo("marketing", ["juridico", "coberturas_medicas"]);
  assert.equal(r.status, 403, r.texto);
  assert.match(JSON.parse(r.texto).error, /no tiene plantillas de este rubro/);
  assert.deepEqual(c.base.tablas, antes);
  assert.equal(c.base.externos().length, 0);
});

test("plantillas desde un archivo: la pantalla manda su perfil", () => {
  const pantalla = readFileSync(join(process.cwd(), "src/components/redes/plantillas-archivo.tsx"), "utf8");
  assert.match(pantalla, /JSON\.stringify\(\{ filas: lista, confirmar, perfil \}\)/);
});

// ---------------------------------------------------------------------------
// Publicaciones
// ---------------------------------------------------------------------------

const cancelar = (dueno: Perfil, pagina: string | null) => llamar(piezaDELETE, { ruta: `/api/redes/piezas/${piezaDe(dueno)}`, id: piezaDe(dueno), metodo: "DELETE", pagina });

for (const dueno of PERFILES) {
  test(`publicación de ${dueno} · DELETE: otro perfil recibe 403 y sigue programada`, async (t) => {
    const c = await montar(t);
    const antes = c.foto();
    for (const otro of otrosPerfiles(dueno)) await rechazado(c, antes, await cancelar(dueno, `/redes?perfil=${otro}`), dueno);
  });

  for (const pagina of [`/redes?perfil=${dueno}`, "/redes", null]) {
    test(`publicación de ${dueno} · DELETE desde ${pagina ?? "ninguna página"}: se cancela`, async (t) => {
      const c = await montar(t);
      const r = await cancelar(dueno, pagina);
      assert.equal(r.status, 200, r.texto.slice(0, 200));
      assert.equal(c.base.filas("content_pieces").find((f) => f.id === piezaDe(dueno))!.estado, "cancelada");
      assert.equal(c.base.externos().length, 1, "se saca también de Metricool");
    });
  }
}

// ---------------------------------------------------------------------------
// Búsqueda de negocios (es de Marketing)
// ---------------------------------------------------------------------------

const buscar = (pagina: string | null) => llamar(scrapingPOST, { ruta: "/api/marketing/scraping", pagina, cuerpo: { rubro: "kioscos", zona: "Zona inventada", cantidad: 1 } });

test("marketing/scraping POST: otro perfil recibe 403, sin buscar ni cargar nada", async (t) => {
  const c = await montar(t);
  const antes = c.foto();
  for (const otro of otrosPerfiles("marketing")) await rechazado(c, antes, await buscar(paginaDeChats(otro)), "marketing");
});

for (const pagina of ["/panel/marketing/captacion", null]) {
  test(`marketing/scraping POST desde ${pagina ?? "ninguna página"}: busca y carga`, async (t) => {
    const c = await montar(t);
    const r = await buscar(pagina);
    assert.equal(r.status, 200, `${r.texto.slice(0, 300)} ${c.base.sinSimular.join(",")}`);
    assert.ok(c.base.externos().some((x) => x.url.host.includes("outscraper")), "llega a Google Maps");
  });
}

// ---------------------------------------------------------------------------
// Turno del bot
// ---------------------------------------------------------------------------

async function montarBot(t: TestContext, dueno: Rubro) {
  const d = await datosDelBot();
  d.system_settings = [{ key: "automation_pause", value: { ai_replies_paused: false, outbound_automations_paused: false } }];
  d.contacts = [{ id: uid("aa", dueno), area: dueno.area, rubro_id: dueno.id, full_name: `Persona ${dueno.marca}`, phone: "5491100000004", status: "en_conversacion", qualification_data: {} }];
  d.conversations = [{ id: uid("ab", dueno), contact_id: uid("aa", dueno), channel_id: uid("ac", dueno), area: dueno.area, status: "en_conversacion", ai_enabled: true, line_id: null }];
  d.messages = [{ id: uid("ad", dueno), conversation_id: uid("ab", dueno), direction: "entrante", sender_type: "prospecto", body: `Consulta ${dueno.marca}`, metadata: {}, created_at: new Date().toISOString() }];
  return entrar(t, {
    tablas: d,
    funciones: { contact_detention: () => [], grant_ai_final_ack: () => null },
    entorno: { GEMINI_API_KEY: "valor-de-prueba" },
    externo: (p) =>
      p.url.host === "generativelanguage.googleapis.com"
        ? Response.json({ candidates: [{ content: { role: "model", parts: [{ text: "Hola, te cuento." }] }, finishReason: "STOP" }], usageMetadata: {} })
        : Response.json({}),
  });
}

const correrTurno = (dueno: Rubro, pagina: string | null) => llamar(turnoPOST, { ruta: "/api/agent/process", pagina, cuerpo: { conversation_id: uid("ab", dueno) } });

for (const [dueno, otro] of [[MKT, JUR], [JUR, MKT]] as const) {
  test(`agent/process POST sobre un chat de ${dueno.perfil}: desde ${otro.perfil}, 403 y el bot no corre`, async (t) => {
    const c = await montarBot(t, dueno);
    const antes = c.foto();
    const r = await correrTurno(dueno, paginaDeChats(otro.perfil));
    assert.equal(r.status, 403, r.texto.slice(0, 200));
    nadaDelOtro(c, antes, r, [dueno.marca]);
  });

  for (const pagina of [paginaDeChats(dueno.perfil), null]) {
    test(`agent/process POST sobre un chat de ${dueno.perfil} desde ${pagina ?? "ninguna página"}: el bot corre`, async (t) => {
      const c = await montarBot(t, dueno);
      const r = await correrTurno(dueno, pagina);
      assert.equal(r.status, 200, r.texto.slice(0, 200));
      assert.ok(c.base.externos().some((p) => p.url.host === "generativelanguage.googleapis.com"), "consulta a la IA");
    });
  }
}
