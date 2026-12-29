/**
 * Contrato de la bandeja de cinco grupos (25/12, plano 04 · lote 4-0): orden, direcciones, panel, quién sigue y
 * negocio del chat. Los datos son inventados.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { ORDEN_GRUPOS } from "@/lib/chats/tipos";
import { armarDireccion, leerDireccion, leerPanel, sinPanel, traducirDireccionVieja, type DireccionChats } from "@/lib/chats/direccion";
import { AVISO_FUERA_DE_HORARIO, leerQuienSigue, puedeSeguirElAsistente, TEXTO_SIN_ASISTENTE, type SituacionDelChat } from "@/lib/chat/quien-sigue";
import { chatDelPerfil } from "@/lib/chat/chat-del-perfil";
import { hoursForDay, DEFAULT_CALENDAR } from "@/lib/contacto/reglas";
import { fetchFalso, type ReglaFetch } from "./soporte/base-falsa";

const BASE = "11111111-2222-4333-8444-555555555555";
const CHAT = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

const NADA: DireccionChats = {
  grupo: "auto", penal: false, q: null, pagina: 1, tramo: null, motivo: null, causa: null,
  base: null, respuesta: null, area: null, canal: null, atencion: null,
};
const dir = (d: Partial<DireccionChats>): DireccionChats => ({ ...NADA, ...d });
const leer = (consulta: string) => leerDireccion(new URLSearchParams(consulta));
/** Lee una dirección completa, como lo hace la pantalla a la que lleva. */
const leerHref = (href: string) => leerDireccion(new URL(href, "https://prueba.invalid").searchParams);

test("grupos: el orden del dueño, y nadie lo puede cambiar", () => {
  assert.deepEqual([...ORDEN_GRUPOS], ["captados", "prioritarios", "seguimiento", "todas", "incidencias"]);
  assert.throws(() => (ORDEN_GRUPOS as string[]).reverse(), TypeError);
  assert.throws(() => (ORDEN_GRUPOS as string[]).push("sin_responder"), TypeError);
});

test("direcciones: cada renglón de la tabla 3.2 que llega a Chats", () => {
  const tabla: [string, Partial<DireccionChats>][] = [
    ["", {}],
    ["grupo=captados", { grupo: "captados" }],
    ["grupo=prioritarios", { grupo: "prioritarios" }],
    ["grupo=seguimiento", { grupo: "seguimiento" }],
    ["grupo=todas", { grupo: "todas" }],
    ["grupo=incidencias", { grupo: "incidencias" }],
    ["atencion=esperan", { grupo: "todas", atencion: "esperan" }],
    ["atencion=piden_persona", { grupo: "prioritarios", motivo: "piden_persona" }],
    ["grupo=todas&atencion=piden_persona", { grupo: "prioritarios", motivo: "piden_persona" }],
    ["atencion=tomados", { grupo: "todas", atencion: "tomados" }],
    ["atencion=todas", { grupo: "todas" }],
    ["atencion=requiere_humano", { grupo: "todas", atencion: "requiere_humano" }],
    ["atencion=humano_en_curso", { grupo: "todas", atencion: "humano_en_curso" }],
    ["atencion=ia", { grupo: "todas", atencion: "ia" }],
    ["atencion=detenidos", { grupo: "todas", atencion: "detenidos" }],
    ["q=ana", { grupo: "todas", q: "ana" }],
    [`base=${BASE}`, { grupo: "todas", base: BASE }],
    ["respuesta=respondieron", { grupo: "todas", respuesta: "respondieron" }],
    ["respuesta=sin_respuesta", { grupo: "todas", respuesta: "sin_respuesta" }],
    ["area=civil", { grupo: "todas", area: "civil" }],
    ["area=agencia_0km", { grupo: "todas", area: "agencia_0km" }],
    ["area=coberturas_medicas", { grupo: "todas", area: "coberturas_medicas" }],
    ["area=marketing", { grupo: "todas", area: "marketing" }],
    ["area=penal", { grupo: "todas", penal: true }],
    ["atencion=piden_persona&q=ana&penal=1", { grupo: "prioritarios", motivo: "piden_persona", q: "ana", penal: true }],
    ["canal=whatsapp_wasender", { grupo: "todas", canal: "whatsapp_wasender" }],
    [`base=${BASE}&canal=instagram&q=ana&pagina=3`, { grupo: "todas", base: BASE, canal: "instagram", q: "ana", pagina: 3 }],
    ["grupo=incidencias&causa=131049", { grupo: "incidencias", causa: "131049" }],
    ["grupo=captados&tramo=por-derivar", { grupo: "captados", tramo: "por-derivar" }],
    ["grupo=captados&tramo=derivados", { grupo: "captados", tramo: "derivados" }],
  ];
  for (const [consulta, esperado] of tabla) assert.deepEqual(leer(consulta), dir(esperado), consulta || "(nada)");
});

