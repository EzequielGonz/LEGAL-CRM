/**
 * Antibucle (16/12, prioridad 2 de la auditoría de Gemini):
 * a) solo la calidad roja confirmada por Meta o su freno por spam (131048, 26/12) pausan solos una campaña (en el
 *    arnés del Cerebro, solo la calidad roja);
 * b) una falla temporal tiene un solo reintento y los errores definitivos (plantilla rechazada, número
 *    inválido, ventana de 24 h cerrada, destinatario bloqueado) quedan en un estado final, fuera de la cola,
 *    hasta que una persona los vuelva a poner.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  classifySendFailure,
  failureNote,
  MAX_TRANSIENT_ATTEMPTS,
  resultadoFallaCampana,
  resultadoFallaSeguimiento,
  WhatsAppSendError,
} from "@/lib/envios/errores";
import { clasificarFallaWasender, notaFallaWasender } from "@/lib/wasender/campanas";
import { destinoFallaSegundoIntento, esReintentoDeEnvio, MOTIVO_PAUSA_SIN_ENVIO } from "@/lib/seguimiento/segundo-intento";
import { FOLLOWUP_TASK_STATUS_LABEL } from "@/lib/seguimiento/circuito";
import { ESTADOS_QUE_CUENTAN } from "@/lib/seguimiento/recontacto-plantilla";
import { WasenderError } from "@/lib/wasender/cliente";
import { evaluarAccion, type EntradaArnes } from "@/lib/oficina/empresa/arnes";
import { fetchFalso } from "./soporte/base-falsa";

const leer = (ruta: string) => readFileSync(ruta, "utf8");
const meta = (codigo: number, http = 400) => classifySendFailure(new WhatsAppSendError("prueba", http, codigo));
const wasender = (http: number, texto: string) => clasificarFallaWasender(new WasenderError(texto, http));

/** Errores que Meta o Wasender dan por definitivos para ese mensaje. */
const DEFINITIVOS = {
  "plantilla rechazada (no existe)": meta(132001),
  "plantilla rechazada (parámetros)": meta(132000),
  "plantilla rechazada (pausada)": meta(132015),
  "plantilla rechazada (desactivada)": meta(132016),
  "número inválido o sin WhatsApp": meta(131026),
  "ventana de 24 h cerrada": meta(131047),
  "destinatario bloqueado o sin marketing": meta(131050),
  "número inválido (Wasender)": wasender(422, "The phone number is not registered on WhatsApp"),
};

const TEMPORALES = {
  "límite de envíos de Meta": meta(130429, 429),
  "servicio de Meta no disponible": meta(131016, 503),
  "error genérico de Meta": meta(131000, 500),
  "Wasender pide esperar": wasender(429, "Too many requests"),
};

test("b) el envío original y un solo reintento: la segunda falla temporal ya no vuelve a la cola", () => {
  assert.equal(MAX_TRANSIENT_ATTEMPTS, 2, "un solo reintento ante una falla de red o de Meta momentánea");
  for (const [nombre, falla] of Object.entries(TEMPORALES)) {
    assert.equal(falla.kind, "transitorio", nombre);
    assert.equal(resultadoFallaCampana(falla, 1, "nota").status, "pendiente", `${nombre}: el primer fallo se reintenta`);
    const segundo = resultadoFallaCampana(falla, 2, "nota");
    assert.equal(segundo.status, "revisar", `${nombre}: el reintento fallido queda para revisión`);
    assert.equal(segundo.uncertain, false, `${nombre}: Meta lo rechazó, no hay duda de envío`);
    for (const intento of [3, 4, 10]) assert.notEqual(resultadoFallaCampana(falla, intento, "nota").status, "pendiente", nombre);
  }
});

test("b) un error definitivo pasa de inmediato a un estado final de la campaña, desde el primer intento", () => {
  for (const [nombre, falla] of Object.entries(DEFINITIVOS)) {
    assert.equal(falla.certainNotSent, true, nombre);
    for (const intento of [1, 2, 3]) {
      const r = resultadoFallaCampana(falla, intento, "nota");
      assert.ok(r.status === "fallo" || r.status === "revisar", `${nombre}: quedó «${r.status}»`);
    }
  }
  // El número inválido y el bloqueado son del destinatario: quedan fallidos, no a revisar.
  for (const nombre of ["número inválido o sin WhatsApp", "destinatario bloqueado o sin marketing", "número inválido (Wasender)"] as const) {
    assert.equal(resultadoFallaCampana(DEFINITIVOS[nombre], 1, "nota").status, "fallo", nombre);
  }
  // Un corte de red sin respuesta nunca se reenvía solo (no se sabe si salió).
  const corte = resultadoFallaCampana(classifySendFailure(new TypeError("fetch failed")), 1, "nota");
  assert.deepEqual(corte, { status: "revisar", error: "nota", uncertain: true });
});

