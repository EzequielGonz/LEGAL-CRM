/**
 * Freno por spam (131048), 26/12: pausa las campañas EN CURSO de la línea que lo recibió y avisa una vez, por el
 * mismo camino que la calidad baja (Salud del sistema y aviso a los dispositivos). No toca respuestas a quien
 * escribe, ni otras líneas, ni campañas por QR (otro número). Nada se reanuda solo. No envía mensajes.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { anotar, contar, DETALLE_SIN_LEER, exigir } from "@/lib/base/resultado";
import { sendToDevices } from "@/lib/push";
import { NOMBRE_PERFIL } from "@/lib/agentes/rubro";
import { slugDeRubro } from "@/lib/rubros";
import { CODIGO_FRENO_SPAM, frenoVigente, HORAS_AVISO_SPAM, motivoLineaFrenada, motivoPausaSpam, type FrenoSpam } from "@/lib/envios/freno-spam";

type Db = ReturnType<typeof createAdminClient>;

/** Una fila de `system_settings` por línea, así dos líneas frenadas a la vez no se pisan. */
export const PREFIJO_FRENO_SPAM = "freno_spam:";

async function leerFreno(lineId: string, s: Db): Promise<FrenoSpam | null> {
  const fila = exigir(await s.from("system_settings").select("value").eq("key", PREFIJO_FRENO_SPAM + lineId).maybeSingle(), "leer el freno por spam de la línea");
  return ((fila as { value?: unknown } | null)?.value as FrenoSpam | undefined) ?? null;
}

/** Líneas frenadas en las últimas 24 horas, por id de línea. */
export async function frenosSpamVigentes(ahora = new Date(), s: Db = createAdminClient()): Promise<Record<string, FrenoSpam>> {
  const filas = exigir(await s.from("system_settings").select("key, value").like("key", `${PREFIJO_FRENO_SPAM}%`), "leer los frenos por spam");
  return Object.fromEntries(
    ((filas ?? []) as unknown as { key: string; value: FrenoSpam }[]).filter((f) => frenoVigente(f.value, ahora)).map((f) => [f.key.slice(PREFIJO_FRENO_SPAM.length), f.value])
  );
}

/**
 * ¿Quedan campañas pausadas por este freno y el dueño no reanudó ninguna? Reanudada = arrancó antes del freno y volvió a
 * salir después. Una nueva no cuenta, la lance quien la lance: el Cerebro ya lanzó una por la línea frenada.
 * Un freno que no pausó ninguna no espera nada: las pausadas que queden son de otro, ya resuelto.
 */
async function sinReanudar(lineId: string, freno: FrenoSpam, s: Db): Promise<boolean> {
  if (!freno.pausadas?.length) return false;
  const deLaLinea = () => (s.from("campaigns") as any).select("id", { count: "exact", head: true }).eq("line_id", lineId).eq("proveedor", "meta");
  const [pausadas, reanudadas] = await Promise.all([
    deLaLinea().eq("status", "pausada").is("archived_at", null).like("pause_reason", `%(${CODIGO_FRENO_SPAM})%`),
    deLaLinea().lt("started_at", freno.at).gt("reanudada_at", freno.at),
  ]);
  return contar(pausadas, "contar las campañas pausadas por spam") > 0 && contar(reanudadas, "contar las reanudadas después del freno") === 0;
}

/**
 * La pregunta de todo lo que arranca un envío sin una persona (campañas del Cerebro, seguimientos, primer mensaje a los
 * formularios): ¿por qué no puede salir por esta línea? null = puede. Si el freno no se puede leer, no sale nada.
 * 26/12: el freno pausaba lo que estaba en curso, pero a la hora el Cerebro lanzó otra campaña por la misma línea.
 */
export async function motivoFrenoAutomatico(lineId: string, s: Db = createAdminClient(), ahora = new Date()): Promise<string | null> {
  try {
    const freno = await leerFreno(lineId, s);
    return freno ? motivoLineaFrenada(freno, ahora, await sinReanudar(lineId, freno, s)) : null;
  } catch (err) {
    console.error("[spam] No se pudo leer el freno de la línea:", (err as Error)?.message ?? err);
    return `No se pudo comprobar si Meta limitó la línea por spam: ${DETALLE_SIN_LEER}.`;
  }
}

