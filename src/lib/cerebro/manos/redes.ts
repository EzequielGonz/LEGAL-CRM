/**
 * Mano del Cerebro sobre las redes (12/12): parte pura, sin base ni red.
 *
 * El Cerebro solo PROGRAMA piezas que ya existen en la cola de Contenido de cada marca y que ya pasaron sus
 * controles (estado «lista»). No genera imágenes ni videos, no escribe textos nuevos y nunca toca la bio ni
 * el botón de los perfiles: su lado del servidor no importa ningún módulo de perfiles.
 *
 * Una pieza se puede programar sola si:
 *  - es del rubro de la orden (rubros separados: la cuenta de una marca nunca publica contenido de otra);
 *  - va a Instagram o Facebook como post, carrusel, historia o reel. Los reels (video, 12/12: «que prueben todo
 *    para hacernos virales») salen solo con el «sí» del auditor de marca y del de riesgo del comité de
 *    auditoría y las reglas del dueño (personajes animados, sin caras reales ni carteles, voz rioplatense,
 *    gancho al segundo 1, sin cifras inventadas: `problemaDeReel` del arnés);
 *  - sus imágenes y videos son los que arma el panel para esa misma pieza (`/piezas/<id>/<n>.png|mp4`): un
 *    archivo de otro origen puede traer caras reales: no sale solo;
 *  - el texto pasa el arnés (`problemaDeTexto`: sin promesas, sin cifras sin fuente, sin marcas prohibidas)
 *    y no nombra otra de las marcas.
 *
 * Horario: dos lugares por día (11 y 18, hora de Argentina), de lunes a sábado, dentro del horario del
 * arnés, como mucho `ARNES.publicacionesPorDia` por día en cada red de la marca (12/12), con una hora de margen.
 */
import { ARNES, problemaDeReel, problemaDeTexto, type AprobacionReel } from "@/lib/oficina/empresa/arnes";
import { MARCAS, SLUGS_PERFIL, type SlugPerfil } from "@/lib/marca";
import { RUBRO_IDS } from "@/lib/rubros";

/** Horas (Argentina) en que el Cerebro deja las publicaciones. Las dos entran en el horario del arnés. */
export const HORAS_PUBLICACION = [11, 18] as const;
/** Margen mínimo entre ahora y la publicación (para revisar o cancelar en Metricool). */
export const MINUTOS_DE_MARGEN = 60;
/** Días hacia adelante en que se buscan lugares libres. */
export const DIAS_HACIA_ADELANTE = 8;
/** Dos publicaciones de la misma marca no van a menos de esto. */
const HORAS_ENTRE_PUBLICACIONES = 3;

const FORMATOS_AUTOMATICOS = ["post", "carrusel", "historia", "video"] as const;
const CANALES_AUTOMATICOS = ["instagram", "facebook"] as const;

export interface PiezaCola {
  id: string;
  rubro_id: string;
  canal: string;
  formato: string;
  titulo: string | null;
  texto: string;
  media: unknown;
}

/** Nombres que identifican a cada marca en un texto (para que ninguna publique el nombre de otra). */
const NOMBRES_DE_MARCA: Record<SlugPerfil, RegExp> = {
  juridico: /estudio jur[ií]dico vita|\bVITA\b/,
  coberturas_medicas: /compar[aá] tu obra social/i,
  agencia_0km: /automotores kocos/i,
  marketing: /kocos marketing/i,
};

/** La marca ajena que nombra un texto, o null. */
export function marcaAjena(texto: string, rubro: SlugPerfil): string | null {
  for (const s of SLUGS_PERFIL) {
    if (s !== rubro && NOMBRES_DE_MARCA[s].test(texto)) return MARCAS[s].nombre;
  }
  return null;
}

const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Motivo por el que una pieza no se programa sola, o null si puede. `base` es la dirección pública del panel.
 * `reel`: la aprobación del comité para esa pieza (solo los reels la necesitan).
 */
