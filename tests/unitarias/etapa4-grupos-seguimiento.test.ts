/** 25/12 · Plano 04, lote 4A: el grupo Seguimiento. Datos inventados; nada sale a la red. */
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { leerSeguimiento, nombreDeFila, textoDeFila } from "@/lib/chats/seguimiento";
import { RUBRO_IDS } from "@/lib/rubros";
import { recordatoriosPendientesDelPerfil } from "@/lib/recordatorios/servidor";

// 21:30 del 24 en Argentina: en UTC ya es 25.
const AHORA = new Date("2026-12-25T00:30:00Z");
const VITA = RUBRO_IDS.juridico;
const en = (horas: number) => new Date(AHORA.getTime() + horas * 3_600_000).toISOString();

type Fila = Record<string, any>;

/** Una base de mentira que aplica los filtros del pedido, corta de a 1.000 como la API y falla en las tablas indicadas. */
function conBase(t: TestContext, tablas: Record<string, Fila[]>, caidas: string[] = []) {
  for (const [k, v] of Object.entries({ NEXT_PUBLIC_SUPABASE_URL: "https://base.invalid", SUPABASE_SERVICE_ROLE_KEY: "prueba" })) {
    const antes = process.env[k];
    t.after(() => { if (antes === undefined) delete process.env[k]; else process.env[k] = antes; });
    process.env[k] = v;
  }
  t.mock.method(console, "error", () => {});
  const dato = (f: Fila, ruta: string) => ruta.split(".").reduce<any>((o, k) => o?.[k], f);
  const cumple = (v: any, filtro: string): boolean => {
    if (filtro.startsWith("not.")) return !cumple(v, filtro.slice(4));
    const [, op, valor] = /^(\w+)\.([^]*)$/.exec(filtro)!;
    if (op === "eq") return String(v) === valor;
    if (op === "is") return valor === "null" && (v ?? null) === null;
    if (op === "gte") return Date.parse(v) >= Date.parse(valor);
    if (op === "in") return valor.slice(1, -1).split(",").map((x) => x.replace(/^"|"$/g, "")).includes(String(v));
    throw new Error(`filtro sin contemplar: ${filtro}`);
  };
  t.mock.method(globalThis, "fetch", async (entrada: RequestInfo | URL, init?: RequestInit) => {
    const u = new URL(entrada instanceof Request ? entrada.url : String(entrada));
    assert.equal(u.hostname, "base.invalid", "en la prueba nada sale a la red");
    const tabla = u.pathname.replace("/rest/v1/", "");
    if (caidas.includes(tabla)) return Response.json({ code: "57014", message: "canceling statement" }, { status: 400 });
    let filas = tablas[tabla] ?? [];
    for (const [clave, valor] of u.searchParams) {
      if (["select", "order", "limit", "offset"].includes(clave)) continue;
      // Recortan lo que viene adentro de la fila, no las filas.
      if (/^(contacts\.bajas|opportunities\.avisos)\./.test(clave)) continue;
      if (clave === "or") {
        const partes = valor.slice(1, -1).split(",").map((p) => /^(\w+)\.([^]*)$/.exec(p)!);
        filas = filas.filter((f) => partes.some(([, campo, filtro]) => cumple(dato(f, campo), filtro)));
      } else filas = filas.filter((f) => cumple(dato(f, clave), valor));
    }
    const total = filas.length;
    const desde = Number(u.searchParams.get("offset") ?? 0);
    const pagina = filas.slice(desde, desde + Math.min(1000, Number(u.searchParams.get("limit") ?? 1000)));
    const cabeceras = { "content-type": "application/json", "content-range": `${total ? `0-${total - 1}` : "*"}/${total}` };
    return new Response(init?.method === "HEAD" ? null : JSON.stringify(pagina), { status: 200, headers: cabeceras });
  });
}

