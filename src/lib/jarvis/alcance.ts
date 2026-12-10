/**
 * Jarvis único (05/12): un solo Jarvis con dos alcances que se eligen a la
 * vista: «Este perfil» y «Los cuatro perfiles». Funciones puras (sin base,
 * sin navegador y sin reloj): las usan la ruta del servidor, la hoja de
 * Jarvis y las pruebas.
 *
 * Reglas:
 *  - «Este perfil»: el perfil tiene que coincidir con la pantalla (si la ruta
 *    dice otro, no se mezcla) y ninguna herramienta puede pedir otro perfil.
 *  - «Los cuatro perfiles»: cada herramienta dice a qué perfil va; nunca se
 *    adivina y nunca se pasan datos de un perfil a otro.
 *  - La memoria del cerebro aprendida por rubro solo se ve en su perfil; la
 *    que no tiene rubro (reglas generales) se ve en todos.
 *  - Buscar en internet solo si el gasto de IA está libre, una vez por turno.
 */
import { SLUGS_PERFIL, esSlugPerfil, type SlugPerfil } from "@/lib/marca";
import { RUBRO_IDS } from "@/lib/rubros";
import { perfilCoincideConRuta } from "@/lib/jarvis/pantallas";
import type { EstadoPresupuesto } from "@/lib/presupuesto/reglas";
import { pareceDatoPersonal } from "@/lib/bandeja-claude";
import type { SeccionCerebro } from "@/lib/jarvis/cerebro-memoria";

export type AlcanceJarvis = { tipo: "perfil"; perfil: SlugPerfil } | { tipo: "todos" };

export const ETIQUETA_ALCANCE = {
  perfil: "Este perfil",
  todos: "Los cuatro perfiles",
} as const;

/** Lo que la hoja muestra debajo de cada opción para que se entienda qué cambia. */
export const AYUDA_ALCANCE = {
  perfil: "Ve y propone solo sobre el perfil abierto.",
  todos: "Ve los cuatro perfiles; cada cosa que propone dice a cuál va.",
} as const;

/**
 * Clave con la que se guarda la charla en la sesión (06/12): una por perfil
 * en «Este perfil» y una sola para «Los cuatro perfiles». Así lo que Jarvis
 * contestó mirando los cuatro (con datos de otros rubros) nunca vuelve como
 * historial cuando se pasa a «Este perfil».
 */
export function claveCharla(slug: SlugPerfil, alcance: "perfil" | "todos"): string {
  return alcance === "todos" ? "todos" : slug;
}

type Resultado<T> = { ok: true; valor: T } | { ok: false; error: string };

/**
 * Lee el alcance del cuerpo del pedido. Acepta `alcance: "todos"` o
 * `alcance: "perfil"` (o nada, que vale como «perfil», el comportamiento de
 * antes) con `perfil: <slug>`. En «perfil» el perfil es obligatorio y tiene
 * que coincidir con la ruta de la pantalla.
 */
export function leerAlcance(body: unknown): Resultado<AlcanceJarvis> {
  const b = (body ?? {}) as Record<string, unknown>;
  const pedido = b.alcance === undefined || b.alcance === null || b.alcance === "" ? "perfil" : b.alcance;
  if (pedido === "todos") return { ok: true, valor: { tipo: "todos" } };
  if (pedido !== "perfil") return { ok: false, error: "Alcance no válido: elegí «Este perfil» o «Los cuatro perfiles»." };
  if (!esSlugPerfil(b.perfil)) return { ok: false, error: "Perfil no válido." };
  if (!perfilCoincideConRuta(b.perfil, b.ruta)) return { ok: false, error: "El perfil no coincide con la pantalla. Recargá la página." };
  return { ok: true, valor: { tipo: "perfil", perfil: b.perfil } };
}

/** Rubros que un alcance puede leer. */
export function rubrosDelAlcance(alcance: AlcanceJarvis): string[] {
  return alcance.tipo === "perfil" ? [RUBRO_IDS[alcance.perfil]] : SLUGS_PERFIL.map((s) => RUBRO_IDS[s]);
}

