/** Etapa 4 · 4A: cada renglón de la tabla de Prioritarios (plano 04 · 3.1), sin base ni red. Datos inventados. */
import test from "node:test";
import assert from "node:assert/strict";
import { TEXTO_SIN_RESPUESTA } from "@/lib/agentes/automaticos";
import { calloAProposito, deudaEnTuChat, filasDeEsperan, filasPrioritarias, interesadoSinAtender, leerPrioritarios, motivoGrave, type DeudaTuya, type FuentesDePrioritarios, type MensajeDeChatTuyo, type OportunidadPrioritaria } from "@/lib/chats/prioritarios";
import type { PersonaQueEspera } from "@/lib/cifras/esperan";
import { olvidarCifras } from "@/lib/cifras/memoria";
import { SLUGS_PERFIL } from "@/lib/marca";
import { fetchFalso, type ReglaFetch } from "./soporte/base-falsa";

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
    { lista: [], turnos: new Map(), graves: new Map(), deudas: [], posibles: [], interesados: [], sinContestar: [], ultimos: new Map(), ...e, oportunidades: new Map((e.oportunidades ?? []).map((o) => [o.id, o])) },
    AHORA
  );
}
const motivos = (filas: ReturnType<typeof armar>) => filas.map((f) => [f.contactId, f.motivo]);

test("un captado que pidió la baja o no quiere la llamada lo dice, en vez de «volvió a escribir»", () => {
  const captado = (id: string, cambios: Partial<OportunidadPrioritaria>) => opp(id, { attention_reason: "mensaje_posterior_captado", ...cambios });
  const noQuiere = [{ at: hace(1), to_value: "avisos_frenados", reason: "Dijo que no quiere la llamada: se frenaron los avisos." }];
  const filas = armar({
    lista: ["a", "b", "c"].map((id, i) => espera(id, ["pidio_persona"], { desde: hace(9 - i) })),
    oportunidades: [captado("a", { contacts: { full_name: "A", qualification_data: null, bajas: [{ created_at: hace(1) }] } }), captado("b", { avisos: noQuiere }), opp("c", { attention_reason: "queja_cliente_captado", avisos: noQuiere })],
  });
  assert.deepEqual(motivos(filas), [["a", "Captado: pidió que no le escriban"], ["b", "Captado: no quiere la llamada"], ["c", "Queja de un cliente captado"]]);
});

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

/* ───────────── Lo último es tuyo, pero la persona se quedó sin respuesta ───────────── */

const mensaje = (horas: number, cambios: Partial<MensajeDeChatTuyo> = {}): MensajeDeChatTuyo => ({
  conversation_id: "v-a", direction: "saliente", sender_type: "admin", origin: "atencion_humana", delivery_status: "entregado", created_at: hace(horas), body: "mío", al_escribir: null, campana: null, ...cambios,
});
const suyo = (horas: number) => mensaje(horas, { direction: "entrante", sender_type: "prospecto", origin: null, delivery_status: null, body: "¿Cuánto tarda?" });
const documento = (horas: number, cambios: Partial<MensajeDeChatTuyo> = {}) => mensaje(horas, { al_escribir: "true", ...cambios });
const SALIO = { motivo: "Te escribió y salió el presupuesto: contestale vos", desde: hace(5), texto: "¿Cuánto tarda?" };

test("te escribió y salió el presupuesto: espera hasta que le contestás", () => {
  assert.deepEqual(deudaEnTuChat([suyo(5), documento(4)]), SALIO);
  assert.deepEqual(deudaEnTuChat([suyo(9), mensaje(8), suyo(5), documento(4), documento(3)]), SALIO, "los adjuntos llevan la marca y no son respuesta; lo que contestaste antes tampoco");
  assert.equal(deudaEnTuChat([suyo(5), documento(4), mensaje(3)]), null, "le contestaste");
  assert.equal(deudaEnTuChat([suyo(5), mensaje(4), documento(3)]), null, "le contestaste mientras salía");
  assert.equal(deudaEnTuChat([suyo(5), documento(4), mensaje(3, { sender_type: "agente_ia", origin: "respuesta_entrante" })]), null, "le contestó el asistente y después tomaste el chat");
  assert.deepEqual(deudaEnTuChat([suyo(5), documento(4), mensaje(3, { sender_type: "agente_ia", origin: "recordatorio_cita" })]), SALIO, "un recordatorio no contesta nada");
  assert.equal(deudaEnTuChat([suyo(5), documento(4), suyo(3)]), null, "volvió a escribir: ya la cuenta la lista única");
  assert.equal(deudaEnTuChat([suyo(5), mensaje(4)]), null, "lo mandaste con el botón: esa es tu respuesta");
});