const persona = { contacts: { full_name: "Ana Prueba", area: "civil" }, conversations: { ai_enabled: false } };
const recordatorio = (id: string, x: Fila = {}): Fila => ({ id, rubro_id: VITA, contact_id: `c-${id}`, conversation_id: `v-${id}`, texto: "Llamar", vence_at: en(1), estado: "pendiente", pospuesto_veces: 0, origen: "chat", ...persona, ...x });
const cita = (id: string, x: Fila = {}): Fila => {
  const inicio = x.starts_at ?? en(1);
  return { id, contact_id: `c-${id}`, conversation_id: `v-${id}`, opportunity_id: `o-${id}`, area: "civil", kind: "profesional", status: "pendiente", llamada_estado: null, consultation_type: "Consulta laboral", starts_at: inicio, ends_at: new Date(Date.parse(inicio) + 1_800_000).toISOString(), ...persona, ...x };
};
const tarea = (id: string, x: Fila = {}): Fila => ({ id, rubro_id: VITA, contact_id: `c-${id}`, conversation_id: `v-${id}`, opportunity_id: `o-${id}`, status: "conflicto", status_reason: "Cae fuera de la franja", scheduled_at: en(-5), updated_at: en(-2), created_at: en(-50), resolved_at: null, ...persona, ...x });
const claves = (l: { filas: { clave: string }[] }) => l.filas.map((f) => f.clave);

test("recordatorios: solo los pendientes de este negocio, con cualquier fecha", async (t) => {
  conBase(t, { recordatorios: [recordatorio("si"), recordatorio("lejos", { vence_at: en(24 * 90) }), recordatorio("hecho", { estado: "hecho" }), recordatorio("archivado", { estado: "archivado" }), recordatorio("ajeno", { rubro_id: RUBRO_IDS.marketing })] });
  const l = await leerSeguimiento("juridico", AHORA);
  assert.deepEqual(claves(l), ["recordatorio:si", "recordatorio:lejos"]);
  assert.deepEqual(l.sinLeer, []);
  const [f] = l.filas;
  assert.deepEqual([f.recordatorioId, f.responsable, f.atiende, f.detalle, f.vence, f.accion], ["si", "vos", "vos", "Llamar", en(1), null]);
});

test("citas: pendientes y confirmadas de las áreas del negocio, vencidas hasta 30 días", async (t) => {
  conBase(t, {
    appointments: [
      cita("vieja", { starts_at: en(-24 * 29) }),
      cita("muy-vieja", { starts_at: en(-24 * 31) }),
      cita("penal", { area: "penal", status: "confirmada" }),
      ...["cancelada", "realizada", "ausente"].map((status) => cita(status, { status })),
      cita("ajena", { area: "marketing", contacts: { full_name: "Otra", area: "marketing" } }),
    ],
  });
  const l = await leerSeguimiento("juridico", AHORA);
  assert.deepEqual(l.filas.map((f) => [f.clave, f.tramo, f.penal]), [["cita:vieja", "Vencidos", false], ["cita:penal", "Hoy", true]]);
  assert.deepEqual(claves(await leerSeguimiento("marketing", AHORA)), ["cita:ajena"]);
});

test("cada cita dice qué es y quién la atiende", async (t) => {
  conBase(t, {
    appointments: [
      cita("1", { kind: "llamada", llamada_estado: "a_confirmar" }),
      cita("2", { kind: "llamada", llamada_estado: "confirmado" }),
      cita("3", { kind: "llamada", status: "confirmada" }),
      cita("4", { kind: "ia" }),
      cita("5", { conversation_id: null, conversations: null }),
    ],
  });
  const { filas } = await leerSeguimiento("juridico", AHORA);
  assert.deepEqual(filas.map((f) => [f.motivo, f.responsable]), [["Llamada a confirmar", "profesional"], ["Llamada confirmada", "profesional"], ["Llamada confirmada", "profesional"], ["Cita", "asistente"], ["Cita", "profesional"]]);
  assert.equal(filas[0].accion?.texto, "Ver ficha");
  assert.match(filas[0].accion?.href ?? "", /^\/prospectos\/c-1\?volver=/);
  // Sin chat, la fila ya abre la ficha: no hay segunda acción repetida.
  assert.deepEqual([filas[4].conversationId, filas[4].accion, filas[4].atiende], [null, null, null]);
});

