import { createAdminClient } from "@/lib/supabase/admin";
import { estadoCredito, esFaltaDeCreditoGemini, leerMarcaCredito, type MarcaCredito } from "@/lib/ia/credito";

/**
 * Gemini sin crédito prepago (10/12, urgentes). Guarda el último 402 en `system_settings`
 * (clave `ia_sin_credito`, sin datos de personas) y en la memoria de la instancia, para que:
 *  - la tanda automática de la Oficina, Jarvis y el rescate de campañas no vuelvan a llamar a
 *    Gemini en bucle durante 15 minutos;
 *  - Hoy y Salud muestren el aviso hasta que Gemini vuelva a contestar bien.
 * Nunca lanza: si la base no responde, se sigue con lo que sabe la instancia.
 */

const CLAVE = "ia_sin_credito";
/** La lectura de la base se guarda 30 s por instancia (Hoy y Salud la piden en cada carga). */
const MEMORIA_MS = 30_000;
/** Entre dos escrituras del mismo 402 en una instancia (el bot puede fallar muchas veces por minuto). */
const ESCRITURA_MIN_MS = 60_000;

let local: MarcaCredito = { sin_credito_at: null, ok_at: null };
let leidaAt = 0;
let lectura: Promise<MarcaCredito> | null = null;
let ultimaEscrituraAt = 0;

/** Combina la marca de la base con la de esta instancia: gana lo más nuevo de cada campo. */
function combinar(a: MarcaCredito, b: MarcaCredito): MarcaCredito {
  const max = (x: string | null, y: string | null) => (!x ? y : !y ? x : Date.parse(x) >= Date.parse(y) ? x : y);
  return { sin_credito_at: max(a.sin_credito_at, b.sin_credito_at), ok_at: max(a.ok_at, b.ok_at) };
}

async function leerMarca(): Promise<MarcaCredito> {
  if (Date.now() - leidaAt < MEMORIA_MS) return local;
  if (!lectura) {
    lectura = (async () => {
      try {
        const { data } = await createAdminClient().from("system_settings").select("value").eq("key", CLAVE).maybeSingle();
        local = combinar(local, leerMarcaCredito((data as any)?.value));
      } catch {
        // sin base: queda lo de la instancia
      }
      leidaAt = Date.now();
      return local;
    })().finally(() => {
      lectura = null;
    });
  }
  return lectura;
}

async function guardar(m: MarcaCredito): Promise<void> {
  try {
    await (createAdminClient().from("system_settings") as any).upsert(
      { key: CLAVE, value: m, updated_at: new Date().toISOString(), updated_by: "sistema" },
      { onConflict: "key" },
    );
  } catch (e) {
    console.error("[ia/credito] No se pudo guardar la marca:", e instanceof Error ? e.message : e);
  }
}

/**
 * Si el error es el 402 de crédito agotado, lo recuerda (instancia y base) y devuelve true.
 * Cualquier otro error: no hace nada y devuelve false.
 */
export async function marcarSinCreditoIA(error: unknown, ahora: Date = new Date()): Promise<boolean> {
  if (!esFaltaDeCreditoGemini(error)) return false;
  local = { ...local, sin_credito_at: ahora.toISOString() };
  if (ahora.getTime() - ultimaEscrituraAt >= ESCRITURA_MIN_MS) {
    ultimaEscrituraAt = ahora.getTime();
    const previa = await leerMarca();
    await guardar({ sin_credito_at: ahora.toISOString(), ok_at: previa.ok_at });
  }
  return true;
}

/**
 * Gemini contestó bien. Solo escribe si había un aviso vigente (una escritura por recarga, no una por
 * respuesta): así Hoy y Salud dejan de mostrar el cartel apenas vuelve el crédito.
 */
export async function marcarCreditoIAOk(ahora: Date = new Date()): Promise<void> {
  try {
    const m = await leerMarca();
    if (!estadoCredito(m, ahora).avisar) return;
    local = { ...m, ok_at: ahora.toISOString() };
    await guardar(local);
  } catch {
    // no importa: el aviso vence solo
  }
}

/** ¿Hubo un 402 de crédito en los últimos 15 minutos? Lo automático no llama a Gemini mientras tanto. */
export async function geminiFrenadoPorCredito(ahora: Date = new Date()): Promise<boolean> {
  if (estadoCredito(local, ahora).frenar) return true;
  return estadoCredito(await leerMarca(), ahora).frenar;
}

/** ¿Hay que mostrar el aviso de crédito en Hoy y Salud? */
export async function avisoCreditoVigente(ahora: Date = new Date()): Promise<boolean> {
  return estadoCredito(await leerMarca(), ahora).avisar;
}
