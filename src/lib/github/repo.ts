/**
 * Acceso al repo de GitHub del panel para el agente programador (11/12, ORDENES 20).
 * Solo servidor.
 *
 * Usa un token de grano fino que los dueños cargan en Vercel como
 * GITHUB_TOKEN_PANEL (solo este repo). El token nunca sale de esta capa: no se
 * devuelve, no se registra y no se manda al modelo. Todo pasa por la API REST:
 * contenidos (leer y escribir archivos, un commit por cambio), árboles,
 * comparaciones, referencias (rama de la sesión y etiqueta de respaldo),
 * fusiones y estados de verificación.
 */
import { frenarSalida } from "@/lib/entorno/salidas";
import { RAMA_PRINCIPAL, REPO_DUENO, REPO_NOMBRE } from "@/lib/claude-code/ramas";

const BASE = `https://api.github.com/repos/${REPO_DUENO}/${REPO_NOMBRE}`;
const PLAZO_MS = 20_000;

export const AVISO_SIN_TOKEN_GITHUB = "Falta cargar el token de GitHub del panel (GITHUB_TOKEN_PANEL) en Vercel. Lo cargan los dueños; mientras tanto el agente no puede tocar el repo.";

export function hayTokenGithub(): boolean {
  return Boolean(process.env.GITHUB_TOKEN_PANEL?.trim());
}

/** El cambio no se mandó a GitHub porque el panel no está en producción (423: bloqueado). */
const ESTADO_FRENADO = 423;

export class ErrorGithub extends Error {
  constructor(
    public status: number,
    mensaje: string
  ) {
    super(mensaje);
    this.name = "ErrorGithub";
  }
}

/** Mensaje claro para la pantalla (sin datos del token). */
export function mensajeErrorGithub(e: unknown): string {
  if (e instanceof ErrorGithub) {
    if (e.status === ESTADO_FRENADO) return e.message;
    if (e.status === 401) return "GitHub rechazó el token del panel (¿venció o lo revocaron?). Lo renuevan los dueños en Vercel.";
    if (e.status === 403) return "El token del panel no tiene permiso para esto en GitHub (o se alcanzó el límite de pedidos).";
    if (e.status === 404) return "GitHub no encontró eso en el repo.";
    if (e.status === 409) return "GitHub informó un conflicto: alguien cambió lo mismo al mismo tiempo.";
    if (e.status === 422) return `GitHub no aceptó el pedido: ${e.message}`;
    return `GitHub respondió ${e.status}: ${e.message}`;
  }
  if ((e as any)?.name === "TimeoutError" || (e as any)?.name === "AbortError") return "GitHub tardó demasiado en responder.";
  return "No pude hablar con GitHub.";
}