/** Le dice al dueño que el Cerebro no lanzó por el freno. Una vez por freno, aunque lo intente en cada latido. Nunca lanza. */
export async function avisarNoLanzada(lineId: string, s: Db = createAdminClient()): Promise<void> {
  try {
    const freno = await leerFreno(lineId, s);
    if (!freno) return;
    const perfil = slugDeRubro(freno.rubroId);
    await sendToDevices({ title: `Campaña sin lanzar · ${NOMBRE_PERFIL[perfil]}`, body: `La línea ${freno.label} sigue limitada por spam: el Cerebro no lanzó su campaña. Espera a que reanudes alguna de las que quedaron pausadas.`, url: `/salud?perfil=${perfil}`, tag: `spam-sin-lanzar:${lineId}`, kind: "aviso", eventKey: `spam-sin-lanzar:${lineId}:${freno.at}`, rubroId: freno.rubroId });
  } catch (err) {
    console.error("[spam] No se pudo avisar que no se lanzó:", (err as Error)?.message ?? err);
  }
}

/** Campañas de la línea que están en pausa por este freno (las pausó este aviso u otro que llegó a la vez). */
async function enPausaPorSpam(lineId: string, s: Db, ahora: Date): Promise<string[]> {
  const filas = exigir(
    await s
      .from("campaigns")
      .select("name")
      .eq("line_id", lineId)
      .eq("status", "pausada")
      .is("archived_at", null)
      .like("pause_reason", `%(${CODIGO_FRENO_SPAM})%`)
      .gte("paused_at", new Date(ahora.getTime() - HORAS_AVISO_SPAM * 3_600_000).toISOString()),
    "leer las campañas pausadas por spam"
  );
  return ((filas ?? []) as { name: string }[]).map((c) => c.name);
}

/** Pausa las campañas en curso de la línea y devuelve sus nombres. Lanza si no se pudieron pausar. */
export async function frenarLineaPorSpam(lineId: string, s: Db = createAdminClient(), ahora = new Date()): Promise<string[]> {
  const linea = exigir(await s.from("profile_lines").select("id, label, rubro_id").eq("id", lineId).maybeSingle(), "leer la línea para el freno por spam") as
    | { id: string; label: string; rubro_id: string }
    | null;
  if (!linea) return [];
  const filas = exigir(
    await s
      .from("campaigns")
      .update({ status: "pausada", pause_reason: motivoPausaSpam(linea.label, ahora), paused_at: ahora.toISOString() })
      .eq("line_id", lineId)
      .eq("proveedor", "meta")
      .eq("status", "en_curso")
      .is("archived_at", null)
      .select("name"),
    `pausar por spam las campañas de la línea ${linea.label}`
  );
  const pausadas = ((filas ?? []) as { name: string }[]).map((c) => c.name);

  // La pausa ya está: si falla la marca o el aviso, queda en el registro del servidor y se sigue.
  const previo = await leerFreno(lineId, s).catch(() => null);
  const mismoFreno = frenoVigente(previo, ahora);
  // La lista sale de la base y no de la marca: dos avisos a la vez no se pisan.
  const enPausa = await enPausaPorSpam(lineId, s, ahora).catch(() => pausadas);
  // Si esta vez no se pausó nada, siguen las del freno anterior mientras el dueño no haya reanudado ninguna.
  const pendientes = enPausa.length || !previo ? enPausa : (await sinReanudar(lineId, previo, s).catch(() => true)) ? previo.pausadas : [];
  const freno: FrenoSpam = { at: ahora.toISOString(), label: linea.label, rubroId: linea.rubro_id, pausadas: pendientes };
  // De esta marca depende que nada automático salga por la línea: se insiste una vez.
  const marcar = () => anotar(s.from("system_settings").upsert({ key: PREFIJO_FRENO_SPAM + lineId, value: freno as any }, { onConflict: "key" }), "marcar el freno por spam de la línea");
  if (!(await marcar())) await marcar();

  // Se avisa una vez: los rechazos que siguen llegando de la misma tanda ya no encuentran nada en curso.
  if (!pausadas.length && (mismoFreno || enPausa.length)) return pausadas;
  try {
    const perfil = slugDeRubro(linea.rubro_id);
    const texto = `Línea ${linea.label}: Meta la limitó por spam.${pausadas.length ? ` Se pausó: ${pausadas.join(", ")}.` : " No había campañas en curso en esa línea."} Las reanudás vos, mejor pasadas ${HORAS_AVISO_SPAM} horas.`;
    await sendToDevices({ title: `Freno por spam · ${NOMBRE_PERFIL[perfil]}`, body: texto, url: `/salud?perfil=${perfil}`, tag: `freno-spam:${lineId}`, kind: "aviso", eventKey: `spam:${lineId}:${ahora.toISOString().slice(0, 13)}`, rubroId: linea.rubro_id });
  } catch (err) {
    console.error("[spam] No se pudo enviar el aviso:", err);
  }
  return pausadas;
}

