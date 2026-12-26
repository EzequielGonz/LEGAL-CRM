/**
 * Etapa 4 (plano 04, lote 4B) · la lista de Chats en cinco grupos: qué se pide, qué respuesta vale, qué se sabe del
 * total y cómo se dibuja cada fila. Datos inventados.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import Module from "node:module";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathParamsContext, SearchParamsContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { leerDireccion, type DireccionChats } from "../../src/lib/chats/direccion";
import { ORDEN_GRUPOS, type FilaGrupo, type RespuestaGrupo } from "../../src/lib/chats/tipos";
import type { SlugPerfil } from "../../src/lib/marca";
import {
  cifrasDeGrupos, componer, ESPERA_TRAS_TOQUE_MS, estadoInicial, grupoAbierto, leerConteos, leerGrupo, leerTodas, pedidoDe, pideTotal, pieDe, puedeEscribirGrupo, reducir, siguienteDe,
  totalConocido, urlDeConteos, vistaDe, type DatosLista, type Estado,
} from "../../src/components/chats/estado";
import { enlaceAca, enlacesDeFila, filaDeChat, horaDeFila, origenDe, tiempoDeFila, type ChatDeInbox, type FilaLista } from "../../src/components/chats/filas";

(globalThis as { React?: unknown }).React = React;
(Module as unknown as { _extensions: Record<string, unknown> })._extensions[".css"] = () => {};
const { Fila } = require("../../src/components/chats/fila") as typeof import("../../src/components/chats/fila");
const { Grupos } = require("../../src/components/chats/grupos") as typeof import("../../src/components/chats/grupos");
const { AvisoSinChat, CabezaDeParte, ListaGrupo, PieDeLista, ProgramadosDelAsistente } = require("../../src/components/chats/lista-grupo") as typeof import("../../src/components/chats/lista-grupo");
const { FiltrosTodas } = require("../../src/components/chats/filtros-todas") as typeof import("../../src/components/chats/filtros-todas");
const { posicionGuardada, claveDePosicion } = require("../../src/components/chats/use-lugar") as typeof import("../../src/components/chats/use-lugar");
const { ConversationList } = require("../../src/components/inbox/conversation-list") as typeof import("../../src/components/inbox/conversation-list");

const PERFILES: SlugPerfil[] = ["juridico", "marketing", "coberturas_medicas", "agencia_0km"];
const AHORA = Date.parse("2026-12-25T15:00:00Z");
const hace = (min: number) => new Date(AHORA - min * 60_000).toISOString();
const DIA = 24 * 60;
const dir = (consulta: string): DireccionChats => leerDireccion(new URLSearchParams(consulta));

const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} } as never;
function pintar(e: React.ReactElement, consulta = "", params: Record<string, string> = {}): string {
  return renderToStaticMarkup(
    React.createElement(
      AppRouterContext.Provider,
      { value: router },
      React.createElement(SearchParamsContext.Provider, { value: new URLSearchParams(consulta) }, React.createElement(PathParamsContext.Provider, { value: params }, e))
    )
  );
}

const fila = (x: Partial<FilaGrupo> = {}): FilaGrupo => ({
  clave: "o:1", contactId: "c1", conversationId: "v1", oportunidadId: null, nombre: "Ana Inventada", detalle: "Hola", motivo: "Nadie le contestó", tramo: null,
  desde: hace(120), vence: null, responsable: null, atiende: "asistente", penal: false, cantidad: null, accion: null, recordatorioId: null, ...x,
});
const chat = (x: Partial<ChatDeInbox> = {}): ChatDeInbox => ({
  id: "v1", area: "civil", status: "nuevo", last_message_at: hace(120), ai_enabled: true, contact_name: "Ana Inventada", phone: null, channel_type: "whatsapp",
  last_message_preview: "Hola", last_from_contact: true, attention_state: null, attention_reason: null, detained: null, ...x,
});
const respuesta = (x: Partial<RespuestaGrupo> = {}): RespuestaGrupo => ({ perfil: "juridico", grupo: "captados", total: 1, pagina: 1, paginas: 1, filas: [fila()], sinLeer: [], ...x });
const datos = (x: Partial<DatosLista> = {}): DatosLista => ({ grupo: "captados", filas: [fila()], total: 1, pagina: 1, paginas: 1, haySiguiente: false, sinLeer: [], sinChat: 0, ...x });
const lista = (d: DatosLista | null, carga: Estado<DatosLista>["carga"] = "lista"): Estado<DatosLista> => ({ clave: "x", alias: null, numero: 1, carga, falla: carga === "error" ? "red" : null, pidiendo: false, datos: d });

/* ───────────── Falla 1: el total que no llega ───────────── */

