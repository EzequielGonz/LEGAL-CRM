import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { aplicarCondiciones } from "@/lib/indicadores";
import { ESPERAN_A_UNA_PERSONA } from "@/lib/definiciones/cifras";
import { crearEnCamino, crearMemoriaCorta } from "@/lib/cifras/memoria";
import { conEsperan, type ConteoEsperan } from "@/lib/cifras/metricas-esperan";
import { turnoDeCifras } from "@/lib/cifras/turnos";
import { seguirHastaGuardar } from "@/lib/cifras/medicion";
import { alDiaSiSePuede } from "@/lib/cifras/edad";
import { esFallaDeBase } from "@/lib/base/resultado";

/**
 * Cifras del perfil (bloque 1.5): un solo cálculo en la base
 * (`profile_metrics`) que leen todas las pantallas, en PC y en teléfono.
 * Cada tasa declara su conjunto, su unidad y su denominador; con
 * denominador cero no se inventa un porcentaje: se muestra "Sin datos".
 */
export interface ProfileMetrics {
  oportunidades: number;
  contactos: number;
  contacto: { sin_contactar: number; contactado_sin_respuesta: number; respondio: number; error_contacto: number };
  captacion: { nuevo: number; en_conversacion: number; en_seguimiento: number; captado: number; perdido: number };
  seguimiento: { activo: number; completado: number; caido: number };
  atencion: { ia: number; requiere_humano: number; humano_en_curso: number };
  derivacion: { derivado: number; no_derivado: number };
  detenidos: number;
  retenidos_revision: number;
  detenidos_por_motivo: Record<string, number>;
  revision_pendiente: number;
  mensajes: { enviados: number; recibidos: number };
  citas: Record<string, number>;
  incidencias_abiertas: number;
  calculado_en: string;
}

export interface Rate {
  label: string;
  numerator: number;
  denominator: number;
  /** null cuando el denominador es 0 */
  value: number | null;
  /** qué se cuenta arriba y abajo */
  definition: string;
}

/** La base no pudo calcular las cifras (no se guarda en memoria: el próximo pedido vuelve a probar). */
class ErrorMetricas extends Error {
  constructor(mensaje: string, readonly code?: string) {
    super(mensaje);
  }
}

async function leerProfileMetrics(rubroId: string): Promise<ProfileMetrics> {
  const supabase = createAdminClient();
  // 11/12 noche (auditoría C, crítico 7): la función de la base y el conteo «esperan» se piden en paralelo.
  // Antes iban en serie y se sumaban los dos tiempos cada vez que vencía la memoria.
  const [{ data, error }, esperan] = await Promise.all([turnoDeCifras(() => supabase.rpc("profile_metrics", { p_rubro: rubroId }), { antes: true }), contarEsperan(supabase, rubroId)]);
  if (error || !data) {
    console.error("[métricas] No se pudieron calcular:", error?.message ?? "sin datos");
    throw new ErrorMetricas(error?.message ?? "sin datos", error?.code);
  }
  return conEsperan(data as ProfileMetrics, esperan);
}

/**
 * 22/11: «Esperan a una persona» tiene una sola definición (`definiciones/cifras.ts`); la función de la base
 * cuenta todo lo que está en `requiere_humano`, incluidos perdidos y detenciones. Nunca lanza: si el conteo
 * falla, `conEsperan` conserva la cifra de la base.
 */
async function contarEsperan(supabase: ReturnType<typeof createAdminClient>, rubroId: string): Promise<ConteoEsperan> {
  try {
    const { count, error } = await aplicarCondiciones(supabase.from("opportunities").select("id", { count: "exact", head: true }).eq("rubro_id", rubroId), ESPERAN_A_UNA_PERSONA);
    return { count, error };
  } catch {
    return { count: null, error: true };
  }
}

