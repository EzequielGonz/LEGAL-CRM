/**
 * 25/12 · El turno entero con los dos proveedores y la base simulados (plan página 26). Toda la red está reemplazada:
 * si algo saliera a otra dirección, la prueba falla. Datos inventados.
 */
import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { conversarConJarvis, type RespuestaJarvis } from "@/lib/asistente/motor";
import { abrirTurno, cerrarTurno, correrTurno, fallaDelTurno, relojDelTurno } from "@/lib/jarvis/turno-servidor";
import type { MotorClaude } from "@/lib/ia/motor";
import { RUBRO_IDS } from "@/lib/rubros";
import type { AlcanceJarvis } from "@/lib/jarvis/alcance";
import { porPartesClaude, porPartesGemini } from "./soporte/por-partes";

type Pedido = { url: URL; metodo: string; cuerpo: any };
const json = (v: unknown, status = 200, extra: Record<string, string> = {}) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json", ...extra } });
const gFn = (name: string, args: object) => json({ candidates: [{ content: { role: "model", parts: [{ functionCall: { name, args } }] } }], usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 50 } });
const gTexto = (text: string) => json({ candidates: [{ content: { role: "model", parts: [{ text }] } }], usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 50 } });
const gCaida = () => json({ error: { code: 503, message: "UNAVAILABLE", status: "UNAVAILABLE" } }, 503);
const cBase = { id: "m", type: "message", role: "assistant", model: "claude-haiku", usage: { input_tokens: 900, output_tokens: 40 } };
const cFn = (name: string, input: object) => json({ ...cBase, stop_reason: "tool_use", content: [{ type: "tool_use", id: "t1", name, input }] });
const cTexto = (text: string) => json({ ...cBase, stop_reason: "end_turn", content: [{ type: "text", text }] });

// Los clientes de los proveedores se quedan con el primer `fetch` que ven: uno fijo que deriva al de cada prueba.
let deLaPrueba: typeof fetch | null = null;
const fijo = ((a: RequestInfo | URL, b?: RequestInit) => {
  if (!deLaPrueba) throw new Error("pedido fuera de una prueba");
  return deLaPrueba(a, b);
}) as typeof fetch;

function red(t: TestContext, o: { gemini: (() => Response)[]; claude?: (() => Response)[]; sinMigracion?: boolean; insertar?: () => Response }) {
  const pedidos: Pedido[] = [];
  const antes = { fetch: globalThis.fetch, env: { ...process.env } };
  Object.assign(process.env, { NEXT_PUBLIC_SUPABASE_URL: "http://base.prueba", SUPABASE_SERVICE_ROLE_KEY: "x", GEMINI_API_KEY: "x", ANTHROPIC_API_KEY: "x" });
  t.mock.method(console, "error", () => {});
  t.mock.method(console, "warn", () => {});
  let ids = 0;
  globalThis.fetch = fijo;
  deLaPrueba = (async (entrada: RequestInfo | URL, init?: RequestInit) => {
    const pide = entrada instanceof Request ? entrada : null;
    const url = new URL(pide ? pide.url : String(entrada));
    const crudo = init?.body ?? (pide ? await pide.clone().text() : undefined);
    const p: Pedido = { url, metodo: init?.method ?? pide?.method ?? "GET", cuerpo: typeof crudo === "string" && crudo ? JSON.parse(crudo) : null };
    pedidos.push(p);
    if (url.hostname === "generativelanguage.googleapis.com") return porPartesGemini((o.gemini.shift() ?? gCaida)());
    if (url.hostname === "api.anthropic.com") {
      if (url.pathname.endsWith("/models")) return json({ data: [{ id: "claude-haiku-5-5", display_name: "Claude Haiku 5.5", type: "model" }], has_more: false });
      return porPartesClaude((o.claude?.shift() ?? (() => json({ type: "error", error: { type: "overloaded_error", message: "x" } }, 529)))());
    }
    assert.equal(url.hostname, "base.prueba", `salió a la red: ${url}`);
    const tabla = url.pathname.replace("/rest/v1/", "");
    const una = new Headers(init?.headers).get("accept")?.includes("vnd.pgrst.object");
    if (tabla.startsWith("rpc/ia_") || tabla === "jarvis_pedidos") {
      if (o.sinMigracion) return json({ code: tabla.startsWith("rpc") ? "PGRST202" : "PGRST205", message: "Could not find it in the schema cache" }, 404);
      return tabla.startsWith("rpc") ? json(true) : json(p.metodo === "GET" ? [] : null, p.metodo === "GET" ? 200 : 201);
    }
    if (tabla === "rpc/gasto_claude_resumen") return json(0);
    if (tabla === "bandeja_claude" && p.metodo === "POST") return o.insertar?.() ?? json(una ? { id: `pedido-${++ids}` } : [{ id: `pedido-${++ids}` }], 201);
    if (tabla === "asistente_acciones" && p.metodo === "POST") return json({ id: `prop-${++ids}`, tipo: p.cuerpo.tipo, titulo: p.cuerpo.titulo, resumen: p.cuerpo.resumen, estado: "propuesta" }, 201);
    return json([], 200, { "content-range": "*/0" });
  }) as typeof fetch;
  t.after(() => {
    globalThis.fetch = antes.fetch;
    deLaPrueba = null;
    process.env = antes.env;
  });
  const de = (host: string, camino = "") => pedidos.filter((p) => p.url.hostname === host && p.url.pathname.includes(camino));
  return {
    escribio: (tabla: string) => pedidos.filter((p) => p.url.pathname === `/rest/v1/${tabla}` && p.metodo !== "GET" && p.metodo !== "HEAD"),
    gemini: () => de("generativelanguage.googleapis.com"),
    claude: () => de("api.anthropic.com", "/messages"),
  };
}

