/** Etapa 4 (plano 04 · 3.7, lote 4D): las reglas de la clave de un envío a mano. Con base real: chat-envio-unico.int. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { decidirConClave, esClaveDeEnvio, firmaDelEnvio, intentoPara, llegoElIntento, RESERVA_VIGENTE_MS } from "@/lib/chat/envio-unico";
import { estadoDeLaFalla } from "@/lib/chat/envio-unico-servidor";
import { exigirSalida } from "@/lib/entorno/salidas";
import { WhatsAppSendError, WhatsAppUnconfirmedError } from "@/lib/envios/errores";
import { WasenderError } from "@/lib/wasender/cliente";
import { CanalSinEnvioError, MensajeEnviadoSinRegistroError } from "@/lib/messaging";
import { enviarPorWasender, LineaWasenderNoDisponible } from "@/lib/wasender/envio";

const archivo = (datos: Partial<File> = {}) => ({ name: "nota.pdf", size: 10, lastModified: 1, ...datos });

test("mismo texto y mismo adjunto, misma clave; cambiar algo crea otra", () => {
  let n = 0;
  const crear = () => `clave-de-prueba-${++n}`;
  const primero = intentoPara(null, firmaDelEnvio("Hola", archivo()), crear);
  assert.equal(intentoPara(primero, firmaDelEnvio("Hola", archivo()), crear), primero);
  assert.equal(intentoPara(primero, firmaDelEnvio(" Hola\n", archivo()), crear), primero, "un espacio al costado no es otro mensaje");
  assert.equal(intentoPara(primero, firmaDelEnvio("Hola", archivo({ lastModified: 2 })), crear), primero, "la misma foto vuelta a elegir en el celular");
  for (const [texto, adjunto] of [["Hola.", archivo()], ["Hola", null], ["Hola", archivo({ name: "otra.pdf" })], ["Hola", archivo({ size: 11 })]] as const) {
    assert.notEqual(intentoPara(primero, firmaDelEnvio(texto, adjunto), crear).clave, primero.clave, `${texto} ${JSON.stringify(adjunto)}`);
  }
  assert.ok(esClaveDeEnvio(intentoPara(null, "x").clave), "la clave que se crea sola la acepta el servidor");
});

test("la clave que llega en el pedido se valida con la medida de la base", () => {
  assert.ok(esClaveDeEnvio("a".repeat(16)) && esClaveDeEnvio("a".repeat(80)));
  for (const mala of ["a".repeat(15), "a".repeat(81), "", null, 5, {}, "con espacios adentro!", "a".repeat(16) + "\n"]) assert.equal(esClaveDeEnvio(mala), false, JSON.stringify(mala));
});

test("con la clave ya usada, solo se reintenta lo que seguro no salió", () => {
  const ahora = new Date("2026-12-25T15:00:00Z");
  const hace = (ms: number) => new Date(ahora.getTime() - ms).toISOString();
  const casos: [string, number, ReturnType<typeof decidirConClave>][] = [
    ["enviado", 0, "ya_enviado"],
    ["enviado", 10 * RESERVA_VIGENTE_MS, "ya_enviado"],
    ["reservado", 0, "en_curso"],
    ["reservado", RESERVA_VIGENTE_MS - 1, "en_curso"],
    ["reservado", RESERVA_VIGENTE_MS, "dudoso"],
    ["no_salio", 0, "reintentar"],
    ["no_salio", 10 * RESERVA_VIGENTE_MS, "reintentar"],
    ["dudoso", 0, "dudoso"],
    ["algo_nuevo", 0, "dudoso"],
  ];
  for (const [estado, ms, espera] of casos) assert.equal(decidirConClave({ estado, actualizado_at: hace(ms) }, ahora), espera, `${estado} hace ${ms} ms`);
  assert.equal(decidirConClave({ estado: "reservado", actualizado_at: "sin fecha" }, ahora), "dudoso");
});

test("cómo queda cada falla: «no salió» solo si consta; ante la duda, dudoso", async () => {
  let frenado: unknown;
  try {
    exigirSalida("whatsapp", "chat", { VERCEL_ENV: "preview" });
  } catch (err) {
    frenado = err;
  }
  assert.match((frenado as Error).message, /No salió: estás en la preview/);
  // Por QR el candado de la preview lanza el error de «línea no disponible», no el de una salida frenada.
  const frenadoPorQr = await enviarPorWasender({ lineaId: "l", to: "chat", body: "Hola" }, { env: { VERCEL_ENV: "preview" } }).then(() => null, (err: unknown) => err);
  assert.ok(frenadoPorQr instanceof LineaWasenderNoDisponible);
  const casos: [unknown, ReturnType<typeof estadoDeLaFalla>][] = [
    [frenadoPorQr, "no_salio"],
    [new MensajeEnviadoSinRegistroError("wamid.PRUEBA", "sin base"), "enviado"],
    [new CanalSinEnvioError(), "no_salio"],
    [frenado, "no_salio"],
    [new WhatsAppSendError("Re-engagement message", 400, 131047), "no_salio"],
    [new WhatsAppSendError("Bad Gateway", 502, null), "dudoso"],
    [new WhatsAppUnconfirmedError("sin identificador"), "dudoso"],
    [new TypeError("fetch failed"), "dudoso"],
    [new DOMException("vencido", "TimeoutError"), "dudoso"],
    [new Error("No se pudo pausar el chat antes de enviar"), "dudoso"],
    [undefined, "dudoso"],
    // Wasender: solo lo que rechazó. Un 200 ilegible, un 408 o un 5xx pudieron haber salido.
    ...[400, 401, 403, 422, 429].map((s) => [new WasenderError(`Wasender respondió ${s}`, s), "no_salio"] as [unknown, "no_salio"]),
    ...[200, 408, 500, 502, null].map((s) => [new WasenderError("Wasender respondió algo que no se pudo leer", s), "dudoso"] as [unknown, "dudoso"]),
  ];
  for (const [err, espera] of casos) assert.equal(estadoDeLaFalla(err), espera, String(err));
});

test("el mensaje de un intento se reconoce en el chat por quién lo mandó, el texto, el adjunto y la hora", () => {
  const intento = (texto: string, adjunto: ReturnType<typeof archivo> | null = null) => ({ clave: "clave-de-prueba-1", firma: firmaDelEnvio(texto, adjunto), despuesDe: "2026-12-25T15:00:00Z" });
  const m = (body: string, datos: Record<string, string> = {}) => [{ direction: "saliente", sender_type: "admin", body, created_at: "2026-12-25T15:00:05Z", ...datos }];
  assert.ok(llegoElIntento(intento("Hola "), m("Hola")));
  assert.ok(llegoElIntento(intento("", archivo()), m("[Archivo: nota.pdf]")));
  assert.ok(llegoElIntento(intento("Mirá", archivo()), m("[Archivo: nota.pdf] Mirá")));
  for (const [que, i, mensajes] of [
    ["otro texto", intento("Hola"), m("Hola.")],
    ["anterior", intento("Hola"), m("Hola", { created_at: "2026-12-25T15:00:00Z" })],
    ["del asistente", intento("Hola"), m("Hola", { sender_type: "agente_ia" })],
    ["de la persona", intento("Hola"), m("Hola", { direction: "entrante", sender_type: "prospecto" })],
    ["otro archivo", intento("", archivo()), m("[Archivo: otra.pdf]")],
    ["sin el texto", intento("Mirá", archivo()), m("[Archivo: nota.pdf]")],
    ["firma rota", { clave: "clave-de-prueba-1", firma: "x" }, m("x")],
  ] as const) assert.equal(llegoElIntento(i, mensajes), false, que);
});