export function problemaDePieza(p: PiezaCola, rubro: SlugPerfil, base: string | null, reel: AprobacionReel | null = null): string | null {
  if (p.rubro_id !== RUBRO_IDS[rubro]) return "La pieza es de otro rubro: cada marca publica solo lo suyo.";
  if (!(CANALES_AUTOMATICOS as readonly string[]).includes(p.canal)) return "Solo se programan solas las piezas de Instagram y Facebook.";
  const esReel = p.formato === "video";
  if (esReel) {
    const r = problemaDeReel(reel);
    if (r) return r;
  }
  if (!(FORMATOS_AUTOMATICOS as readonly string[]).includes(p.formato)) return "Formato que no se programa solo.";
  const media = Array.isArray(p.media) ? (p.media as { tipo?: unknown; ref?: unknown; alt?: unknown }[]) : [];
  if (!media.length) return esReel ? "El reel no tiene video." : "La pieza no tiene imagen.";
  const propia = new RegExp(`^https://[^/]+/piezas/${escapar(p.id)}/\\d+\\.${esReel ? "(png|mp4)" : "png"}$`);
  for (const m of media) {
    if (m?.tipo !== "imagen" && !(esReel && m?.tipo === "video")) return "La pieza trae un video o un archivo que no es imagen: se mira a ojo.";
    const ref = typeof m.ref === "string" ? m.ref : "";
    if (!propia.test(ref) || (base && !ref.startsWith(`${base}/`))) return "La imagen o el video no los armó el panel para esta pieza (puede tener caras reales): se mira a ojo.";
    if (typeof m.alt !== "string" || !m.alt.trim()) return "Una imagen no tiene texto alternativo.";
  }
  const texto = `${p.titulo ?? ""}\n${p.texto ?? ""}`;
  const arnes = problemaDeTexto(texto, rubro);
  if (arnes) return arnes;
  const ajena = marcaAjena(texto, rubro);
  if (ajena) return `El texto nombra otra marca (${ajena}): rubros separados.`;
  return null;
}

/**
 * Un destino de Metricool sirve para el rubro solo si es suyo: si la misma marca de Metricool figura en otro
 * rubro, la cuenta podría publicar contenido ajeno y no se usa.
 */
export function destinoExclusivo(destino: string | null, rubro: SlugPerfil, destinosPorRubro: Partial<Record<SlugPerfil, (string | null)[]>>): boolean {
  if (!destino) return false;
  return !SLUGS_PERFIL.some((s) => s !== rubro && (destinosPorRubro[s] ?? []).includes(destino));
}

/** Cuántas puede programar hoy el Cerebro en una red de una marca (por las que ya programó hoy en esa red). */
export function cupoDePublicacion(publicacionesHoy: number): number {
  return Math.max(0, ARNES.publicacionesPorDia - Math.max(0, publicacionesHoy));
}

const diaAr = (t: number) => new Date(t - 3 * 3600_000).toISOString().slice(0, 10);

/**
 * Hasta `cantidad` horarios libres (ISO, UTC) para la marca: lunes a sábado a las 11 o a las 18 de Argentina,
 * con una hora de margen, sin pasar `porDia` publicaciones por día (contando las ya programadas o publicadas,
 * `ocupados`) y a no menos de tres horas de otra publicación de la marca.
 */
export function horariosLibres(cantidad: number, ocupados: readonly string[], ahora: Date, porDia: number = ARNES.publicacionesPorDia): string[] {
  const out: string[] = [];
  if (cantidad <= 0) return out;
  const tomados = ocupados.map((o) => new Date(o).getTime()).filter((t) => Number.isFinite(t));
  const minimo = ahora.getTime() + MINUTOS_DE_MARGEN * 60_000;
  const hoyAr = new Date(`${diaAr(ahora.getTime())}T00:00:00Z`).getTime();
  for (let d = 0; d <= DIAS_HACIA_ADELANTE && out.length < cantidad; d++) {
    const diaUtc = hoyAr + d * 86_400_000;
    if (new Date(diaUtc).getUTCDay() === 0) continue; // domingo
    const dia = diaAr(diaUtc + 12 * 3600_000);
    for (const h of HORAS_PUBLICACION) {
      if (out.length >= cantidad) break;
      if (h < ARNES.horaDesde || h >= ARNES.horaHasta) continue;
      const t = diaUtc + (h + 3) * 3600_000;
      if (t < minimo) continue;
      const delDia = tomados.filter((x) => diaAr(x) === dia).length;
      if (delDia >= porDia) break;
      if (tomados.some((x) => Math.abs(x - t) < HORAS_ENTRE_PUBLICACIONES * 3600_000)) continue;
      tomados.push(t);
      out.push(new Date(t).toISOString());
    }
  }
  return out;
}
