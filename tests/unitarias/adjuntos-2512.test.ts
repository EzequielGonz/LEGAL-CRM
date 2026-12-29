/** Archivos recibidos y enviados (25/12, tanda 4). Puras y sin red. Datos inventados. */
import assert from "node:assert/strict";
import test from "node:test";
import { archivosDelMensaje, publicacionesCompartidas } from "@/lib/adjuntos/en-hilo";
import { adjuntosParaReintentar, porVencer } from "@/lib/adjuntos/reintentos";
import { contenidoDeMensaje, traducirEvento } from "@/lib/wasender/eventos";

const AHORA = new Date("2026-12-22T15:00:00Z");
const en = (horas: number) => new Date(AHORA.getTime() + horas * 3_600_000).toISOString();

test("por QR: notas de video y archivos de una sola vez o temporales, aunque vengan uno dentro del otro", () => {
  const foto = { imageMessage: { mimetype: "image/jpeg" } };
  const casos: [Record<string, unknown>, string, string][] = [
    [{ ptvMessage: { mimetype: "video/mp4" } }, "video", "videoMessage"],
    [{ viewOnceMessageV2Extension: { message: { audioMessage: { mimetype: "audio/ogg" } } } }, "audio", "audioMessage"],
    [{ ephemeralMessage: { message: { viewOnceMessageV2: { message: foto } } } }, "image", "imageMessage"],
    [{ ephemeralMessage: { message: { documentWithCaptionMessage: { message: { documentMessage: { caption: "Mi telegrama", fileName: "t.pdf" } } } } } }, "document", "documentMessage"],
  ];
  for (const [mensaje, tipo, campo] of casos) {
    const c = contenidoDeMensaje(mensaje);
    assert.deepEqual([c.tipo, c.archivo?.campo, Object.keys(c.archivo?.contenido ?? {})], [tipo, campo, [campo]]);
  }
  assert.equal(contenidoDeMensaje({ ephemeralMessage: { message: { conversation: "hola" } } }).cuerpo, "hola");
});

test("por QR: lo que no se reconoce se conserva como llegó; lo demás no se duplica", () => {
  const evento = (message: unknown) => traducirEvento({ event: "messages.received", data: { messages: [{ key: { id: "ID1", remoteJid: "5491100000000@s.whatsapp.net" }, message }] } })[0] as { original?: unknown };
  const raro = { mensajeNuevo: { dato: 1 } };
  assert.deepEqual(evento(raro).original, raro);
  assert.equal(evento({ conversation: "hola" }).original, undefined);
});

test("reintento: primero lo que vence antes, sin repetir en la misma hora ni pasarse de intentos", () => {
  const f = (id: string, extra: object = {}) => ({ id, rubro_id: null, attempts: 1, last_attempt_at: en(-2), expires_at: en(48), ...extra });
  const elegidos = adjuntosParaReintentar(
    [f("tranquilo"), f("sin-plazo", { expires_at: null }), f("urgente", { expires_at: en(3) }), f("vencido", { expires_at: en(-1) }), f("recien", { last_attempt_at: en(-0.2), expires_at: en(1) }), f("agotado", { attempts: 8, expires_at: en(1) })],
    AHORA
  );
  assert.deepEqual(elegidos.map((x) => x.id), ["urgente", "tranquilo"]);
  assert.equal(porVencer({ expires_at: en(3) }, AHORA), true);
  assert.equal(porVencer({ expires_at: en(30) }, AHORA), false);
  assert.equal(porVencer({ expires_at: null }, AHORA), false);
});

test("hilo: qué se puede abrir de lo que llega y de lo que manda el equipo", () => {
  assert.equal(archivosDelMensaje({ direction: "entrante", message_type: "image" }), 1);
  assert.equal(archivosDelMensaje({ direction: "entrante", message_type: "text" }), 0);
  assert.equal(archivosDelMensaje({ direction: "entrante", message_type: "image", metadata: { attachments: [{}, {}, {}] } }), 3);
  assert.equal(archivosDelMensaje({ direction: "saliente", message_type: "image", metadata: { saliente_path: "c/1.jpg" } }), 1);
  assert.equal(archivosDelMensaje({ direction: "saliente", message_type: "audio", metadata: { desde_celular: true, con_archivo: true } }), 1);
  assert.equal(archivosDelMensaje({ direction: "saliente", message_type: "audio", metadata: { desde_celular: true } }), 0, "los de antes no tienen el archivo");
});

test("hilo: lo compartido por Instagram se abre como enlace; los archivos y las direcciones raras, no", () => {
  const m = (type: string, url?: string) => ({ direction: "entrante", message_type: type, metadata: { attachments: [{ type, payload: { url } }] } });
  assert.deepEqual(publicacionesCompartidas(m("ig_reel", "https://ejemplo.invalid/r")), [{ url: "https://ejemplo.invalid/r", texto: "Ver publicación" }]);
  assert.equal(publicacionesCompartidas(m("story_mention", "https://ejemplo.invalid/h"))[0].texto, "Ver historia");
  assert.deepEqual(publicacionesCompartidas(m("image", "https://ejemplo.invalid/f")), []);
  assert.deepEqual(publicacionesCompartidas(m("share", "javascript:alert(1)")), []);
  assert.deepEqual(publicacionesCompartidas(m("share")), []);
});