test("tu mensaje no salió: espera hasta que sale otro o la persona vuelve a escribir", () => {
  const fallido = (horas: number, cambios: Partial<MensajeDeChatTuyo> = {}) => mensaje(horas, { delivery_status: "fallido", ...cambios });
  assert.deepEqual(deudaEnTuChat([suyo(5), fallido(4)]), { motivo: "Tu mensaje no salió", desde: hace(5), texto: "mío" });
  assert.deepEqual(deudaEnTuChat([fallido(4), fallido(3)]), { motivo: "Tu mensaje no salió", desde: hace(3), texto: "mío" }, "nunca te escribió: desde el fallido");
  assert.equal(deudaEnTuChat([suyo(5), fallido(4), mensaje(3)]), null, "salió otro");
  assert.equal(deudaEnTuChat([suyo(5), fallido(4), suyo(3)]), null, "te escribió después");
  assert.equal(deudaEnTuChat([suyo(5), documento(4, { delivery_status: "fallido" })])?.motivo, "Tu mensaje no salió", "el presupuesto que no llegó no figura como salido");
  assert.equal(deudaEnTuChat([suyo(5), documento(4), fallido(3)])?.motivo, "Tu mensaje no salió", "le contestaste y no llegó");
  assert.equal(deudaEnTuChat([fallido(4, { campana: "c1" })]), null, "envío de campaña");
  assert.equal(deudaEnTuChat([fallido(4, { sender_type: "agente_ia", origin: "inicio_campana" })]), null, "envío de campaña sin la campaña anotada");
});

test("las deudas van en el nivel 1 y no repiten a quien ya está en la lista única", () => {
  const deuda = (id: string, horas: number): DeudaTuya => ({ clave: `c:${id}`, contactId: id, conversationId: `v-${id}`, oportunidadId: `o-${id}`, nombre: `Persona ${id}`, desde: hace(horas), texto: null, motivo: "Tu mensaje no salió", chat: { area: "penal", contacts: null, conversations: vos } });
  const filas = armar({ lista: [espera("a", ["pidio_persona"]), espera("n", ["te_escribio"], { desde: hace(90) })], oportunidades: [opp("a"), opp("n")], deudas: [deuda("a", 3), deuda("b", 8)], posibles: [opp("b")] });
  assert.deepEqual(motivos(filas), [["b", "Tu mensaje no salió"], ["a", "Pide hablar con una persona"], ["n", "Nadie le contestó"]]);
  assert.deepEqual([filas[0].atiende, filas[0].penal, filas[0].conversationId], ["vos", true, "v-b"]);
});

test("solo Marketing busca presupuestos: los otros tres negocios no hacen esa lectura", async (t) => {
  const { pedidos } = fetchFalso(t, []);
  const lecturas: Record<string, number> = {};
  for (const perfil of SLUGS_PERFIL) {
    olvidarCifras();
    pedidos.length = 0;
    assert.deepEqual((await leerPrioritarios(perfil)).filas, []);
    const deMensajes = pedidos.filter((p) => p.tabla === "messages");
    assert.equal(deMensajes.filter((p) => p.url.searchParams.get("delivery_status") === "eq.fallido").length, 1, perfil);
    assert.equal(deMensajes.length, perfil === "marketing" ? 2 : 1, perfil);
    assert.equal(pedidos.some((p) => p.url.search.includes("presupuesto_al_escribir")), perfil === "marketing", perfil);
    assert.equal(pedidos.some((p) => p.tabla === "marketing_budgets"), perfil === "marketing", perfil);
    lecturas[perfil] = pedidos.length;
  }
  assert.deepEqual(lecturas, { juridico: lecturas.juridico, coberturas_medicas: lecturas.juridico, agencia_0km: lecturas.juridico, marketing: lecturas.juridico + 2 });
});