/** Rubro del alcance para registrar el gasto (null en «los cuatro»: cuenta para el mes, no para el tope diario de un perfil). */
export function rubroDelAlcance(alcance: AlcanceJarvis): string | null {
  return alcance.tipo === "perfil" ? RUBRO_IDS[alcance.perfil] : null;
}

/**
 * ¿A qué perfil va una herramienta? En «Este perfil» siempre al abierto: si
 * el modelo pide otro, se rechaza (rubros separados). En «Los cuatro» el
 * perfil es obligatorio y válido.
 */
export function perfilDeHerramienta(alcance: AlcanceJarvis, pedido: unknown): Resultado<SlugPerfil> {
  const vacio = pedido === undefined || pedido === null || pedido === "";
  if (alcance.tipo === "perfil") {
    if (vacio || pedido === alcance.perfil) return { ok: true, valor: alcance.perfil };
    return { ok: false, error: "Desde «Este perfil» no se ve ni se toca otro perfil. Para eso, cambiá a «Los cuatro perfiles»." };
  }
  if (vacio) return { ok: false, error: "Falta el perfil: preguntale al dueño a cuál va antes de seguir." };
  if (!esSlugPerfil(pedido)) return { ok: false, error: `Perfil no válido. Los perfiles son: ${SLUGS_PERFIL.join(", ")}.` };
  return { ok: true, valor: pedido };
}

/**
 * Lo aprendido del cerebro que ve un alcance. En «Este perfil», solo lo del
 * rubro abierto y lo general (sin rubro). En «Los cuatro», todo lo vigente.
 * Lo archivado nunca.
 */
export function filtrarAprendidoPorRubro<T extends { rubro_id: string | null; archivada_at?: string | null }>(items: readonly T[], rubroId: string | null): T[] {
  return items.filter((c) => !c.archivada_at && (rubroId === null || c.rubro_id === null || c.rubro_id === rubroId));
}

/** Tope de búsquedas en internet por turno de Jarvis (cada una es una llamada aparte al modelo). */
export const MAX_BUSQUEDAS_POR_TURNO = 1;

/**
 * ¿Se puede buscar en internet ahora? Solo con la clave puesta, con el gasto
 * de IA en «libre» (ni aviso ni tope: el tope es compartido, USD 30 al mes) y
 * sin pasar el máximo por turno. Si no, Jarvis dice que la respuesta
 * necesitaría datos actuales y que no los puede buscar ahora.
 */
export function puedeBuscarEnInternet(p: { tieneClave: boolean; estadoPresupuesto: EstadoPresupuesto; busquedasEnTurno: number }): { puede: true } | { puede: false; motivo: string } {
  if (!p.tieneClave) return { puede: false, motivo: "La búsqueda en internet no está configurada en este servidor." };
  if (p.estadoPresupuesto !== "libre") return { puede: false, motivo: "El gasto de IA del mes está cerca del tope compartido: no busco en internet para no gastar de más." };
  if (p.busquedasEnTurno >= MAX_BUSQUEDAS_POR_TURNO) return { puede: false, motivo: "Ya busqué en internet en esta respuesta." };
  return { puede: true };
}

/**
 * 06/12: lo que se busca en internet nunca lleva datos de una persona. El
 * servidor lo comprueba (no depende solo de lo que diga el prompt): con un
 * teléfono, un documento o un correo la búsqueda no sale. Pura.
 */
export function consultaDeBusquedaSegura(q: string, nombresDelTurno: readonly string[] = []): { ok: true } | { ok: false; motivo: string } {
  const dato = pareceDatoPersonal(q);
  if (dato) return { ok: false, motivo: dato === "correo" ? "La búsqueda tenía un correo: no se buscan datos de personas en internet." : "La búsqueda tenía un teléfono o un documento: no se buscan datos de personas en internet." };
  // Arreglos 06/12: tampoco sale si nombra a una persona que apareció en este turno (un contacto o un prospecto).
  const palabras = new Set(sinTildes(q).split(/[^a-z0-9ñ]+/).filter(Boolean));
  for (const n of nombresDelTurno) {
    const partes = sinTildes(n).split(/[^a-z0-9ñ]+/).filter((p) => p.length >= 4);
    if (partes.some((p) => palabras.has(p))) return { ok: false, motivo: "La búsqueda nombraba a una persona de tus chats o tus bases: no se buscan datos de personas en internet." };
  }
  return { ok: true };
}

