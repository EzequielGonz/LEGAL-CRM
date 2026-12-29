import { vistaPreviaDeMensaje } from "@/lib/audios/reglas";
import { perfilActivoApi } from "@/lib/perfil-activo";
import { NextResponse } from "next/server";
import { TRATAMIENTO_ATENCION } from "@/lib/captacion/reglas";
import { createAdminClient } from "@/lib/supabase/admin";
import { detainedContactIds } from "@/lib/detention";
import { etiquetaPenal } from "@/lib/juridico/marca-penal-vista";
import { esFiltroPenal, expresionFiltroPenal, MAX_CONTACTOS_PENALES_EN_FILTRO } from "@/lib/juridico/filtro-penal";
import { requireSession } from "@/lib/acceso/autorizacion";
import { textoBusquedaSeguro, textoParaTelefono } from "@/lib/busqueda";
import { AREAS_DE_PERFIL } from "@/lib/cartera-servidor";
import { rubroIdDe } from "@/lib/indicadores";
import { leerQuienesEsperan } from "@/lib/cifras/servidor";
import { sinChat, soloPidieronPersona, type PersonaQueEspera } from "@/lib/cifras";
import { esVistaDeLaListaUnica } from "@/lib/inbox/vista-inicial";
import { respuestaErrorInterno } from "@/lib/error-publico";
import { conTope } from "@/lib/cifras/memoria";
import { totalSinConteo } from "@/lib/inbox/total";
import { contar, exigir, FallaDeBase } from "@/lib/base/resultado";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 40;
/** Tope del conteo total (11/12): por debajo del límite de 8 s de la base, para que la lista nunca espere de más. */
const TOPE_CONTEO_MS = 3_000;

/**
 * Lista del Inbox (bloques 1.5 y 1.8): filtros, búsqueda, total y páginas
 * en el servidor, con el último mensaje y la atención de cada conversación.
 * 19/12: si una lectura de la base falla, la pantalla recibe un error (500), nunca una lista vacía.
 */
export async function GET(request: Request) {
  try {
    return await listarInbox(request);
  } catch (err) {
    return respuestaErrorInterno(err, "inbox");
  }
}