test("direcciones: lo que no es del grupo, lo desconocido y lo repetido se ignora", () => {
  const tabla: [string, Partial<DireccionChats>][] = [
    ["grupo=captados&tramo=vencidos", { grupo: "captados" }],
    ["grupo=prioritarios&tramo=por-derivar", { grupo: "prioritarios" }],
    ["tramo=por-derivar", {}],
    ["grupo=captados&motivo=piden_persona&causa=131049", { grupo: "captados" }],
    ["grupo=captados&atencion=esperan&canal=instagram", { grupo: "captados" }],
    [`grupo=captados&base=${BASE}&respuesta=respondieron&area=civil`, { grupo: "captados" }],
    ["grupo=captados&atencion=piden_persona", { grupo: "captados" }],
    ["grupo=sin_responder", {}],
    ["grupo=toString", {}],
    ["grupo=basura&q=ana", { grupo: "todas", q: "ana" }],
    ["atencion=basura&canal=fax&respuesta=1&base=no-es-un-id&area=laboral", {}],
    ["grupo=&q=%20%20&atencion=", {}],
    ["grupo=captados&grupo=todas", { grupo: "captados" }],
    ["grupo=%20captados%20", { grupo: "captados" }],
    ["pagina=3", {}],
    ["penal=si", {}],
    ["penal=1", { penal: true }],
    ["grupo=seguimiento&area=penal", { grupo: "seguimiento", penal: true }],
    ["grupo=todas&penal=1&area=civil", { grupo: "todas", penal: true }],
    [`grupo=incidencias&causa=${"x".repeat(121)}`, { grupo: "incidencias" }],
  ];
  for (const [consulta, esperado] of tabla) assert.deepEqual(leer(consulta), dir(esperado), consulta);
  for (const pagina of ["0", "-2", "2.5", "1e3", "abc", "99999999999999999999"]) {
    assert.equal(leer(`grupo=todas&pagina=${pagina}`).pagina, 1, pagina);
  }
});

test("direcciones: también lee los parámetros de una página de Next", () => {
  assert.deepEqual(leerDireccion({ grupo: ["captados", "todas"], tramo: "derivados", pagina: undefined }), dir({ grupo: "captados", tramo: "derivados" }));
  assert.deepEqual(leerDireccion({ get: "x", q: [] }), NADA);
  assert.deepEqual(leerDireccion({}), NADA);
});

test("direcciones: leer lo que se arma devuelve lo mismo", () => {
  const comunes: Partial<DireccionChats>[] = [{}, { penal: true }, { q: "Ana & José #2 +54 100%", pagina: 7 }, { penal: true, q: "ñandú=?", pagina: 2 }];
  const porGrupo: Partial<DireccionChats>[] = [
    { grupo: "captados" }, { grupo: "captados", tramo: "por-derivar" }, { grupo: "captados", tramo: "derivados" },
    { grupo: "prioritarios" }, { grupo: "prioritarios", motivo: "piden_persona" },
    { grupo: "seguimiento" },
    { grupo: "incidencias" }, { grupo: "incidencias", causa: "Error 131049 · Meta (límite)" },
    { grupo: "todas" },
    ...(["esperan", "tomados", "requiere_humano", "humano_en_curso", "ia", "detenidos"] as const).map((atencion) => ({ grupo: "todas" as const, atencion })),
    ...(["whatsapp", "whatsapp_meta", "whatsapp_wasender", "instagram", "facebook", "landing"] as const).map((canal) => ({ grupo: "todas" as const, canal })),
    { grupo: "todas", base: BASE, respuesta: "sin_respuesta", atencion: "esperan", canal: "facebook" },
  ];
  const casos = [NADA, dir({ penal: true }), dir({ grupo: "todas", area: "civil", q: "ana" })];
  for (const g of porGrupo) for (const c of comunes) casos.push(dir({ ...g, ...c }));
  for (const x of casos) {
    assert.deepEqual(leerHref(armarDireccion(x, "/inbox")), x, JSON.stringify(x));
  }
});