/** Solo enlaces https (los estados los escriben terceros, como Vercel). */
const enlaceSeguro = (v: unknown): string | null => (typeof v === "string" && /^https:\/\//i.test(v) ? v : null);

const rutaUrl = (ruta: string) => ruta.split("/").map(encodeURIComponent).join("/");

async function gh(camino: string, init: RequestInit & { aceptar?: string } = {}): Promise<{ status: number; datos: any; texto: string }> {
  // 25/12: leer el repo se puede; crear ramas, escribir, abrir pedidos o fusionar, solo en producción.
  const freno = (init.method ?? "GET") === "GET" ? null : frenarSalida("github", "repositorio");
  if (freno) throw new ErrorGithub(ESTADO_FRENADO, freno.mensaje);
  const token = process.env.GITHUB_TOKEN_PANEL?.trim();
  if (!token) throw new ErrorGithub(401, "sin token");
  const r = await fetch(camino.startsWith("https://") ? camino : `${BASE}${camino}`, {
    ...init,
    headers: {
      accept: init.aceptar ?? "application/vnd.github+json",
      authorization: `Bearer ${token}`,
      "x-github-api-version": "2022-11-28",
      "user-agent": "panel-claude-code",
      ...(init.body ? { "content-type": "application/json" } : {}),
    },
    cache: "no-store",
    signal: init.signal ?? AbortSignal.timeout(PLAZO_MS),
  });
  const texto = r.status === 204 ? "" : await r.text();
  let datos: any = null;
  try {
    datos = texto ? JSON.parse(texto) : null;
  } catch {
    datos = null;
  }
  if (!r.ok && r.status !== 404) {
    const msg = typeof datos?.message === "string" ? datos.message.slice(0, 200) : `HTTP ${r.status}`;
    throw new ErrorGithub(r.status, msg);
  }
  return { status: r.status, datos, texto };
}

/** SHA del último commit de una rama, o null si no existe. */
export async function shaDeRama(rama: string): Promise<string | null> {
  const r = await gh(`/git/ref/heads/${rutaUrl(rama)}`);
  if (r.status === 404) return null;
  const sha = r.datos?.object?.sha;
  return typeof sha === "string" ? sha : null;
}

/** Crea una referencia (rama o etiqueta) apuntando a un commit. false si ya existe. */
async function crearReferencia(ref: string, sha: string): Promise<boolean> {
  try {
    await gh("/git/refs", { method: "POST", body: JSON.stringify({ ref, sha }) });
    return true;
  } catch (e) {
    if (e instanceof ErrorGithub && e.status === 422 && /already exists/i.test(e.message)) return false;
    throw e;
  }
}

export const crearRama = (rama: string, sha: string) => crearReferencia(`refs/heads/${rama}`, sha);
export const crearEtiqueta = (nombre: string, sha: string) => crearReferencia(`refs/tags/${nombre}`, sha);

export interface EntradaArbol {
  ruta: string;
  tipo: "archivo" | "carpeta";
  tamano: number | null;
}

/** Árbol completo de un commit (GitHub lo trunca en repos enormes: se avisa). */
export async function arbolDeCommit(sha: string): Promise<{ entradas: EntradaArbol[]; truncado: boolean }> {
  const r = await gh(`/git/trees/${encodeURIComponent(sha)}?recursive=1`);
  if (r.status === 404) return { entradas: [], truncado: false };
  const entradas: EntradaArbol[] = (Array.isArray(r.datos?.tree) ? r.datos.tree : [])
    .filter((t: any) => typeof t?.path === "string" && (t.type === "blob" || t.type === "tree"))
    .map((t: any) => ({ ruta: t.path, tipo: t.type === "tree" ? "carpeta" : "archivo", tamano: typeof t.size === "number" ? t.size : null }));
  return { entradas, truncado: Boolean(r.datos?.truncated) };
}

/** Contenido de un archivo en una rama, o null si no existe. Lanza si es una carpeta o binario. */
export async function leerArchivo(ruta: string, rama: string): Promise<{ contenido: string; sha: string } | null> {
  const r = await gh(`/contents/${rutaUrl(ruta)}?ref=${encodeURIComponent(rama)}`);
  if (r.status === 404) return null;
  if (Array.isArray(r.datos)) throw new ErrorGithub(422, "es una carpeta, no un archivo");
  const sha = String(r.datos?.sha ?? "");
  let contenido: string;
  if (r.datos?.encoding === "base64" && typeof r.datos?.content === "string") {
    contenido = Buffer.from(r.datos.content, "base64").toString("utf8");
  } else {
    // Más de 1 MB: GitHub no manda el contenido en el JSON; se pide crudo.
    const crudo = await gh(`/contents/${rutaUrl(ruta)}?ref=${encodeURIComponent(rama)}`, { aceptar: "application/vnd.github.raw+json" });
    contenido = crudo.texto;
  }
  if (contenido.includes("\u0000")) throw new ErrorGithub(422, "es un archivo binario");
  return { contenido, sha };
}

/** Crea o reemplaza un archivo en una rama (un commit). Devuelve el SHA del commit. */
export async function escribirArchivo(p: { ruta: string; contenido: string; rama: string; mensaje: string; shaPrevio: string | null }): Promise<string> {
  const r = await gh(`/contents/${rutaUrl(p.ruta)}`, {
    method: "PUT",
    body: JSON.stringify({
      message: p.mensaje,
      content: Buffer.from(p.contenido, "utf8").toString("base64"),
      branch: p.rama,
      ...(p.shaPrevio ? { sha: p.shaPrevio } : {}),
    }),
  });
  if (r.status === 404) throw new ErrorGithub(404, "no encontré la rama o el archivo");
  return String(r.datos?.commit?.sha ?? "");
}

/** Comparación base…cabeza: archivos cambiados con su patch. */
export async function comparar(base: string, cabeza: string): Promise<{ archivos: unknown[]; adelante: number; atras: number; estado: string }> {
  const r = await gh(`/compare/${encodeURIComponent(base)}...${encodeURIComponent(cabeza)}?per_page=100`);
  if (r.status === 404) return { archivos: [], adelante: 0, atras: 0, estado: "sin_rama" };
  return { archivos: Array.isArray(r.datos?.files) ? r.datos.files : [], adelante: Number(r.datos?.ahead_by ?? 0), atras: Number(r.datos?.behind_by ?? 0), estado: String(r.datos?.status ?? "") };
}

/** Buscador de código de GitHub (solo indexa main). Rutas que coinciden. */
export async function buscarCodigo(texto: string, carpeta: string): Promise<string[]> {
  // Sin calificadores propios (repo:, org:, user:…): la búsqueda queda siempre en este repo.
  const limpio = texto.replace(/["\\]/g, " ").replace(/\b[a-z_-]+:/gi, " ").replace(/\s+/g, " ").trim();
  const q = `${limpio} repo:${REPO_DUENO}/${REPO_NOMBRE}${carpeta ? ` path:${carpeta}` : ""}`;
  const r = await gh(`https://api.github.com/search/code?q=${encodeURIComponent(q)}&per_page=50`);
  return (Array.isArray(r.datos?.items) ? r.datos.items : []).map((i: any) => String(i?.path ?? "")).filter(Boolean);
}

export interface Verificacion {
  nombre: string;
  estado: "ok" | "falla" | "en_curso" | "otro";
  detalle: string | null;
  url: string | null;
}

/** Estados (Vercel suele informar por acá) y check runs (GitHub Actions) de un commit. */
export async function verificacionesDeCommit(sha: string): Promise<Verificacion[]> {
  const [estados, checks] = await Promise.all([gh(`/commits/${encodeURIComponent(sha)}/status`), gh(`/commits/${encodeURIComponent(sha)}/check-runs?per_page=50`).catch(() => ({ datos: null }) as any)]);
  const salida: Verificacion[] = [];
  for (const s of Array.isArray(estados.datos?.statuses) ? estados.datos.statuses : []) {
    const st = String(s?.state ?? "");
    salida.push({ nombre: String(s?.context ?? "estado"), estado: st === "success" ? "ok" : st === "pending" ? "en_curso" : st === "failure" || st === "error" ? "falla" : "otro", detalle: s?.description ? String(s.description).slice(0, 200) : null, url: enlaceSeguro(s?.target_url) });
  }
  for (const c of Array.isArray(checks.datos?.check_runs) ? checks.datos.check_runs : []) {
    const concl = String(c?.conclusion ?? "");
    const est = String(c?.status ?? "");
    salida.push({ nombre: String(c?.name ?? "check"), estado: est !== "completed" ? "en_curso" : concl === "success" || concl === "neutral" || concl === "skipped" ? "ok" : concl === "failure" || concl === "timed_out" || concl === "cancelled" ? "falla" : "otro", detalle: c?.output?.title ? String(c.output.title).slice(0, 200) : null, url: enlaceSeguro(c?.html_url) });
  }
  return salida;
}

/** Fusiona una rama en main por API. */
export async function fusionarEnMain(rama: string, mensaje: string): Promise<{ resultado: "fusionada"; sha: string } | { resultado: "nada" } | { resultado: "conflicto" }> {
  try {
    const r = await gh("/merges", { method: "POST", body: JSON.stringify({ base: RAMA_PRINCIPAL, head: rama, commit_message: mensaje }) });
    if (r.status === 204) return { resultado: "nada" };
    if (r.status === 404) throw new ErrorGithub(404, "no encontré la rama");
    return { resultado: "fusionada", sha: String(r.datos?.sha ?? "") };
  } catch (e) {
    if (e instanceof ErrorGithub && e.status === 409) return { resultado: "conflicto" };
    throw e;
  }
}

/**
 * Agente Claude del panel (11/12): abre el pull request de una rama del panel
 * hacia main, o devuelve el que ya estaba abierto. NO fusiona: publicar sigue
 * siendo el botón «Publicar» (dos pasos, con respaldo de main).
 */
export async function abrirPullRequest(rama: string, titulo: string, cuerpo: string): Promise<{ numero: number; url: string; nuevo: boolean }> {
  if (!/^claude-panel\/[0-9]{8}-[a-z0-9]{4,12}$/.test(rama)) throw new ErrorGithub(422, "solo ramas del panel");
  const existentes = await gh(`/pulls?state=open&head=${encodeURIComponent(`${REPO_DUENO}:${rama}`)}&base=${encodeURIComponent(RAMA_PRINCIPAL)}&per_page=1`);
  const previo = Array.isArray(existentes.datos) ? existentes.datos[0] : null;
  if (previo?.number) return { numero: Number(previo.number), url: enlaceSeguro(previo.html_url) ?? "", nuevo: false };
  const r = await gh("/pulls", { method: "POST", body: JSON.stringify({ title: titulo.slice(0, 200), head: rama, base: RAMA_PRINCIPAL, body: cuerpo.slice(0, 20_000), maintainer_can_modify: true }) });
  if (r.status === 404) throw new ErrorGithub(404, "no encontré la rama en GitHub (¿la subiste?)");
  return { numero: Number(r.datos?.number ?? 0), url: enlaceSeguro(r.datos?.html_url) ?? "", nuevo: true };
}