const HAIKU: MotorClaude = { modelo: { id: "claude-haiku-5-5", nombre: "Haiku", imagenes: true, pdf: true, precio: { entradaMillon: 1, salidaMillon: 5 } } as MotorClaude["modelo"], esfuerzo: null };

async function pedirle(texto: string, o: { alcance?: AlcanceJarvis; charla?: { rol: "usuario" | "asistente"; texto: string }[]; claudePrimero?: boolean } = {}) {
  const alcance: AlcanceJarvis = o.alcance ?? { tipo: "perfil", perfil: "marketing" };
  const charla = [...(o.charla ?? []), { rol: "usuario" as const, texto }];
  const turno = await abrirTurno({ body: {}, alcance, charla });
  const { venceEn, restanteMs } = relojDelTurno(Date.now());
  try {
    const r = await correrTurno(turno, {
      inicial: { proveedor: o.claudePrimero ? "claude" : "gemini", claude: o.claudePrimero ? HAIKU : null, etiqueta: null, aviso: null, respaldo: false },
      descarteDeGemini: async () => null,
      restanteMs,
      responder: (m, retomar): Promise<RespuestaJarvis> => conversarConJarvis(alcance, charla, [], { pantalla: "hoy", ruta: "/hoy", claude: m.claude, etiquetaClaude: m.etiqueta, venceEn, retomar, permiso: turno.permiso }),
    });
    return { r, falla: null, cierre: await cerrarTurno(turno, { respondio: true, guardado: r.respuesta.guardado, intentos: r.intentos }) };
  } catch (e) {
    const falla = fallaDelTurno(e);
    return { r: null, falla, cierre: await cerrarTurno(turno, { respondio: false, guardado: falla.guardado, intentos: falla.intentos }) };
  }
}

const OTRAS_PALABRAS = { que_cambiar: "Que se vea por qué está frenada antes del botón", por_que: "Los números de las dos pantallas son distintos" };
const CAMBIO = { que_cambiar: "Mostrar el motivo antes de lanzar", por_que: "El número no coincide" };