test("b) seguimientos: lo rechazado con certeza queda «fallida» (final), no «a_revisar» (que es lo incierto)", () => {
  for (const [nombre, falla] of Object.entries(DEFINITIVOS)) {
    for (const intento of [1, 2, 3]) {
      assert.equal(resultadoFallaSeguimiento(falla, intento, "nota").status, "fallida", `${nombre} (intento ${intento})`);
    }
  }
  // «a_revisar» quiere decir envío incierto: el panel lo muestra así, pide confirmar el doble envío para
  // reintentarlo, deja marcarlo como enviado y el recontacto lo cuenta como recibido. «fallida», no.
  assert.equal(FOLLOWUP_TASK_STATUS_LABEL.a_revisar, "A revisar (incierto)");
  assert.ok((ESTADOS_QUE_CUENTAN as readonly string[]).includes("a_revisar"));
  assert.ok(!(ESTADOS_QUE_CUENTAN as readonly string[]).includes("fallida"), "una plantilla rechazada no bloquea el teléfono 30 días ni gasta el tope diario");
  const corte = resultadoFallaSeguimiento(classifySendFailure(new TypeError("fetch failed")), 1, "nota");
  assert.deepEqual(corte, { status: "a_revisar", nota: "nota" }, "solo lo incierto va a revisión");
  assert.equal(resultadoFallaSeguimiento(meta(131000, 502), 1, "nota").status, "programada");
  // Sin código de Meta y con 4xx: rechazado con certeza, motivo no clasificado.
  assert.equal(resultadoFallaSeguimiento(classifySendFailure(new WhatsAppSendError("x", 400, null)), 1, "nota").status, "fallida");
});

test("b) seguimientos: una falla temporal tiene un solo reintento", () => {
  for (const [nombre, falla] of Object.entries(TEMPORALES)) {
    const primero = resultadoFallaSeguimiento(falla, 1, "nota");
    assert.equal(primero.status, "programada", nombre);
    assert.match(primero.nota, /una sola vez/);
    for (const intento of [2, 3, 10]) {
      const ultimo = resultadoFallaSeguimiento(falla, intento, "nota");
      assert.equal(ultimo.status, "fallida", nombre);
      assert.match(ultimo.nota, /límite de 2 intentos: no se reintenta solo/);
    }
  }
});

test("b) seguimientos: la línea o la cuenta (bloqueo por políticas, cuenta bloqueada, país restringido) salen de la cola", () => {
  for (const codigo of [190, 368, 131031, 130497]) {
    const falla = meta(codigo);
    assert.equal(falla.kind, "cuenta", String(codigo));
    for (const intento of [1, 2]) {
      const r = resultadoFallaSeguimiento(falla, intento, failureNote(falla));
      assert.equal(r.status, "fallida", `${codigo}: no vuelve a «pendiente» (antes se reenviaba en cada latido)`);
      assert.match(r.nota, /No se reintenta solo: revisá la línea/);
    }
  }
  const wa = wasender(401, "Unauthorized");
  assert.equal(resultadoFallaSeguimiento(wa, 1, notaFallaWasender(wa)).status, "fallida");
});