test("total: si el conteo no llega, no se muestra el del filtro anterior y se puede avanzar con la página llena", () => {
  const base = pedidoDe("marketing", dir("grupo=todas"));
  const filtrado = pedidoDe("marketing", dir("grupo=todas&canal=instagram"));
  const de = totalConocido(312, base.filtros, null);
  assert.equal(de?.total, 312);
  const llena = { items: Array.from({ length: 40 }, (_, i) => chat({ id: `v${i}` })), pageSize: 40, total: null };

  const sin = totalConocido(null, filtrado.filtros, de);
  assert.equal(sin, null, "el total era de otros filtros");
  const d = leerTodas(filtrado, llena, sin)!;
  assert.equal(d.total, null);
  assert.equal(d.paginas, null);
  assert.equal(d.haySiguiente, true, "la página vino llena: puede haber más");
  const pie = pintar(React.createElement(PieDeLista, { datos: d, alPasar() {} }));
  assert.match(pie, /—/);
  assert.match(pie, /No se pudo contar/);
  assert.doesNotMatch(pie, /312|\b0 conversaciones/);
  assert.doesNotMatch(pie.match(/<button[^>]*aria-label="Página siguiente"[^>]*>/)![0], /disabled=/);

  const corta = leerTodas(filtrado, { ...llena, items: llena.items.slice(0, 12) }, null)!;
  assert.equal(corta.haySiguiente, false, "una página incompleta es la última");
});

test("total: con los mismos filtros se conserva y se vuelve a contar una vez por minuto; una página no cambia el total", () => {
  const p1 = pedidoDe("juridico", dir("grupo=todas&canal=whatsapp"));
  const p2 = pedidoDe("juridico", dir("grupo=todas&canal=whatsapp&pagina=2"));
  assert.equal(p1.filtros, p2.filtros);
  assert.notEqual(p1.url, p2.url);
  let t = totalConocido(90, p1.filtros, null);
  assert.equal(pideTotal(null, p1.filtros), true);
  for (let i = 0; i < 3; i++) {
    assert.equal(pideTotal(t, p1.filtros), false);
    t = totalConocido(null, p1.filtros, t);
  }
  assert.equal(pideTotal(t, p1.filtros), true);
  assert.equal(t?.total, 90);
  assert.equal(pideTotal(t, "otros"), true);
  const d = leerTodas(p2, { items: [chat()], pageSize: 40 }, t)!;
  assert.deepEqual([d.paginas, d.haySiguiente], [3, true]);
});

/* ───────────── Falla 2: la respuesta que llega tarde ───────────── */

test("respuesta tardía: la del filtro anterior no pisa la lista nueva", () => {
  let e = estadoInicial<DatosLista>("A");
  e = reducir(e, { tipo: "pedir", clave: "A", numero: 1 });
  e = reducir(e, { tipo: "pedir", clave: "B", numero: 2 });
  assert.equal(e.datos, null);
  const nueva = datos({ total: 7 });
  e = reducir(e, { tipo: "llego", clave: "B", numero: 2, datos: nueva });
  assert.equal(reducir(e, { tipo: "llego", clave: "A", numero: 1, datos: datos({ total: 99 }) }), e);
  assert.equal(reducir(e, { tipo: "fallo", clave: "A", numero: 1 }), e, "tampoco su error");
  assert.equal(e.datos, nueva);
});

test("respuesta tardía: en la misma lista, vale solo la del último pedido", () => {
  let e = reducir(estadoInicial<DatosLista>("A"), { tipo: "pedir", clave: "A", numero: 1 });
  e = reducir(e, { tipo: "pedir", clave: "A", numero: 2 });
  e = reducir(e, { tipo: "llego", clave: "A", numero: 1, datos: datos({ total: 1 }) });
  assert.equal(e.datos, null);
  e = reducir(e, { tipo: "llego", clave: "A", numero: 2, datos: datos({ total: 2 }) });
  assert.equal(e.datos?.total, 2);
});

test("al cambiar de filtro no se ven las filas del anterior, ni un instante", () => {
  const e: Estado<DatosLista> = { ...lista(datos()), clave: "A" };
  assert.equal(vistaDe(e, "A"), e);
  const otra = vistaDe(e, "B");
  assert.deepEqual([otra.carga, otra.datos], ["cargando", null]);
});

test("un pedido que falla conserva lo que ya se veía; al reintentar, el error sigue a la vista hasta que hay respuesta", () => {
  let e = reducir({ ...lista(datos()), clave: "A" }, { tipo: "pedir", clave: "A", numero: 2 });
  assert.equal(e.carga, "lista", "ponerse al día no tapa la lista");
  e = reducir(e, { tipo: "fallo", clave: "A", numero: 2 });
  assert.deepEqual([e.carga, e.falla, e.pidiendo, e.datos?.filas.length], ["error", "red", false, 1]);
  e = reducir(e, { tipo: "pedir", clave: "A", numero: 3 });
  assert.deepEqual([e.carga, e.pidiendo], ["error", true], "el botón que se tocó sigue ahí: no se pierde el foco ni se relee el aviso");
  assert.deepEqual([reducir(e, { tipo: "fallo", clave: "A", numero: 3, falla: "sesion" }).falla], ["sesion"]);
  const bien = reducir(e, { tipo: "llego", clave: "A", numero: 3, datos: datos() });
  assert.deepEqual([bien.carga, bien.falla, bien.pidiendo], ["lista", null, false]);
});

