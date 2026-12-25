/** Etapa 4 · 4A: cada renglón de la tabla de Prioritarios (plano 04 · 3.1), sin base ni red. Datos inventados. */
import test from "node:test";
import assert from "node:assert/strict";
import { TEXTO_SIN_RESPUESTA } from "@/lib/agentes/automaticos";
import { calloAProposito, filasDeEsperan, filasPrioritarias, interesadoSinAtender, type FuentesDePrioritarios, type OportunidadPrioritaria } from "@/lib/chats/prioritarios";
import type { PersonaQueEspera } from "@/lib/cifras/esperan";

const AHORA = new Date("2026-12-25T15:00:00Z");
const hace = (horas: number) => new Date(AHORA.getTime() - horas * 3600_000).toISOString();

const opp = (id: string, cambios: Partial<OportunidadPrioritaria> = {}): OportunidadPrioritaria => ({
  id: `o-${id}`,
  contact_id: id,
  conversation_id: `v-${id}`,
  area: "civil",
  contacts: { full_name: `Persona ${id}`, qualification_data: null },
  conversations: { ai_enabled: true, area: "civil" },
  attention_reason: null,
  last_inbound_at: hace(2),
  posible_captacion_reason: null,
  interest_reason: null,
  interest_state_reason: null,
  interest_at: null,
  ...cambios,
});
const espera = (id: string, motivos: PersonaQueEspera["motivos"], cambios: Partial<PersonaQueEspera> = {}): PersonaQueEspera => ({
  clave: `c:${id}`,
  contactId: id,
  conversationId: `v-${id}`,
  nombre: `Persona ${id}`,
  desde: hace(2),
  texto: null,
  oportunidadId: `o-${id}`,
  motivos,
  sinRespuesta: false,
  ...cambios,
});
const vos = { ai_enabled: false, area: "civil" };

function armar(e: Partial<Omit<FuentesDePrioritarios, "oportunidades">> & { oportunidades?: OportunidadPrioritaria[] }) {
  return filasPrioritarias(
    { lista: [], turnos: new Map(), posibles: [], interesados: [], sinContestar: [], ultimos: new Map(), ...e, oportunidades: new Map((e.oportunidades ?? []).map((o) => [o.id, o])) },
    AHORA
  );
}
const motivos = (filas: ReturnType<typeof armar>) => filas.map((f) => [f.contactId, f.motivo]);

test("nivel 1: captado que volvió a escribir, quien pidió una persona y el chat que atendés vos", () => {
  const filas = armar({
    lista: [espera("a", ["te_escribio", "pidio_persona"], { desde: hace(3) }), espera("b", ["pidio_persona"]), espera("c", ["te_escribio"], { desde: hace(1) })],
    oportunidades: [opp("a", { attention_reason: "mensaje_posterior_captado", conversations: vos }), opp("b", { attention_reason: "precio_fuera_alcance" }), opp("c", { conversations: vos })],
  });
  assert.deepEqual(motivos(filas), [
    ["a", "Captado: volvió a escribir"],
    ["b", "Consulta de precio que corresponde a una persona"],
    ["c", "Te contestó: lo atendés vos"],
  ]);
  assert.equal(motivos(armar({ lista: [espera("a", ["pidio_persona"])], oportunidades: [opp("a")] }))[0][1], "Pide hablar con una persona", "sin motivo guardado");
});

test("nivel 2: nadie le contestó; el silencio a propósito no entra", () => {
  const turno = (resultado: string, error: string | null = null) => [{ resultado, error, created_at: hace(1) }];
  const filas = armar({
    lista: ["sin-turno", "error", "silencio", "contestador"].map((id) => espera(id, ["te_escribio"])),
    oportunidades: ["sin-turno", "error", "silencio", "contestador"].map((id) => opp(id)),
    turnos: new Map([
      ["v-error", turno("error", "402")],
      ["v-silencio", turno("sin_texto")],
      ["v-contestador", turno("bloqueado", TEXTO_SIN_RESPUESTA.respuesta_automatica)],
    ]),
  });
  assert.deepEqual(motivos(filas), [["error", "Nadie le contestó"], ["sin-turno", "Nadie le contestó"]]);
});

