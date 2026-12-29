/**
 * Etapa 1B (25/12) · reglas del motor de campañas y seguimientos.
 * CAMP-11: «no se pudo leer» nunca cierra a nadie. CAMP-8: desenlaces separados sin cambiar el límite vigente.
 * CAMP-6: textos del conflicto. La reserva en la base se prueba en tests/integracion/campanas-reserva-telefono.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { decidirAntesDeEnviar, QUE_DETENCION, QUE_TOPE } from "@/lib/campanas/reglas-motor";
import { leerRespuestaReserva, PREFIJO_DIFERIDO, textoConflicto } from "@/lib/campanas/reserva-telefono";
import { leerDestinatario } from "@/lib/campanas/destinatarios";
import { automaticosSinRespuesta, frenaPorTope, frenaPorTopeVerificado, TEXTO_TOPE, TOPE_SIN_RESPUESTA } from "@/lib/contacto/tope";
import { FallaDeBase } from "@/lib/base/resultado";
import type { ContactBlock } from "@/lib/detention";
import { contarDesenlaces, desenlaceDeDestinatario, desenlaceDeMensaje, topePorDesenlace } from "@/lib/envios/desenlace";
import { leerSinVerificar, MAX_SIN_VERIFICAR, notaSinVerificar } from "@/lib/envios/sin-verificar";
import { esReintentoDeEnvio, MOTIVO_PAUSA_SIN_ENVIO } from "@/lib/seguimiento/segundo-intento";
import { frenoAntesDelSegundoIntento } from "@/lib/seguimiento/segundo-intento-motor";
import { clienteFalso, esConteo, falla } from "./soporte/base-falsa";

const bloqueo = (detentionId: string | null, label: string) => ({ detentionId, motive: null, minorReported: false, hardBlock: true, label }) as unknown as ContactBlock;
const BAJA = bloqueo("det-1", "Pidió no ser contactado");
const SIN_LEER = bloqueo(null, "No se pudo verificar");
const TEL = "5491100000000";

test("antes de enviar: cada motivo cierra solo si se comprobó", () => {
  assert.deepEqual(decidirAntesDeEnviar({ detencion: null, automaticos: 0, telefono: TEL }), { grupo: "puede_salir", telefono: TEL });
  const baja = decidirAntesDeEnviar({ detencion: BAJA, automaticos: null, telefono: TEL });
  assert.ok(baja.grupo === "detenido" && baja.estado === "opt_out" && baja.motivo === "Detenido: Pidió no ser contactado");
  assert.deepEqual(decidirAntesDeEnviar({ detencion: SIN_LEER, automaticos: 0, telefono: TEL }), { grupo: "sin_verificar", que: QUE_DETENCION });
  assert.deepEqual(decidirAntesDeEnviar({ detencion: null, automaticos: null, telefono: TEL }), { grupo: "sin_verificar", que: QUE_TOPE });
  const tope = decidirAntesDeEnviar({ detencion: null, automaticos: TOPE_SIN_RESPUESTA, telefono: TEL });
  assert.ok(tope.grupo === "tope" && tope.estado === "fallo" && tope.motivo === `Tope por persona: ${TEXTO_TOPE}`);
  assert.equal(decidirAntesDeEnviar({ detencion: null, automaticos: TOPE_SIN_RESPUESTA - 1, telefono: TEL }).grupo, "puede_salir");
  assert.equal(decidirAntesDeEnviar({ detencion: null, automaticos: 0, telefono: null }).grupo, "sin_telefono");
});

test("sin verificar: cuenta, conserva lo que decía la fila y se agota a la tercera", () => {
  let nota: string | null = "HTTP 500: algo anterior";
  const pasos = [];
  for (let i = 0; i < MAX_SIN_VERIFICAR; i++) {
    const n = notaSinVerificar(QUE_TOPE, nota);
    pasos.push([n.veces, n.agotado]);
    nota = n.texto;
  }
  assert.deepEqual(pasos, [[1, false], [2, false], [3, true]]);
  assert.deepEqual(leerSinVerificar(nota), { veces: 3, antes: "HTTP 500: algo anterior" });
  assert.equal(notaSinVerificar(QUE_TOPE, null).veces, 1);
  assert.deepEqual(leerSinVerificar(notaSinVerificar(QUE_TOPE, null).texto), { veces: 1, antes: null });
});

test("tope: una lectura fallida, o un conteo sin número, no es «tope» ni es cero", async () => {
  const con = (responde: any) =>
    clienteFalso([
      { tabla: "contacts", responde: { data: null } },
      { tabla: "conversations", responde: { data: [{ id: "conv-1" }] } },
      { tabla: "messages", cuando: esConteo, responde },
      { tabla: "messages", responde: { data: null } },
    ]);
  assert.equal(await automaticosSinRespuesta("c", con(falla())), null);
  assert.equal(await automaticosSinRespuesta("c", con({ data: null, count: null })), null);
  assert.equal(await frenaPorTope("c", con(falla())), true, "quien no cierra nada sigue frenando ante la duda");
  await assert.rejects(frenaPorTopeVerificado("c", con(falla())), (e) => e instanceof FallaDeBase);
  assert.equal(await frenaPorTopeVerificado("c", con({ data: null, count: TOPE_SIN_RESPUESTA })), true);
  assert.equal(await frenaPorTopeVerificado("c", con({ data: null, count: 1 })), false);
});

test("segundo intento: lo que no se pudo leer vuelve a la cola con límite y después queda a revisar", () => {
  const f = (d: Partial<Parameters<typeof frenoAntesDelSegundoIntento>[0]>) => frenoAntesDelSegundoIntento({ pausa: false, detencion: null, automaticos: 0, notaPrevia: null, ...d });
  assert.equal(f({}), null);
  assert.equal(f({ detencion: BAJA, pausa: true })?.status, "fallido");
  assert.deepEqual(f({ pausa: true, detencion: SIN_LEER }), { status: "pendiente", nota: MOTIVO_PAUSA_SIN_ENVIO, sinVerificar: false });
  assert.deepEqual([f({ automaticos: TOPE_SIN_RESPUESTA })?.status, f({ automaticos: TOPE_SIN_RESPUESTA })?.nota], ["fallido", TEXTO_TOPE]);
  for (const d of [{ detencion: SIN_LEER }, { automaticos: null }]) {
    const estados = [];
    let notaPrevia: string | null = null;
    for (let i = 0; i < 3; i++) {
      const r: NonNullable<ReturnType<typeof f>> = f({ ...d, notaPrevia })!;
      estados.push(r.status);
      notaPrevia = r.nota;
    }
    assert.deepEqual(estados, ["pendiente", "pendiente", "a_revisar"]);
  }
});

test("segundo intento: «sin verificar» no gasta el único reintento ni regala otro", () => {
  const con = (antes: string | null) => ({ status: "pendiente", error: notaSinVerificar(QUE_TOPE, antes).texto });
  assert.equal(esReintentoDeEnvio(con(null)), false, "nunca se llamó al proveedor");
  assert.equal(esReintentoDeEnvio(con(MOTIVO_PAUSA_SIN_ENVIO)), false);
  assert.equal(esReintentoDeEnvio(con("La línea no respondió.")), true, "ya había fallado un envío real");
  // Una pausa en el medio no borra la cuenta: ni el reintento gastado ni las veces sin verificar.
  const enPausa = (notaPrevia: string | null) => frenoAntesDelSegundoIntento({ pausa: true, detencion: null, automaticos: 0, notaPrevia })!;
  const fallo = "La línea no respondió. Se reintenta una sola vez.";
  assert.deepEqual(enPausa(fallo), { status: "pendiente", nota: fallo, sinVerificar: false });
  assert.equal(esReintentoDeEnvio({ status: "pendiente", error: enPausa(fallo).nota }), true);
  const dos = notaSinVerificar(QUE_TOPE, notaSinVerificar(QUE_TOPE, null).texto).texto;
  assert.equal(notaSinVerificar(QUE_TOPE, enPausa(dos).nota).agotado, true, "la tercera sigue siendo la tercera");
  assert.equal(esReintentoDeEnvio({ status: "pendiente", error: enPausa(null).nota }), false);
});

test("desenlaces: rechazo, entrega, pendiente, incierto y lo que frenó el panel, por separado", () => {
  const d = (status: string, x: object = {}) => desenlaceDeDestinatario({ status, ...x });
  const YA = "2026-12-25T12:00:00Z";
  assert.deepEqual(["entregado", "leido", "respondio"].map((s) => d(s)), Array(3).fill("entrega_confirmada"));
  assert.equal(d("respondio", { sent_at: YA, send_started_at: null }), "entrega_confirmada");
  assert.equal(d("respondio", { sent_at: null, send_started_at: null }), "no_enviado", "contestó el mensaje de otra campaña");
  assert.deepEqual(["pendiente", "enviando", "enviado"].map((s) => d(s)), Array(3).fill("pendiente"));
  assert.equal(d("fallo", { send_started_at: YA }), "rechazo_definitivo");
  assert.equal(d("fallo"), "no_enviado", "tope o dato faltante: no es un rechazo del proveedor");
  assert.equal(d("revisar", { send_started_at: YA, send_uncertain: true }), "incierto");
  assert.equal(d("fallo", { send_started_at: YA, send_uncertain: true }), "incierto", "descartarlo a mano no aclara si salió");
  assert.equal(d("revisar"), "no_enviado");
  assert.equal(d("opt_out"), "no_enviado");
  assert.equal(d("un_estado_nuevo"), "incierto");
  assert.deepEqual(["entregado", "leido", "fallido", "enviado", null].map(desenlaceDeMensaje), ["entrega_confirmada", "entrega_confirmada", "rechazo_definitivo", "pendiente", "incierto"]);
  assert.equal(contarDesenlaces(["incierto", "incierto", "pendiente"]).incierto, 2);
});

test("el límite vigente no cambia: los que no llegaron siguen contando para el tope", () => {
  const t = topePorDesenlace(Array(TOPE_SIN_RESPUESTA).fill("fallido"));
  assert.deepEqual([t.total, t.frena, t.porDesenlace.rechazo_definitivo], [TOPE_SIN_RESPUESTA, true, TOPE_SIN_RESPUESTA]);
  assert.equal(topePorDesenlace(["entregado", null]).frena, false);
});

test("teléfono ocupado: se lee, se explica y no nombra la campaña de otro perfil", () => {
  assert.equal(leerRespuestaReserva(null), null);
  assert.equal(leerRespuestaReserva({ resultado: "otra cosa" }), null);
  assert.deepEqual(leerRespuestaReserva({ resultado: "tope_linea" }), { resultado: "tope_linea" });
  const mismo = leerRespuestaReserva({ resultado: "conflicto", origen: "campana", misma_campana: false, campana: "Septiembre", incierto: false, espera_segundos: 90 });
  assert.ok(mismo?.resultado === "conflicto");
  assert.equal(mismo.esperaSegundos, 90);
  assert.match(textoConflicto(mismo), /la campaña «Septiembre»/);
  const ajeno = leerRespuestaReserva({ resultado: "conflicto", origen: "campana", campana: null, incierto: true });
  assert.ok(ajeno?.resultado === "conflicto");
  assert.match(textoConflicto(ajeno), /desde otra campaña y no se sabe si el mensaje salió/);
  assert.match(textoConflicto({ ...ajeno, origen: "seguimiento" }), /desde un seguimiento/);
  // Segundo intento y recontacto no tienen revisión: el motivo dice cómo se libera.
  for (const origen of ["segundo_intento", "recontacto"] as const) assert.match(textoConflicto({ ...ajeno, origen }), /en el chat de ese envío escribas vos o la persona\./);
  assert.equal(leerDestinatario({ status: "pendiente", error: textoConflicto(mismo) } as any).rotulo, "Diferido");
  assert.ok(textoConflicto(mismo).startsWith(PREFIJO_DIFERIDO));
});

test("segundo intento diferido por la reserva: no gasta el único reintento", () => {
  assert.equal(esReintentoDeEnvio({ status: "pendiente", error: `${PREFIJO_DIFERIDO}: este teléfono ya lo tomó un seguimiento.` }), false);
  assert.equal(esReintentoDeEnvio({ status: "pendiente", error: notaSinVerificar(QUE_TOPE, `${PREFIJO_DIFERIDO}: x`).texto }), false);
});
