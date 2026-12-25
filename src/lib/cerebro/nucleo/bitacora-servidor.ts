/**
 * Bitácora común del Cerebro (orden 22) · servidor. Escribe y lee `cerebro_bitacora` con la
 * clave de servicio. Si la tabla todavía no existe (falta aplicar la migración 0709), no rompe:
 * avisa una vez en el registro y sigue. Nunca tira error hacia la pieza que anota.
 */
import { after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { RUBRO_IDS } from "@/lib/rubros";
import type { SlugPerfil } from "@/lib/marca";
import { AVISO_SIN_BITACORA, esAnotacionRepetida, faltaLaTabla, validarAnotacion, type AnotacionCerebro, type EntradaBitacora } from "./bitacora";

const COLUMNAS = "id, pieza, rol, rubro_id, que_hizo, que_aprendio, pendiente, referencia, created_at";
const ESPERA_MS = 3_000;

let avisado = false;
function avisarUnaVez(motivo: string) {
  if (avisado) return;
  avisado = true;
  console.warn(`[cerebro/bitacora] ${motivo}`);
}

function conTiempo<T>(p: PromiseLike<T>, ms = ESPERA_MS): Promise<T> {
  return Promise.race([Promise.resolve(p), new Promise<T>((_, rechazar) => setTimeout(() => rechazar(new Error("La base tardó demasiado.")), ms))]);
}

/**
 * Anota en la bitácora común. Devuelve `{ ok: false, aviso }` si la anotación no es válida o la
 * tabla no está; nunca tira error. Si la base ya tenía esa misma referencia única (índice de la
 * migración 0716), no anota otra vez y devuelve `{ ok: true, repetida: true }`.
 */
export async function anotarEnCerebro(a: AnotacionCerebro): Promise<{ ok: true; repetida?: boolean } | { ok: false; aviso: string }> {
  const v = validarAnotacion(a);
  if (!v.ok) return { ok: false, aviso: v.error };
  try {
    const { error } = await conTiempo(createAdminClient().from("cerebro_bitacora" as any).insert(v.fila as any));
    if (error && esAnotacionRepetida(error)) return { ok: true, repetida: true };
    if (error) {
      const aviso = faltaLaTabla(error) ? AVISO_SIN_BITACORA : `No se pudo anotar en la bitácora: ${error.message}`;
      avisarUnaVez(aviso);
      return { ok: false, aviso };
    }
    return { ok: true };
  } catch (e) {
    const aviso = `No se pudo anotar en la bitácora: ${e instanceof Error ? e.message : "error"}`;
    avisarUnaVez(aviso);
    return { ok: false, aviso };
  }
}

/**
 * Anota cuando la respuesta ya salió (con `after` de Next, así no demora a nadie). Fuera de un
 * pedido (un proceso suelto) anota igual, sin esperar. Nunca tira error.
 */
export function anotarAlTerminar(a: AnotacionCerebro): void {
  try {
    after(async () => {
      await anotarEnCerebro(a);
    });
  } catch {
    void anotarEnCerebro(a).catch(() => undefined);
  }
}

/**
 * Lo último de la bitácora, del más nuevo al más viejo. Con `perfil`: lo de ese rubro y lo general. Sin perfil, solo
 * lo general. `todosLosNegocios` es para las pantallas del dueño que muestran cada renglón con su negocio.
 * Con `hasta`: solo lo anotado hasta esa fecha. Sin la tabla devuelve `disponible: false` y el aviso.
 */
export async function leerBitacora(limite = 10, perfil: SlugPerfil | null = null, hasta: string | null = null, todosLosNegocios = false): Promise<{ disponible: boolean; entradas: EntradaBitacora[]; aviso?: string }> {
  const n = Math.max(1, Math.min(100, Math.round(limite)));
  try {
    let q = createAdminClient().from("cerebro_bitacora" as any).select(COLUMNAS).order("created_at", { ascending: false }).limit(n);
    if (perfil) q = q.or(`rubro_id.is.null,rubro_id.eq.${RUBRO_IDS[perfil]}`);
    else if (!todosLosNegocios) q = q.is("rubro_id", null);
    // Con `hasta` (Claude Code): solo lo anotado antes, así el contexto no cambia en toda la sesión.
    if (hasta && Number.isFinite(Date.parse(hasta))) q = q.lte("created_at", new Date(hasta).toISOString());
    const { data, error } = await conTiempo(q);
    if (error) {
      const aviso = faltaLaTabla(error) ? AVISO_SIN_BITACORA : `No se pudo leer la bitácora: ${error.message}`;
      avisarUnaVez(aviso);
      return { disponible: false, entradas: [], aviso };
    }
    return { disponible: true, entradas: (data ?? []) as unknown as EntradaBitacora[] };
  } catch (e) {
    const aviso = `No se pudo leer la bitácora: ${e instanceof Error ? e.message : "error"}`;
    avisarUnaVez(aviso);
    return { disponible: false, entradas: [], aviso };
  }
}
