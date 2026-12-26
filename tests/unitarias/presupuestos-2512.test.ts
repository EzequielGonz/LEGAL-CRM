/**
 * Presupuestos de Marketing (25/12, tanda 4): a quién no se le manda, por qué línea sale, qué pasa si falla un adjunto y
 * qué se hace con lo que la persona suma después. Base y red simuladas; datos inventados.
 */
import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { avisoDeAdjuntos, presupuestoVigente, enviarPresupuestosProgramados, pedirPresupuesto, reprogramarPresupuesto, retenidoPorRechazo } from "@/lib/marketing/presupuestos";
import { sumarAlPedido } from "@/lib/marketing/pedido-ampliado";
import { cambioDespuesDeLaLimpieza } from "@/lib/limpieza/reglas";
import { parseWhatsAppMessage } from "@/lib/webhooks/whatsapp-parse";
import { contenidoDeMensaje } from "@/lib/wasender/eventos";
import { cifrar } from "@/lib/wasender/cifrado";
import { fetchFalso, type PedidoFalso, type ReglaFetch } from "./soporte/base-falsa";

const EN_HORARIO = new Date("2026-12-22T15:00:00Z"); // martes al mediodía
const haceDias = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
const LINEA_QR = "77777777-7777-4777-8777-777777777777";
const presupuesto = { id: "pres-1", contact_id: "contacto-1", conversation_id: "conv-1", estado: "listo", archivo_path: "pres-1/1.pdf", archivo_nombre: "presupuesto.pdf", monto: null, moneda: null, plazo_entrega: null, adjuntos: [], enviado_at: null, envio_reservado_at: null, envio_programado_at: haceDias(0.1), programado_procesado_at: null, programado_error: null, plantilla_pendiente: false };
const conversacion = { id: "conv-1", contact_id: "contacto-1", area: "marketing", line_id: null, contacts: { full_name: "Persona de prueba", phone: "5491155550100", qualification_data: {} }, profile_lines: { credential_key: "WHATSAPP_PRUEBA", active: true } };
const detencion = { detention_id: "det-1", motive: "enojo", minor_reported: false, hard_block: false };
const deQr = { proveedor: "wasender", wasender_line_id: LINEA_QR };

/** Un presupuesto listo con el último mensaje de la persona hace `dias`. */
function escenario(t: TestContext, o: { reglas?: ReglaFetch[]; dias: number; metadata?: unknown; adjuntos?: unknown[]; fallanFotos?: boolean }) {
  t.mock.method(console, "error", () => {});
  t.mock.method(console, "warn", () => {});
  const afuera: { via: "meta" | "qr"; cuerpo: any }[] = [];
  process.env.WASENDER_CLAVE_CIFRADO = "clave-de-cifrado-solo-de-prueba";
  const entrante = { direction: "entrante", created_at: haceDias(o.dias), metadata: o.metadata ?? null };
  const { pedidos } = fetchFalso(
    t,
    [
      ...(o.reglas ?? []),
      { tabla: "system_settings", filas: [{ value: { ai_replies_paused: false, outbound_automations_paused: false } }] },
      { tabla: "marketing_budgets", metodo: "GET", cuando: (p) => (p.url.searchParams.get("envio_reservado_at") ?? "").startsWith("lt."), filas: [] },
      { tabla: "marketing_budgets", metodo: "GET", filas: [{ ...presupuesto, adjuntos: o.adjuntos ?? [] }] },
      { tabla: "marketing_budgets", metodo: "PATCH", filas: [{ id: "pres-1" }] },
      { tabla: "conversations", metodo: "GET", filas: [conversacion] },
      { tabla: "messages", metodo: "GET", cuando: (p) => p.url.searchParams.get("direction") === "eq.entrante", filas: [entrante] },
      { tabla: "whatsapp_templates", metodo: "GET", filas: [{ name: "mkt_presupuesto_listo", language: "es_AR", status: "APPROVED" }] },
      { tabla: "wasender_lineas", metodo: "GET", cuando: (p) => p.url.searchParams.has("id"), filas: [{ id: LINEA_QR, nombre: "Línea de prueba", habilitada: true, estado: "connected", api_key_cifrada: cifrar("llave-de-prueba"), archivada_at: null }] },
    ],
    {
      entorno: { WHATSAPP_PRUEBA_PHONE_NUMBER_ID: "000000000000", WHATSAPP_PRUEBA_ACCESS_TOKEN: "valor-de-prueba", WASENDER_HABILITADO: "true", WASENDER_CLAVE_CIFRADO: "clave-de-cifrado-solo-de-prueba" },
      externo: (p: PedidoFalso) => {
        if (p.url.pathname.startsWith("/storage/v1/object/sign/")) return Response.json({ signedURL: `${p.url.pathname.replace("/storage/v1", "")}?token=prueba` });
        const cuerpo = p.cuerpo as any;
        const via = p.url.host === "graph.facebook.com" ? "meta" : "qr";
        afuera.push({ via, cuerpo });
        if (o.fallanFotos && cuerpo?.type === "image") return Response.json({ error: { message: "archivo rechazado", code: 131053 } }, { status: 400 });
        return via === "meta" ? Response.json({ messages: [{ id: "wamid.prueba" }] }) : Response.json({ success: true, data: { msgId: 123, status: "in_progress" } });
      },
    }
  );
  const cambios = () => pedidos.filter((p) => p.tabla === "marketing_budgets" && p.metodo === "PATCH").map((p) => p.cuerpo as Record<string, unknown>);
  const mensajes = () => pedidos.filter((p) => p.tabla === "messages" && p.metodo === "POST").map((p) => p.cuerpo as Record<string, any>);
  return { afuera, pedidos, cambios, mensajes };
}