const CLAVE_DE_NOMBRE = /^(nombre|name|contacto|persona|nombre_contacto|contact_name|cliente)$/i;

/**
 * Arreglos 06/12: nombres de personas que devolvieron las herramientas en este turno (claves
 * «nombre», «contacto», etc.), para que la búsqueda en internet no los lleve. Pura y con topes.
 */
export function nombresDeResultados(valor: unknown, profundidad = 0, out: string[] = []): string[] {
  if (out.length >= 300 || profundidad > 5 || valor === null || typeof valor !== "object") return out;
  if (Array.isArray(valor)) {
    for (const x of valor.slice(0, 200)) nombresDeResultados(x, profundidad + 1, out);
    return out;
  }
  for (const [k, v] of Object.entries(valor as Record<string, unknown>)) {
    if (typeof v === "string" && CLAVE_DE_NOMBRE.test(k) && v.trim()) out.push(v.trim().slice(0, 80));
    else if (v && typeof v === "object") nombresDeResultados(v, profundidad + 1, out);
  }
  return out;
}

// ---------------------------------------------------------------------------
// 06/12 · Memoria del cerebro (.md) filtrada por rubro.
// ---------------------------------------------------------------------------

const sinTildes = (t: string) => t.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

/** Cómo se nombra cada rubro en los documentos del cerebro (sin tildes). */
const PALABRAS_RUBRO: Record<SlugPerfil, RegExp> = {
  juridico: /juridic|\bvita\b|\bpenal\b|\bcivil\b|abogad/,
  coberturas_medicas: /cobertura|prepaga|obra social|compara tu obra/,
  agencia_0km: /\b0 ?km\b|agencia_0km|cero kilometro|automotor|concesionari/,
  marketing: /marketing/,
};

/** Rubros que nombra un texto. Pura. */
export function rubrosNombrados(texto: string): SlugPerfil[] {
  const t = sinTildes(texto);
  return SLUGS_PERFIL.filter((s) => PALABRAS_RUBRO[s].test(t));
}

/** Carpetas del cerebro con mensajes y charlas de todos los rubros mezclados: no entran nunca (ni en «Los cuatro»). */
const CARPETAS_MEZCLADAS = /^(conversaciones|chats)\//;

/**
 * Secciones de los .md del cerebro que puede ver Jarvis en «Este perfil»
 * (06/12). Sin perfil (null, «Los cuatro perfiles»): todas. Con perfil:
 *  - fuera conversaciones/ y chats/ (mensajes de todos los rubros);
 *  - fuera la sección cuyo título o archivo nombra otro rubro y no este;
 *  - del resto, fuera cada renglón que nombra otro rubro y no este (así un
 *    tablero de frentes como AHORA.md deja solo el renglón del perfil y lo
 *    general). Si no queda nada, la sección no entra. Pura.
 */
export function filtrarSeccionesPorRubro(secciones: readonly SeccionCerebro[], slug: SlugPerfil | null): SeccionCerebro[] {
  // Arreglos 06/12: las carpetas con mensajes y charlas mezcladas no entran nunca, tampoco en «Los cuatro perfiles».
  const sinMezcladas = secciones.filter((s) => !CARPETAS_MEZCLADAS.test(s.archivo.replace(/\\/g, "/")));
  if (slug === null) return sinMezcladas;
  const ajeno = (texto: string) => {
    const r = rubrosNombrados(texto);
    return r.length > 0 && !r.includes(slug);
  };
  const out: SeccionCerebro[] = [];
  for (const s of sinMezcladas) {
    if (ajeno(`${s.archivo} ${s.titulo}`)) continue;
    const texto = s.texto
      .split("\n")
      .filter((l) => !ajeno(l))
      .join("\n")
      .trim();
    if (texto) out.push({ ...s, texto });
  }
  return out;
}

/** Perfil de un id de rubro (null si no es de ninguno). Pura. */
export function perfilDeRubro(rubroId: string | null): SlugPerfil | null {
  if (!rubroId) return null;
  return SLUGS_PERFIL.find((s) => RUBRO_IDS[s] === rubroId) ?? null;
}
