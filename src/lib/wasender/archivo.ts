import { createAdminClient } from "@/lib/supabase/admin";
import { ATTACHMENT_MAX_BYTES } from "@/lib/adjuntos/modelo";
import { anotar, exigir } from "@/lib/base/resultado";
import { descifrar } from "@/lib/wasender/cifrado";
import { descifrarArchivo } from "@/lib/wasender/cliente";
import { lineaInterna } from "@/lib/wasender/lineas";

/**
 * Archivos de las líneas por QR (25/12). Para bajarlos hace falta el contenido cifrado que trae el aviso. Si la bajada
 * falla, se guarda ese contenido (solo lo lee el servidor) y el archivo se puede traer después: al abrirlo, con «Guardar
 * ahora» o solo, en el latido. Antes se tiraba y el archivo se perdía con una sola falla.
 */

type Db = ReturnType<typeof createAdminClient>;
type Linea = { id: string; api_key_cifrada: string | null };

/** El aviso con el que queda guardado el contenido cifrado, en `wasender_eventos`. */
const EVENTO = "archivo_pendiente";
/** Pasado este tiempo desde que se empezó, no se hace el segundo intento (la función del webhook tiene 60 s). */
export const TOPE_REINTENTO_MS = 15_000;

export class ArchivoMuyPesado extends Error {
  constructor() {
    super("El archivo supera el tamaño máximo.");
    this.name = "ArchivoMuyPesado";
  }
}

/** Enlace temporal del archivo ya descifrado por el proveedor (dura 1 hora). */
async function enlace(linea: Linea, claveId: string, contenido: Record<string, unknown>): Promise<string> {
  const apiKey = descifrar(linea.api_key_cifrada);
  if (!apiKey) throw new Error("La línea no tiene su clave guardada.");
  return descifrarArchivo(apiKey, { claveId, contenido });
}

/** Baja el archivo; si falla, prueba una vez más. */
export async function bajarArchivo(linea: Linea, claveId: string, contenido: Record<string, unknown>, esperaMs = 1_000): Promise<Uint8Array> {
  const inicio = Date.now();
  for (let intento = 0; ; intento++) {
    try {
      const res = await fetch(await enlace(linea, claveId, contenido), { signal: AbortSignal.timeout(20_000) });
      if (!res.ok) throw new Error(`Wasender devolvió ${res.status} al bajar el archivo.`);
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (bytes.byteLength > ATTACHMENT_MAX_BYTES) throw new ArchivoMuyPesado();
      return bytes;
    } catch (err) {
      if (intento > 0 || err instanceof ArchivoMuyPesado || Date.now() - inicio > TOPE_REINTENTO_MS) throw err;
      await new Promise((r) => setTimeout(r, esperaMs));
    }
  }
}

/** Guarda lo necesario para traer el archivo más tarde. No lanza: si falla, queda en el registro del servidor. */
export async function anotarArchivoPendiente(supabase: Db, linea: Linea, claveId: string, contenido: Record<string, unknown>): Promise<boolean> {
  return anotar(
    (supabase.from("wasender_eventos" as any) as any).insert({ linea_id: linea.id, evento: EVENTO, resultado: "procesado", detalle: "No se pudo bajar el archivo: se vuelve a intentar.", payload: { claveId, contenido } }),
    "guardar el archivo pendiente de wasender"
  );
}

/** Enlace para traer ahora el archivo de un mensaje que llegó por QR, o null si no quedó con qué bajarlo. */
export async function enlaceDeArchivoPendiente(supabase: Db, messageId: string): Promise<string | null> {
  const msg = exigir(await supabase.from("messages").select("external_message_id, metadata").eq("id", messageId).maybeSingle(), "leer el mensaje del archivo") as any;
  if (msg?.metadata?.proveedor !== "wasender" || !msg.external_message_id || !msg.metadata.wasender_line_id) return null;
  const evento = exigir(
    await (supabase.from("wasender_eventos" as any) as any)
      .select("payload")
      .eq("linea_id", msg.metadata.wasender_line_id)
      .eq("evento", EVENTO)
      .eq("payload->>claveId", msg.external_message_id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    "leer el archivo pendiente de wasender"
  ) as any;
  const contenido = evento?.payload?.contenido;
  if (!contenido || typeof contenido !== "object") return null;
  const linea = (await lineaInterna(msg.metadata.wasender_line_id, supabase)) as Linea | null;
  return linea ? enlace(linea, msg.external_message_id, contenido) : null;
}