test("b) el motor de seguimientos decide con la regla pura en Meta y en Wasender", () => {
  const motor = leer("src/lib/seguimiento/motor.ts");
  assert.equal(motor.match(/resultadoFallaSeguimiento\(/g)?.length, 2);
  assert.equal(motor.match(/await finish\(supabase, id, token, destino\.status, destino\.nota\)/g)?.length, 2, "el estado y la nota salen de la regla");
  assert.doesNotMatch(motor, /finish\(supabase, id, token, "pendiente", note\)/, "ningún error de envío vuelve directo a «pendiente»");
  assert.doesNotMatch(motor, /attempts < MAX_TRANSIENT_ATTEMPTS/, "el tope de reintentos vive en un solo lugar");
});

test("b) segundo intento: como máximo un reintento; si vuelve a fallar queda «fallido»", () => {
  const temporal = wasender(429, "Too many requests");
  const linea = wasender(401, "Unauthorized");
  for (const falla of [temporal, linea]) {
    const primero = destinoFallaSegundoIntento(falla, false, "nota");
    assert.equal(primero.status, "pendiente", falla.kind);
    const reintento = destinoFallaSegundoIntento(falla, true, "nota");
    assert.equal(reintento.status, "fallido", `${falla.kind}: el reintento fallido no vuelve a la cola`);
    assert.match(reintento.nota, /Ya se reintentó una vez/);
  }
  assert.equal(destinoFallaSegundoIntento(wasender(422, "The phone number is not registered on WhatsApp"), false, "nota").status, "fallido");
  assert.equal(destinoFallaSegundoIntento(clasificarFallaWasender(new TypeError("fetch failed")), false, "nota").status, "a_revisar");

  // Solo un «pendiente» que dejó una falla de envío gasta el reintento; el de la pausa general, no.
  assert.equal(esReintentoDeEnvio(undefined), false);
  assert.equal(esReintentoDeEnvio({ status: "pendiente", error: MOTIVO_PAUSA_SIN_ENVIO }), false);
  assert.equal(esReintentoDeEnvio({ status: "pendiente", error: "Wasender pidió esperar antes de seguir (HTTP 429). Se reintenta una sola vez." }), true);
  assert.equal(esReintentoDeEnvio({ status: "fallido", error: "x" }), false);

  const motor = leer("src/lib/seguimiento/segundo-intento-motor.ts");
  assert.match(motor, /destinoFallaSegundoIntento\(f, reintentoDeEnvio, nota\)/);
  assert.match(motor, /await marcar\(s, registroId, destino\.status, destino\.nota\)/);
  assert.match(motor, /MOTIVO_PAUSA_SIN_ENVIO\)/, "la pausa general usa el motivo que no gasta el reintento");
  assert.doesNotMatch(motor, /"transitorio" \? "pendiente"/);
});

test("b) las notas dicen qué pasó y la regla agrega qué pasa: no se contradicen", () => {
  // Las notas generales no prometen un destino (la reapertura del chat usa la misma nota y no deja nada en revisión).
  for (const f of [meta(132001), meta(190), wasender(429, "Too many requests"), wasender(401, "Unauthorized")]) {
    const nota = f.httpStatus && f.code === null ? notaFallaWasender(f) : failureNote(f);
    assert.doesNotMatch(nota, /pendiente|revisión/, nota);
  }
  assert.match(notaFallaWasender(wasender(429, "Too many requests")), /esperar/);
  // Agotado el reintento de Wasender en un seguimiento: «fallida» y una nota que no dice «pendiente».
  const agotado = resultadoFallaSeguimiento(wasender(429, "Too many requests"), 2, notaFallaWasender(wasender(429, "Too many requests")));
  assert.equal(agotado.status, "fallida");
  assert.doesNotMatch(agotado.nota, /pendiente/);
  // En campañas, la falla temporal pendiente se anuncia una sola vez.
  const pend = resultadoFallaCampana(wasender(429, "x"), 1, notaFallaWasender(wasender(429, "x")));
  assert.equal(pend.error.match(/[Pp]endiente/g)?.length, 1);
});

