/**
 * Qué Oficina conviene dibujar según el equipo (11/12, QA B2 y B9). Puro: el componente lee el
 * navegador y le pasa los datos acá.
 *
 * - B9: con gráficos por software (SwiftShader, llvmpipe, «Microsoft Basic Render Driver») la
 *   calidad «alta» tardó 65 a 87 s en estar lista y dejó la pantalla sin responder. «Alta» queda
 *   solo para una placa de video reconocida en un equipo que no es débil.
 * - B2: si un trozo de la escena 3D no baja (red del celular, publicación nueva en el medio), se
 *   reintenta una vez y, si vuelve a fallar, la pantalla pasa al plano liviano.
 */

export type CalidadEscena = "alta" | "media" | "baja";
export type TipoGPU = "software" | "integrada" | "dedicada" | "desconocida";

const SOFTWARE = /swiftshader|llvmpipe|softpipe|lavapipe|software|basic render driver|mesa offscreen|subzero/i;
const INTEGRADA = /intel|\buhd\b|hd graphics|iris|mali|adreno|powervr|videocore|vivante|tegra/i;
const DEDICADA = /nvidia|geforce|quadro|\brtx\b|\bgtx\b|radeon|\bamd\b|apple (m\d|gpu)|\barc\b/i;

/** Clasifica el nombre del renderizador WebGL (el de `WEBGL_debug_renderer_info`, o el genérico). */
export function clasificarGPU(renderer: string | null | undefined): TipoGPU {
  const r = String(renderer ?? "").trim();
  if (!r) return "desconocida";
  if (SOFTWARE.test(r)) return "software";
  // «Intel Arc» es placa dedicada: se mira antes que «Intel».
  if (/intel.*\barc\b/i.test(r)) return "dedicada";
  if (INTEGRADA.test(r)) return "integrada";
  if (DEDICADA.test(r)) return "dedicada";
  return "desconocida";
}

export interface EquipoOficina {
  /** `?calidad=` de la dirección (para probar a mano); manda sobre todo. */
  pedida?: string | null;
  movil: boolean;
  /** `navigator.deviceMemory` (GB), si el navegador lo da. */
  memoriaGB?: number;
  /** `navigator.hardwareConcurrency`, si el navegador lo da. */
  nucleos?: number;
  gpu: TipoGPU;
}

export interface ModoInicial {
  calidad: CalidadEscena;
  /** Arrancar en el plano liviano (el 3D queda a un botón, «Ver en 3D»). */
  liviano: boolean;
}

export function elegirModoInicial(e: EquipoOficina): ModoInicial {
  if (e.pedida === "alta" || e.pedida === "media" || e.pedida === "baja") return { calidad: e.pedida, liviano: false };
  if (e.gpu === "software") return { calidad: "baja", liviano: true };
  const debil = e.movil || (e.memoriaGB ?? 8) <= 4 || (e.nucleos ?? 8) <= 4;
  if (debil) return { calidad: "baja", liviano: false };
  return { calidad: e.gpu === "dedicada" ? "alta" : "media", liviano: false };
}

/**
 * Corre `cargar` y, si falla, lo reintenta `reintentos` veces con una espera entre intentos. Sirve
 * para `import()`: webpack olvida el trozo que no bajó y el segundo intento lo vuelve a pedir.
 */
export async function cargarConReintento<T>(cargar: () => Promise<T>, { reintentos = 1, esperaMs = 800 }: { reintentos?: number; esperaMs?: number } = {}): Promise<T> {
  for (let intento = 0; ; intento++) {
    try {
      return await cargar();
    } catch (error) {
      if (intento >= reintentos) throw error;
      if (esperaMs > 0) await new Promise((r) => setTimeout(r, esperaMs));
    }
  }
}
