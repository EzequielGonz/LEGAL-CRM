import { avisoCreditoVigente } from "@/lib/ia/credito-servidor";
import { AVISO_GEMINI_SIN_CREDITO } from "@/lib/ia/credito";

/**
 * Aviso de Gemini sin crédito prepago (10/12, urgentes). Se ve en Hoy y en Salud mientras el último 402 de
 * Gemini tenga menos de 24 h y no haya vuelto a contestar bien. Lee una marca chica de system_settings
 * (con memoria de 30 s); si la lectura falla no muestra nada (nunca rompe la pantalla).
 */
export async function AvisoCreditoIA() {
  const vigente = await avisoCreditoVigente().catch(() => false);
  if (!vigente) return null;
  return (
    <section role="alert" aria-labelledby="aviso-credito-ia" className="mb-4 rounded-xl border border-red-200 bg-[var(--e-superficie)] p-4">
      <h2 id="aviso-credito-ia" className="text-base font-semibold text-red-800">Los bots no están contestando</h2>
      <p className="mt-1 text-sm text-[var(--e-texto-2)]">{AVISO_GEMINI_SIN_CREDITO}</p>
    </section>
  );
}
