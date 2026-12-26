import { createAdminClient } from "@/lib/supabase/admin";
import { FallaDeBase } from "@/lib/base/resultado";
import { setOpportunityState } from "@/lib/opportunities";
import { errorDeBase } from "@/lib/webhooks/recepcion";
import type { Area, ChannelType, SourceType } from "@/lib/supabase/database.types";
import { AREA_TO_RUBRO_ID, RUBRO_IDS } from "@/lib/rubros";

const UNIQUE_VIOLATION = "23505";

/**
 * Una lectura que falló no es «no existe» (25/12): con eso se abría otro contacto y otro chat, sin la detención ni el
 * dueño del anterior. Lanza; si puede andar en un rato es `FallaDeBase` y quien recibe pide el reintento.
 */
function leido<T>(r: { data: T; error: { code?: string; message?: string } | null }, contexto: string): T {
  if (r.error) throw errorDeBase(contexto, r.error as never);
  return r.data;
}

/**
 * Punto único de deduplicación: busca si ya existe un contacto con esta
 * identidad de canal (mismo wa_id / IGSID / PSID / email) o mismo teléfono,
 * y si no existe lo crea. Lo usan los webhooks de WhatsApp/Instagram/
 * Facebook, el endpoint de la landing y la importación de campañas.
 *
 * Nota sobre concurrencia: si dos mensajes casi simultáneos del mismo
 * teléfono nuevo llegan por canales distintos, ambos pueden pasar el
 * chequeo de "¿existe?" antes de que el otro termine de insertar. Por eso
 * los `insert` de acá confían en los constraints únicos de la base
 * (`idx_contacts_area_phone`, `contact_identities.unique(area, channel_type,
 * external_user_id)`) como última barrera, y si saltan, se recupera el
 * registro que ganó la carrera en vez de fallar.
 *
 * Devuelve `{ contact, created }` — `created` indica si este llamado generó
 * un contacto nuevo o reutilizó uno existente (lo usa el importador de
 * bases para reportar cuántos contactos son nuevos vs. duplicados).
 */
export async function findOrCreateContact({
  area,
  channelType,
  externalUserId,
  phone,
  email,
  fullName,
  source,
  channelId,
  campaignId,
}: {
  area: Area;
  channelType: ChannelType;
  externalUserId: string;
  phone?: string | null;
  email?: string | null;
  fullName?: string | null;
  source: SourceType;
  channelId?: string | null;
  campaignId?: string | null;
}) {
  const supabase = createAdminClient();

  // 1) ¿Ya existe esta identidad exacta (misma área + mismo canal + mismo id
  //    externo)? Se filtra por área porque una misma persona puede tener un
  //    caso Civil y otro Penal por separado: no se fusionan entre áreas.
  const duenio = await duenioDeLaIdentidad(area, channelType, externalUserId);
  if (duenio) return { contact: await contactoPorId(duenio), created: false };

  // 2) ¿Existe un contacto con el mismo teléfono llegado por otro canal?
  //    (evita duplicar a alguien que primero escribió por Instagram y
  //    después por WhatsApp, por ejemplo).
  if (phone) {
    const byPhone = leido(await supabase.from("contacts").select("*").eq("area", area).eq("phone", phone).maybeSingle(), "buscar el contacto por teléfono");
    if (byPhone) {
      const quien = await attachIdentity(byPhone.id, area, channelType, externalUserId);
      return { contact: quien === byPhone.id ? byPhone : await contactoPorId(quien), created: false };
    }
  }

  // 3) Contacto nuevo.
  //    rubro_id se pone explícito acá (en vez de confiar en el default de la
  //    columna, que apunta a Jurídico) para que un contacto que llega por el
  //    área de otro rubro quede bien clasificado desde el primer momento.
  const { data: created, error } = await supabase
    .from("contacts")
    .insert({
      area,
      rubro_id: AREA_TO_RUBRO_ID[area] ?? RUBRO_IDS.juridico,
      full_name: fullName ?? null,
      phone: phone ?? null,
      email: email ?? null,
      source,
      first_channel_id: channelId ?? null,
      campaign_id: campaignId ?? null,
    })
    .select()
    .single();

  if (error) {
    // Otro request ganó la carrera insertando el mismo teléfono para esta
    // área justo antes que este: recuperamos ese contacto en vez de fallar.
    if (error.code === UNIQUE_VIOLATION && phone) {
      const winner = leido(await supabase.from("contacts").select("*").eq("area", area).eq("phone", phone).maybeSingle(), "leer el contacto que ya estaba");
      if (!winner) throw new FallaDeBase("crear el contacto", error);
      const quien = await attachIdentity(winner.id, area, channelType, externalUserId);
      return { contact: quien === winner.id ? winner : await contactoPorId(quien), created: false };
    }
    throw errorDeBase("crear el contacto", error);
  }

  const quien = await attachIdentity(created.id, area, channelType, externalUserId).catch(async (err) => {
    // 25/12: sin teléfono ni identidad nadie lo vuelve a encontrar: el reintento crea otro. Con teléfono, encuentra este.
    if (!phone) await archivarSobrante(created.id, "Contacto a medias: no se pudo guardar su identidad. El mensaje vuelve a entrar en otro contacto.");
    throw err;
  });
  if (quien !== created.id) {
    // Dos primeros mensajes a la vez de alguien sin teléfono (Instagram o Facebook): vale el que ganó.
    await archivarSobrante(created.id, "Contacto repetido: dos primeros mensajes a la vez. La conversación sigue en el otro.");
    return { contact: await contactoPorId(quien), created: false };
  }
  return { contact: created, created: true };
}

