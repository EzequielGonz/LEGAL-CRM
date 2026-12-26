import { createAdminClient } from "@/lib/supabase/admin";
import { normalizePhoneAR } from "@/lib/phone";
import { findOrCreateContact } from "@/lib/contacts";
import type { ScrapedPlace } from "./google-places";
import { ensureLead } from "./leads";
import { anotar, exigir } from "@/lib/base/resultado";
import { leerTodasLasPaginas } from "@/lib/cifras/paginar";
import { conReintento } from "./reintento";

export interface ImportScrapeSummary {
  base_id: string;
  total: number;
  creados: number;
  duplicados: number;
  invalidos: number;
  new_contact_ids: string[];
}

/** Cada cuántos negocios se guardan sus filas. */
const FILAS_POR_TANDA = 10;
const MOTIVO_SIN_GUARDAR = "No se pudo crear el contacto por una falla del sistema. Los datos del negocio quedaron en esta fila.";

type FilaNegocio = { status: "creado" | "duplicado" | "invalido"; error: string | null; contact_id: string | null };

function datosDelNegocio(place: ScrapedPlace) {
  return {
    nombre: place.name,
    telefono: place.phone,
    direccion: place.address,
    sitio_web: place.website,
    rating: place.rating,
    cantidad_resenas: place.ratingCount,
    categorias: place.types.join(", "),
    google_place_id: place.placeId,
  };
}

/** Todas las filas de una base, en orden (25/12: de a mil, que es lo máximo que entrega la base por pedido). Lanza si falla. */
export async function filasDeLaBase(baseId: string): Promise<{ row_number: number; status: string; raw_data: any; error: string | null }[]> {
  const supabase = createAdminClient();
  const { filas } = await leerTodasLasPaginas<any>(
    (desde, hasta) => supabase.from("imported_base_rows").select("row_number, status, raw_data, error").eq("base_id", baseId).order("row_number").order("id").range(desde, hasta),
    { tope: Number.MAX_SAFE_INTEGER }
  );
  return filas;
}

/**
 * Vuelca los negocios encontrados por el scraper de Google Maps como una
 * "base importada" más (misma tabla `imported_bases`/`imported_base_rows`
 * que ya usan las bases de Excel/CSV) — así se reutiliza toda la vista de
 * detalle, la planilla, el borrado y la creación de campañas desde
 * contactos seleccionados, sin duplicar nada de eso.
 *
 * Deduplicación en DOS niveles, para que un negocio nunca entre dos veces
 * aunque se repita la misma búsqueda otro día:
 *  1. Por `place_id` de Google (tabla `scraped_places`): si ese lugar
 *     exacto ya apareció en cualquier corrida anterior, se marca
 *     "duplicado" al toque, tenga o no teléfono. Esto es lo que garantiza
 *     que buscar "restaurantes en Vicente López" el lunes y de nuevo el
 *     miércoles nunca traiga los mismos negocios dos veces.
 *  2. Por teléfono dentro del rubro Marketing (la misma lógica que ya usa
 *     `findOrCreateContact` en toda la app): si el teléfono ya es un
 *     contacto de Marketing por otra vía, se reutiliza ese contacto en vez
 *     de crear uno nuevo.
 */
