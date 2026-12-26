/**
 * Bitácora común del Cerebro (orden 22, 11/12). Pura: sin base, sin red y sin reloj.
 *
 * Pedido del dueño: «se necesita algún arnés para conectar memoria, cerebro, mapa, agentes,
 * oficina, panel, todo… es como que no se conectaran ni se entendieran entre sí». Respuesta:
 * el Cerebro es el núcleo común. Cada pieza anota acá, en una sola tabla (`cerebro_bitacora`,
 * migración 0709), qué hizo, qué aprendió y qué quedó pendiente; las demás lo leen en su
 * contexto (`contextoDelCerebro`). Así Jarvis sabe lo que hizo la Oficina, el agente sabe lo
 * que decidió el dueño en el chat, y así con todas.
 *
 * Reglas: sin datos personales (se tapan), sin claves (se rechaza la anotación), con topes de
 * largo, y cada rubro separado (la fila lleva el rubro si es de uno solo).
 */
import { taparDatosPersonales } from "@/lib/bandeja-claude";
import { pareceSecreto } from "@/lib/cerebro/conocimiento";
import { esSlugPerfil, type SlugPerfil } from "@/lib/marca";
import { RUBRO_IDS } from "@/lib/rubros";
import { ETIQUETA_RUBRO } from "@/lib/cerebro/contenido";
import { perfilDeRubro } from "@/lib/jarvis/alcance";
import { taparClaves } from "@/lib/seguridad/claves";

/** Las piezas que leen el núcleo (cada una con su `para`). */
export const PIEZAS = ["jarvis", "chat_claude", "agente", "claude_code", "oficina", "empresa"] as const;
export type Pieza = (typeof PIEZAS)[number];

/** Quién puede anotar: las seis piezas y el panel (decisiones del dueño tomadas con un botón). */
export const PIEZAS_BITACORA = [...PIEZAS, "panel"] as const;
export type PiezaBitacora = (typeof PIEZAS_BITACORA)[number];

export const ETIQUETA_PIEZA: Record<PiezaBitacora, string> = {
  jarvis: "Jarvis",
  chat_claude: "Chat Claude",
  agente: "Agente Claude",
  claude_code: "Claude Code",
  oficina: "La Oficina",
  empresa: "La empresa",
  panel: "El panel",
};

export const esPieza = (v: unknown): v is Pieza => typeof v === "string" && (PIEZAS as readonly string[]).includes(v);
export const esPiezaBitacora = (v: unknown): v is PiezaBitacora => typeof v === "string" && (PIEZAS_BITACORA as readonly string[]).includes(v);

/** Topes de largo (los mismos que los `check` de la migración 0709). */
export const TOPES_BITACORA = { rol: 60, que_hizo: 600, que_aprendio: 600, pendiente: 400, referencia: 400 } as const;

/**
 * Lo que manda una pieza para anotar. `rubro` es el slug del perfil o el id del rubro, si el hecho
 * es de uno solo (vacío o null: general). Un rubro que no se reconoce no se adivina: se rechaza.
 */
export interface AnotacionCerebro {
  pieza: PiezaBitacora;
  rol?: string | null;
  rubro?: SlugPerfil | string | null;
  queHizo: string;
  queAprendio?: string | null;
  pendiente?: string | null;
  referencia?: string | null;
}

/** Una fila de `cerebro_bitacora` tal como se guarda y se lee. */
export interface EntradaBitacora {
  id?: string;
  pieza: PiezaBitacora;
  rol: string | null;
  rubro_id: string | null;
  que_hizo: string;
  que_aprendio: string | null;
  pendiente: string | null;
  referencia: string | null;
  created_at: string;
}

/** Fila lista para insertar (sin id ni fecha: los pone la base). */
export type FilaBitacora = Omit<EntradaBitacora, "id" | "created_at">;

/** Deja un texto en una línea, sin datos personales y con tope (corta en palabra y marca con «…»). */
export function limpiarTexto(v: unknown, tope: number): string {
  const s = typeof v === "string" ? v : v == null ? "" : String(v);
  // 12/12: claves primero (ORDENES 12), después datos personales.
  const plano = taparDatosPersonales(taparClaves(s.replace(/\s+/g, " ").trim()));
  return cortar(plano, tope);
}

/** Corta en el último espacio antes del tope y agrega «…». Pura. */
export function cortar(texto: string, tope: number): string {
  if (texto.length <= tope) return texto;
  if (tope <= 1) return "…".slice(0, tope);
  const base = texto.slice(0, tope - 1);
  const espacio = base.lastIndexOf(" ");
  return `${espacio > tope * 0.6 ? base.slice(0, espacio) : base}…`;
}

/**
 * Valida y limpia una anotación. Rechaza la que no dice qué se hizo o trae algo que parece una
 * clave (no se guarda: ni tapada). Los datos personales se tapan con •••.
 */
