/**
 * Claves fuera de los textos guardados (12/12, ORDENES 12 y 20). Pura.
 *
 * El dueño pegó un token de GitHub en el chat Claude del panel y quedó
 * guardado en texto en la base. Desde ahora todo texto escrito por el dueño o
 * por un modelo pasa por acá antes de guardarse: las credenciales con formato
 * reconocible se cambian por «[clave tapada]». El texto normal no se toca
 * (sin reglas genéricas de «números largos»: los SHA de git, los id y los
 * números de un texto quedan como están).
 *
 * 12/12 (tarea 3 del traspaso): sumados Resend (re_…) y ampliado el resto. Lo
 * ya guardado antes de esta tarea no se reescribe acá (sería una migración de
 * datos aparte, con su propio análisis de qué columnas y cuánto texto tocar);
 * esto cubre lo que se guarda desde ahora.
 */

export const CLAVE_TAPADA = "[clave tapada]";

type Patron = { nombre: string; re: RegExp; reemplazo?: (...grupos: string[]) => string };

/** Valor de «clave = …» que parece un secreto: tiene números o es largo (una palabra suelta no). */
function pareceSecreto(valor: string): boolean {
  return /\d/.test(valor) || valor.length >= 16;
}

/** Nombres de campo que siempre esconden un secreto (en inglés técnico). */
const NOMBRE_SIEMPRE_SECRETO = /(password|passwd|secret|api[_-]?key|access[_-]?key|private[_-]?key|(^|_)pat)$/i;

export const PATRONES_DE_CLAVES: readonly Patron[] = [
  // Bloques de clave privada (PEM).
  { nombre: "clave privada", re: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g },
  // Usuario y contraseña dentro de una URL (postgres://usuario:contraseña@host).
  { nombre: "contraseña en URL", re: /\b([a-z][a-z0-9+.-]{1,20}:\/\/[^\s:/@]+:)([^\s@/]{3,})(@)/gi, reemplazo: (_t, antes, _c, arroba) => `${antes}${CLAVE_TAPADA}${arroba}` },
  // GitHub: tokens finos (github_pat_) y clásicos (ghp_, gho_, ghu_, ghs_, ghr_).
  { nombre: "GitHub", re: /\bgithub_pat_[A-Za-z0-9_]{20,}/g },
  { nombre: "GitHub", re: /\bgh[pousr]_[A-Za-z0-9]{20,}/g },
  // Anthropic (sk-ant-…) y otras «sk-…» largas.
  { nombre: "Anthropic", re: /\bsk-ant-[A-Za-z0-9_-]{10,}/g },
  { nombre: "sk", re: /\bsk-(?:proj-|svcacct-|admin-)?[A-Za-z0-9_-]{24,}/g },
  // Google (Gemini, Maps…): AIza + 35.
  { nombre: "Google", re: /\bAIza[0-9A-Za-z_-]{30,}/g },
  // Meta: tokens de acceso EAA… largos.
  { nombre: "Meta", re: /\bEAA[A-Za-z0-9]{30,}/g },
  // Slack.
  { nombre: "Slack", re: /\bxox[abposr]-[A-Za-z0-9-]{10,}/g },
  // Supabase: claves secretas nuevas (las publicables no son secretas).
  { nombre: "Supabase", re: /\bsb_secret_[A-Za-z0-9_-]{16,}/g },
  // JWT (por ejemplo, la service role de Supabase): tres partes y las dos primeras son JSON.
  { nombre: "JWT", re: /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g },
  // Stripe, AWS, npm, Resend y bots de Telegram.
  { nombre: "Stripe", re: /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}/g },
  { nombre: "AWS", re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g },
  { nombre: "npm", re: /\bnpm_[A-Za-z0-9]{36}\b/g },
  { nombre: "Resend", re: /\bre_[A-Za-z0-9_]{16,}/g },
  { nombre: "Telegram", re: /\b\d{8,10}:AA[A-Za-z0-9_-]{30,}/g },
  // Encabezados: «Bearer …» y «Authorization: Basic …» largos.
  { nombre: "Bearer", re: /(\bBearer\s+)([A-Za-z0-9._~+/=-]{20,})/gi, reemplazo: (_t, antes) => `${antes}${CLAVE_TAPADA}` },
  { nombre: "Basic", re: /(\bAuthorization\s*:\s*Basic\s+)([A-Za-z0-9+/=]{12,})/gi, reemplazo: (_t, antes) => `${antes}${CLAVE_TAPADA}` },
  // «token = …», «WASENDER_PAT: …», «api_key=…», «clave: …» (Wasender y cualquier variable con clave).
  {
    nombre: "asignación",
    re: /\b((?:[A-Za-z0-9]+_)*(?:token|api[_-]?key|access[_-]?key|private[_-]?key|secret|password|passwd|pat|contrase(?:ñ|n)a|clave|service[_-]?role[_-]?key))(["']?\s*[=:]\s*["']?)([^\s"',;<>]{8,})/gi,
    reemplazo: (todo, nombre, igual, valor) => (valor.startsWith("[") || valor.startsWith("•") || !(NOMBRE_SIEMPRE_SECRETO.test(nombre) || pareceSecreto(valor)) ? todo : `${nombre}${igual}${CLAVE_TAPADA}`),
  },
];

/**
 * Cambia por «[clave tapada]» las credenciales con formato reconocible
 * (GitHub, Anthropic, Google, Meta, Slack, Supabase, JWT, Bearer, Stripe,
 * AWS, npm, Resend, Telegram, contraseñas en URL, claves privadas y
 * «token=…»). Repetible: tapar dos veces da lo mismo. Lo que no es texto
 * vuelve igual.
 */
export function taparClaves(texto: string): string;
export function taparClaves<T>(texto: T): T;
export function taparClaves(texto: unknown): unknown {
  if (typeof texto !== "string" || texto.length < 8) return texto;
  let r = texto;
  for (const p of PATRONES_DE_CLAVES) {
    r = p.reemplazo ? r.replace(p.re, p.reemplazo as (...a: any[]) => string) : r.replace(p.re, CLAVE_TAPADA);
  }
  return r;
}

/** ¿El texto tiene alguna credencial reconocible? */
export function tieneClaves(texto: unknown): boolean {
  return typeof texto === "string" && taparClaves(texto) !== texto;
}

/** Tapa las claves en todos los textos de un objeto o una lista (por ejemplo, un JSON que se guarda). */
export function taparClavesProfundo<T>(v: T, prof = 0): T {
  if (typeof v === "string") return taparClaves(v) as unknown as T;
  if (prof > 8 || v === null || typeof v !== "object") return v;
  if (Array.isArray(v)) return v.map((x) => taparClavesProfundo(x, prof + 1)) as unknown as T;
  return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, taparClavesProfundo(x, prof + 1)])) as T;
}