/**
 * Métricas del perfil. Es la consulta que más tiempo le lleva a la base y la piden Hoy, Chats, Contactos,
 * Perfiles (también en su consulta periódica), el historial y el puntaje del bot; son totales históricos.
 *
 * 10/12 (urgentes): `profile_metrics` se llamaba unas 45 mil veces (276 ms de media, con vencimientos).
 * Ahora se guarda 60 s (antes 20 s) en dos capas:
 *  1. memoria de la instancia (cuenta los pedidos simultáneos como uno solo); se vacía con `olvidarCifras()`
 *     al responder, derivar o tomar un chat, igual que el resto de las cifras;
 *  2. caché de datos de Next (`unstable_cache`, etiqueta `profile-metrics`), compartida entre instancias.
 * Son solo totales, sin nombres ni teléfonos. Si la base falla, no se guarda nada y se devuelve null.
 */
export const SEGUNDOS_MEMORIA_METRICAS = 60;
/** 25/12: al derivar o captar se invalida (`conOlvido`), para no esperar los 60 s. */
export const ETIQUETA_METRICAS = "profile-metrics";
/** 26/12: la renovación de la caché y quien no quiere esperar lo viejo comparten la misma lectura. */
const enCamino = crearEnCamino<ProfileMetrics>();
const leerCompartida = (rubroId: string) => seguirHastaGuardar(enCamino(rubroId, () => leerProfileMetrics(rubroId)));
const metricasEnCache = unstable_cache(leerCompartida, ["profile-metrics-60"], { revalidate: SEGUNDOS_MEMORIA_METRICAS, tags: [ETIQUETA_METRICAS] });
const memoriaMetricas = crearMemoriaCorta<ProfileMetrics>(SEGUNDOS_MEMORIA_METRICAS * 1000, () => Date.now(), { deCifras: true });

async function leerConCache(rubroId: string): Promise<ProfileMetrics> {
  try {
    return await alDiaSiSePuede(await metricasEnCache(rubroId), () => leerCompartida(rubroId));
  } catch (e) {
    // Si falló la base, o los turnos están descansando, no se repite.
    if (e instanceof ErrorMetricas || esFallaDeBase(e)) throw e;
    // Fuera de una petición de Next (pruebas, tareas): sin la caché de datos, con la memoria de la instancia.
    return leerCompartida(rubroId);
  }
}

/** `alFallar` recibe la causa, para que quien mide anote el código (57014 = venció la consulta). */
export async function getProfileMetrics(rubroId: string, alFallar?: (causa: unknown) => void): Promise<ProfileMetrics | null> {
  try {
    const m = await memoriaMetricas.leer(rubroId, () => leerConCache(rubroId));
    // 26/12: la caché puede dar la copia vencida mientras trae la nueva; esa copia no se retiene otro minuto acá.
    if (Date.now() - Date.parse(m.calculado_en) > SEGUNDOS_MEMORIA_METRICAS * 1000) memoriaMetricas.acortar(rubroId, 5_000);
    return m;
  } catch (e) {
    alFallar?.(e);
    return null;
  }
}

export function rate(label: string, numerator: number, denominator: number, definition: string): Rate {
  return { label, numerator, denominator, value: denominator > 0 ? numerator / denominator : null, definition };
}

export function formatRate(r: Rate): string {
  if (r.value === null) return "Sin datos";
  return `${(r.value * 100).toLocaleString("es-AR", { maximumFractionDigits: 1 })} %`;
}

export function formatCount(n: number): string {
  return n.toLocaleString("es-AR");
}

/** Tasas principales con su denominador explícito. */
export function headlineRates(m: ProfileMetrics): Rate[] {
  const contactadas = m.contacto.contactado_sin_respuesta + m.contacto.respondio;
  return [
    rate(
      "Tasa de respuesta",
      m.contacto.respondio,
      contactadas,
      "Oportunidades que respondieron ÷ oportunidades contactadas (con o sin respuesta)"
    ),
    rate(
      "Tasa de captación",
      m.captacion.captado,
      m.oportunidades,
      "Oportunidades captadas ÷ total de oportunidades del perfil"
    ),
    rate(
      "Derivados",
      m.derivacion.derivado,
      m.captacion.captado,
      "Captadas marcadas como Derivado ÷ captadas"
    ),
  ];
}