test("programado, ventana cerrada y persona detenida: no sale ni la plantilla de aviso, y queda el motivo", async (t) => {
  const e = escenario(t, { dias: 3, reglas: [{ tabla: "rpc/contact_detention", filas: [detencion] }] });
  const r = await enviarPresupuestosProgramados(EN_HORARIO);
  assert.equal(e.afuera.length, 0);
  assert.equal(r.enviados, 0);
  assert.match(String(e.cambios().at(-1)?.programado_error), /Contacto detenido/);
});

test("«Enviar ahora» con un pedido de no contacto: tampoco sale la plantilla", async (t) => {
  const e = escenario(t, { dias: 3, reglas: [{ tabla: "rpc/contact_detention", filas: [{ ...detencion, motive: "no_contacto", hard_block: true }] }, { tabla: "contact_detentions", filas: [{ created_at: haceDias(1) }] }] });
  await assert.rejects(reprogramarPresupuesto("pres-1", "ahora"), /Solo se responde si la persona vuelve a escribir/);
  assert.equal(e.afuera.length, 0);
});

test("programado sin poder leer la detención: no sale y vuelve a su hora, sin quedar como falla", async (t) => {
  const e = escenario(t, { dias: 3, reglas: [{ tabla: "rpc/contact_detention", falla: {} }] });
  await enviarPresupuestosProgramados(EN_HORARIO);
  assert.equal(e.afuera.length, 0);
  const ultimo = e.cambios().at(-1)!;
  assert.equal(ultimo.programado_procesado_at, null);
  assert.ok(!e.cambios().some((c) => c.programado_error));
});

test("sin detención y con la ventana cerrada, la plantilla sale como siempre", async (t) => {
  const e = escenario(t, { dias: 3 });
  assert.equal((await enviarPresupuestosProgramados(EN_HORARIO)).enviados, 1);
  assert.deepEqual(e.afuera.map((a) => [a.via, a.cuerpo.type]), [["meta", "template"]]);
});

