/**
 * Atajos de teclado del panel (19/12, guía §5). Los mismos en todas las pantallas:
 *
 * | Atajo                  | Qué hace                                                       |
 * |------------------------|----------------------------------------------------------------|
 * | Ctrl+K (⌘K)            | Buscar y saltar a cualquier lado (src/lib/paleta-busqueda.ts)  |
 * | Ctrl+J (⌘J)            | Jarvis (src/components/jarvis/jarvis.tsx)                      |
 * | Ctrl+Mayús+O (⌘⇧O)     | Nuevo: lo que marca la pantalla con `data-atajo-nuevo`        |
 * | G y después H, C, P, O | Ir a Hoy, Chats, Contactos (prospectos) u Oficina              |
 * | ?                      | Ver todos los atajos                                           |
 * | Esc                    | Cerrar el diálogo o panel abierto (src/components/ui/use-dialogo.ts) |
 *
 * Ctrl+N no se usa: Chrome se lo guarda para abrir una ventana y la página no lo puede tomar. Se usa
 * Ctrl+Mayús+O, el mismo «chat nuevo» del chat de Claude (src/components/claude/chat-claude.tsx).
 *
 * Reglas: ningún atajo actúa mientras se escribe en un campo; las letras sueltas no llevan Ctrl, Alt ni Cmd;
 * H, C y P van al perfil que está en pantalla (rubros separados, como Ctrl+K). Puro: sin navegador ni base.
 */
import type { SeccionMenu } from "@/lib/menu";

/** Cuánto espera la segunda tecla después de la G. */
export const ESPERA_SECUENCIA_MS = 1500;

export type DestinoAtajo = "hoy" | "chats" | "contactos" | "oficina";

export interface TeclaAtajo {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}

/** G apretada en este momento (ms), esperando la segunda tecla. */
export type SecuenciaAtajo = { desde: number } | null;

export type AccionAtajo =
  | { tipo: "ir"; destino: DestinoAtajo }
  | { tipo: "ayuda" }
  | { tipo: "nuevo" }
  | { tipo: "esperar" };

const DESTINOS: Record<string, DestinoAtajo> = { h: "hoy", c: "chats", p: "contactos", o: "oficina" };

/** Ctrl+Mayús+O en Windows y Linux, ⌘⇧O en Mac. */
export function esAtajoNuevo(t: TeclaAtajo): boolean {
  return (t.ctrlKey || t.metaKey) && t.shiftKey && !t.altKey && t.key.toLowerCase() === "o";
}

/**
 * Lee una tecla y devuelve qué hacer y cómo queda la secuencia. `enCampo` es verdadero si el foco está en un
 * campo de texto, una lista o algo editable: ahí no actúa ningún atajo de este módulo.
 */
export function leerAtajo(
  t: TeclaAtajo,
  previa: SecuenciaAtajo,
  ahora: number,
  enCampo: boolean,
): { accion: AccionAtajo | null; secuencia: SecuenciaAtajo } {
  if (enCampo) return { accion: null, secuencia: null };
  if (esAtajoNuevo(t)) return { accion: { tipo: "nuevo" }, secuencia: null };
  if (t.ctrlKey || t.metaKey || t.altKey) return { accion: null, secuencia: null };
  const tecla = t.key.toLowerCase();
  // «?» sale con Mayús en casi todos los teclados: es la única que acepta Mayús.
  if (t.key === "?") return { accion: { tipo: "ayuda" }, secuencia: null };
  if (t.shiftKey) return { accion: null, secuencia: null };
  const vigente = previa && ahora - previa.desde <= ESPERA_SECUENCIA_MS;
  if (vigente) {
    const destino = DESTINOS[tecla];
    return { accion: destino ? { tipo: "ir", destino } : null, secuencia: null };
  }
  if (tecla === "g") return { accion: { tipo: "esperar" }, secuencia: { desde: ahora } };
  return { accion: null, secuencia: null };
}

/**
 * A dónde lleva cada destino. Hoy, Chats y Contactos salen del menú del perfil en pantalla (respeta su menú a
 * medida); sin perfil en pantalla no hay a dónde ir y devuelve null. La Oficina es general: va siempre.
 */
export function hrefDeDestino(destino: DestinoAtajo, secciones: SeccionMenu[] | null): string | null {
  if (destino === "oficina") return "/oficina";
  if (!secciones) return null;
  const clave = destino === "hoy" ? "inicio" : destino === "chats" ? "conversaciones" : "contactos";
  return secciones.find((s) => s.clave === clave)?.href ?? null;
}

export interface FilaAtajo {
  /** Teclas como se ven, separadas: cada una va en su propio <kbd>. */
  teclas: string[];
  texto: string;
}

/** La tabla del diálogo «?». `mac` cambia Ctrl por ⌘ y Mayús por ⇧. */
export function tablaDeAtajos(mac: boolean): FilaAtajo[] {
  const ctrl = mac ? "⌘" : "Ctrl";
  const mayus = mac ? "⇧" : "Mayús";
  return [
    { teclas: [ctrl, "K"], texto: "Buscar y saltar a cualquier lado" },
    { teclas: [ctrl, "J"], texto: "Abrir o cerrar Jarvis" },
    { teclas: [ctrl, mayus, "O"], texto: "Nuevo: campaña, cita o tarea, según la pantalla" },
    { teclas: ["G", "H"], texto: "Ir a Hoy" },
    { teclas: ["G", "C"], texto: "Ir a Chats" },
    { teclas: ["G", "P"], texto: "Ir a Contactos (prospectos)" },
    { teclas: ["G", "O"], texto: "Ir a la Oficina" },
    { teclas: ["?"], texto: "Ver estos atajos" },
    { teclas: ["Esc"], texto: "Cerrar el diálogo o panel abierto" },
  ];
}