export function validarAnotacion(a: unknown): { ok: true; fila: FilaBitacora } | { ok: false; error: string } {
  if (!a || typeof a !== "object") return { ok: false, error: "Anotación vacía." };
  const v = a as Record<string, unknown>;
  if (!esPiezaBitacora(v.pieza)) return { ok: false, error: "Pieza desconocida." };
  const crudos = [v.rol, v.queHizo, v.queAprendio, v.pendiente, v.referencia].filter((x) => typeof x === "string") as string[];
  if (crudos.some((t) => pareceSecreto(t))) return { ok: false, error: "La anotación parece traer una clave: no se guarda." };
  const que_hizo = limpiarTexto(v.queHizo, TOPES_BITACORA.que_hizo);
  if (!que_hizo) return { ok: false, error: "Falta qué se hizo." };
  const opcional = (x: unknown, tope: number) => {
    const t = limpiarTexto(x, tope);
    return t ? t : null;
  };
  const rubro = v.rubro == null || v.rubro === "" ? null : esSlugPerfil(v.rubro) ? v.rubro : (perfilDeRubro(typeof v.rubro === "string" ? v.rubro : null) ?? undefined);
  if (rubro === undefined) return { ok: false, error: "Rubro desconocido." };
  return {
    ok: true,
    fila: {
      pieza: v.pieza,
      rol: opcional(v.rol, TOPES_BITACORA.rol),
      rubro_id: rubro ? RUBRO_IDS[rubro] : null,
      que_hizo,
      que_aprendio: opcional(v.queAprendio, TOPES_BITACORA.que_aprendio),
      pendiente: opcional(v.pendiente, TOPES_BITACORA.pendiente),
      referencia: opcional(v.referencia, TOPES_BITACORA.referencia),
    },
  };
}

/**
 * Lo que una pieza con `perfil` puede ver de la bitácora: lo de su rubro y lo general (sin rubro).
 * Sin perfil: solo lo general. Los negocios no se mezclan. Pura.
 */
export function filtrarBitacoraPorRubro<T extends Pick<EntradaBitacora, "rubro_id">>(entradas: readonly T[], perfil: SlugPerfil | null): T[] {
  const id = perfil ? RUBRO_IDS[perfil] : null;
  return entradas.filter((e) => e.rubro_id === null || e.rubro_id === id);
}

/** «11/12 14:05» en hora de Argentina (UTC−3, sin horario de verano). Pura. */
export function fechaCorta(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  const d = new Date(t - 3 * 3600_000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

/** Etiqueta del rubro de una fila («VITA», «Marketing»…) o null si es general. */
export function etiquetaRubroDe(rubroId: string | null): string | null {
  const slug = perfilDeRubro(rubroId);
  return slug ? ETIQUETA_RUBRO[slug] : null;
}

/** Una entrada en un renglón, para el contexto de las piezas. Pura. */
export function lineaDeBitacora(e: EntradaBitacora, tope = 320): string {
  const quien = `${ETIQUETA_PIEZA[e.pieza] ?? e.pieza}${e.rol ? ` (${e.rol})` : ""}`;
  const rubro = etiquetaRubroDe(e.rubro_id);
  const partes = [`${fechaCorta(e.created_at)} · ${quien}${rubro ? ` · ${rubro}` : ""}`, `hizo: ${e.que_hizo}`];
  if (e.que_aprendio) partes.push(`aprendió: ${e.que_aprendio}`);
  if (e.pendiente) partes.push(`queda: ${e.pendiente}`);
  return `- ${cortar(partes.join(" · "), tope)}`;
}

/** ¿El error de Supabase dice que falta la tabla (migración 0709 sin aplicar)? Pura. */
export function faltaLaTabla(error: { code?: string | null; message?: string | null } | null | undefined): boolean {
  if (!error) return false;
  if (error.code === "42P01" || error.code === "PGRST205" || error.code === "PGRST204") return true;
  return /cerebro_bitacora/.test(error.message ?? "") && /(does not exist|not find|no existe|schema cache)/i.test(error.message ?? "");
}

/**
 * ¿El error dice que esa anotación ya estaba? (19/12) Pasa con las referencias únicas del índice
 * de la migración 0716 (acciones del chat): repetir el pedido no anota dos veces. Pura.
 */
export function esAnotacionRepetida(error: { code?: string | null } | null | undefined): boolean {
  return error?.code === "23505";
}

export const AVISO_SIN_BITACORA = "La bitácora común todavía no está en la base: falta aplicar la migración 0709 (la aplican los dueños). Mientras tanto no se anota nada y todo sigue andando.";

/** «4 pasos: leer_archivo ×2, escribir_archivo» a partir de las herramientas usadas. Pura. */
export function resumenDeHerramientas(usadas: readonly { nombre: string; ok?: boolean }[]): string {
  if (usadas.length === 0) return "sin herramientas";
  const cuenta = new Map<string, number>();
  for (const u of usadas) cuenta.set(u.nombre, (cuenta.get(u.nombre) ?? 0) + 1);
  const lista = [...cuenta.entries()].map(([n, c]) => (c > 1 ? `${n} ×${c}` : n)).join(", ");
  return `${usadas.length} ${usadas.length === 1 ? "paso" : "pasos"}: ${lista}`;
}

/** «Dejó 2 propuestas para confirmar (mover_etapa, derivar) y 1 borrador.» Solo tipos: sin títulos ni nombres. Pura. */
export function queHizoConPropuestas(tipos: readonly string[], borradores: number): string {
  const partes: string[] = [];
  if (tipos.length > 0) {
    const unicos = [...new Set(tipos)].join(", ");
    partes.push(`${tipos.length} ${tipos.length === 1 ? "propuesta" : "propuestas"} para confirmar (${unicos})`);
  }
  if (borradores > 0) partes.push(`${borradores} ${borradores === 1 ? "borrador" : "borradores"} de mensaje`);
  return partes.length ? `Dejó ${partes.join(" y ")}.` : "Respondió sin acciones.";
}