/**
 * Para el motor, cuando Meta rechaza al enviar. Devuelve si la línea quedó frenada; nunca lanza: si no se pudo,
 * quien chocó queda «a revisar» y no primero en la cola, reintentando.
 */
export async function frenarAlEnviar(lineId: string, s: Db): Promise<boolean> {
  try {
    await frenarLineaPorSpam(lineId, s);
    return true;
  } catch (err) {
    console.error("[spam] No se pudo frenar la línea:", (err as Error)?.message ?? err);
    return false;
  }
}

/** La llamada rechazada por la línea no le cuenta como intento a la persona. */
export async function descontarIntento(s: Db, destinatarioId: string, intentos: number): Promise<void> {
  await anotar(
    s.from("campaign_contacts").update({ attempts: Math.max(intentos - 1, 0) }).eq("id", destinatarioId).eq("status", "pendiente").eq("attempts", intentos),
    "devolver el intento del destinatario frenado por spam"
  );
}

/** De qué línea salió un mensaje y cuándo. Campaña primero; si no, el chat. */
async function lineaDelEnvio(wamid: string, s: Db): Promise<{ lineId: string; salioAt: string | null } | null> {
  const [fila] = (exigir(await s.from("campaign_contacts").select("campaign_id, sent_at").eq("message_id", wamid).limit(1), "buscar el envío frenado por spam") ?? []) as {
    campaign_id: string;
    sent_at: string | null;
  }[];
  if (fila) {
    const c = exigir(await s.from("campaigns").select("line_id, proveedor").eq("id", fila.campaign_id).maybeSingle(), "leer la campaña frenada por spam") as { line_id: string | null; proveedor: string | null } | null;
    if (c?.proveedor === "wasender") return null;
    if (c?.line_id) return { lineId: c.line_id, salioAt: fila.sent_at };
  }
  const [msg] = (exigir(await s.from("messages").select("conversation_id, created_at").eq("external_message_id", wamid).is("duplicate_of", null).limit(1), "buscar el mensaje frenado por spam") ?? []) as {
    conversation_id: string;
    created_at: string;
  }[];
  if (!msg) return null;
  const conv = exigir(await s.from("conversations").select("line_id").eq("id", msg.conversation_id).maybeSingle(), "leer la línea del chat frenado por spam") as { line_id: string | null } | null;
  return conv?.line_id ? { lineId: conv.line_id, salioAt: msg.created_at } : null;
}

/** El 131048 que llega después, por el aviso de estado. Lanza si la base falla (Meta lo vuelve a mandar). */
export async function frenarPorAvisoDeSpam(wamid: string, rechazadoAt: string, s: Db): Promise<void> {
  const ahora = new Date();
  // Un aviso reenviado días después no dice nada de cómo está la línea hoy.
  if (ahora.getTime() - Date.parse(rechazadoAt) >= HORAS_AVISO_SPAM * 3_600_000) return;
  const envio = await lineaDelEnvio(wamid, s);
  if (!envio) return;
  // El eco de un envío anterior al freno no vuelve a parar lo que el dueño ya reanudó.
  const previo = await leerFreno(envio.lineId, s);
  if (previo && envio.salioAt && Date.parse(envio.salioAt) <= Date.parse(previo.at)) return;
  await frenarLineaPorSpam(envio.lineId, s, ahora);
}