/** De qué contacto es esa identidad de canal; null si todavía no existe. */
async function duenioDeLaIdentidad(area: Area, channelType: ChannelType, externalUserId: string): Promise<string | null> {
  const identidad = leido(
    await createAdminClient().from("contact_identities").select("contact_id").eq("area", area).eq("channel_type", channelType).eq("external_user_id", externalUserId).maybeSingle(),
    "buscar la identidad del contacto"
  );
  return identidad?.contact_id ?? null;
}

async function contactoPorId(id: string) {
  const contacto = leido(await createAdminClient().from("contacts").select("*").eq("id", id).maybeSingle(), "leer el contacto");
  if (!contacto) throw new Error("La identidad apunta a un contacto que no existe.");
  return contacto;
}

/**
 * El contacto vacío que quedó de más no se borra: su oportunidad se cierra con el motivo, así no figura como gente por
 * atender. Si falla queda en el registro: el mensaje de la persona no se frena por esto.
 */
async function archivarSobrante(contactId: string, motivo: string) {
  try {
    const supabase = createAdminClient();
    leido(await supabase.from("contacts").update({ notes: motivo }).eq("id", contactId), "anotar el contacto repetido");
    const oportunidades = leido(await supabase.from("opportunities").select("id").eq("contact_id", contactId), "leer la oportunidad del contacto repetido") ?? [];
    for (const o of oportunidades) {
      await setOpportunityState({ opportunityId: o.id, dimension: "captacion", field: "capture_state", value: "perdido", actor: "sistema", reason: motivo, extra: { capture_reason: motivo } });
    }
  } catch (err) {
    console.error(`[contactos] No se pudo archivar el contacto repetido ${contactId}:`, (err as Error)?.message ?? err);
  }
}

/** Asocia la identidad y devuelve de qué contacto quedó: si otro pedido la registró primero, el de ese. */
async function attachIdentity(
  contactId: string,
  area: Area,
  channelType: ChannelType,
  externalUserId: string
): Promise<string> {
  const supabase = createAdminClient();
  const { error } = await supabase.from("contact_identities").insert({
    contact_id: contactId,
    area,
    channel_type: channelType,
    external_user_id: externalUserId,
  });
  if (!error) return contactId;
  if (error.code !== UNIQUE_VIOLATION) throw errorDeBase("asociar la identidad del contacto", error);
  const duenio = await duenioDeLaIdentidad(area, channelType, externalUserId);
  if (!duenio) throw new FallaDeBase("asociar la identidad del contacto", error);
  return duenio;
}

/** Busca o crea la conversación activa de un contacto para un canal dado. */
export async function findOrCreateConversation({
  contactId,
  channelId,
  area,
}: {
  contactId: string;
  channelId: string;
  area: Area;
}) {
  const supabase = createAdminClient();

  const buscar = async () => leido(await supabase.from("conversations").select("*").eq("contact_id", contactId).eq("channel_id", channelId).maybeSingle(), "buscar la conversación");
  const existing = await buscar();

  if (existing) return existing;

  const { data: created, error } = await supabase
    .from("conversations")
    .insert({ contact_id: contactId, channel_id: channelId, area })
    .select()
    .single();

  if (error) {
    if (error.code === UNIQUE_VIOLATION) {
      const winner = await buscar();
      if (winner) return winner;
      throw new FallaDeBase("crear la conversación", error);
    }
    throw errorDeBase("crear la conversación", error);
  }

  return created;
}
