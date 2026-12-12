/**
 * 05/12 · Cada rubro ve y toca solo sus bots (A5 del plan del 27/11).
 *
 * Reglas puras: qué agente de la biblioteca, qué caso de control y qué fila
 * de la base le pertenecen a un perfil. Las rutas de /api/agentes/* las usan
 * para filtrar lo que devuelven y para rechazar cualquier acción por id que
 * apunte a otro rubro. Sin acceso a datos: se prueban en tests/unitarias.
 */
import { RUBRO_IDS, type RubroSlug } from "@/lib/rubros";

export const PERFILES_BOT: readonly RubroSlug[] = ["juridico", "coberturas_medicas", "agencia_0km", "marketing"] as const;

/** Nombre corto de cada perfil, para textos de la pantalla. */
export const NOMBRE_PERFIL: Record<RubroSlug, string> = {
  juridico: "Jurídico",
  coberturas_medicas: "Coberturas médicas",
  agencia_0km: "Autos 0 km",
  marketing: "Marketing",
};

/** Perfil válido o null. Acepta solo los cuatro slugs; nada de nombres ni ids. */
export function perfilValido(v: unknown): RubroSlug | null {
  return typeof v === "string" && (PERFILES_BOT as readonly string[]).includes(v) ? (v as RubroSlug) : null;
}

/**
 * Áreas de cada perfil. Jurídico tiene «civil» y «penal» (10/12, orden 18: Penal no se unifica ni se
 * archiva; la migración 0666 no se aplica). El bot que responde la única línea de Meta es el de «civil».
 */
export function areasDelPerfil(perfil: RubroSlug): string[] {
  return perfil === "juridico" ? ["civil", "penal"] : [perfil];
}

/** Área donde responde el bot del perfil (la que se asigna). */
export function areaPrincipal(perfil: RubroSlug): string {
  return perfil === "juridico" ? "civil" : perfil;
}

/** Dirección de «Bot IA» del perfil, con la pestaña elegida (Jurídico vive en /agentes). */
export function enlaceBotIa(perfil: RubroSlug, pestana?: string | null): string {
  // 12/12 (VITA-10): las pantallas de la raíz son de Jurídico y necesitan ?perfil=juridico para que el perfil
  // activo coincida (perfil-ruta.ts); sin él, una redirección podía dejar activo otro rubro.
  if (perfil === "juridico") return `/agentes?perfil=juridico${pestana ? `&pestana=${encodeURIComponent(pestana)}` : ""}`;
  const base = `/panel/${perfil}/agentes`;
  return pestana ? `${base}?pestana=${encodeURIComponent(pestana)}` : base;
}

export function rubroIdDe(perfil: RubroSlug): string {
  return RUBRO_IDS[perfil];
}

export function perfilDeRubroId(rubroId: unknown): RubroSlug | null {
  const e = (Object.entries(RUBRO_IDS) as [RubroSlug, string][]).find(([, id]) => id === rubroId);
  return e ? e[0] : null;
}

export interface AgenteMinimo {
  clave: string;
  rol?: string | null;
  rubro_id?: string | null;
}

/** El principal (base común, sin rubro) se ve en solo lectura desde cualquier perfil. */
export function esPrincipal(a: AgenteMinimo): boolean {
  return a.rol === "principal" || (a.clave === "principal" && !a.rubro_id);
}

/** Se ve en el perfil: los derivados del rubro y el principal (solo lectura). */
export function agenteVisibleEnPerfil(a: AgenteMinimo, rubroId: string): boolean {
  return esPrincipal(a) || a.rubro_id === rubroId;
}

/** Se toca desde el perfil (editar, publicar, asignar, probar): solo un derivado del mismo rubro. */
export function puedeTocarAgente(a: AgenteMinimo | null | undefined, rubroId: string): boolean {
  return !!a && !esPrincipal(a) && a.rubro_id === rubroId;
}

/** Claves de la biblioteca que le pertenecen al rubro (sin el principal). */
export function clavesDelRubro(agentes: AgenteMinimo[], rubroId: string): Set<string> {
  return new Set((agentes ?? []).filter((a) => puedeTocarAgente(a, rubroId)).map((a) => a.clave));
}

/** Filas con agente_clave (corridas, resultados, versiones) que son del rubro. */
export function filasDeClaves<T extends Record<string, unknown>>(filas: T[], claves: Set<string>, campo: keyof T = "agente_clave" as keyof T): T[] {
  return (filas ?? []).filter((f) => claves.has(String(f[campo] ?? "")));
}

/** Filas con rubro_id: solo las del rubro. Una fila sin rubro_id no se muestra (no sabemos de quién es). */
export function filasDelRubro<T extends { rubro_id?: string | null }>(filas: T[], rubroId: string): T[] {
  return (filas ?? []).filter((f) => f.rubro_id === rubroId);
}

