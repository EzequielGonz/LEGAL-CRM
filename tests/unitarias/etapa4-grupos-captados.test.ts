/** Etapa 4 · 4A: el grupo Captados (plano 04 · 3.1), sin base ni red. Datos inventados. */
import test from "node:test";
import assert from "node:assert/strict";
import { filasDeCaptados, resumenDeCaptados, type CaptadoLeido } from "@/lib/chats/captados";
import { frenoDe } from "@/lib/chats/freno";

const AHORA = new Date("2026-12-25T15:00:00Z");
const haceHoras = (h: number) => new Date(AHORA.getTime() - h * 3600_000).toISOString();

function captado(id: string, cambios: Partial<CaptadoLeido> = {}): CaptadoLeido {
  return {
    id,
    contact_id: `c-${id}`,
    conversation_id: `v-${id}`,
    area: "civil",
    contacts: { full_name: `Persona ${id}`, qualification_data: null },
    conversations: { ai_enabled: true, area: "civil" },
    captured_at: haceHoras(1),
    capture_reason: "Aceptó la llamada",
    derivation_state: "no_derivado",
    post_derivation_state: null,
    capture_events: [],
    appointments: [],
    ...cambios,
  };
}
const ids = (filas: { oportunidadId: string | null }[]) => filas.map((f) => f.oportunidadId);

test("dos tramos, «Por derivar» primero; adentro, lo más nuevo arriba y sin fecha al final", () => {
  const filas = filasDeCaptados("juridico", [
    captado("sin-fecha", { captured_at: null }),
    captado("der-viejo", { derivation_state: "derivado", captured_at: haceHoras(90) }),
    captado("viejo", { captured_at: haceHoras(50) }),
    captado("der-nuevo", { derivation_state: "derivado", captured_at: haceHoras(2) }),
    captado("nuevo"),
  ]);
  assert.deepEqual(ids(filas), ["nuevo", "viejo", "sin-fecha", "der-nuevo", "der-viejo"]);
  assert.deepEqual(filas.map((f) => f.tramo), ["Por derivar", "Por derivar", "Por derivar", "Derivados", "Derivados"]);
});

test("«Derivar» abre el chat con el panel o la ficha si no hay chat; un derivado no la tiene", () => {
  const accion = (perfil: "juridico" | "marketing", c: CaptadoLeido) => {
    const a = filasDeCaptados(perfil, [c])[0].accion;
    if (!a) return null;
    const u = new URL(a.href, "http://x");
    return [a.texto, u.pathname, u.searchParams.get("panel"), u.searchParams.get("volver")];
  };
  assert.deepEqual(accion("juridico", captado("1")), ["Derivar", "/inbox/v-1", "derivar", "/inbox?grupo=captados"]);
  assert.deepEqual(accion("marketing", captado("1")), ["Derivar", "/panel/marketing/chats/v-1", "derivar", "/panel/marketing/chats?grupo=captados"]);
  assert.deepEqual(accion("juridico", captado("1", { conversation_id: null, conversations: null })), ["Derivar", "/ficha/c-1", "derivar", "/inbox?grupo=captados"]);
  assert.equal(accion("juridico", captado("1", { derivation_state: "derivado" })), null);
});

test("el motivo es el estado de la llamada; la prueba vigente es el detalle", () => {
  const fila = (c: Partial<CaptadoLeido>) => filasDeCaptados("juridico", [captado("1", c)])[0];
  const cita = { kind: "llamada", status: "pendiente", llamada_estado: null, starts_at: haceHoras(-5) };
  assert.equal(fila({}).motivo, "Sin llamada agendada");
  assert.equal(fila({ appointments: [cita] }).motivo, "Día a confirmar");
  assert.equal(fila({ appointments: [{ ...cita, kind: "cita" }] }).motivo, "Sin llamada agendada", "una cita común no es la llamada");
  assert.equal(fila({ derivation_state: "derivado" }).motivo, "Derivado");
  assert.equal(fila({ derivation_state: "derivado", post_derivation_state: "contactado_por_profesional" }).motivo, "Llamada hecha");
  const evento = { id: "e", basis: null, revoked_at: null, call_quote: "Llamame mañana", evidence: "Aceptó" };
  assert.equal(fila({ capture_events: [evento] }).detalle, "«Llamame mañana»");
  assert.equal(fila({ capture_events: [{ ...evento, revoked_at: haceHoras(1) }] }).detalle, "Aceptó la llamada", "un evento revocado no es la prueba");
});

test("penal por el área o por la marca del contacto; quién atiende sale del chat", () => {
  const [f] = filasDeCaptados("juridico", [captado("1", { conversations: { ai_enabled: false, area: "civil" }, contacts: { full_name: null, qualification_data: { rama: "penal" } } })]);
  assert.deepEqual([f.penal, f.atiende, f.nombre], [true, "vos", "Sin nombre"]);
  assert.equal(filasDeCaptados("juridico", [captado("1", { area: "penal" })])[0].penal, true);
  assert.deepEqual(filasDeCaptados("juridico", [captado("1", { conversation_id: null, conversations: null })]).map((x) => [x.penal, x.atiende]), [[false, null]]);
});