test("un chat por QR recibe el documento por esa línea, aunque hayan pasado más de 24 h", async (t) => {
  const e = escenario(t, { dias: 3, metadata: deQr, adjuntos: [{ path: "presupuesto-pres-1/foto.jpg", nombre: "foto" }] });
  assert.equal((await enviarPresupuestosProgramados(EN_HORARIO)).enviados, 1);
  assert.deepEqual(e.afuera.map((a) => a.via), ["qr", "qr"], "nada por la línea de Meta");
  const [documento, foto] = e.mensajes();
  assert.equal(documento.metadata.wasender_line_id, LINEA_QR);
  assert.equal(documento.metadata.budget_id, "pres-1");
  assert.equal(foto.metadata.wasender_line_id, LINEA_QR);
});

test("si no sale una foto, el equipo se entera: aviso en la respuesta y mensaje «no enviado» en el chat", async (t) => {
  const e = escenario(t, { dias: 0.1, fallanFotos: true, adjuntos: [{ path: "presupuesto-pres-1/a.jpg", nombre: "a" }, { path: "presupuesto-pres-1/b.mp4", nombre: "b" }] });
  const r = await reprogramarPresupuesto("pres-1", "ahora");
  assert.equal(r.estado, "enviado");
  assert.match(r.detalle, /no se confirmó el envío de 1 de 2 adjuntos/);
  assert.deepEqual(e.mensajes().map((m) => m.delivery_status), ["enviado", "fallido", "enviado"]);
});

test("aviso de adjuntos: en palabras, y nada si salieron todos", () => {
  assert.equal(avisoDeAdjuntos({ extras: 3, extrasFallidos: 0 }), "");
  assert.match(avisoDeAdjuntos({ extras: 1, extrasFallidos: 1 }), /no se confirmó la foto o el video/);
  assert.match(avisoDeAdjuntos({ extras: 2, extrasFallidos: 2 }), /ninguno de los 2/);
});

test("lo que suma a un pedido abierto se guarda y se le avisa al equipo una vez", async (t) => {
  const abierto = { id: "pres-1", estado: "pedido", detalle_pedido: "Redes", servicios: ["Redes"], presupuesto_mencionado: null, urgencia: null, notas: null };
  const e = escenario(t, { dias: 0.1, reglas: [{ tabla: "marketing_budgets", metodo: "GET", filas: [abierto] }, { tabla: "contacts", metodo: "GET", filas: [{ id: "contacto-1", full_name: "Persona de prueba", phone: "5491155550100", qualification_data: {} }] }, { tabla: "notification_phones", filas: [{ phone: "5491155550199" }] }] });
  const pedir = (detalle: string) => pedirPresupuesto({ contactId: "contacto-1", opportunityId: null, conversationId: "conv-1", detalle, servicios: ["Tienda online"] });
  assert.deepEqual(await pedir("Sumale también una tienda online"), { id: "pres-1", nuevo: false });
  const guardado = e.cambios().at(-1)!;
  assert.match(String(guardado.detalle_pedido), /Redes[\s\S]*tienda online/);
  assert.deepEqual(guardado.servicios, ["Redes", "Tienda online"]);
  assert.ok(e.pedidos.some((p) => p.tabla === "contacts"), "arma el aviso para el equipo");
});

test("sumar al pedido: con el archivo cargado va a las notas; lo repetido no cuenta; lo último nunca se recorta", () => {
  const base = { detalle_pedido: "Quiere redes y una web", servicios: ["Redes"], presupuesto_mencionado: null, urgencia: null, notas: null };
  assert.deepEqual(sumarAlPedido({ ...base, estado: "listo" }, { detalle: "Agregá un video" }), { notas: "Después sumó: Agregá un video" });
  assert.equal(sumarAlPedido({ ...base, estado: "pedido" }, { detalle: "quiere REDES y una web.", servicios: ["Redes"] }), null);
  const largo = sumarAlPedido({ ...base, estado: "pedido", detalle_pedido: "x".repeat(2000) }, { detalle: "Agregá un video" })!.detalle_pedido as string;
  assert.ok(largo.length <= 2000 && largo.endsWith("Agregá un video"));
});

