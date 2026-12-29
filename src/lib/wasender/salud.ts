import { createAdminClient } from "@/lib/supabase/admin";
import { RUBRO_IDS } from "@/lib/rubros";
import type { ItemSalud } from "@/lib/salud/reglas";
import { limiteDiarioEfectivo } from "@/lib/wasender/ritmo";

/**
 * Líneas de Wasender en «Salud del sistema» (12/11). Antes una línea caída no
 * aparecía en ningún control: la campaña figuraba enviando y nadie se enteraba.
 */

export interface LineaParaSalud {
  id: string;
  rubro_id: string;
  nombre: string;
  estado: string | null;
  estado_at: string | null;
  habilitada: boolean;
  limite_diario: number | null;
  calentamiento_desde: string | null;
}

const NOMBRE_PERFIL: Record<string, string> = { juridico: "Jurídico", agencia_0km: "Autos 0 km", coberturas_medicas: "Coberturas médicas", marketing: "Marketing" };

/** El perfil de la línea, o null si su rubro no es ninguno conocido (antes caía en Jurídico y se mostraba como suya). */
export function slugDe(rubroId: string): string | null {
  return (Object.entries(RUBRO_IDS).find(([, id]) => id === rubroId)?.[0] as string | undefined) ?? null;
}

/** Un control por línea. Pura: se prueba sola. */
export function saludDeLineas(lineas: LineaParaSalud[], ahora: Date = new Date()): ItemSalud[] {
  return lineas.map((l) => {
    const slug = slugDe(l.rubro_id);
    // Sin perfil conocido: el control es «de todo el sistema» (sin `perfil`), así no se muestra como si fuera de Jurídico.
    const perfil = slug ? (NOMBRE_PERFIL[slug] ?? slug) : "Línea sin perfil asignado";
    const href = slug ? `/wasender?perfil=${slug}` : "/wasender";
    const clave = `wasender_${l.id}`;
    if ((l.estado ?? "") !== "connected") {
      const desde = l.estado_at ? ` desde el ${new Date(l.estado_at).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}` : "";
      const temporal = l.estado === "disconnected" && l.habilitada;
      return {
        clave,
        ...(slug ? { perfil: slug } : {}),
        estado: "rojo",
        titulo: `${perfil}: la línea de Wasender «${l.nombre}» está desconectada`,
        detalle: `No envía ni recibe${desde}. ${temporal ? "Los envíos siguen al recuperar la conexión." : "Verificá la sesión y volvé a vincular el número si hace falta."}`,
        accion: temporal ? "Ver línea" : "Conectar con QR",
        href,
      };
    }
    if (!l.habilitada) {
      return { clave, ...(slug ? { perfil: slug } : {}), estado: "amarillo", titulo: `${perfil}: la línea de Wasender «${l.nombre}» está conectada con los envíos apagados`, detalle: "Recibe mensajes, pero no sale nada por ella: ni el bot ni las campañas.", accion: "Prender los envíos", href };
    }
    const c = limiteDiarioEfectivo({ limiteDiario: l.limite_diario, calentamientoDesde: l.calentamiento_desde }, ahora);
    return {
      clave,
      ...(slug ? { perfil: slug } : {}),
      estado: "verde",
      titulo: `${perfil}: la línea de Wasender «${l.nombre}» está conectada`,
      detalle: c.porCalentamiento ? `Día ${c.dia} de calentamiento: hasta ${c.limite} mensajes de campaña por día.` : `Hasta ${c.limite} mensajes de campaña por día.`,
    };
  });
}

export async function leerSaludWasender(): Promise<ItemSalud[]> {
  const s = createAdminClient();
  const { data, error } = await (s.from("wasender_lineas" as any) as any)
    .select("id, rubro_id, nombre, estado, estado_at, habilitada, limite_diario, calentamiento_desde")
    .is("archivada_at", null)
    .order("created_at");
  // 20/12: un error de lectura no es «sin líneas»: se avisa (quien llama decide cómo mostrarlo).
  if (error) throw new Error(`No se pudieron leer las líneas de Wasender: ${error.message}`);
  const lineas = (data ?? []) as LineaParaSalud[];
  if (!lineas.length) return [];
  return saludDeLineas(lineas);
}