test("rubros separados: la respuesta de otro negocio o de otro grupo se descarta, también en las cifras", () => {
  const p = pedidoDe("juridico", dir("grupo=captados"));
  assert.ok(leerGrupo(p, respuesta()));
  assert.equal(leerGrupo(p, respuesta({ perfil: "marketing" })), null);
  assert.equal(leerGrupo(p, respuesta({ grupo: "prioritarios" })), null);
  assert.equal(leerGrupo(p, null), null);
  assert.equal(leerGrupo(p, { perfil: "juridico", grupo: "captados" }), null, "sin filas no es una lista vacía");
  const conteos = { captados: 1, prioritarios: 0, seguimiento: null, incidencias: 2 };
  assert.equal(leerConteos("juridico", { perfil: "marketing", conteos, proximos: [] }), null);
  assert.deepEqual(leerConteos("juridico", { perfil: "juridico", conteos, proximos: null })?.conteos, conteos);
});

/* ───────────── grupo=auto ───────────── */

test("sin grupo en la dirección: se pide «auto» y lo que llega ya sirve para la dirección final, sin parpadeo", () => {
  const auto = pedidoDe("juridico", dir(""));
  assert.equal(auto.url, "/api/chats/grupos?perfil=juridico&grupo=auto");
  const final = pedidoDe("juridico", dir("grupo=prioritarios")).url;
  let e = reducir(estadoInicial<DatosLista>(auto.url), { tipo: "pedir", clave: auto.url, numero: 1 });
  const d = leerGrupo(auto, respuesta({ grupo: "prioritarios" }))!;
  e = reducir(e, { tipo: "llego", clave: auto.url, numero: 1, datos: d, claveFinal: final });
  assert.equal(vistaDe(e, auto.url).datos, d);
  assert.equal(vistaDe(e, final).datos, d);
  assert.equal(grupoAbierto(dir(""), e), "prioritarios");
  assert.equal(grupoAbierto(dir(""), lista(null, "cargando")), null);
});

test("si «auto» falla se marca Prioritarios, con su error y «—»: nunca se salta callado a otro grupo", () => {
  const falla = lista(null, "error");
  assert.equal(grupoAbierto(dir(""), falla), "prioritarios");
  const conteos = { clave: "c", alias: null, numero: 1, carga: "lista" as const, falla: null, pidiendo: false, datos: leerConteos("juridico", { perfil: "juridico", conteos: { captados: 3, prioritarios: 4, seguimiento: 5, incidencias: 6 }, proximos: [] }) };
  assert.deepEqual(cifrasDeGrupos(conteos, falla, { ...dir(""), grupo: "prioritarios" }), { captados: 3, prioritarios: null, seguimiento: 5, incidencias: 6 });
});

/* ───────────── Qué se pide ───────────── */

test("pedidos: cada grupo a su ruta, con el negocio siempre puesto y Penal como lo espera cada una", () => {
  assert.equal(pedidoDe("juridico", dir("grupo=captados&tramo=por-derivar&penal=1")).url, "/api/chats/grupos?perfil=juridico&grupo=captados&tramo=por-derivar&penal=1");
  assert.equal(pedidoDe("juridico", dir("grupo=todas&penal=1")).url, "/api/inbox?perfil=juridico&area=penal");
  assert.equal(pedidoDe("marketing", dir("atencion=piden_persona")).url, "/api/chats/grupos?perfil=marketing&grupo=prioritarios&motivo=piden_persona");
  assert.equal(pedidoDe("marketing", dir("atencion=esperan")).url, "/api/chats/grupos?perfil=marketing&grupo=esperan", "sola, la lista única completa");
  assert.equal(pedidoDe("marketing", dir("grupo=todas&atencion=esperan&canal=instagram")).url, "/api/inbox?perfil=marketing&atencion=esperan&canal=instagram", "cruzada, la de siempre");
  assert.equal(pedidoDe("marketing", dir("grupo=incidencias&causa=131049&pagina=2")).url, "/api/chats/grupos?perfil=marketing&grupo=incidencias&causa=131049&pagina=2");
  assert.equal(urlDeConteos("juridico", true), "/api/chats/grupos?perfil=juridico&conteos=1&penal=1");
});

/* ───────────── Qué eligió ───────────── */