test("calloAProposito: manda el último turno posterior al mensaje", () => {
  const t = (resultado: string, horas: number, error: string | null = null) => ({ resultado, error, created_at: hace(horas) });
  assert.equal(calloAProposito(hace(5), []), false);
  assert.equal(calloAProposito(hace(5), [t("sin_texto", 6)]), false, "es de antes del mensaje");
  assert.equal(calloAProposito(hace(5), [t("error", 1), t("sin_texto", 4)]), false, "después falló");
  assert.equal(calloAProposito(hace(5), [t("sin_texto", 1), t("error", 4)]), true);
  assert.equal(calloAProposito(hace(5), [t("bloqueado", 1, TEXTO_SIN_RESPUESTA.bucle_automatico)]), true);
  assert.equal(calloAProposito(hace(5), [t("bloqueado", 1, "otro bloqueo")]), false);
  assert.equal(calloAProposito(hace(5), [t("bloqueado", 1)]), false);
  assert.equal(calloAProposito(null, [t("sin_texto", 1)]), false, "sin fecha no se puede afirmar");
});

test("nivel 3: posible captación, interesados y los que contestaron hace más de 7 días", () => {
  const filas = armar({
    posibles: [opp("p", { posible_captacion_reason: "Dijo que lo llamen" })],
    interesados: [opp("i", { interest_state_reason: "pidio_presupuesto", interest_at: hace(5) }), opp("m", { interest_state_reason: "operador", interest_at: hace(4) })],
    sinContestar: [opp("v", { conversations: vos, last_inbound_at: hace(12 * 24 + 3) })],
    ultimos: new Map([["v-v", "Hola, ¿siguen ahí?"]]),
  });
  assert.deepEqual(motivos(filas), [
    ["v", "Te contestó hace 12 días"],
    ["i", "Interesado: pidió presupuesto"],
    ["m", "Interesado: lo marcaste vos"],
    ["p", "¿Quedó captado? Decidilo vos"],
  ]);
  assert.deepEqual([filas[0].detalle, filas[3].detalle], ["«Hola, ¿siguen ahí?»", "Dijo que lo llamen"]);
});

test("orden por nivel y, adentro, quien más esperó; nadie se repite y gana el menor nivel", () => {
  const filas = armar({
    lista: [espera("nivel2", ["te_escribio"], { desde: hace(150) }), espera("nuevo", ["pidio_persona"]), espera("viejo", ["pidio_persona"], { desde: hace(60) }), espera("sin-fecha", ["pidio_persona"], { desde: null })],
    oportunidades: ["nivel2", "nuevo", "viejo", "sin-fecha"].map((id) => opp(id)),
    posibles: [opp("nivel2"), opp("viejo")],
  });
  assert.deepEqual(motivos(filas), [
    ["viejo", "Pide hablar con una persona"],
    ["nuevo", "Pide hablar con una persona"],
    ["sin-fecha", "Pide hablar con una persona"],
    ["nivel2", "Nadie le contestó"],
  ]);
});

test("quien calló a propósito el asistente puede entrar igual por otro motivo", () => {
  const filas = armar({ lista: [espera("a", ["te_escribio"])], oportunidades: [opp("a")], turnos: new Map([["v-a", [{ resultado: "sin_texto", error: null, created_at: hace(1) }]]]), posibles: [opp("a")] });
  assert.deepEqual(motivos(filas), [["a", "¿Quedó captado? Decidilo vos"]]);
});

test("un interesado sale cuando el equipo le escribe después o la venta ya siguió", () => {
  const o = opp("i", { interest_at: hace(5) });
  const mensaje = (horas: number, delivery_status = "entregado", conversation_id = "v-i") => ({ conversation_id, created_at: hace(horas), delivery_status });
  assert.equal(interesadoSinAtender(o, [], null), true);
  assert.equal(interesadoSinAtender(o, [mensaje(4)], null), false);
  assert.equal(interesadoSinAtender(o, [mensaje(6)], null), true, "le escribió antes de que se interesara");
  assert.equal(interesadoSinAtender(o, [mensaje(4, "fallido")], null), true, "no llegó");
  assert.equal(interesadoSinAtender(o, [mensaje(4, "entregado", "v-otro")], null), true);
  for (const etapa of ["presupuesto_enviado", "cerrado", "no_interesado"]) assert.equal(interesadoSinAtender(o, [], etapa), false, etapa);
  assert.equal(interesadoSinAtender(o, [], "presupuesto_pedido"), true);
});

test("«esperan» es la lista única entera, por quien más esperó y con quienes no tienen chat", () => {
  const filas = filasDeEsperan([espera("a", ["te_escribio"]), espera("b", ["pidio_persona"], { desde: hace(9), conversationId: null })], new Map([["o-a", opp("a", { area: "penal" })]]));
  assert.deepEqual(filas.map((f) => [f.contactId, f.conversationId, f.motivo, f.penal, f.atiende]), [
    ["b", null, "Pidió hablar con una persona", false, null],
    ["a", "v-a", "Te escribió", true, "asistente"],
  ]);
});
