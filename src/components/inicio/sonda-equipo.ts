import { clasificarGPU } from "@/lib/oficina/capacidad";
import type { EquipoInicio } from "@/lib/inicio/politica";

type ConexionNavegador = { saveData?: boolean; effectiveType?: string };

/**
 * Lee el navegador y arma los datos que la política de Inicio necesita. No descarga Three.js: la
 * prueba de WebGL usa un lienzo descartable que se libera al instante. Cualquier error cuenta como
 * «sin WebGL», que lleva a la versión liviana.
 */
export function sondearEquipo(): EquipoInicio {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: ConexionNavegador };
  let webgl = false;
  let gpuSoftware = false;
  try {
    const lienzo = document.createElement("canvas");
    const gl = lienzo.getContext("webgl2");
    if (gl) {
      webgl = true;
      const info = gl.getExtension("WEBGL_debug_renderer_info");
      gpuSoftware = clasificarGPU(String(gl.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER))) === "software";
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
  } catch {
    webgl = false;
  }
  const conexion = nav.connection;
  return {
    reducirMovimiento: matchMedia("(prefers-reduced-motion: reduce)").matches,
    webgl,
    gpuSoftware,
    nucleos: nav.hardwareConcurrency,
    memoriaGB: nav.deviceMemory,
    ahorroDatos: Boolean(conexion?.saveData) || conexion?.effectiveType === "slow-2g" || conexion?.effectiveType === "2g",
  };
}
