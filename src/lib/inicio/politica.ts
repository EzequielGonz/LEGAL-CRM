/**
 * Reglas de Lit Room. El ingreso decide con las capacidades del navegador;
 * las reglas de la presentación anterior quedan para el componente archivado.
 */

/** Marca de la presentación anterior. Se limpia al ingresar con el PIN. */
export const CLAVE_INICIO_VISTO = "panel-inicio-3d-visto";
/** Duración del fundido de salida y de la versión sin 3D. */
export const FUNDIDO_LIVIANO_MS = 200;
/** Tope de la densidad de píxeles del render 3D (equipos sin tope propio gastan batería y memoria). */
export const PIXEL_RATIO_MAX = 1.5;

/** Destino del botón «Panel» de la presentación archivada. */
export const DESTINO_PANEL = "/perfiles";
export const DESTINO_EMPRESA = "/oficina";
export type Destino = "panel" | "empresa" | "saltar";

export type EntornoInicio = {
  /** `window.top !== window.self`: la Oficina muestra Hoy en un marco y no debe gastar la visita real. */
  enMarco: boolean;
  /** Ya se mostró en esta sesión del navegador. */
  yaVisto: boolean;
  /** sessionStorage no disponible (modo restringido): no se anima, igual que el resto de las entradas. */
  sinAlmacenamiento?: boolean;
};

export function debeMostrarInicio(e: EntornoInicio): boolean {
  if (e.enMarco || e.sinAlmacenamiento) return false;
  return !e.yaVisto;
}

export type EquipoInicio = {
  /** `prefers-reduced-motion: reduce`. */
  reducirMovimiento: boolean;
  /** Si se pudo crear un contexto WebGL en una prueba rápida. */
  webgl: boolean;
  /** El navegador dice que el equipo es de gráficos por software (SwiftShader, llvmpipe…). */
  gpuSoftware?: boolean;
  nucleos?: number;
  memoriaGB?: number;
  /** Ahorro de datos o red muy lenta: no vale bajar el 3D. */
  ahorroDatos?: boolean;
};

export type ModoInicio = "3d" | "liviano";

export function elegirModoIngreso(e: EquipoInicio & { enMarco: boolean }): "lit-room" | "plano" {
  if (e.enMarco || e.reducirMovimiento || !e.webgl || e.gpuSoftware || e.ahorroDatos) return "plano";
  // La escena ajusta la calidad para pantallas chicas y equipos con pocos recursos.
  return "lit-room";
}

/** Equipo claramente lento: con 2 núcleos o menos, 2 GB o menos, o ahorro de datos. */
export function equipoLento(e: Pick<EquipoInicio, "nucleos" | "memoriaGB" | "ahorroDatos" | "gpuSoftware">): boolean {
  return Boolean(e.ahorroDatos || e.gpuSoftware || (e.nucleos !== undefined && e.nucleos <= 2) || (e.memoriaGB !== undefined && e.memoriaGB <= 2));
}

/**
 * «liviano» = fundido de 200 ms y los dos botones, sin descargar Three.js. El 3D solo cuando
 * hay movimiento permitido, WebGL y un equipo que lo aguanta.
 */
export function elegirModoInicio(e: EquipoInicio): ModoInicio {
  if (e.reducirMovimiento || !e.webgl || equipoLento(e)) return "liviano";
  return "3d";
}

export function limitarPixelRatio(dpr: number): number {
  if (!Number.isFinite(dpr) || dpr <= 0) return 1;
  return Math.min(dpr, PIXEL_RATIO_MAX);
}

/**
 * A dónde lleva cada botón. `null` significa «cerrar la entrada y quedarse»: «Panel» y
 * «Saltar» ya están en el panel completo (/perfiles), así que no recargan la página.
 * Desde otra ruta llevan a /perfiles.
 */
export function destinoDe(boton: Destino, rutaActual: string): string | null {
  if (boton === "empresa") return DESTINO_EMPRESA;
  const ruta = rutaActual.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  return ruta === DESTINO_PANEL ? null : DESTINO_PANEL;
}
