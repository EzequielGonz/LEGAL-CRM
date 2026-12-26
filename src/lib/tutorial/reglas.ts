/**
 * Reglas puras del modo tutorial (B1). Sin navegador: reciben lo que leen los componentes y devuelven qué
 * mostrar. Las prueba tests/unitarias/menus-paleta-tutorial.test.ts.
 */
import { NOMBRE_PANTALLA, PASOS, type PantallaTutorial, type PasoTutorial } from "@/lib/tutorial/pasos";

/** Claves del navegador (localStorage). Se recuerda por navegador, no por usuario. */
export const CLAVE_MODO = "panel-tutorial";
export const CLAVE_VISTOS = "panel-tutorial-vistos";

/** Qué pantalla del recorrido corresponde a una dirección. null: esa pantalla no tiene recorrido. */
export function pantallaTutorialDeRuta(pathname: string, hash = ""): PantallaTutorial | null {
  const p = (pathname.split("?")[0] || "/").replace(/\/+$/, "") || "/";
  const sinPerfil = p.replace(/^\/panel\/[a-z0-9_-]+/, "") || "/";
  if (p === "/cerebro") return hash.replace(/^#/, "") === "mapa" ? "mapa" : "cerebro";
  if (p.startsWith("/oficina")) return "oficina";
  if (p === "/asistente") return "jarvis";
  if (p.startsWith("/bandeja")) return "bandeja";
  if (p === "/laboratorio") return "laboratorio";
  if (p === "/perfiles") return "inicio";
  if (p === "/perfiles/detalle") return "perfiles";
  const es = (ruta: string) => sinPerfil === ruta || sinPerfil.startsWith(`${ruta}/`);
  if (sinPerfil === "/hoy" || sinPerfil === "/inicio") return "hoy";
  if (es("/contactos/captados")) return "captados";
  if (/^\/conversacion\/[^/]+$/.test(sinPerfil)) return "conversacion";
  if (/^\/lead\/[^/]+$/.test(sinPerfil)) return "ficha_marketing";
  if (/^\/(prospectos|ficha)\/[^/]+$/.test(sinPerfil)) return "ficha";
  if (["/conversaciones", "/inbox", "/chats", "/consultas-directas", "/descartados", "/incidencias", "/limpieza", "/oportunidades"].some(es)) return "chats";
  if (es("/contactos")) return "etapas";
  if (es("/agenda")) return "citas";
  if (es("/seguimiento")) return "seguimiento";
  if (es("/prospectos-por-base")) return "por_base";
  if (sinPerfil === "/prospectos") return "prospectos";
  if (es("/presupuestos")) return "presupuestos";
  if (es("/campanas")) return "campanas";
  if (es("/bases")) return "bases";
  if (es("/extraer") || es("/captacion")) return "extraer";
  if (["/resultados", "/estadisticas", "/casos-cerrados"].some(es)) return "resultados";
  if (es("/salud")) return "salud";
  if (es("/agentes")) return "bot";
  if (es("/configuracion")) return "configuracion";
  if (es("/meta/lineas")) return "lineas";
  if (es("/redes/plantillas")) return "plantillas";
  if (es("/redes/perfiles") || es("/redes/whatsapp")) return "perfil_whatsapp";
  if (es("/wasender")) return "wasender";
  if (es("/redes") || es("/contenido")) return "redes";
  return null;
}

export function pasosDe(pantalla: PantallaTutorial | null): PasoTutorial[] {
  return pantalla ? PASOS[pantalla] : [];
}

/** Índice del paso siguiente o anterior, sin salirse. */
export function moverPaso(actual: number, total: number, direccion: 1 | -1): number {
  if (total <= 0) return 0;
  return Math.min(Math.max(actual + direccion, 0), total - 1);
}

export function textoProgreso(indice: number, total: number): string {
  return `Paso ${indice + 1} de ${total}`;
}

export function tituloRecorrido(pantalla: PantallaTutorial): string {
  return `Recorrido: ${NOMBRE_PANTALLA[pantalla]}`;
}

/** Lo guardado en el navegador puede venir roto o de otra versión: siempre devuelve algo válido. */
export function leerModo(valor: string | null | undefined): boolean {
  return valor === "1";
}

export function leerVistos(valor: string | null | undefined): PantallaTutorial[] {
  try {
    const lista = JSON.parse(valor ?? "[]");
    if (!Array.isArray(lista)) return [];
    return lista.filter((x): x is PantallaTutorial => typeof x === "string" && x in PASOS);
  } catch {
    return [];
  }
}

export function marcarVisto(vistos: PantallaTutorial[], pantalla: PantallaTutorial): PantallaTutorial[] {
  return vistos.includes(pantalla) ? vistos : [...vistos, pantalla];
}

/** ¿Arranca solo el recorrido al entrar? Solo con el modo prendido, en una pantalla con pasos y que no se vio. */
export function debeArrancar(modo: boolean, vistos: PantallaTutorial[], pantalla: PantallaTutorial | null): boolean {
  return modo && pantalla !== null && pasosDe(pantalla).length > 0 && !vistos.includes(pantalla);
}

/**
 * Primer selector de la lista que encuentra algo (la búsqueda real la hace el componente).
 * 11/12: el componente pasa un `existe` que solo cuenta elementos VISIBLES (con caja en pantalla); si no, en el
 * celular se elegía el menú del costado (oculto debajo de 1024 px) antes que la barra de abajo.
 */
export function primerSelector(donde: string[], existe: (selector: string) => boolean): string | null {
  for (const s of donde) {
    try {
      if (existe(s)) return s;
    } catch {
      /* selector inválido: se salta */
    }
  }
  return null;
}