test("b) nada vuelve a la cola de una campaña sin una persona", () => {
  const sql = leer("supabase/migrations/0116_etapa1_envios_seguros.sql");
  const funcion = (nombre: string) => {
    const desde = sql.indexOf(`create or replace function public.${nombre}(`);
    assert.ok(desde >= 0, nombre);
    return sql.slice(desde, sql.indexOf("$$;", sql.indexOf("$$", desde) + 2) + 3);
  };
  // La reserva solo toma lo que está en «pendiente».
  assert.match(funcion("campaign_claim_next"), /cc\.status = 'pendiente'/);
  assert.match(funcion("campaign_claim_recipient"), /cc\.status = 'pendiente'/);
  // Lo cortado después de llamar a Meta va a revisión; vuelve a la cola solo lo que nunca llegó a Meta.
  const recuperar = funcion("campaign_recover_stale");
  assert.match(recuperar, /set status = 'pendiente'[\s\S]*?send_started_at is null/);
  assert.match(recuperar, /set status = 'revisar'[\s\S]*?send_started_at is not null/);
  // Desde «revisar» a la cola, solo con la acción de una persona (queda en la bitácora).
  const revisar = funcion("campaign_review_action");
  assert.match(revisar, /p_action = 'reintentar'/);
  assert.match(revisar, /ops_change_log/);
  // Ninguna migración posterior redefine esas funciones.
  const otras = readdirSync("supabase/migrations").filter((f) => f.endsWith(".sql") && f !== "0116_etapa1_envios_seguros.sql");
  for (const f of otras) {
    assert.doesNotMatch(leer(join("supabase/migrations", f)), /function public\.(campaign_claim_next|campaign_claim_recipient|campaign_recover_stale|campaign_finish_send|campaign_review_action)\b/, f);
  }

  // En el motor, «pendiente» a mano solo antes de la marca de inicio (no se llamó a Meta ni a Wasender).
  const motor = leer("src/lib/campaigns.ts");
  const marca = motor.indexOf('rpc("campaign_mark_sending"');
  assert.ok(marca > 0);
  const tick = motor.slice(motor.indexOf("async function tickLocked"), motor.indexOf("export async function tickAllActiveCampaigns"));
  const despues = tick.slice(tick.indexOf('rpc("campaign_mark_sending"'));
  // Única excepción (26/12), freno por spam: Meta contestó con un error (no salió) y vuelve a la cola de una campaña
  // que YA quedó en pausa, así que solo sale si la reanuda una persona. Si la pausa no se pudo guardar, no entra acá.
  const porSpam = /if \(!wa && failure\.code === CODIGO_FRENO_SPAM && \(await frenarAlEnviar\(line!\.id, supabase\)\)\) \{\s*await finishClaim\(supabase, claim\.id, token, "pendiente"[^\n]*/;
  assert.match(despues, porSpam);
  assert.doesNotMatch(despues.replace(porSpam, ""), /finishClaim\([^)]*"pendiente"/);
  assert.match(despues, /resultadoFallaCampana\(failure, claim\.attempts, note\)/);

  // Agregar una base no pisa destinatarios que ya estaban (un fallido no vuelve a «pendiente»).
  assert.match(leer("src/lib/campaign-recipients.ts"), /onConflict: "campaign_id,contact_id", ignoreDuplicates: true/);
  // Volver a la cola a los limitados es una acción con sesión y bitácora.
  const limitados = leer("src/app/api/campaigns/[id]/reintentar-limitados/route.ts");
  // La llamada y la escritura, no el nombre suelto: el import y el comentario de la ruta también lo nombran.
  assert.match(limitados, /await requireSession\(/);
  assert.match(limitados, /from\("ops_change_log" as any\) as any\)\.insert\(/);
});

/** Archivos .ts y .tsx de una carpeta, recursivo. */
function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return archivos(p);
    return /\.tsx?$/.test(n) && !n.endsWith("database.types.ts") ? [p] : [];
  });
}

