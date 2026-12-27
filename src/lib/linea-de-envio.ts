/**
 * Por qué línea de Meta sale un envío automático (25/12, orden del dueño: «que salga por la linea nueva que tengamos
 * activa»). Con la línea del chat activa sale por esa. Si está apagada o el chat se quedó sin línea, sale por la única
 * línea activa que responde con el bot del mismo perfil y la misma área (Penal comparte la de Civil). Si no hay
 * ninguna o hay más de una, no sale. La línea de Penal está en desuso (orden 18): no cuenta como nueva.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { anotar, exigir, FallaDeBase } from "@/lib/base/resultado";
import { areaDeEntradaMeta, esLineaPenal } from "@/lib/juridico/linea-unica";
import { profileIdForArea, type ProfileLine } from "@/lib/profiles";
import { claveMetaDelArea } from "@/lib/wasender/equivalencias";
import { salidaDeConversacion } from "@/lib/wasender/proveedor";

type Db = ReturnType<typeof createAdminClient>;
type Chat = { area: string; line_id: string | null };

/** Lo que espera un automático de citas sin línea antes de volver a mirar. */
export const ESPERA_SIN_LINEA_MS = 15 * 60_000;

/** `line: null` = la conexión de siempre del área: el chat no tiene línea y no hay una apagada de por medio. */
export type LineaDeEnvio = { ok: true; line: ProfileLine | null } | { ok: false; motivo: string };

/** Lanza `FallaDeBase` si no se pudieron leer las líneas: no se envía y se reintenta. */
export async function lineaDeEnvio(
  chat: Chat,
  supabase: Db,
  opts: {
    rubroId?: string;
    /** Contestar a un chat sin línea sigue por la conexión de siempre, aunque haya otra cargada. */
    conexionDeSiempre?: boolean;
  } = {}
): Promise<LineaDeEnvio> {
  const rubroId = opts.rubroId ?? profileIdForArea(chat.area as ProfileLine["area"]);
  const area = areaDeEntradaMeta(chat.area);
  const lineas = (exigir(await supabase.from("profile_lines").select("*").order("created_at"), "leer las líneas del perfil") ?? []) as ProfileLine[];
  const actual = chat.line_id ? lineas.find((l) => l.id === chat.line_id) : undefined;
  if (actual) {
    if (actual.rubro_id !== rubroId) {
      return { ok: false, motivo: `La conversación está asociada a una línea de otro perfil («${actual.label}»): no se envía hasta corregir la asociación.` };
    }
    if (areaDeEntradaMeta(actual.area) !== area) {
      return { ok: false, motivo: `La línea de la conversación («${actual.label}») es de otra área: no se envía hasta corregir la asociación.` };
    }
    if (actual.active) return { ok: true, line: actual };
  }
  const delArea = lineas.filter((l) => l.rubro_id === rubroId && areaDeEntradaMeta(l.area) === area);
  if (!actual) {
    // Sin línea en el chat y sin ninguna cargada para el área, todo sigue como antes. Nunca por una apagada.
    const deSiempre = lineas.filter((l) => l.credential_key === claveMetaDelArea(area));
    const apagada = deSiempre.length > 0 && !deSiempre.some((l) => l.active);
    if (!apagada && (opts.conexionDeSiempre || !delArea.length)) return { ok: true, line: null };
  }
  const nuevas = delArea.filter((l) => l.active && l.answers_with_agent && !esLineaPenal(l));
  if (nuevas.length === 1) return { ok: true, line: nuevas[0] };
  const antes = actual ? `La línea de la conversación («${actual.label}») está desactivada. ` : "";
  return {
    ok: false,
    motivo: nuevas.length
      ? `${antes}Hay más de una línea posible para esta conversación: asignale su línea antes de seguir.`
      : `${antes}Falta una línea activa del perfil para esta conversación: queda pendiente.`,
  };
}

/**
 * 26/12 (lineas-06): la línea por la que se contestaría tiene destildado «Agente», o `null` si el bot puede contestar.
 * Vale la línea por la que se va a salir: con la del chat apagada sale por la nueva, que responde con el bot (orden 44).
 * Un chat sin línea sale por la conexión de siempre del área. Pura.
 */
