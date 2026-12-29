/**
 * 26/12: el bot calla solo si TODO lo pendiente es de un contestador o repetido. Una baja o algo escrito por la
 * persona después del saludo repetido se atiende, y la baja se reconoce aunque venga con el saludo del negocio.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { motivoParaNoResponder, type MensajeHistorial } from "@/lib/agentes/automaticos";
import { cierreDeTanda } from "@/lib/hoy/descartes";

const AUTO = "Hola! Gracias por tu contacto. ¿Cómo podemos ayudarte? Dejanos tu mensaje y te respondemos a la brevedad";
const hora = (t: string) => `2026-12-24T${t}Z`;
const entra = (body: string, t: string, message_type = "text"): MensajeHistorial => ({ direction: "entrante", sender_type: "prospecto", body, created_at: hora(t), message_type });
const sale = (t: string): MensajeHistorial => ({ direction: "saliente", sender_type: "agente_ia", body: "Dale, quedo a disposición", created_at: hora(t) });
const YA_HABIA_SALUDADO = [entra(AUTO, "13:00:00"), sale("13:00:10"), entra(AUTO, "13:26:00")];
const motivo = (h: MensajeHistorial[]) => motivoParaNoResponder(h, new Date(hora("13:29:01")));

test("saludo repetido y después «No me escriban más»: no se calla y se reconoce la baja", () => {
  assert.equal(motivo([...YA_HABIA_SALUDADO, entra("No me escriban más", "13:29:00")]), null);
  assert.equal(cierreDeTanda([AUTO, "No me escriban más"])?.descarte.clave, "no_escribir");
  assert.equal(cierreDeTanda(["No me escriban más", AUTO])?.tipo, "baja");
});

test("saludo repetido y después la persona escribe de verdad: se le contesta", () => {
  assert.equal(motivo([...YA_HABIA_SALUDADO, entra("Perdón, recién lo veo. ¿Qué planes tienen?", "13:29:00")]), null);
});

test("sigue callado si todo lo pendiente es del contestador, con sticker o sin", () => {
  assert.equal(motivo(YA_HABIA_SALUDADO), "bucle_automatico");
  assert.equal(motivo([...YA_HABIA_SALUDADO, entra("[Sticker]", "13:26:01", "sticker")]), "bucle_automatico");
  assert.equal(motivo([...YA_HABIA_SALUDADO, entra("[Mensaje no compatible: interactive]", "13:26:01", "interactive")]), "bucle_automatico");
});

test("respuestas al instante: se corta, pero no a quien escribe minutos después ni a una baja", () => {
  const largo = (n: number) => `Esta es la respuesta instantánea número ${n} de un bot que no dice que lo es`;
  const rafaga = [sale("13:20:00"), entra(largo(1), "13:20:03"), sale("13:20:05"), entra(largo(2), "13:20:08"), sale("13:20:10"), entra(largo(3), "13:20:13")];
  assert.equal(motivo(rafaga), "bucle_automatico");
  assert.equal(motivo([...rafaga, entra("Hola, soy una persona y quiero hablar con alguien", "13:28:00")]), null);
  assert.equal(motivo([sale("13:20:00"), entra(largo(1), "13:20:03"), sale("13:20:05"), entra(largo(2), "13:20:08"), sale("13:20:10"), entra(largo(3), "13:20:13"), sale("13:20:15"), entra("No me escriban más", "13:20:18")]), null);
});

test("las reglas de bajas no se aflojan: con otra cosa en el medio la sigue leyendo el bot", () => {
  assert.equal(cierreDeTanda(["Tuve un choque ayer y necesito ayuda", "no me escriban más"]), null);
  assert.equal(cierreDeTanda([AUTO, "Tuve un choque ayer y necesito ayuda", "no me escriban más"]), null);
  assert.equal(cierreDeTanda([AUTO]), null);
});

// Varias vueltas: el bot contesta cada vez que puede y el contestador reacciona a cada respuesta.
const T0 = Date.parse(hora("13:00:00"));
const SALUDO = "Somos Distribuidora de Prueba, mayoristas de limpieza. Mirá nuestras ofertas de la semana en el local";
type Reaccion = { seg: number; body: string };
function simular(contestador: (vuelta: number) => Reaccion[], minutos = 120) {
  const h: MensajeHistorial[] = [{ direction: "saliente", sender_type: "agente_ia", body: "Hola", created_at: new Date(T0).toISOString() }];
  const reaccionar = (desde: number, vuelta: number) => contestador(vuelta).map((r) => ({ at: desde + r.seg * 1000, body: r.body }));
  const cola = reaccionar(T0, 0);
  let respuestas = 0;
  while (cola.length && respuestas < 40) {
    cola.sort((a, b) => a.at - b.at);
    const m = cola.shift()!;
    if (m.at > T0 + minutos * 60_000) break;
    h.push({ direction: "entrante", sender_type: "prospecto", body: m.body, created_at: new Date(m.at).toISOString(), message_type: "text" });
    if (cola.length && cola[0].at - m.at < 5000) continue;
    const ahora = m.at + 4000;
    if (motivoParaNoResponder(h.slice(-30), new Date(ahora))) continue;
    respuestas++;
    h.push({ direction: "saliente", sender_type: "agente_ia", body: `Respuesta ${respuestas}`, created_at: new Date(ahora).toISOString() });
    cola.push(...reaccionar(ahora, respuestas));
  }
  return { respuestas, historial: h.slice(-30), fin: Date.parse(h[h.length - 1].created_at) };
}
const despues = (s: ReturnType<typeof simular>, min: number, body: string) =>
  motivoParaNoResponder([...s.historial, { direction: "entrante", body, created_at: new Date(s.fin + min * 60_000).toISOString(), message_type: "text" }], new Date(s.fin + min * 60_000 + 4000));

test("contestador con saludo repetido y un pie corto: se corta enseguida", () => {
  for (const seg of [3, 15]) {
    const s = simular(() => [{ seg, body: SALUDO }, { seg: seg + 1, body: "Escribí la palabra OFERTAS" }]);
    assert.equal(s.respuestas, 1, `a los ${seg} segundos`);
    assert.equal(despues(s, 3, "Perdón, recién lo veo. ¿Qué planes tienen?"), null, "la persona se sigue atendiendo");
    assert.equal(despues(s, 3, "No me escriban más"), null);
  }
});

test("contestador con pie que cambia cada vez: no contesta sin fin", () => {
  const s = simular((v) => [{ seg: 15, body: SALUDO }, { seg: 16, body: `Tu turno es el ${v + 1}` }]);
  assert.ok(s.respuestas <= 4, `contestó ${s.respuestas}`);
  assert.equal(despues(s, 20, "Hola, ahora sí soy yo. ¿Me pasás info?"), null, "pasado el rato se atiende");
});

test("contestador instantáneo con recordatorio a los 2 minutos: no reabre la charla una y otra vez", () => {
  const casos: Record<string, (v: number) => Reaccion[]> = {
    "todo igual": () => [{ seg: 3, body: SALUDO }, { seg: 120, body: "Seguís por ahí?" }],
    "saludo que cambia": (v) => [{ seg: 3, body: `${SALUDO} ${v}` }, { seg: 120, body: "Seguís por ahí?" }],
    "los dos cambian": (v) => [{ seg: 3, body: `${SALUDO} ${v}` }, { seg: 120, body: `Seguís por ahí? (${v})` }],
    "los dos cambian, cada 6 minutos": (v) => [{ seg: 3, body: `${SALUDO} ${v}` }, { seg: 360, body: `Seguís por ahí? (${v})` }],
  };
  for (const [nombre, guion] of Object.entries(casos)) {
    const s = simular(guion);
    assert.ok(s.respuestas <= 8, `${nombre}: contestó ${s.respuestas}`);
  }
});

test("tope duro de respuestas instantáneas: corta aunque llegue más tarde, salvo la baja", () => {
  const charla = Array.from({ length: 6 }, (_, n) => [sale(`13:20:${n}0`), entra(`Esta es la respuesta instantánea número ${n} de un bot que no dice que lo es`, `13:20:${n}3`)]).flat();
  assert.equal(motivo([...charla, entra("Seguís por ahí? Te espero", "13:28:00")]), "bucle_automatico");
  assert.equal(motivo([...charla, entra("No me escriban más", "13:28:00")]), null);
});