test("Gemini guarda un pedido y se cae: Claude sigue desde ahí, sin duplicarlo ni perder la restricción", async (t) => {
  const n = red(t, { gemini: [() => gFn("pedir_cambio_de_codigo", CAMBIO), gCaida], claude: [() => cFn("pedir_cambio_de_codigo", OTRAS_PALABRAS), () => cTexto("Quedó el pedido esperando tu permiso.")] });
  const { r, cierre } = await pedirle("Arreglá la pantalla de campañas. No publicar.");
  assert.equal(r?.motor.proveedor, "claude");
  const cargados = n.escribio("bandeja_claude");
  assert.equal(cargados.length, 1, "un solo pedido en la Bandeja");
  assert.match(cargados[0].cuerpo.pedido, /«No publicar\.»/);
  // El que releva recibe el pedido entero, la restricción y lo ya hecho, como mensaje del dueño y no como instrucciones.
  const primero = n.claude()[0].cuerpo;
  const dicho = JSON.stringify(primero.messages);
  assert.match(dicho, /Arreglá la pantalla de campañas\. No publicar\./);
  assert.match(dicho, /ESTE PEDIDO YA EMPEZÓ/);
  assert.match(dicho, /pedido-1/, "se sigue por su identificador");
  assert.match(JSON.stringify(n.claude()[1].cuerpo.messages), /ya_estaba/);
  assert.doesNotMatch(JSON.stringify(primero.system), /No publicar\./);
  assert.equal(cierre.pedido.estado, "terminado");
  // Cada proveedor reservó antes y concilió después, una vez.
  assert.equal(n.escribio("rpc/ia_reservar_gasto").length, 2);
  assert.equal(n.escribio("rpc/ia_conciliar_gasto").length, 2);
  assert.ok(n.escribio("rpc/ia_conciliar_gasto")[0].cuerpo.p_real_usd > 0);
});

test("sin la migración 0721 el turno anda igual", async (t) => {
  const n = red(t, { gemini: [() => gTexto("Hoy hay tres captados.")], sinMigracion: true });
  const { r, cierre } = await pedirle("¿Cuántos captados hay hoy?");
  assert.equal(r?.respuesta.texto, "Hoy hay tres captados.");
  assert.equal(cierre.pedido.estado, "terminado");
  assert.equal(n.claude().length, 0);
});

test("respuesta vacía: la toma el otro; si tampoco, queda pendiente para seguir", async (t) => {
  red(t, { gemini: [() => gTexto("")], claude: [() => cTexto("Acá está.")] });
  assert.equal((await pedirle("¿Cómo viene el día?")).r?.respuesta.texto, "Acá está.");
});

test("los dos agotados: dos llamadas en total, nada guardado y el pedido queda pendiente", async (t) => {
  const n = red(t, { gemini: [gCaida] });
  const { falla, cierre } = await pedirle("¿Cómo viene el día?");
  assert.ok(falla);
  assert.equal(n.gemini().length, 1);
  assert.equal(n.claude().length, 1);
  assert.equal(cierre.pedido.estado, "pendiente");
});

test("no se sabe si guardó: no se repite, ni con el mismo ni con otro", async (t) => {
  const n = red(t, {
    gemini: [() => gFn("pedir_cambio_de_codigo", CAMBIO), () => gFn("pedir_cambio_de_codigo", CAMBIO), gCaida],
    claude: [() => cTexto("nunca")],
    insertar: () => {
      throw Object.assign(new TypeError("fetch failed"), { code: "ECONNRESET" });
    },
  });
  const { falla, cierre } = await pedirle("Arreglá la pantalla de campañas");
  assert.ok(falla);
  assert.equal(n.claude().length, 0);
  assert.equal(cierre.pedido.estado, "conciliar");
});

test("una pregunta no deja guardar nada aunque el modelo lo intente", async (t) => {
  const n = red(t, { gemini: [() => gFn("pedir_cambio_de_codigo", CAMBIO), () => gTexto("Te lo puedo preparar si querés.")] });
  const { r } = await pedirle("¿Por qué no coincide el número?");
  assert.equal(n.escribio("bandeja_claude").length, 0);
  assert.match(JSON.stringify(n.gemini()[1].cuerpo), /solo lectura/);
  assert.equal(r?.respuesta.guardado.pedidos, 0);
});