test("la guía habla del presupuesto que sigue abierto, aunque después se haya anulado uno cargado por error", () => {
  const p = (...estados: string[]) => presupuestoVigente(estados.map((estado) => ({ estado })))?.estado;
  assert.equal(p("anulado", "enviado"), "enviado");
  assert.equal(p("pedido", "enviado"), "pedido");
  assert.equal(p("rechazado", "aprobado"), "rechazado");
  assert.equal(p(), undefined);
});

test("retenido porque contestó que no: se reconoce solo por ese motivo", () => {
  assert.equal(retenidoPorRechazo({ programado_error: "la persona contestó que no («No le interesa»)" }), true);
  assert.equal(retenidoPorRechazo({ programado_error: "El contacto no tiene teléfono." }), false);
  assert.equal(retenidoPorRechazo({ programado_error: null }), false);
});

test("el texto que acompaña a un archivo viaja aparte, por Meta y por QR; el nombre del archivo no cuenta como texto", () => {
  assert.equal(parseWhatsAppMessage({ type: "image", image: { id: "1", caption: "Me despidieron" } }).metadata.epigrafe, "Me despidieron");
  assert.equal(parseWhatsAppMessage({ type: "document", document: { id: "1", filename: "telegrama.pdf" } }).metadata.epigrafe, undefined);
  assert.equal(contenidoDeMensaje({ imageMessage: { caption: "Me despidieron" } }).extra.epigrafe, "Me despidieron");
  assert.equal(contenidoDeMensaje({ documentMessage: { fileName: "telegrama.pdf" } }).extra.epigrafe, undefined);
});

test("deshacer la limpieza: solo si la persona sigue como la dejó (o ya volvió a como estaba)", () => {
  const antes = { capture_state: "en_conversacion", capture_reason: null };
  const despues = { capture_state: "perdido", capture_reason: "Rechazó" };
  assert.equal(cambioDespuesDeLaLimpieza(antes, despues, { capture_state: "perdido", capture_reason: "Detenido: pidió no ser contactado" }), false);
  assert.equal(cambioDespuesDeLaLimpieza(antes, despues, { capture_state: "en_conversacion" }), false);
  assert.equal(cambioDespuesDeLaLimpieza(antes, despues, { capture_state: "captado" }), true);
  assert.equal(cambioDespuesDeLaLimpieza(undefined, undefined, null), false);
});

test("por QR, lo que falla antes de llamar al proveedor es seguro que no salió: se suelta la reserva y no queda en duda", async (t) => {
  const casos: Record<string, ReglaFetch[]> = {
    "sin número válido": [{ tabla: "conversations", metodo: "GET", filas: [{ ...conversacion, contacts: { ...conversacion.contacts, phone: "sin número" } }] }],
    "sin poder leer la línea": [{ tabla: "wasender_lineas", metodo: "GET", cuando: (p) => p.url.searchParams.has("id"), falla: {} }],
  };
  for (const [caso, reglas] of Object.entries(casos)) {
    t.mock.restoreAll();
    const e = escenario(t, { dias: 0.1, metadata: deQr, reglas });
    await assert.rejects(reprogramarPresupuesto("pres-1", "ahora"), (err: Error) => err.name !== "PresupuestoEnDuda", caso);
    assert.equal(e.afuera.length, 0, caso);
    assert.ok(e.cambios().some((c) => c.envio_reservado_at === null), `${caso}: se suelta`);
    assert.ok(!e.cambios().some((c) => c.programado_error), `${caso}: no queda en duda`);
  }
});

test("por QR, si se corta después de llamar al proveedor, queda en duda", async (t) => {
  const e = escenario(t, { dias: 0.1, metadata: deQr });
  const deLaBase = globalThis.fetch;
  globalThis.fetch = (async (u: any, i: any) => (String(u?.url ?? u).includes("/send-message") ? Promise.reject(new TypeError("fetch failed")) : deLaBase(u, i))) as typeof fetch;
  try {
    await assert.rejects(reprogramarPresupuesto("pres-1", "ahora"), (err: Error) => err.name === "PresupuestoEnDuda");
  } finally {
    globalThis.fetch = deLaBase;
  }
  assert.ok(!e.cambios().some((c) => c.envio_reservado_at === null));
});