export async function importScrapedPlaces({
  rubroBuscado,
  zona,
  places,
  baseId = null,
  extraccionId = null,
}: {
  rubroBuscado: string;
  zona: string;
  places: ScrapedPlace[];
  /** «Extraer negocios» (16/10): todas las zonas van a la misma base. */
  baseId?: string | null;
  extraccionId?: string | null;
}): Promise<ImportScrapeSummary> {
  const supabase = createAdminClient();

  let base: any = null;
  let filaInicial = 0;
  if (baseId) {
    // 25/12: la búsqueda ya se pagó; una falla pasajera de la base no puede tirar todo lo que trajo.
    const { data } = await conReintento(() => supabase.from("imported_bases").select("*").eq("id", baseId).single());
    base = data;
    const { count } = await conReintento(() => supabase.from("imported_base_rows").select("id", { count: "exact", head: true }).eq("base_id", baseId));
    filaInicial = count ?? 0;
  } else {
    const { data, error: baseError } = await conReintento(() =>
      supabase
        .from("imported_bases")
        .insert({
          area: "marketing",
          name: `${rubroBuscado} en ${zona}`,
          source_label: "Google Maps",
          file_name: null,
          total_rows: places.length,
        })
        .select()
        .single()
    );
    if (baseError || !data) {
      throw new Error(`No se pudo registrar la corrida de captación: ${baseError?.message}`);
    }
    base = data;
  }
  if (!base) throw new Error("No se encontró la base de la extracción.");

  let creados = 0;
  let duplicados = 0;
  let invalidos = 0;
  const newContactIds: string[] = [];
  // Filas que todavía no se guardaron. Se guardan de a tandas: si algo corta el recorrido, lo anterior ya quedó.
  let pendientes: Record<string, unknown>[] = [];
  const guardarFilas = async () => {
    if (!pendientes.length) return null;
    const { error } = await conReintento(() => supabase.from("imported_base_rows").insert(pendientes as any));
    if (!error) pendientes = [];
    return error;
  };

  for (let i = 0; i < places.length; i++) {
    const place = places[i];
    let intento = 0;
    // 25/12: cada negocio por separado, con un reintento. Si no se pudo, igual queda su fila con los datos y el motivo.
    const { fila, error } = await conReintento(() =>
      procesar(place, ++intento).then(
        (fila) => ({ fila, error: null }),
        (e: Error) => ({ fila: null, error: { message: e?.message ?? String(e) } })
      )
    );
    if (error) console.error(`[marketing] No se pudo guardar un negocio en la base ${base.id}: ${error.message}`);
    const lista = fila ?? { status: "invalido", error: MOTIVO_SIN_GUARDAR, contact_id: null };
    if (lista.status === "creado") {
      creados++;
      newContactIds.push(lista.contact_id!);
    } else if (lista.status === "duplicado") duplicados++;
    else invalidos++;
    pendientes.push({ base_id: base.id, row_number: filaInicial + i + 1, raw_data: datosDelNegocio(place), ...lista });
    if (pendientes.length >= FILAS_POR_TANDA) await guardarFilas();
  }

  async function procesar(place: ScrapedPlace, intento: number): Promise<FilaNegocio> {
    // Nivel 1: ¿ya vimos este lugar exacto en cualquier corrida anterior?
    const seen = exigir(
      await supabase.from("scraped_places").select("contact_id").eq("area", "marketing").eq("place_id", place.placeId).maybeSingle(),
      "buscar si el negocio ya se había encontrado"
    );
    if (seen) return { status: "duplicado", error: "Ya se había encontrado en una búsqueda anterior", contact_id: seen.contact_id };

    const { phone } = normalizePhoneAR(place.phone ?? "");

    if (!phone) {
      await supabase
        .from("scraped_places")
        .upsert(
          { area: "marketing", place_id: place.placeId, contact_id: null, base_id: base.id },
          { onConflict: "area,place_id", ignoreDuplicates: true }
        );
      return { status: "invalido", error: "Sin teléfono publicado en Google Maps", contact_id: null };
    }

    // Nivel 2: dedup por teléfono dentro de Marketing (misma lógica que el
    // resto del sistema usa para cualquier contacto nuevo, incluye asociar
    // la identidad de WhatsApp = teléfono).
    const { contact, created: creadoAhora } = await findOrCreateContact({
      area: "marketing",
      channelType: "whatsapp",
      externalUserId: phone,
      phone,
      fullName: place.name,
      source: "google_maps",
      channelId: null,
      campaignId: null,
    });

    // El primer intento pudo crear el contacto y fallar después: sigue siendo nuevo.
    const created =
      creadoAhora ||
      (intento > 1 && contact.source === "google_maps" && !contact.imported_base_id && Date.now() - Date.parse(contact.created_at) < 2 * 60_000);

    if (created) {
      // 19/12 (plan de errores de Supabase): la búsqueda ya se pagó; lanzar acá haría que quien llama
      // reencole y vuelva a pagar. Se reintenta una vez y, si sigue fallando, queda en el registro del servidor.
      await anotar(
        conReintento(() =>
          supabase
            .from("contacts")
            .update({
              imported_base_id: base.id,
              qualification_data: {
                direccion: place.address,
                sitio_web: place.website,
                rating: place.rating,
                rubro_buscado: rubroBuscado,
                zona_buscada: zona,
              },
            })
            .eq("id", contact.id)
        ),
        `asociar el contacto ${contact.id} a la base ${base.id}`
      );
      // 21/10: la oportunidad se crea antes de conocer la base; se la asocia acá
      // para que la tarjeta del perfil y Prospectos cuenten la base extraída.
      await anotar(
        conReintento(() => supabase.from("opportunities").update({ imported_base_id: base.id }).eq("contact_id", contact.id).is("imported_base_id", null)),
        `asociar la oportunidad del contacto ${contact.id} a la base ${base.id}`
      );
    }

    // Lead de Marketing: queda "pendiente de análisis" y el cron lo analiza solo.
    if (created) {
      try {
        await ensureLead({
          contactId: contact.id,
          sourceKind: "scraper",
          sourceDetail: `Google Maps · ${rubroBuscado} en ${zona}`,
          placeId: place.placeId,
          website: place.website,
          mapsData: {
            rating: place.rating,
            ratingCount: place.ratingCount,
            photosCount: place.extra.photosCount,
            verified: place.extra.verified,
            hasHours: place.extra.hasHours,
            businessStatus: place.extra.businessStatus,
            categories: place.types,
            address: place.address,
            description: place.extra.description,
            facebook: place.extra.facebook,
            instagram: place.extra.instagram,
            email: place.extra.email,
            mapsUrl: place.extra.mapsUrl,
            rubro_buscado: rubroBuscado,
            zona_buscada: zona,
          },
          // Extraer negocios: sin análisis previo al contacto (se hace al aceptar).
          extra: extraccionId ? { analysis_status: "no_iniciado", extraction_id: extraccionId } : {},
        });
      } catch (err) {
        console.error("[marketing] No se pudo crear el lead del negocio:", err);
      }
    }

    await supabase
      .from("scraped_places")
      .upsert(
        { area: "marketing", place_id: place.placeId, contact_id: contact.id, base_id: base.id },
        { onConflict: "area,place_id", ignoreDuplicates: true }
      );
    return { status: created ? "creado" : "duplicado", error: null, contact_id: contact.id };
  }

  const rowsError = await guardarFilas();
  if (rowsError) throw new Error(`No se pudo guardar el detalle de la búsqueda: ${rowsError.message}`);

  await supabase
    .from("imported_bases")
    .update(
      baseId
        ? {
            total_rows: (base.total_rows ?? 0) + places.length,
            created_rows: (base.created_rows ?? 0) + creados,
            duplicate_rows: (base.duplicate_rows ?? 0) + duplicados,
            invalid_rows: (base.invalid_rows ?? 0) + invalidos,
          }
        : { created_rows: creados, duplicate_rows: duplicados, invalid_rows: invalidos }
    )
    .eq("id", base.id);

  return {
    base_id: base.id,
    total: places.length,
    creados,
    duplicados,
    invalidos,
    new_contact_ids: newContactIds,
  };
}