async function listarInbox(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const sp = new URL(request.url).searchParams;
  const page = Math.max(1, Number(sp.get("pagina")) || 1);
  const area = sp.get("area");
  // 17/11: «WhatsApp» se separa en oficial (Meta) y por QR (Wasender).
  const canalPedido = sp.get("canal");
  const via = canalPedido === "whatsapp_meta" ? "meta" : canalPedido === "whatsapp_wasender" ? "wasender" : null;
  const canal = via ? "whatsapp" : canalPedido;
  const atencion = sp.get("atencion");
  const q = textoBusquedaSeguro(sp.get("q"));
  // 21/10: cada perfil ve solo sus chats (antes se mezclaban en Jurídico).
  // 13/11: sin perfil ya no se cae en Jurídico; vale el último perfil usado.
  const perfil = await perfilActivoApi(sp.get("perfil"));
  if (!perfil) return NextResponse.json({ error: "Falta indicar el perfil." }, { status: 400 });
  const areasPerfil = AREAS_DE_PERFIL[perfil];
  const base = sp.get("base");
  const respuesta = sp.get("respuesta");

  const supabase = createAdminClient();

  // Opciones de los filtros: las bases cargadas del perfil.
  if (sp.get("opciones") === "1") {
    const bases = exigir(
      await supabase
        .from("imported_bases")
        .select("id, name, created_at")
        .in("area", areasPerfil)
        .is("archived_at", null)
        .gt("created_rows", 0)
        .order("created_at", { ascending: false })
        .limit(50),
      "inbox: opciones de bases"
    );
    return NextResponse.json({ bases: (bases ?? []).map((b: any) => ({ id: b.id, nombre: b.name, fecha: b.created_at })) });
  }

  const contactsSel = q || base ? "contacts!inner(full_name, phone, imported_base_id, qualification_data)" : "contacts(full_name, phone, imported_base_id, qualification_data)";
  const channelsSel = canal ? "channels!inner(type)" : "channels(type)";
  // 13/11: «esperan» y «tomados» miran el estado real del chat (igual que Hoy y la ficha), no la etiqueta de la oportunidad.
  // 19/12: «piden_persona» (la parte de «esperan» que pidió una persona) también sale de la lista única.
  const listaUnica = esVistaDeLaListaUnica(atencion);
  const porChat = listaUnica || atencion === "tomados";
  const oppInner = (atencion && atencion !== "detenidos" && !porChat) || !!respuesta;
  const oppSel = `opportunities${oppInner ? "!inner" : ""}(attention_state, capture_state, contact_state, attention_reason, attention_category)`;

  // 15/11: la lista pide ?sin_total=1 en las consultas periódicas que ya conocen el total de esos
  // filtros; así no se cuenta toda la tabla cada 15 segundos (el total vuelve como null).
  const sinTotal = sp.get("sin_total") === "1";
  let esperanSinChat: number | null = null;
  // Filtros que dependen de otra lectura: se resuelven antes de armar la lista y el conteo.
  let soloContactos: string[] | null = null;
  let soloChats: string[] | null = null;
  if (atencion === "detenidos") {
    // Vista secundaria (Etapa 3): conversaciones de contactos con detención vigente.
    const det = exigir(
      await supabase.from("contact_detentions").select("contact_id").eq("status", "vigente").not("contact_id", "is", null).limit(2000),
      "inbox: detenidos"
    );
    soloContactos = Array.from(new Set((det ?? []).map((d: any) => d.contact_id as string)));
  } else if (listaUnica) {
    // 05/12 · cifras únicas: la misma lista que «Esperan respuesta» en Hoy, Resumen, Perfiles y Activos
    // (te escribieron o pidieron una persona, sin repetir y sin descartes). Antes este filtro sumaba otra cosa.
    // 19/12 (auditoría, prioridad 5): «piden_persona» es la parte que pidió hablar con alguien, la misma que
    // cuenta el aviso «Piden hablar con alguien» de Hoy. La lectura es la del rubro del perfil activo.
    const rubroId = rubroIdDe(perfil);
    const { lista: todos } = rubroId ? await leerQuienesEsperan(rubroId, areasPerfil) : { lista: [] as PersonaQueEspera[] };
    // 19/12: una lectura caída no es «nadie espera»: se corta con error en vez de mostrar la lista vacía.
    if (todos === null) throw new FallaDeBase("inbox: quienes esperan respuesta", { message: "no se pudo leer la lista" });
    const lista = atencion === "piden_persona" ? soloPidieronPersona(todos) : todos;
    // 06/12 (revisión): quienes pidieron una persona sin chat entran en la cifra pero no en esta lista de chats;
    // se devuelve cuántos son para que la pantalla lo avise con un enlace a la lista completa.
    esperanSinChat = sinChat(lista);
    soloChats = Array.from(new Set((lista ?? []).map((e) => e.conversationId).filter(Boolean) as string[]));
  }
  const NINGUNO = "00000000-0000-0000-0000-000000000000";
  // 11/12 noche (orden 18): una consulta penal puede entrar por la línea de Civil (área civil, contacto marcado
  // «rama penal»). El filtro «Penal» trae las dos: las de área Penal y las de Civil con el contacto marcado.
  let exprPenal: string | null = null;
  if (esFiltroPenal(area, areasPerfil)) {
    const marcados = exigir(
      await supabase
        .from("contacts")
        .select("id")
        .eq("rubro_id", rubroIdDe(perfil) ?? NINGUNO)
        .eq("qualification_data->>rama", "penal")
        .limit(MAX_CONTACTOS_PENALES_EN_FILTRO),
      "inbox: filtro penal"
    );
    exprPenal = expresionFiltroPenal((marcados ?? []).map((c: { id: string }) => c.id));
  }
  /** Los mismos filtros para la lista y para su conteo. */
  const filtrar = (query: any) => {
    query = exprPenal ? query.or(exprPenal) : area && areasPerfil.includes(area) ? query.eq("area", area) : query.in("area", areasPerfil);
    if (base) query = query.eq("contacts.imported_base_id", base);
    if (respuesta === "respondieron") query = query.eq("opportunities.contact_state", "respondio");
    else if (respuesta === "sin_respuesta") query = query.neq("opportunities.contact_state", "respondio");
    if (canal) query = query.eq("channels.type", canal);
    if (via === "wasender") query = query.not("wasender_line_id", "is", null);
    else if (via === "meta") query = query.is("wasender_line_id", null);
    if (soloContactos) query = soloContactos.length ? query.in("contact_id", soloContactos) : query.eq("id", NINGUNO);
    else if (soloChats) query = soloChats.length ? query.in("id", soloChats) : query.eq("id", NINGUNO);
    else if (atencion === "tomados") query = query.eq("ai_enabled", false);
    else if (atencion && atencion !== "detenidos" && !listaUnica) query = query.eq("opportunities.attention_state", atencion);
    // Nombre, teléfono y valores de las columnas importadas de sus bases (0204).
    if (q) query = query.or(`full_name.ilike.%${q}%,phone.ilike.%${textoParaTelefono(q)}%,base_text.ilike.%${q}%`, { referencedTable: "contacts" });
    return query;
  };

  // 11/12 (velocidad): la lista y el conteo van por separado y en paralelo. Antes iban en la misma consulta y, con
  // la base ocupada, el conteo de todas las conversaciones hacía vencer la lista entera («statement timeout» del
  // 11/12 13:01). Ahora el conteo tiene tope: si tarda, la lista sale igual y el total se completa en la próxima.
  const listaQ = filtrar(
    supabase.from("conversations").select(`id, area, status, last_message_at, ai_enabled, contact_id, wasender_line_id, ${contactsSel}, ${channelsSel}, ${oppSel}`)
  )
    .order("last_message_at", { ascending: false, nullsFirst: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  // El conteo solo lleva las relaciones que filtran (las «!inner»), sin traer datos.
  const selConteo = ["id", q || base ? "contacts!inner(id)" : null, canal ? "channels!inner(id)" : null, oppInner ? "opportunities!inner(id)" : null].filter(Boolean).join(", ");
  const conteoP: Promise<number | null> = sinTotal
    ? Promise.resolve(null)
    : conTope(
        // 19/12: un conteo que falla queda sin total (null, nunca 0) y deja el motivo en el registro del servidor.
        Promise.resolve(filtrar(supabase.from("conversations").select(selConteo, { count: "exact", head: true }))).then((r: any) => {
          try {
            return contar(r, "inbox: conteo");
          } catch (e) {
            console.error(`[base] ${(e as Error).message}`);
            return null;
          }
        }),
        TOPE_CONTEO_MS,
        null
      );
  const [{ data, error }, contadas] = await Promise.all([listaQ, conteoP]);
  if (error) return respuestaErrorInterno(error, "inbox");
  const rows = (data ?? []) as any[];
  const ids = rows.map((r) => r.id);
  const [ultimos, detained] = await Promise.all([
    ids.length ? supabase.rpc("conversation_last_messages", { p_ids: ids }) : Promise.resolve({ data: [] as any[], error: null }),
    detainedContactIds(rows.map((r) => r.contact_id)),
  ]);
  const last = exigir(ultimos as { data: any; error: any }, "inbox: último mensaje");
  const lastById = new Map<string, any>(((last ?? []) as any[]).map((m) => [m.conversation_id, m]));
  // 13/11: si lo último que mandó la persona es un audio ya pasado a texto, la lista muestra lo que dijo.
  const conAudio = ((last ?? []) as any[]).filter((m) => m.message_type === "audio" && m.direction === "entrante").map((m) => m.conversation_id);
  const dichoPorChat = new Map<string, string>();
  if (conAudio.length) {
    const audios = exigir(
      await (supabase.from("messages") as any)
        .select("conversation_id, created_at, audio_texto")
        .in("conversation_id", conAudio)
        .eq("message_type", "audio")
        .eq("audio_texto_estado", "hecha")
        .order("created_at", { ascending: false })
        .limit(conAudio.length * 3),
      "inbox: audios pasados a texto"
    );
    for (const a of (audios ?? []) as any[]) {
      const lm = lastById.get(a.conversation_id);
      if (lm && !dichoPorChat.has(a.conversation_id) && Date.parse(a.created_at) === Date.parse(lm.created_at) && a.audio_texto) dichoPorChat.set(a.conversation_id, a.audio_texto);
    }
  }

  return NextResponse.json({
    page,
    pageSize: PAGE_SIZE,
    total: sinTotal ? null : contadas ?? totalSinConteo(page, PAGE_SIZE, rows.length),
    ...(listaUnica ? { esperanSinChat } : {}),
    items: rows.map((r) => {
      const opp = Array.isArray(r.opportunities) ? r.opportunities[0] : r.opportunities;
      const lm = lastById.get(r.id);
      const det = detained.get(r.contact_id);
      return {
        id: r.id,
        area: r.area,
        status: r.status,
        via: (r as any).wasender_line_id ? "wasender" : "meta",
        last_message_at: r.last_message_at,
        ai_enabled: r.ai_enabled,
        contact_name: r.contacts?.full_name ?? null,
        phone: r.contacts?.phone ?? null,
        channel_type: r.channels?.type ?? "whatsapp",
        last_message_preview: lm ? (dichoPorChat.has(r.id) ? vistaPreviaDeMensaje({ body: lm.body, audio_texto: dichoPorChat.get(r.id), audio_texto_estado: "hecha" }).slice(0, 90) : `${lm.direction === "saliente" ? "Vos: " : ""}${(lm.body ?? "").slice(0, 90)}`) : null,
        last_from_contact: lm ? lm.direction === "entrante" : false,
        attention_state: opp?.attention_state ?? null,
        // Etapa 3: la cola humana muestra el motivo en palabras (12.2).
        attention_reason: opp?.attention_reason ? (TRATAMIENTO_ATENCION as any)[opp.attention_reason]?.label ?? opp.attention_reason : null,
        // 10/12 (orden 18): la consulta penal que entra por Civil queda marcada en los datos del contacto.
        etiqueta_penal: etiquetaPenal(r.contacts?.qualification_data, r.area),
        detained: det ? (det.motive === "motivo_no_confirmado" ? "retenido" : "detenido") : null,
      };
    }),
  });
}