test("a) solo la calidad roja de Meta o su freno por spam pausan solos una campaña: las demás pausas son de una persona", () => {
  const escriben = archivos("src").filter((f) => /status\s*[:=]\s*["']pausada["']/.test(leer(f)));
  assert.deepEqual(escriben.sort(), [
    "src/app/api/marketing/auto-outreach/route.ts", // botón del equipo
    "src/lib/archive.ts", // archivar desde el panel
    "src/lib/campaigns.ts", // pauseCampaign: botón o propuesta aprobada del asistente
    "src/lib/whatsapp/calidad-servidor.ts", // automática: calidad roja de Meta
    "src/lib/whatsapp/freno-spam-servidor.ts", // automática (26/12): Meta frenó la línea por spam
  ].map((f) => join(...f.split("/"))));

  // La automática solo escribe con «baja», que sale únicamente de RED en quality_rating.
  const calidad = leer("src/lib/whatsapp/calidad-servidor.ts");
  assert.match(calidad, /if \(calidad !== "baja"\) return \[\];/);
  assert.match(leer("src/lib/whatsapp/estado-linea.ts"), /RED: "baja"/);
  // La del spam solo se dispara con el 131048: al enviar o por el aviso de estado.
  assert.match(leer("src/lib/campaigns.ts"), /failure\.code === CODIGO_FRENO_SPAM && \(await frenarAlEnviar\(/);
  assert.match(leer("src/lib/delivery-status.ts"), /traeFrenoSpam\(e\.errors\)\) await frenarPorAvisoDeSpam\(/);
  assert.match(leer("src/lib/envios/freno-spam.ts"), /CODIGO_FRENO_SPAM = 131048;/);
  // Las rutas manuales piden sesión.
  assert.match(leer("src/app/api/marketing/auto-outreach/route.ts"), /await requireSession\(/);
  assert.match(leer("src/app/api/campaigns/[id]/pause/route.ts"), /await requireSession\(/);
  // El motor de campañas solo pausa a través de la calidad de Meta.
  const motor = leer("src/lib/campaigns.ts");
  const tick = motor.slice(motor.indexOf("async function tickLocked"), motor.indexOf("export async function tickAllActiveCampaigns"));
  assert.doesNotMatch(tick, /pauseCampaign\(|status:\s*["']pausada["']/);
  assert.match(tick, /readiness\.calidadMeta === "baja"[\s\S]{0,80}pausarPorCalidadMeta/);
  // El latido no pausa nada por su cuenta.
  assert.doesNotMatch(leer("src/app/api/campaigns/tick/route.ts"), /pausada|pauseCampaign\(/);
});

test("a y b) pausar y volver a la cola sin sesión: 401 y la base ni se toca", async (t) => {
  const { pedidos } = fetchFalso(t);
  const id = "00000000-0000-4000-8000-0000000000a1";
  const pedido = (ruta: string, cuerpo: object) => new Request(`https://panel.prueba.invalid${ruta}`, { method: "POST", body: JSON.stringify(cuerpo) });
  const props = { params: Promise.resolve({ id }) };
  const auto = await import("@/app/api/marketing/auto-outreach/route");
  const pausa = await import("@/app/api/campaigns/[id]/pause/route");
  const limitados = await import("@/app/api/campaigns/[id]/reintentar-limitados/route");
  const respuestas = {
    "prospección automática": await auto.POST(pedido("/api/marketing/auto-outreach", { action: "pausar" })),
    "pausar campaña": await pausa.POST(pedido(`/api/campaigns/${id}/pause`, { perfil: "marketing" }), props),
    "volver a la cola": await limitados.POST(pedido(`/api/campaigns/${id}/reintentar-limitados`, { perfil: "marketing" }), props),
  };
  for (const [nombre, r] of Object.entries(respuestas)) assert.equal(r.status, 401, nombre);
  assert.deepEqual(pedidos.map((p) => `${p.metodo} ${p.tabla}`), [], "sin sesión no se lee ni se escribe nada");
});

test("a) arnés del Cerebro: la pausa de la línea solo se guarda con calidad roja de Meta", () => {
  const mano = leer("src/lib/cerebro/manos/campanas-servidor.ts");
  const escrituras = mano.match(/from\("empresa_arnes_linea"\)\.upsert/g) ?? [];
  assert.equal(escrituras.length, 1);
  assert.match(mano, /if \(linea\.calidad === "roja" && !previa\.permitida && previa\.pausarLineaHasta\) \{\s*(?:const \{ error: \w+ \} = )?await db\(\)\.from\("empresa_arnes_linea"\)\.upsert/);
  // Ningún otro archivo escribe la pausa de línea del arnés.
  const otros = archivos("src").filter((f) => !f.endsWith(join("manos", "campanas-servidor.ts")) && /from\(["']empresa_arnes_linea["']\)\s*\.(upsert|update|insert)/.test(leer(f)));
  assert.deepEqual(otros, []);

  // Con alarmas que no son el rojo (131049, bajas) el arnés avisa, pero no ordena pausa.
  const linea: NonNullable<EntradaArnes["linea"]> = { calidad: "verde", conectada: true, tierMeta: 1000, enviadosHoyPerfil: 0, pausadaHasta: null, recientes: { enviados: 100, con131049: 60, bajas: 10 } };
  const base: EntradaArnes = {
    accion: "recontactar",
    rubroDelRol: "juridico",
    rubroDeLaAccion: "juridico",
    autonomiaEncendida: true,
    pausaGeneral: false,
    ahora: new Date("2026-12-16T15:00:00Z"), // miércoles, 12 h en Argentina
    linea,
    plantilla: { aprobada: true, calidadBaja: false },
  };
  for (const calidad of ["verde", "amarilla", null] as const) {
    const d = evaluarAccion({ ...base, linea: { ...linea, calidad } });
    assert.ok(d.permitida || !d.pausarLineaHasta, `${calidad}: no ordena pausa`);
  }
  const roja = evaluarAccion({ ...base, linea: { ...linea, calidad: "roja" } });
  assert.ok(!roja.permitida && roja.pausarLineaHasta, "el rojo de Meta sí la ordena");
});
