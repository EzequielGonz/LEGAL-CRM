/** Etapa 4 · 4A: quien dejó el formulario web y sigue por otro chat, sin base ni red. Datos inventados. */
import test from "node:test";
import assert from "node:assert/strict";
import { chatParaContestar, corregirConElOtroChat, loQuePaso, type ChatDelContacto, type FormularioConChat, type MensajeDelChat } from "@/lib/cifras/formulario-web";

const AHORA = new Date("2026-12-25T15:00:00Z");
const hace = (horas: number) => new Date(AHORA.getTime() - horas * 3600_000).toISOString();
const m = (horas: number, cambios: Partial<MensajeDelChat> = {}): MensajeDelChat => ({ conversation_id: "v", direction: "entrante", sender_type: "prospecto", origin: null, delivery_status: null, created_at: hace(horas), body: "Hola", campana: null, ...cambios });
const nuestro = (horas: number, cambios: Partial<MensajeDelChat> = {}) => m(horas, { direction: "saliente", sender_type: "admin", ...cambios });
const form = (cambios: Partial<FormularioConChat> = {}): FormularioConChat => ({
  oportunidadId: "o", contactId: "c", nombre: "Persona", captado: false, chat: { id: "wa", ai_enabled: false }, desde: hace(3), escribio: true, texto: "¿Me contestan?", contestado: false, contestoElEquipo: false, ...cambios,
});
const entrada = { contactId: "c", conversationId: "web", nombre: "Persona", desde: hace(5), texto: "«Consulta desde la web»", oportunidadId: "o" };
const corregir = (f: FormularioConChat, e: Partial<{ escribieron: (typeof entrada)[]; pidieron: (typeof entrada)[] }> = {}) => {
  const r = corregirConElOtroChat({ escribieron: [], pidieron: [], ...e }, [f], AHORA);
  const corto = (x: { conversationId: string | null; desde: string | null; texto?: string | null }[]) => x.map((y) => [y.conversationId, y.desde, y.texto]);
  return [corto(r.escribieron), corto(r.pidieron)];
};

test("el chat para contestar es el de mensajería con lo último, y solo si la oportunidad está en el del formulario", () => {
  const chat = (id: string, type: string, horas: number | null): ChatDelContacto => ({ id, ai_enabled: true, area: "civil", last_message_at: horas === null ? null : hace(horas), channels: { type } });
  const chats = [chat("web", "landing", 0), chat("wa", "whatsapp", 5), chat("ig", "instagram", 2), chat("fb", "facebook", null)];
  const de = (type: string, c = chats) => chatParaContestar({ conversations: { channels: { type } }, contacts: { chats: c } })?.id ?? null;
  assert.equal(de("landing"), "ig");
  assert.equal(de("whatsapp"), null);
  assert.equal(de("landing", [chats[0]]), null);
  assert.equal(chatParaContestar({ conversations: null, contacts: null }), null);
});

test("qué cuenta como respuesta en el otro chat", () => {
  const paso = (mensajes: MensajeDelChat[]) => {
    const r = loQuePaso(mensajes, hace(10));
    return [r.contestado, r.contestoElEquipo];
  };
  assert.deepEqual(paso([m(3), nuestro(2)]), [true, true]);
  assert.deepEqual(paso([m(3), nuestro(2, { sender_type: "agente_ia", origin: "respuesta_entrante" })]), [true, false]);
  assert.deepEqual(paso([m(3), nuestro(4)]), [false, false], "es de antes de su último mensaje");
  assert.deepEqual(paso([m(3), nuestro(2, { delivery_status: "fallido" })]), [false, false]);
  assert.deepEqual(paso([m(3), nuestro(2, { sender_type: "agente_ia", origin: "inicio_campana" })]), [false, false]);
  assert.deepEqual(paso([m(3), nuestro(2, { campana: "x" })]), [false, false]);
  assert.deepEqual(paso([nuestro(2)]), [true, true], "le contestaste lo de la web por WhatsApp");
  assert.equal(loQuePaso([m(3), m(4)], hace(10)).desde, hace(3));
  assert.deepEqual([loQuePaso([], hace(10)).desde, loQuePaso([], hace(10)).escribio], [hace(10), false]);
});

test("quien espera en el otro chat entra, y quien ya estaba se corrige o sale", () => {
  const fila = ["wa", hace(3), "«¿Me contestan?»"];
  assert.deepEqual(corregir(form()), [[fila], []], "no estaba: la consulta de la web es vieja");
  assert.deepEqual(corregir(form(), { escribieron: [entrada] }), [[fila], []], "una sola vez");
  assert.deepEqual(corregir(form({ contestado: true }), { escribieron: [entrada] }), [[], []]);
  assert.deepEqual(corregir(form({ escribio: false, texto: null, desde: hace(5) }), { escribieron: [entrada] }), [[["wa", hace(5), entrada.texto]], []], "sigue esperando por lo de la web");
  assert.deepEqual(corregir(form({ escribio: false, texto: null })), [[], []], "no escribió en el otro chat: no se inventa");
});

test("quien pidió una persona sale solo si le contestó el equipo", () => {
  assert.deepEqual(corregir(form({ contestado: true }), { pidieron: [entrada] }), [[], [["wa", hace(3), entrada.texto]]]);
  assert.deepEqual(corregir(form({ contestado: true, contestoElEquipo: true }), { pidieron: [entrada] }), [[], []]);
});

test("los mismos límites que «Te escribieron»: 7 días, minutos para el asistente y cierres claros", () => {
  assert.deepEqual(corregir(form({ desde: hace(7 * 24 + 1) })), [[], []]);
  const recien = form({ desde: hace(0.1), chat: { id: "wa", ai_enabled: true } });
  assert.deepEqual(corregir(recien), [[], []]);
  assert.equal(corregir({ ...recien, chat: { id: "wa", ai_enabled: false } })[0].length, 1);
  assert.deepEqual(corregir(form({ texto: "Ya lo resolví, gracias" })), [[], []]);
  assert.equal(corregir(form({ texto: "Ya lo resolví, gracias", captado: true }))[0].length, 1, "a un captado lo mirás vos");
});

test("sin formularios no se toca nada", () => {
  const e = { escribieron: [entrada], pidieron: [] };
  assert.equal(corregirConElOtroChat(e, [], AHORA), e);
});