test("direcciones: al cambiar de grupo se cae lo que no es del nuevo", () => {
  const actual = dir({ grupo: "captados", tramo: "por-derivar", q: "ana", penal: true, pagina: 4 });
  assert.equal(armarDireccion({ ...actual, grupo: "prioritarios", pagina: 1 }, "/inbox"), "/inbox?grupo=prioritarios&q=ana&penal=1");
  assert.equal(armarDireccion({ grupo: "captados", tramo: "por-derivar" }, "/panel/marketing/chats"), "/panel/marketing/chats?grupo=captados&tramo=por-derivar");
  assert.equal(armarDireccion({}, "/inbox"), "/inbox");
  assert.equal(armarDireccion({}), "");
  assert.equal(armarDireccion({ q: "ana", pagina: 3 }, "/inbox"), "/inbox", "sin grupo no hay búsqueda ni página");
});

test("direcciones viejas: llevan a la vista nueva del mismo negocio y conservan «volver»", () => {
  const activos: [string | undefined, Partial<DireccionChats>][] = [
    ["captados", { grupo: "captados" }],
    ["posibles", { grupo: "prioritarios" }],
    ["escribieron", { grupo: "prioritarios" }],
    ["piden", { grupo: "prioritarios" }],
    ["agendaron", { grupo: "seguimiento" }],
    ["hablando", { grupo: "todas" }],
    [undefined, {}],
    ["constructor", {}],
  ];
  for (const [grupo, esperado] of activos) {
    const href = traducirDireccionVieja("/conversaciones", { perfil: "marketing", grupo }, "marketing");
    assert.equal(href.split("?")[0], "/panel/marketing/chats");
    assert.deepEqual(leerHref(href), dir(esperado), String(grupo));
  }
  const responder = traducirDireccionVieja("/hoy/responder", { perfil: "juridico", volver: "/hoy?perfil=juridico" }, "juridico");
  assert.equal(responder, "/inbox?grupo=todas&atencion=esperan&volver=%2Fhoy%3Fperfil%3Djuridico");
  assert.deepEqual(leerHref(responder), dir({ grupo: "todas", atencion: "esperan" }));
  assert.equal(traducirDireccionVieja("/conversaciones", { volver: "//otro.invalid" }, "juridico"), "/inbox", "«volver» nunca saca del panel");
});

test("panel: se lee, y lo desconocido no abre nada", () => {
  const panel = (consulta: string) => leerPanel(new URLSearchParams(consulta));
  assert.equal(panel("panel=ficha"), "ficha");
  assert.equal(panel("grupo=captados&panel=derivar"), "derivar");
  assert.equal(panel("panel=cobrar"), null);
  assert.equal(panel("grupo=captados"), null);
  assert.equal(leerPanel({ panel: ["derivar", "ficha"] }), "derivar");
});

test("panel: se saca sin perder ni cambiar el resto", () => {
  const casos: [string, string][] = [
    ["/inbox/1?grupo=captados&tramo=por-derivar&panel=derivar&q=ana%20p&pagina=2#fin", "/inbox/1?grupo=captados&tramo=por-derivar&q=ana%20p&pagina=2#fin"],
    ["/ficha/1?panel=derivar", "/ficha/1"],
    ["/ficha/1?panel=derivar#datos", "/ficha/1#datos"],
    ["/inbox/1?panel=ficha&panel=derivar&grupo=todas", "/inbox/1?grupo=todas"],
    ["/inbox/1?q=panel&subpanel=1&volver=%2Fhoy%3Fpanel%3D1", "/inbox/1?q=panel&subpanel=1&volver=%2Fhoy%3Fpanel%3D1"],
    ["/inbox/1?p%61nel=ficha&q=1", "/inbox/1?q=1"],
    ["/inbox/1?panel", "/inbox/1"],
    ["/inbox", "/inbox"],
    ["/inbox#a?panel=ficha", "/inbox#a?panel=ficha"],
  ];
  for (const [antes, despues] of casos) assert.equal(sinPanel(antes), despues, antes);
});