test("una llamada que la persona frenó no figura en pie: dice por qué y te toca a vos; las otras citas no cambian", async (t) => {
  const frenados = { opportunities: { avisos: [{ at: en(-1), to_value: "avisos_frenados", reason: "Dijo que no quiere la llamada: se frenaron los avisos. Confirmá si se cancela." }] } };
  const baja = { contacts: { ...persona.contacts, bajas: [{ created_at: en(-1) }] } };
  conBase(t, {
    appointments: [
      cita("1", { kind: "llamada", llamada_estado: "a_confirmar", ...frenados }),
      cita("2", { kind: "llamada", llamada_estado: "confirmado", ...baja }),
      cita("3", { ...frenados, ...baja }),
    ],
  });
  const { filas } = await leerSeguimiento("juridico", AHORA);
  assert.deepEqual(filas.map((f) => [f.motivo, f.responsable, f.alerta]), [["Llamada: dijo que no la quiere", "vos", true], ["Llamada: pidió que no le escriban", "vos", true], ["Cita", "profesional", false]]);
});

test("seguimiento automático: solo lo que pide decidir y sigue sin resolver", async (t) => {
  conBase(t, {
    followup_tasks: [
      ...["conflicto", "pendiente", "a_revisar", "fallida", "programada", "enviando", "enviada", "cancelada"].map((status) => tarea(status, { status })),
      tarea("resuelta", { resolved_at: en(-1) }),
      tarea("ajena", { rubro_id: RUBRO_IDS.marketing }),
    ],
  });
  const l = await leerSeguimiento("juridico", AHORA);
  assert.deepEqual(claves(l).sort(), ["seguimiento:a_revisar", "seguimiento:conflicto", "seguimiento:fallida", "seguimiento:pendiente"]);
  assert.equal(l.programadosDelAsistente, 2);
});

test("un conflicto dice «desde» y nunca un vencimiento", async (t) => {
  conBase(t, { followup_tasks: [tarea("con-hora"), tarea("sin-hora", { scheduled_at: null }), tarea("futura", { scheduled_at: en(9) })] });
  const { filas } = await leerSeguimiento("juridico", AHORA);
  assert.ok(filas.every((f) => f.tramo === "Para resolver" && f.vence === null));
  assert.deepEqual(Object.fromEntries(filas.map((f) => [f.clave.split(":")[1], f.desde])), { "con-hora": en(-5), "sin-hora": en(-2), futura: en(-2) });
  assert.match(filas[0].accion?.href ?? "", /^\/seguimiento\?volver=/);
});

test("el orden es Para resolver, Vencidos, Hoy y Próximos, con el día de Argentina", async (t) => {
  conBase(t, {
    followup_tasks: [tarea("t")],
    recordatorios: [recordatorio("manana", { vence_at: "2026-12-25T03:00:00Z" }), recordatorio("hoy", { vence_at: "2026-12-25T02:59:00Z" }), recordatorio("ayer", { vence_at: en(-24) }), recordatorio("recien", { vence_at: en(-0.1) })],
    appointments: [cita("en-curso", { starts_at: en(-0.25) }), cita("terminada", { starts_at: en(-48) })],
  });
  const { filas } = await leerSeguimiento("juridico", AHORA);
  assert.deepEqual(filas.map((f) => [f.tramo, f.clave]), [
    ["Para resolver", "seguimiento:t"],
    ["Vencidos", "cita:terminada"],
    ["Vencidos", "recordatorio:ayer"],
    ["Vencidos", "recordatorio:recien"],
    ["Hoy", "cita:en-curso"],
    ["Hoy", "recordatorio:hoy"],
    ["Próximos", "recordatorio:manana"],
  ]);
});

test("la misma persona con dos compromisos son dos filas, sin claves repetidas", async (t) => {
  conBase(t, { recordatorios: [recordatorio("1", { contact_id: "c" })], appointments: [cita("1", { contact_id: "c" })], followup_tasks: [tarea("1", { contact_id: "c" })] });
  const { filas } = await leerSeguimiento("juridico", AHORA);
  assert.equal(filas.length, 3);
  for (const f of filas) assert.ok((f.accion?.texto.length ?? 0) <= 14, `«${f.accion?.texto}» entra en una línea`);
  assert.equal(new Set(filas.map((f) => f.clave)).size, 3);
});