test("dos cambios seguidos se suman: el segundo parte de la última dirección pedida", () => {
  const seguir = (consulta: string, cambio: Parameters<typeof componer>[2]) => enlaceAca("juridico", componer(new URLSearchParams(consulta), "todas", cambio), undefined, null).split("?")[1];
  const penal = (d: DireccionChats) => ({ penal: !d.penal });
  const siguiente = (d: DireccionChats) => ({ pagina: d.pagina + 1 });
  assert.equal(seguir(seguir("grupo=todas", { atencion: "tomados" }), penal), "grupo=todas&atencion=tomados&penal=1");
  assert.equal(seguir(seguir("grupo=todas", { q: "ana" }), penal), "grupo=todas&q=ana&penal=1");
  assert.equal(seguir(seguir("grupo=todas", siguiente), siguiente), "grupo=todas&pagina=3");
  assert.equal(seguir(seguir("grupo=todas", penal), penal), "grupo=todas");
  assert.equal(seguir("grupo=todas&pagina=4", penal), "grupo=todas&penal=1", "un filtro nuevo empieza de la primera página");
  assert.equal(seguir("", { q: "ana" }), "grupo=todas&q=ana", "sin grupo en la dirección, el que se está viendo");
});

test("la elección automática nunca pisa un toque: se escribe solo si no tocó nada desde que se abrió", () => {
  const e = { abiertaMs: 1000, ahoraMs: 2000 };
  assert.equal(puedeEscribirGrupo({ ...e, toqueMs: null }), true);
  assert.equal(puedeEscribirGrupo({ ...e, toqueMs: 900 }), true, "el toque que abrió esta misma dirección");
  assert.equal(puedeEscribirGrupo({ ...e, toqueMs: 1500 }), false);
  assert.equal(puedeEscribirGrupo({ ...e, toqueMs: 1500, ahoraMs: 1500 + ESPERA_TRAS_TOQUE_MS }), true);
  const fuente = readFileSync("src/components/chats/use-grupo-elegido.ts", "utf8");
  assert.doesNotMatch(fuente, /router\./, "no navega: escribe la dirección");
});

test("el pie sigue mientras llega otra página de los mismos filtros, y solo de esos", () => {
  const p = (c: string) => pedidoDe("juridico", dir(c));
  const ultimo = { filtros: p("grupo=todas").filtros, datos: datos({ grupo: "todas", total: 100, paginas: 3, haySiguiente: true }) };
  assert.deepEqual([pieDe(null, ultimo, p("grupo=todas&pagina=2"))?.pagina, pieDe(null, ultimo, p("grupo=todas&pagina=2"))?.haySiguiente], [2, true]);
  assert.equal(pieDe(null, ultimo, p("grupo=todas&pagina=3"))?.haySiguiente, false);
  assert.equal(pieDe(null, ultimo, p("grupo=todas&canal=instagram")), null);
});

/* ───────────── De dónde vino ───────────── */

test("volver: se conserva al cambiar de grupo, filtrar, paginar, abrir un chat y volver a la lista", () => {
  const hoy = "/hoy?perfil=juridico";
  const v = (href: string) => new URL(href, "http://x").searchParams.get("volver");
  for (const d of ["grupo=captados", "grupo=todas&atencion=tomados", "grupo=todas&q=ana&pagina=2"]) assert.equal(v(enlaceAca("juridico", dir(d), undefined, hoy)), hoy, d);
  const { href } = enlacesDeFila(fila(), "juridico", dir("grupo=todas&pagina=2"), hoy);
  const lista = v(href!)!;
  assert.equal(lista, `/inbox?grupo=todas&pagina=2&volver=${encodeURIComponent(hoy)}`, "el chat vuelve a la lista…");
  assert.equal(v(lista), hoy, "…y la lista, a Hoy");
  assert.deepEqual(origenDe(lista, "juridico"), { origen: hoy, porLaLista: true });
  // Con ese chat abierto, cambiar de grupo al lado actualiza a qué lista vuelve.
  assert.equal(v(v(enlaceAca("juridico", dir("grupo=captados"), "v1", lista))!), hoy);
  assert.match(v(enlaceAca("juridico", dir("grupo=captados"), "v1", lista))!, /^\/inbox\?grupo=captados&/);
  // Un chat abierto directo desde Hoy vuelve a Hoy.
  assert.equal(v(enlaceAca("juridico", dir("grupo=captados"), "v1", hoy)), hoy);
  assert.equal(v(enlacesDeFila(fila({ conversationId: null }), "juridico", dir("grupo=captados"), hoy).href!), `/inbox?grupo=captados&volver=${encodeURIComponent(hoy)}`);
});