const LIBRE: SituacionDelChat = {
  area: "civil", captado: false, etapaVenta: null, detenido: false, incidenciaAbierta: false,
  asistenteListo: true, respuestasEnPausa: false, lineaConAsistente: true, atiende24h: true,
};
const motivo = (s: Partial<SituacionDelChat>) => {
  const d = puedeSeguirElAsistente({ ...LIBRE, ...s });
  if (!d.puede) assert.equal(d.texto, TEXTO_SIN_ASISTENTE[d.motivo]);
  return d.puede ? null : d.motivo;
};

test("quién sigue: sin ningún freno se puede elegir el asistente", () => {
  assert.deepEqual(puedeSeguirElAsistente(LIBRE), { puede: true, aviso: null });
});

test("quién sigue: sin atención de 24 horas se puede igual, con el aviso del horario real", () => {
  assert.deepEqual(puedeSeguirElAsistente({ ...LIBRE, atiende24h: false }), { puede: true, aviso: AVISO_FUERA_DE_HORARIO });
  assert.equal(AVISO_FUERA_DE_HORARIO, "Fuera de horario el asistente no contesta: si escribe entre las 21 y las 8, un domingo o un día cerrado, te queda a vos");
  assert.equal(motivo({ atiende24h: false, respuestasEnPausa: true }), "respuestas_en_pausa", "el aviso no tapa un freno");
  // Lo que dice el aviso es lo que aplica la recepción: si cambia el horario, hay que revisar el texto.
  assert.deepEqual(hoursForDay("2026-12-26", 6, DEFAULT_CALENDAR), { start: 8, end: 21 }, "sábado");
  assert.equal(hoursForDay("2026-12-27", 0, DEFAULT_CALENDAR), null, "domingo");
  assert.equal(hoursForDay("2026-12-28", 1, { ...DEFAULT_CALENDAR, exceptions: [{ day: "2026-12-28", closed: true }] }), null, "día cerrado");
});

test("quién sigue: los cinco motivos, con su precedencia y su texto", () => {
  const frenos: [Partial<SituacionDelChat>, string, string][] = [
    [{ captado: true }, "captado", "Ya está captado: sus mensajes los atendés vos"],
    [{ detenido: true }, "lo_atiende_una_persona", "Este chat lo tiene que atender una persona"],
    [{ asistenteListo: false }, "asistente_apagado", "El asistente de este negocio está apagado"],
    [{ respuestasEnPausa: true }, "respuestas_en_pausa", "Las respuestas automáticas están en pausa"],
    [{ lineaConAsistente: false }, "linea_sin_asistente", "Por esta línea no contesta el asistente"],
  ];
  frenos.forEach(([freno, esperado, texto], i) => {
    assert.deepEqual(puedeSeguirElAsistente({ ...LIBRE, ...freno }), { puede: false, motivo: esperado, texto });
    // Con este y todos los que siguen a la vez, se dice este.
    assert.equal(motivo(Object.assign({}, ...frenos.slice(i).map(([f]) => f))), esperado);
  });
  assert.equal(motivo({ incidenciaAbierta: true }), "lo_atiende_una_persona");
});

test("quién sigue: en Marketing con presupuesto pedido o enviado la venta la sigue el asistente", () => {
  for (const etapaVenta of ["presupuesto_pedido", "presupuesto_enviado"]) {
    assert.equal(motivo({ area: "marketing", captado: true, etapaVenta }), null, etapaVenta);
    assert.equal(motivo({ area: "civil", captado: true, etapaVenta }), "captado", "la salvedad es solo de Marketing");
    assert.equal(motivo({ area: "marketing", captado: true, etapaVenta, detenido: true }), "lo_atiende_una_persona", "no salta los otros motivos");
  }
  for (const etapaVenta of ["cerrado", "propuesta", null]) assert.equal(motivo({ area: "marketing", captado: true, etapaVenta }), "captado", String(etapaVenta));
});