for (const [tabla, nombre] of [["recordatorios", "Recordatorios"], ["appointments", "Citas y llamadas"], ["followup_tasks", "Seguimientos para resolver"]]) {
  test(`si se cae ${tabla}, las otras se muestran y se nombra la que falta`, async (t) => {
    conBase(t, { recordatorios: [recordatorio("1")], appointments: [cita("1")], followup_tasks: [tarea("1")] }, [tabla]);
    const l = await leerSeguimiento("juridico", AHORA);
    assert.equal(l.filas.length, 2);
    assert.deepEqual(l.sinLeer, [nombre]);
    assert.equal(l.programadosDelAsistente, tabla === "followup_tasks" ? null : 0);
  });
}

test("más de 1.000 recordatorios se leen enteros; caídos son null y no una lista vacía", async (t) => {
  conBase(t, { recordatorios: Array.from({ length: 1005 }, (_, i) => recordatorio(String(i))) });
  assert.equal((await leerSeguimiento("juridico", AHORA)).filas.length, 1005);
  t.mock.restoreAll();
  conBase(t, {}, ["recordatorios"]);
  assert.equal(await recordatoriosPendientesDelPerfil(VITA), null);
});

test("un contacto de Civil marcado penal sale como penal en las tres fuentes, y la marca no viaja", async (t) => {
  const marcada = { contacts: { full_name: "Ana Prueba", area: "civil", qualification_data: { rama: "penal" } }, conversations: { ai_enabled: false, area: "civil" } };
  conBase(t, { recordatorios: [recordatorio("si", marcada), recordatorio("no")], appointments: [cita("si", marcada), cita("no")], followup_tasks: [tarea("si", marcada), tarea("no")] });
  const { filas } = await leerSeguimiento("juridico", AHORA);
  assert.deepEqual(filas.filter((f) => f.penal).map((f) => f.clave).sort(), ["cita:si", "recordatorio:si", "seguimiento:si"]);
  assert.equal(filas.length, 6);
  assert.doesNotMatch(JSON.stringify(filas), /qualification_data|rama/);
});

test("lo que apunta a un contacto de otro negocio no se muestra ni cuenta, y el aviso no lleva datos", async (t) => {
  const ajeno = { contacts: { full_name: "Nombre Ajeno", area: "marketing", qualification_data: null } };
  conBase(t, { recordatorios: [recordatorio("si"), recordatorio("no", ajeno)], appointments: [cita("si"), cita("no", ajeno)], followup_tasks: [tarea("si"), tarea("no", ajeno)] });
  const avisos = t.mock.method(console, "error", () => {});
  const l = await leerSeguimiento("juridico", AHORA);
  assert.deepEqual(claves(l).sort(), ["cita:si", "recordatorio:si", "seguimiento:si"]);
  assert.deepEqual(l.sinLeer, []);
  const texto = JSON.stringify(avisos.mock.calls.map((c) => c.arguments));
  assert.equal(avisos.mock.callCount(), 3);
  assert.doesNotMatch(texto, /Ajeno|c-no|Llamar/);
});

test("en la fila no van teléfonos ni textos largos", () => {
  assert.equal(nombreDeFila("+54 9 11 5555-0000"), "Sin nombre");
  assert.equal(nombreDeFila("  "), "Sin nombre");
  assert.equal(nombreDeFila("Ana Prueba"), "Ana Prueba");
  assert.doesNotMatch(textoDeFila("Llamarla al 11 5555-0000 el 12/12/2026") ?? "", /5555/);
  assert.match(textoDeFila("Llamarla al 11 5555-0000 el 12/12/2026") ?? "", /12\/12\/2026/);
  assert.ok((textoDeFila("palabra ".repeat(80)) ?? "").length <= 140);
});