export function lineaSinAgente<L extends Pick<ProfileLine, "id" | "active" | "answers_with_agent" | "credential_key">>(chat: Chat, lineas: L[]): L | null {
  const actual = chat.line_id ? lineas.find((l) => l.id === chat.line_id) : undefined;
  const clave = claveMetaDelArea(areaDeEntradaMeta(chat.area));
  const sale = actual ? (actual.active ? actual : undefined) : lineas.find((l) => l.active && l.credential_key === clave);
  return sale && sale.answers_with_agent === false ? sale : null;
}

/** Lo mismo para un chat de la base. Las líneas por QR tienen su propio interruptor. Lanza si no se pudo leer. */
export async function lineaSinAgenteDelChat(chat: Chat & { id: string; channels?: { type: string } | null }, supabase: Db): Promise<ProfileLine | null> {
  if (chat.channels && chat.channels.type !== "whatsapp") return null;
  const lineas = (exigir(await supabase.from("profile_lines").select("*"), "leer si la línea contesta con el bot") ?? []) as ProfileLine[];
  const linea = lineaSinAgente(chat, lineas);
  if (!linea || (await salidaDeConversacion(chat.id, supabase)).proveedor === "wasender") return null;
  return linea;
}

type ChatConCanal = { id: string; line_id: string | null; channels?: { type: string } | null };

/**
 * El chat queda en la línea por la que sale y el cambio se anota, igual que al entrar un mensaje. Se llama justo antes
 * de enviar. Si no se pudo guardar, o el chat cambió de línea mientras tanto, lanza `FallaDeBase`. Los chats que no son
 * de WhatsApp no llevan línea.
 */
export async function pasarChatALinea(chat: ChatConCanal, lineaId: string, supabase: Db): Promise<void> {
  if (chat.line_id === lineaId || (chat.channels && chat.channels.type !== "whatsapp")) return;
  const cambio = supabase.from("conversations").update({ line_id: lineaId }).eq("id", chat.id);
  const filas = exigir(await (chat.line_id ? cambio.eq("line_id", chat.line_id) : cambio.is("line_id", null)).select("id"), "pasar el chat a la línea nueva");
  if (!(filas as unknown[] | null)?.length) throw new FallaDeBase("pasar el chat a la línea nueva", { message: "el chat cambió mientras tanto" });
  if (!chat.line_id) return;
  await anotar(
    (supabase.from("ops_change_log" as any) as any).insert({
      actor: "sistema",
      action: "cambio_de_linea",
      target: `conversations:${chat.id}`,
      before: { linea: chat.line_id },
      after: { linea: lineaId },
    }),
    `envío: anotar el cambio de línea del chat ${chat.id}`
  );
}

/** Para los automáticos que salen fuera de los motores: con qué clave salen y cómo pasar el chat antes de enviar. */
export async function claveDeEnvio(
  chat: Chat & { id: string; profile_lines?: { credential_key: string; active: boolean } | null },
  supabase: Db,
  opts: { conexionDeSiempre: boolean }
): Promise<{ ok: true; clave: string | null; pasar: () => Promise<void> } | { ok: false; motivo: string }> {
  const nada = async () => {};
  if (chat.profile_lines?.active) return { ok: true, clave: chat.profile_lines.credential_key, pasar: nada };
  const r = await lineaDeEnvio(chat, supabase, opts);
  if (!r.ok) return r;
  const line = r.line;
  return { ok: true, clave: line?.credential_key ?? null, pasar: line ? () => pasarChatALinea(chat, line.id, supabase) : nada };
}

/**
 * Meta deja el texto libre por número: ¿la persona escribió por otro que el que se va a usar? Si el mensaje no dice por
 * cuál entró (o falta la variable de la línea), no se sabe y se sigue como siempre.
 */
export function entroPorOtroNumero(metadata: Record<string, unknown> | null | undefined, area: string, linea: { credential_key: string } | null): boolean {
  const entro = String(metadata?.phone_number_id ?? "").trim();
  const clave = linea?.credential_key ?? claveMetaDelArea(areaDeEntradaMeta(area));
  const sale = process.env[`${clave}_PHONE_NUMBER_ID`]?.trim();
  return !!entro && !!sale && entro !== sale;
}