test("quién sigue: con un dato sin leer no se ofrece el asistente", () => {
  for (const dato of ["captado", "detenido", "incidenciaAbierta", "asistenteListo", "respuestasEnPausa", "lineaConAsistente", "atiende24h"] as const) {
    assert.equal(motivo({ [dato]: null }), "sin_comprobar", dato);
    assert.equal(motivo({ [dato]: undefined }), "sin_comprobar", `${dato} ausente`);
  }
  assert.equal(motivo({ captado: null, respuestasEnPausa: true }), "respuestas_en_pausa", "un motivo comprobado se dice igual");
  assert.equal(motivo({ detenido: null, incidenciaAbierta: true }), "lo_atiende_una_persona");
  assert.equal(motivo({ area: "marketing", captado: null, etapaVenta: "presupuesto_pedido" }), "sin_comprobar");
});

test("quién sigue: solo valen «persona» y «asistente»", () => {
  assert.equal(leerQuienSigue("persona"), "persona");
  assert.equal(leerQuienSigue("asistente"), "asistente");
  for (const v of ["ia", "Asistente", " persona", "", null, undefined, true, 1, ["asistente"], {}]) assert.equal(leerQuienSigue(v), null, JSON.stringify(v));
});

const conArea = (area: string | null): ReglaFetch => ({ tabla: "conversations", metodo: "GET", filas: [{ id: CHAT, contacts: area === null ? null : { area } }] });

test("chat del negocio: el propio pasa, y Civil y Penal son el mismo", async (t) => {
  for (const [area, perfil] of [["civil", "juridico"], ["penal", "juridico"], ["marketing", "marketing"], ["coberturas_medicas", "coberturas_medicas"], ["agencia_0km", "agencia_0km"]]) {
    await t.test(`${area} en ${perfil}`, async (t) => {
      const { pedidos } = fetchFalso(t, [conArea(area)]);
      assert.deepEqual(await chatDelPerfil(CHAT, perfil), { ok: true });
      assert.equal(pedidos.length, 1);
      assert.deepEqual(Object.fromEntries(pedidos[0].url.searchParams), { select: "id,contacts(area)", id: `eq.${CHAT}` });
    });
  }
});

// Con Jurídico también: es el negocio en el que cae por defecto un área desconocida en otras partes del panel.
test("chat del negocio: el de otro y el que no existe dan el mismo 404", async (t) => {
  const respuestas: unknown[] = [];
  for (const [perfil, ajena] of [["marketing", "civil"], ["juridico", "marketing"]]) {
    const casos: [string, ReglaFetch[]][] = [
      ["de otro negocio", [conArea(ajena)]],
      ["no existe", []],
      ["sin contacto", [conArea(null)]],
      ["área desconocida", [conArea("otra")]],
    ];
    for (const [nombre, reglas] of casos) {
      await t.test(`${nombre}, en ${perfil}`, async (t) => {
        fetchFalso(t, reglas);
        const r = await chatDelPerfil(CHAT, perfil);
        assert.equal(!r.ok && r.status, 404);
        respuestas.push(r);
      });
    }
  }
  assert.equal(respuestas.length, 8);
  for (const r of respuestas) assert.deepEqual(r, respuestas[0]);
});

test("chat del negocio: una lectura fallida es 500, nunca un sí", async (t) => {
  t.mock.method(console, "error", () => {});
  for (const perfil of ["juridico", "marketing"]) {
    await t.test(perfil, async (t) => {
      fetchFalso(t, [{ tabla: "conversations", falla: {} }]);
      const r = await chatDelPerfil(CHAT, perfil);
      assert.equal(!r.ok && r.status, 500);
    });
  }
});

test("chat del negocio: sin negocio sigue como hoy; uno inválido se rechaza sin ir a la base", async (t) => {
  const { pedidos } = fetchFalso(t);
  assert.deepEqual(await chatDelPerfil(CHAT, null), { ok: true });
  for (const [id, perfil] of [[CHAT, "otro"], [CHAT, ""], ["no-es-un-id", "juridico"]]) {
    const r = await chatDelPerfil(id, perfil);
    assert.equal(!r.ok && r.status, 400, `${id} ${perfil}`);
  }
  assert.equal(pedidos.length, 0);
});