/** Casos de control (o cualquier lista con `rubro`) del perfil. */
export function casosDelPerfil<T extends { rubro: string }>(casos: T[], perfil: RubroSlug): T[] {
  return (casos ?? []).filter((c) => c.rubro === perfil);
}

/**
 * Pedidos de mejora del rubro: los nuevos traen rubro_id; los viejos solo el
 * prefijo «[Nombre · » en el texto. Un pedido con rubro_id de otro perfil
 * nunca entra aunque el texto diga otra cosa.
 */
export function pedidoEsDelRubro(p: { rubro_id?: string | null; pedido?: string | null }, rubroId: string, nombres: string[]): boolean {
  if (p.rubro_id) return p.rubro_id === rubroId;
  const texto = typeof p.pedido === "string" ? p.pedido : "";
  return nombres.some((n) => n && texto.startsWith(`[${n} · `));
}

const NOMBRES_VIEJOS: Record<RubroSlug, string[]> = {
  juridico: ["Jurídico", "Juridico", "VITA", "Estudio Jurídico"],
  coberturas_medicas: ["Coberturas médicas", "Coberturas", "Compara Tu Obra Social"],
  agencia_0km: ["Autos 0 km", "Agencia 0 km", "Automotores Kocos"],
  marketing: ["Marketing", "Kocos Marketing"],
};

/**
 * Nombres con que pudo quedar escrito el perfil en pedidos viejos. 06/12: ya no acepta
 * nombres que mande el navegador (con «perfil=marketing&nombre=Jurídico» se leían
 * pedidos de otro rubro); el nombre de marca lo agrega `nombresDelPerfil`, en el servidor.
 */
export function nombresViejosDelPerfil(perfil: RubroSlug): string[] {
  return [...(NOMBRES_VIEJOS[perfil] ?? [])];
}

/** Un nombre que puede ir dentro de un filtro de la base sin romperlo (sin comas, comillas ni paréntesis). */
function nombreSeguro(n: unknown): n is string {
  return typeof n === "string" && /^[\p{L}\p{N} .'’-]{2,40}$/u.test(n.trim());
}

/**
 * 06/12 · Prefijos aceptados para los pedidos viejos (sin rubro_id) de un perfil: los
 * nombres fijos más el nombre de marca resuelto EN EL SERVIDOR (marcasResueltas), solo
 * si no choca con el de otro perfil (un perfil no puede «llamarse» como otro).
 */
export function nombresDelPerfil(perfil: RubroSlug, marcas?: Partial<Record<RubroSlug, string | null | undefined>> | null): string[] {
  const propios = nombresViejosDelPerfil(perfil);
  const marca = marcas?.[perfil]?.trim();
  if (!nombreSeguro(marca)) return propios;
  const ajenos = new Set<string>();
  for (const otro of PERFILES_BOT) {
    if (otro === perfil) continue;
    for (const n of NOMBRES_VIEJOS[otro]) ajenos.add(n.toLowerCase());
    const m = marcas?.[otro]?.trim();
    if (m) ajenos.add(m.toLowerCase());
  }
  if (ajenos.has(marca.toLowerCase())) return propios;
  return [...new Set([...propios, marca])];
}

/**
 * 06/12 · Filtro de PostgREST para traer los pedidos del rubro EN LA CONSULTA (no en memoria
 * sobre los últimos 400 de todos): rubro_id del perfil, o sin rubro_id y con su prefijo.
 * Sin la columna (0675 sin aplicar), solo por prefijo.
 */
export function filtroPedidosDelRubro(rubroId: string, nombres: string[], conColumna = true): string {
  const prefijos = nombres.filter(nombreSeguro).map((n) => `pedido.like."[${n} · %"`);
  if (!conColumna) return prefijos.join(",");
  if (!prefijos.length) return `rubro_id.eq.${rubroId}`;
  return `rubro_id.eq.${rubroId},and(rubro_id.is.null,or(${prefijos.join(",")}))`;
}

/**
 * 06/12 · Texto del pedido con el prefijo del perfil al frente, para que un pedido guardado
 * sin rubro_id (respaldo sin la 0675) siga apareciendo en su perfil y en ningún otro. Si ya
 * empieza con un prefijo propio, queda igual; cualquier otro texto (incluso uno que imite el
 * prefijo de otro perfil) lleva delante el del perfil.
 */
export function textoPedidoConPrefijo(perfil: RubroSlug, clave: string, pedido: string, nombres: string[] = nombresViejosDelPerfil(perfil)): string {
  const t = String(pedido ?? "").trim();
  if (nombres.some((n) => n && t.startsWith(`[${n} · `))) return t.slice(0, 2000);
  return `[${NOMBRE_PERFIL[perfil]} · bot «${clave}»] ${t}`.slice(0, 2000);
}