test("si no se puede leer alguna de las dos, o los mensajes de esos chats, Prioritarios da error", async (t) => {
  const lee = async (reglas: ReglaFetch[]) => {
    olvidarCifras();
    t.mock.restoreAll();
    fetchFalso(t, reglas);
    return leerPrioritarios("marketing");
  };
  const chat = { conversation_id: "v-a", conversations: { contact_id: "a", ai_enabled: false, area: "marketing", contacts: null } };
  const candidatos = (campo: string, valor: string): Pick<ReglaFetch, "tabla" | "cuando"> => ({ tabla: "messages", cuando: (p) => p.url.searchParams.get(campo) === valor });
  await assert.rejects(lee([{ ...candidatos("delivery_status", "eq.fallido"), falla: {} }]));
  await assert.rejects(lee([{ ...candidatos("metadata->>presupuesto_al_escribir", "eq.true"), falla: {} }]));
  await assert.rejects(lee([{ ...candidatos("delivery_status", "eq.fallido"), filas: [chat] }, { tabla: "messages", falla: {} }]));
  await assert.rejects(lee([{ ...candidatos("delivery_status", "eq.fallido"), filas: [chat] }, { tabla: "opportunities", cuando: (p) => p.url.searchParams.has("contact_id"), falla: {} }]));
});

test("lo grave gana a cualquier motivo, por la incidencia abierta o por lo que acaba de escribir", () => {
  assert.equal(motivoGrave([], "Hola", false), null);
  assert.equal(motivoGrave(["queja_cliente_captado", "crisis", "amenaza_legal"], null, false), "Persona en crisis (urgente)");
  assert.equal(motivoGrave([], "Los voy a denunciar", false), "Amenaza o denuncia", "la incidencia todavía no se anotó");
  assert.equal(motivoGrave([], "Los voy a denunciar", false, true), null, "en Jurídico suele ser contra el empleador");
  assert.equal(motivoGrave([], "Si me siguen escribiendo los voy a denunciar por acoso", false, true), "Amenaza o denuncia");
  assert.equal(motivoGrave([], "me quiero matar", false), "Persona en crisis (urgente)");

  const turnos = new Map([["v-n", [{ resultado: "sin_texto", error: null, created_at: hace(1) }]]]);
  const filas = armar({ lista: [espera("p", ["pidio_persona"]), espera("n", ["te_escribio"], { desde: hace(1.5) })], oportunidades: [opp("p"), opp("n")], turnos, graves: new Map([["p", ["crisis"]], ["n", ["amenaza_legal"]]]) });
  assert.deepEqual(motivos(filas), [["p", "Persona en crisis (urgente)"], ["n", "Amenaza o denuncia"]]);
});

test("con algo grave, la disculpa automática no contesta: tenés que contestar vos", () => {
  const disculpa = mensaje(3, { sender_type: "agente_ia", origin: "respuesta_entrante" });
  assert.equal(deudaEnTuChat([suyo(5), documento(4), disculpa]), null);
  assert.deepEqual(deudaEnTuChat([suyo(5), documento(4), disculpa], true), SALIO);
  assert.equal(deudaEnTuChat([suyo(5), documento(4), mensaje(3)], true), null, "le contestaste");
});

test("un presupuesto en duda es una fila de nivel 1; si ya está por otra cosa, queda su motivo y se suma la acción", () => {
  const accion = { texto: "Ver en Presupuestos", href: "/panel/marketing/presupuestos" };
  const duda = (id: string): DeudaTuya => ({ clave: `c:${id}`, contactId: id, conversationId: `v-${id}`, oportunidadId: `o-${id}`, nombre: `Persona ${id}`, desde: hace(1), texto: null, motivo: "No se sabe si le llegó el presupuesto", accion, chat: opp(id) });
  const filas = armar({ lista: [espera("a", ["pidio_persona"]), espera("n", ["te_escribio"], { desde: hace(9) })], oportunidades: [opp("a"), opp("n")], deudas: [duda("a"), duda("n"), duda("z")] });
  assert.deepEqual(filas.map((f) => [f.contactId, f.motivo, f.accion]), [
    ["a", "Pide hablar con una persona", accion],
    ["n", "No se sabe si le llegó el presupuesto", accion],
    ["z", "No se sabe si le llegó el presupuesto", accion],
  ]);
});