test("otro perfil desde «Este perfil»: rechazado, y nada queda escrito", async (t) => {
  const n = red(t, { gemini: [() => gFn("proponer_menu", { perfil: "juridico", restablecer: true }), () => gTexto("Eso es de otro perfil.")] });
  await pedirle("Volvé el menú al original");
  assert.equal(n.escribio("asistente_acciones").length, 0);
});

test("lo que se guarda va siempre al rubro de su perfil", async (t) => {
  const n = red(t, { gemini: [() => gFn("proponer_menu", { restablecer: true }), () => gTexto("Listo para confirmar.")] });
  const { r, cierre } = await pedirle("Volvé el menú al original");
  const [p] = n.escribio("asistente_acciones");
  assert.equal(p.cuerpo.rubro_id, RUBRO_IDS.marketing);
  assert.equal(r?.respuesta.propuestas.length, 1);
  assert.deepEqual(cierre.pedido.propuestas, r?.respuesta.propuestas.map((x) => x.id));
});

test("el segundo modelo no toma como propio un cambio de menú distinto del que ya estaba", async (t) => {
  const hoy = { cambios: [{ seccion: "Hoy", nombre: "Inicio" }] };
  const otro = { cambios: [{ seccion: "Redes", oculta: true }] };
  const n = red(t, { gemini: [() => gFn("proponer_menu", hoy), gCaida], claude: [() => cFn("proponer_menu", hoy), () => cFn("proponer_menu", otro), () => cTexto("Quedaron las dos.")] });
  const { r } = await pedirle("Cambiá el menú: Hoy pasa a Inicio y ocultá Redes");
  assert.equal(n.escribio("asistente_acciones").length, 2, "la repetida no se guarda y la distinta sí");
  assert.equal(r?.respuesta.propuestas.length, 2);
});

test("si el primero gasta casi todo el tiempo, el segundo recibe solo lo que queda (con los dos proveedores)", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_800_000_000_000 });
  const tarda = (ms: number, r: () => Response) => () => {
    t.mock.timers.tick(ms);
    return r();
  };
  const inicio = Date.now();
  const sobrecarga = () => json({ type: "error", error: { type: "overloaded_error", message: "overloaded" } }, 529);
  const n = red(t, { claude: [tarda(39_000, sobrecarga)], gemini: [tarda(9_000, () => gFn("proponer_menu", { restablecer: true })), () => gTexto("nunca llega")] });
  const { falla, cierre } = await pedirle("Volvé el menú al original", { claudePrimero: true });
  assert.ok(falla, "sin tiempo para otra vuelta: contesta por reglas");
  assert.equal(n.claude().length, 1);
  assert.equal(n.gemini().length, 1);
  assert.ok(Date.now() - inicio <= 50_000);
  assert.equal(cierre.pedido.propuestas.length, 1, "lo guardado no se pierde");
  assert.equal(n.escribio("rpc/ia_conciliar_gasto").length, 2, "las dos reservas se cierran");
});

test("con Claude: se concilia el costo real y el límite del turno corta entre vueltas", async (t) => {
  const n = red(t, { gemini: [], claude: [() => cFn("proponer_menu", { restablecer: true }), () => cTexto("Listo para confirmar.")] });
  await pedirle("Volvé el menú al original", { claudePrimero: true });
  const [c] = n.escribio("rpc/ia_conciliar_gasto");
  assert.ok(Math.abs(c.cuerpo.p_real_usd - 2 * (900 * 1 + 40 * 5) / 1e6) < 1e-9, String(c.cuerpo.p_real_usd));
});

test("con Claude: pasado el límite del turno no hay otra vuelta", async (t) => {
  const caro = () => json({ ...cBase, usage: { input_tokens: 2_000_000, output_tokens: 40 }, stop_reason: "tool_use", content: [{ type: "tool_use", id: "t1", name: "proponer_menu", input: { restablecer: true } }] });
  const n = red(t, { gemini: [() => gTexto("Quedó para confirmar.")], claude: [caro, () => cTexto("nunca")] });
  const { r } = await pedirle("Volvé el menú al original", { claudePrimero: true });
  assert.equal(n.claude().length, 1);
  assert.equal(r?.motor.proveedor, "gemini");
  assert.equal(n.escribio("asistente_acciones").length, 1);
});