test("volver: la lista lo muestra solo si vino y es interno", () => {
  const con = (volver: string | null, params = {}) => pintar(React.createElement(ConversationList, { perfil: "marketing" }), new URLSearchParams({ grupo: "captados", ...(volver ? { volver } : {}) }).toString(), params);
  assert.match(con("/hoy"), /href="\/hoy"[^>]*aria-label="Volver al inicio"|aria-label="Volver al inicio"[^>]*href="\/hoy"/);
  for (const malo of [null, "https://otro.sitio", "//otro.sitio", "/\\otro", "/panel/marketing/chats?grupo=todas"]) assert.doesNotMatch(con(malo), /Volver/, String(malo));
  assert.doesNotMatch(con("/hoy", { id: "v1" }), /aria-label="Volver/, "ahí el «Volver» es del chat");
});

/* ───────────── Los grupos ───────────── */

test("los cinco grupos, en el orden del dueño y en los cuatro negocios; sin «Sin responder» y sin ceros mientras carga", () => {
  for (const perfil of PERFILES) {
    const html = pintar(React.createElement(ConversationList, { perfil }), "grupo=seguimiento");
    const nav = html.match(/<nav aria-label="Grupos de chats">.*?<\/nav>/)![0];
    const nombres = [...nav.matchAll(/<a[^>]*>([^<]+)</g)].map((m) => m[1]);
    assert.deepEqual(nombres, ["Captados", "Prioritarios", "Seguimiento", "Todas", "Incidencias"], perfil);
    assert.equal(ORDEN_GRUPOS.length, 5);
    const enlaces = [...nav.matchAll(/<a [^>]*>/g)].map((m) => m[0]);
    assert.ok(enlaces.every((a) => /min-h-11/.test(a)));
    assert.deepEqual(enlaces.map((a) => /aria-current="page"/.test(a)), [false, false, true, false, false]);
    const propia = perfil === "juridico" ? 'href="/inbox?grupo=' : `href="/panel/${perfil}/chats?grupo=`;
    assert.ok(enlaces.every((a) => a.includes(propia)), "cada enlace, a su negocio");
    assert.doesNotMatch(html, /sin responder/i);
    assert.doesNotMatch(nav, />0</);
    assert.equal(/>Penal</.test(html), perfil === "juridico");
  }
});

test("cifras: `null` es «—» y se anuncia; cero es cero; lo que no llegó no dice nada", () => {
  const html = pintar(React.createElement(Grupos, { abierto: "captados", cifras: { captados: null, prioritarios: 0, seguimiento: 1200 }, enlace: (g) => `/x?grupo=${g}`, alElegir() {} }));
  assert.equal(html.match(/no se pudo contar/g)?.length, 1);
  assert.match(html, /—/);
  assert.match(html, />0</);
  assert.match(html, />1\.200</);
});

test("la cifra del grupo abierto es el total de su lista; con un filtro o un tramo sigue siendo la del grupo", () => {
  const conteos = { clave: "c", alias: null, numero: 1, carga: "lista" as const, falla: null, pidiendo: false, datos: { perfil: "juridico" as const, conteos: { captados: 27, prioritarios: 4, seguimiento: 6, incidencias: 2 }, proximos: [] } };
  const l = lista(datos({ total: 26 }));
  assert.equal(cifrasDeGrupos(conteos, l, dir("grupo=captados")).captados, 26);
  assert.equal(cifrasDeGrupos(conteos, l, dir("grupo=captados&tramo=por-derivar")).captados, 27);
  assert.equal(cifrasDeGrupos(conteos, l, dir("grupo=captados&q=ana")).captados, 27);
  assert.equal(cifrasDeGrupos(conteos, lista(datos({ total: null })), dir("grupo=captados")).captados, null, "faltó una fuente");
  assert.equal(cifrasDeGrupos({ ...conteos, carga: "error" }, l, dir("grupo=todas")).prioritarios, null, "un conteo que falla no deja la cifra vieja");
});

test("«Siguiente»: el primer prioritario que no sea el chat abierto; sin nadie o sin poder leer, no va la marca", () => {
  const proximos = [{ clave: "c:1", href: "/inbox/v1" }, { clave: "c:2", href: "/ficha/c2?volver=%2Finbox" }];
  assert.equal(siguienteDe(proximos, undefined), "/inbox/v1");
  assert.equal(siguienteDe(proximos, "v1"), "/ficha/c2?volver=%2Finbox");
  assert.equal(siguienteDe([proximos[0]], "v1"), null);
  assert.equal(siguienteDe([], undefined), null);
  assert.equal(siguienteDe(null, undefined), null);
  assert.doesNotMatch(pintar(React.createElement(ConversationList, { perfil: "juridico" }), "grupo=captados"), /data-accion-pantalla/);
  const fuente = readFileSync("src/components/inbox/conversation-list.tsx", "utf8");
  assert.match(fuente, /data-accion-pantalla=\{siguiente \? "Siguiente" : undefined\}\s+data-accion-href=\{siguiente \?\? undefined\}/);
});

/* ───────────── Las filas ───────────── */

const pintarFila = (f: FilaLista, x: { perfil?: SlugPerfil; consulta?: string; grupo?: DatosLista["grupo"]; abierta?: boolean } = {}) =>
  pintar(React.createElement(Fila, { fila: f, grupo: x.grupo ?? "captados", perfil: x.perfil ?? "juridico", direccion: dir(x.consulta ?? "grupo=captados"), origen: null, ahoraMs: AHORA, abierta: x.abierta ?? false, alResolver() {} }));

test("un motivo que cambia lo que hay que hacer se destaca, y sin «Derivar» toda la fila abre el chat", () => {
  const html = pintarFila(fila({ motivo: "Pidió que no le escriban", alerta: true, accion: null }));
  assert.match(html, /var\(--e-aviso\)[^>]*>Pidió que no le escriban</);
  assert.equal(html.match(/<a\b/g)?.length, 1);
  assert.doesNotMatch(pintarFila(fila({ motivo: "Día a confirmar", alerta: false })), /var\(--e-aviso\)[^>]*>Día a confirmar</);
});

/** Ningún enlace ni botón adentro de otro. */
function sinAnidar(html: string) {
  let abiertos = 0;
  for (const m of html.matchAll(/<(\/?)(a|button)\b/g)) {
    abiertos += m[1] ? -1 : 1;
    assert.ok(abiertos <= 1, "un control adentro de otro");
  }
}

test("fila: con una acción es toda enlace; con dos, el enlace es el nombre y el botón va aparte", () => {
  const una = pintarFila(fila());
  sinAnidar(una);
  assert.equal(una.match(/<a /g)?.length, 1);
  assert.match(una, /<a [^>]*href="\/inbox\/v1\?grupo=captados"[^>]*><span/);

  const dos = pintarFila(fila({ accion: { texto: "Derivar", href: "/inbox/v1?panel=derivar" } }));
  sinAnidar(dos);
  assert.match(dos, /<a [^>]*after:inset-0[^>]*>Ana Inventada<\/a>/);
  assert.match(dos, /href="\/inbox\/v1\?grupo=captados&amp;panel=derivar"[^>]*>Derivar/);

  const recordatorio = pintarFila(fila({ recordatorioId: "r1", vence: hace(60), desde: null, tramo: "Vencidos", responsable: "vos" }), { grupo: "seguimiento" });
  sinAnidar(recordatorio);
  assert.match(recordatorio, /<button [^>]*>Hecho</, "«Hecho» es directo");
  assert.match(recordatorio, /<button [^>]*aria-expanded="false" aria-label="Posponer o archivar: Hola"/);
  for (const html of [dos, recordatorio]) for (const b of html.matchAll(/<(?:a|button) [^>]*class="([^"]*min-h-11[^"]*)"/g)) assert.match(b[1], /whitespace-nowrap/, "ningún botón de fila se parte");
  assert.match(recordatorio, /Te toca a vos/);
  sinAnidar(pintarFila(fila(), { abierta: true }));
});

test("fila: sin chat abre la ficha de su negocio y sabe volver; sin persona, la fila entera es la acción", () => {
  const d = dir("grupo=prioritarios&pagina=2");
  const volver = encodeURIComponent("/panel/marketing/chats?grupo=prioritarios&pagina=2");
  assert.equal(enlacesDeFila(fila({ conversationId: null }), "marketing", d).href, `/ficha/c1?volver=${volver}`);
  assert.ok(enlacesDeFila(fila({ conversationId: null }), "juridico", d).href?.startsWith("/prospectos/c1?volver="));
  const causa = fila({ conversationId: null, contactId: null, accion: { texto: "Ver los chats", href: "/panel/marketing/chats?grupo=incidencias&causa=131049" } });
  assert.deepEqual(enlacesDeFila(causa, "marketing", d), { href: "/panel/marketing/chats?grupo=incidencias&causa=131049", accion: null });
  assert.deepEqual(enlacesDeFila(fila({ conversationId: null, contactId: null }), "marketing", d), { href: null, accion: null });
});

test("fila: el chat conserva grupo, búsqueda, filtros y página, y no arrastra «panel» ni «volver»", () => {
  const d = dir("grupo=todas&q=ana&penal=1&canal=whatsapp&pagina=3&panel=derivar&volver=/hoy");
  const href = enlacesDeFila(fila(), "juridico", d).href!;
  assert.deepEqual(Object.fromEntries(new URL(href, "http://x").searchParams), { grupo: "todas", canal: "whatsapp", q: "ana", penal: "1", pagina: "3" });
});

test("la marca dice lo mismo que el filtro: hasta 7 días «Espera», después «Sin respuesta»", () => {
  const texto = (min: number, x: Partial<ChatDeInbox> = {}) => tiempoDeFila(filaDeChat(chat({ last_message_at: hace(min), ...x })), "todas", AHORA)?.texto ?? null;
  assert.equal(texto(2 * DIA), "Espera 2 días");
  assert.equal(texto(DIA), "Espera 1 día");
  assert.equal(texto(12 * DIA), "Sin respuesta hace 12 días");
  assert.equal(texto(0), "Recién escribió");
  assert.equal(texto(30, { last_from_contact: false }), null);
  assert.equal(texto(30, { detained: "detenido" }), null);
});

test("antigüedad: captados, prioritarios y vencidos, sin repetir la que ya dice el motivo", () => {
  assert.equal(tiempoDeFila(fila({ desde: hace(3 * DIA) }), "captados", AHORA)?.texto, "captado hace 3 días");
  assert.equal(tiempoDeFila(fila(), "prioritarios", AHORA)?.texto, "hace 2 h");
  assert.equal(tiempoDeFila(fila({ motivo: "Te contestó hace 12 días", desde: hace(12 * DIA) }), "prioritarios", AHORA), null);
  assert.deepEqual(tiempoDeFila(fila({ desde: null, vence: hace(2 * DIA), tramo: "Vencidos" }), "seguimiento", AHORA), { texto: "hace 2 días", tono: "error" });
  assert.equal(tiempoDeFila(fila({ desde: null, vence: hace(-60), tramo: "Hoy" }), "seguimiento", AHORA), null);
  assert.equal(horaDeFila(fila({ desde: hace(60) }), AHORA)?.corta, "11:00");
  assert.equal(horaDeFila(fila({ desde: hace(DIA) }), AHORA)?.corta, "ayer");
  assert.equal(horaDeFila(fila({ desde: null }), AHORA), null);
});

/* ───────────── La lista ───────────── */

const pintarLista = (vista: Estado<DatosLista>, consulta = "grupo=captados", haySeguimiento = false) =>
  pintar(
    React.createElement(ListaGrupo, {
      vista, haySeguimiento, idAbierto: undefined, perfil: "juridico", direccion: dir(consulta), origen: null, ahoraMs: AHORA, alResolver() {}, alReintentar() {},
      salidas: { seguimiento: "/inbox?grupo=seguimiento", todas: "/inbox?grupo=todas", sinFiltros: "/inbox?grupo=captados" },
    })
  );

test("tramos: un título por tramo; con `tramo=por-derivar`, solo esas filas, cuántas son y cómo ver el resto", () => {
  const filas = [fila({ clave: "1", tramo: "Por derivar" }), fila({ clave: "2", tramo: "Por derivar" }), fila({ clave: "3", tramo: "Derivados" })];
  const todas = pintarLista(lista(datos({ filas, total: 3 })));
  assert.deepEqual([...todas.matchAll(/<h3[^>]*>([^<]+)</g)].map((m) => m[1]), ["Por derivar", "Derivados"]);
  const parte = pintarLista(lista(datos({ filas: filas.slice(0, 2), total: 2 })), "grupo=captados&tramo=por-derivar");
  assert.equal(parte.match(/data-fila=/g)?.length, 2);
  assert.doesNotMatch(parte, /<h3|Derivados/);
  const cabeza = pintar(React.createElement(CabezaDeParte, { direccion: dir("grupo=captados&tramo=por-derivar"), total: 3, hrefTodos: "/inbox?grupo=captados" }));
  assert.match(cabeza, />3 por derivar</);
  assert.match(cabeza, /href="\/inbox\?grupo=captados"[^>]*>Ver todos</);
  assert.equal(pintar(React.createElement(CabezaDeParte, { direccion: dir("grupo=captados"), total: 3, hrefTodos: "/" })), "");
});

test("error: «Reintentar» con las filas que ya estaban; nunca «no hay nada»", () => {
  const sinDatos = pintarLista(lista(null, "error"));
  assert.match(sinDatos, /role="alert"[^>]*>No se pudo cargar la lista\. Revisá tu conexión[^<]*<\/p><button/);
  assert.doesNotMatch(sinDatos, /Todavía no hay|Cargando/);
  assert.match(pintarLista(lista(datos(), "error")), /Reintentar.*Ana Inventada/);
});

test("sesión vencida: lo dice y lleva al ingreso, sin echarle la culpa a la conexión", () => {
  const html = pintarLista({ ...lista(null, "error"), falla: "sesion" });
  assert.match(html, /Volvé a ingresar al panel.*href="\/login"[^>]*>\s*Ingresar/);
  assert.doesNotMatch(html, /conexión|Reintentar/);
});

test("reintentando: el botón es el mismo, sin `disabled`, y el aviso no cambia", () => {
  const html = pintarLista({ ...lista(null, "error"), pidiendo: true });
  assert.match(html, /<button type="button" aria-disabled="true"[^>]*>Reintentar</);
  assert.doesNotMatch(html, /<button[^>]* disabled/);
  assert.match(html, /No se pudo cargar la lista/);
});

test("fuente faltante: se nombra, el resto queda a la vista y vacía no dice que no hay nada", () => {
  const html = pintarLista(lista(datos({ grupo: "incidencias", total: null, sinLeer: ["Archivos sin guardar"] })), "grupo=incidencias");
  assert.match(html, /No se pudo leer: Archivos sin guardar\..*Ana Inventada/);
  const vacia = pintarLista(lista(datos({ grupo: "incidencias", filas: [], total: null, sinLeer: ["Reclamos"] })), "grupo=incidencias");
  assert.match(vacia, /Reintentar/);
  assert.doesNotMatch(vacia, /No hay nada para resolver/);
});

test("vacíos: cada grupo con su texto y su salida", () => {
  const vacio = (grupo: DatosLista["grupo"], consulta: string, hay = false) => pintarLista(lista(datos({ grupo, filas: [], total: 0 })), consulta, hay);
  assert.match(vacio("captados", "grupo=captados"), /Todavía no hay captados en este negocio\..*Cuando alguien acepte el contacto, aparece acá\./);
  assert.match(vacio("prioritarios", "grupo=prioritarios", true), /Nadie te necesita ahora\..*Ver Seguimiento/);
  assert.match(vacio("prioritarios", "grupo=prioritarios"), /Nadie te necesita ahora\..*Ver Todas/);
  assert.match(vacio("seguimiento", "grupo=seguimiento"), /No tenés nada anotado\..*Desde un chat podés anotar un recordatorio\./);
  assert.match(vacio("incidencias", "grupo=incidencias"), /No hay nada para resolver\./);
  assert.match(vacio("todas", "grupo=todas&canal=instagram"), /No hay chats con estos filtros.*Sacar filtros/);
  assert.match(vacio("captados", "grupo=captados&q=zz"), /Sacar filtros/, "una búsqueda sin resultados no es un grupo vacío");
});

test("Seguimiento: lo programado del asistente va aparte, sin sumar; cero no se muestra y sin leer se dice", () => {
  const pie = (cuantos: number | null | undefined) => pintar(React.createElement(ProgramadosDelAsistente, { cuantos, href: "/seguimiento" }));
  assert.match(pie(8), /El asistente tiene 8 programados\..*href="\/seguimiento"/);
  assert.match(pie(1), /1 programado\./);
  assert.match(pie(null), /no se pudo leer/);
  assert.equal(pie(0), "");
  assert.equal(pie(undefined), "");
  const d = leerGrupo(pedidoDe("juridico", dir("grupo=seguimiento")), respuesta({ grupo: "seguimiento", total: 1, programadosDelAsistente: 8 }))!;
  assert.deepEqual([d.total, d.programados], [1, 8]);
  assert.match(pintarLista(lista(d), "grupo=seguimiento"), /href="\/seguimiento\?volver=/);
});

test("Prioritarios: al pie, dónde quedaron los de hace más tiempo, sin sumarlos", () => {
  const html = pintarLista(lista(datos({ grupo: "prioritarios" })), "grupo=prioritarios");
  assert.match(html, /href="\/descartados\?perfil=juridico&amp;grupo=sin_respuesta&amp;volver=[^"]*"[^>]*>Quedaron sin respuesta</);
  assert.match(pintarLista(lista(datos({ grupo: "prioritarios", filas: [], total: 0 })), "grupo=prioritarios"), /Nadie te necesita ahora.*Quedaron sin respuesta/);
  assert.doesNotMatch(pintarLista(lista(datos())), /Quedaron sin respuesta/);
});

test("filtros de Todas: los de todos los días a la vista y la cuenta de los demás", () => {
  const html = pintar(React.createElement(FiltrosTodas, { perfil: "marketing", direccion: dir("grupo=todas&atencion=esperan&canal=instagram"), alCambiar() {} }));
  assert.match(html, /aria-pressed="true"[^>]*>Espera respuesta</);
  assert.match(html, /aria-pressed="false"[^>]*>Atendés vos</);
  assert.match(html, /aria-label="Más filtros \(1 puesto\)"/);
  assert.match(pintar(React.createElement(AvisoSinChat, { cuantos: 3, href: "/x" })), /3 personas esperan respuesta y no tienen chat\./);
});

test("posición: se guarda por negocio y grupo, y solo se repone en la misma lista", () => {
  assert.notEqual(claveDePosicion("juridico", "todas"), claveDePosicion("marketing", "todas"));
  assert.notEqual(claveDePosicion("juridico", "todas"), claveDePosicion("juridico", "captados"));
  const guardado = JSON.stringify({ lista: "?grupo=todas&pagina=2", y: 700 });
  assert.equal(posicionGuardada(guardado, "?grupo=todas&pagina=2"), 700);
  assert.equal(posicionGuardada(guardado, "?grupo=todas"), 0);
  assert.equal(posicionGuardada(null, "?grupo=todas"), 0);
  assert.equal(posicionGuardada("{", "?grupo=todas"), 0);
});

test("los cuatro negocios usan el mismo marco, que ocupa el alto que sobra y vuelve a montar la lista al cambiar", () => {
  for (const perfil of PERFILES) {
    const carpeta = perfil === "juridico" ? "src/app/(dashboard)/inbox" : `src/app/panel/${perfil}/chats`;
    assert.ok(existsSync(`${carpeta}/page.tsx`));
    assert.match(readFileSync(`${carpeta}/layout.tsx`, "utf8"), new RegExp(`<MarcoChats perfil="${perfil}">`));
  }
  const marco = readFileSync("src/components/chats/marco-chats.tsx", "utf8");
  assert.match(marco, /<ConversationList key=\{perfil\} perfil=\{perfil\} \/>/);
  assert.match(marco, /flex-1 lg:min-h-\[26rem\]/);
  assert.doesNotMatch(marco, /17rem/);
});