test("resumen: con 10 sin derivar y uno solo de ayer, hay 1 de más de 24 horas", () => {
  const nuevos = Array.from({ length: 8 }, (_, i) => captado(`n${i}`));
  const filas = filasDeCaptados("juridico", [...nuevos, captado("ayer", { captured_at: haceHoras(30) }), captado("sin-fecha", { captured_at: null }), captado("der", { derivation_state: "derivado", captured_at: haceHoras(200) })]);
  assert.deepEqual(resumenDeCaptados(filas, AHORA), { total: 11, sinDerivar: 10, sinDerivarMas24h: 1, sinDerivarDesde: haceHoras(30) });
  assert.deepEqual(resumenDeCaptados([], AHORA), { total: 0, sinDerivar: 0, sinDerivarMas24h: 0, sinDerivarDesde: null });
});

test("dos oportunidades captadas de la misma persona son una fila: la que falta derivar", () => {
  const filas = filasDeCaptados("juridico", [
    captado("derivada", { contact_id: "c", derivation_state: "derivado" }),
    captado("vieja", { contact_id: "c", captured_at: haceHoras(90) }),
    captado("otra-persona"),
  ]);
  assert.deepEqual(ids(filas), ["otra-persona", "vieja"]);
  assert.equal(resumenDeCaptados(filas, AHORA).total, 2);
});

test("quién frenó qué: manda lo último que pasó", () => {
  const aviso = (horas: number, to_value: string, reason: string | null = null) => ({ at: haceHoras(horas), to_value, reason });
  const NO_QUIERE = "Dijo que no quiere la llamada: se frenaron los avisos. Confirmá si se cancela.";
  const PIDIO = "Pidió que no le escriban más: quedó dado de baja y se frenaron los avisos de la llamada.";
  const SIN_REGISTRAR = "Pidió que no le escriban más. NO se pudo registrar la baja: hacelo a mano.";
  const freno = (avisos: ReturnType<typeof aviso>[], bajaHace?: number) => frenoDe({ avisos, contacts: { bajas: bajaHace === undefined ? [] : [{ created_at: haceHoras(bajaHace) }] } });
  const agendada = aviso(9, "llamada_agendada");
  assert.equal(freno([]), null);
  assert.equal(freno([agendada]), null);
  assert.equal(freno([aviso(5, "avisos_frenados", NO_QUIERE), agendada]), "llamada", "el orden en que vienen no importa");
  assert.equal(freno([agendada, aviso(5, "avisos_frenados", PIDIO)], 5), "baja");
  assert.equal(freno([agendada], 5), "baja", "la cargaste vos, sin que él lo escriba");
  assert.equal(freno([agendada, aviso(5, "avisos_frenados", PIDIO)]), null, "se levantó");
  assert.equal(freno([agendada, aviso(5, "avisos_frenados", SIN_REGISTRAR)]), "baja", "no quedó registrada, pero la pidió");
  assert.equal(freno([aviso(5, "avisos_frenados", PIDIO), aviso(3, "avisos_frenados", NO_QUIERE)]), "llamada", "lo dijo después de la baja que levantaste");
  for (const nueva of ["llamada_agendada", "jueves a la tarde", "cita del 28/12 15:00", "cita confirmada", "captado"]) {
    assert.equal(freno([aviso(5, "avisos_frenados", NO_QUIERE), aviso(2, nueva)]), null, nueva);
    assert.equal(freno([aviso(5, "avisos_frenados", PIDIO), aviso(2, nueva)], 5), null, nueva);
    assert.equal(freno([aviso(5, "avisos_frenados", PIDIO), aviso(2, nueva), aviso(1, "avisos_frenados", PIDIO)], 5), "baja", `${nueva}, y la vuelve a pedir`);
  }
  for (const cancelada of ["llamada_cancelada", "cita cancelada"]) assert.equal(freno([aviso(5, "avisos_frenados", PIDIO), aviso(2, cancelada)], 5), "baja", cancelada);
});

test("la baja y el «no quiero la llamada» se dicen en su tramo, sin tocar las cifras", () => {
  const baja = { contacts: { full_name: "Persona", qualification_data: null, bajas: [{ created_at: haceHoras(1) }] } };
  const noQuiere = { avisos: [{ at: haceHoras(1), to_value: "avisos_frenados", reason: "Dijo que no quiere la llamada" }] };
  const hecha = { appointments: [{ kind: "llamada", status: "realizada", starts_at: haceHoras(1) }] };
  const filas = filasDeCaptados("juridico", [
    captado("1", { captured_at: haceHoras(1) }),
    captado("2", { ...baja, captured_at: haceHoras(2) }),
    captado("3", { ...noQuiere, captured_at: haceHoras(3) }),
    captado("4", { ...baja, derivation_state: "derivado", captured_at: haceHoras(4) }),
    captado("5", { ...noQuiere, ...hecha, derivation_state: "derivado", captured_at: haceHoras(5) }),
    captado("6", { ...baja, ...hecha, derivation_state: "derivado", captured_at: haceHoras(6) }),
  ]);
  assert.deepEqual(filas.map((f) => [f.motivo, f.tramo, f.accion?.texto ?? null, f.alerta]), [
    ["Sin llamada agendada", "Por derivar", "Derivar", false],
    ["Pidió que no le escriban", "Por derivar", null, true],
    ["No quiere la llamada", "Por derivar", "Derivar", true],
    ["Pidió que no le escriban", "Derivados", null, true],
    ["Llamada hecha", "Derivados", null, false],
    ["Pidió que no le escriban", "Derivados", null, true],
  ]);
  assert.deepEqual([filas[1].conversationId, resumenDeCaptados(filas, AHORA).sinDerivar], ["v-2", 3]);
});
