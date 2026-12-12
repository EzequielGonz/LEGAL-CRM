/**
 * Rutas del repo que el agente programador puede leer o escribir (11/12, ORDENES 20). Pura.
 *
 * El agente trabaja por la API de GitHub sobre un solo repo; una ruta es
 * siempre relativa a la raíz de ese repo. Se rechaza todo lo que pueda salir
 * del repo (absolutas, «..», barras invertidas, caracteres de control) y los
 * archivos de secretos. Para escribir hay además zonas cuidadas: los flujos de
 * GitHub Actions (corren con los secretos del repo) y los controles de Claude
 * (`.claude/hooks`, `.claude/settings*.json`).
 */

export type ModoRuta = "lectura" | "escritura";
export type RutaValidada = { ok: true; ruta: string } | { ok: false; error: string };

export const MAX_LARGO_RUTA = 300;

/** Archivos que nunca se leen ni se escriben: claves y credenciales. */
function esArchivoSecreto(segmentos: string[]): boolean {
  const base = segmentos[segmentos.length - 1].toLowerCase();
  if (segmentos.some((s) => s.toLowerCase() === ".vercel")) return true;
  // .env, .env.local, .env.production… (la plantilla .env.example sí se puede ver).
  if (/^\.env(\..+)?$/.test(base) && base !== ".env.example" && base !== ".env.sample") return true;
  if (/\.(pem|key|p12|pfx|jks|keystore)$/.test(base)) return true;
  if (/^id_(rsa|dsa|ecdsa|ed25519)(\.pub)?$/.test(base)) return true;
  if (base === ".npmrc" || base === ".netrc" || base === ".pypirc") return true;
  if (/^(credentials|secrets?|service[-_]account)(\.[a-z]+)?$/.test(base)) return true;
  return false;
}

/** Zonas que el agente puede leer pero no escribir. */
function esZonaProtegida(ruta: string): boolean {
  const r = ruta.toLowerCase();
  return r.startsWith(".github/workflows/") || r.startsWith(".claude/hooks/") || /^\.claude\/settings[^/]*\.json$/.test(r);
}

/**
 * Valida y normaliza una ruta del repo. Quita «./» del principio y barras
 * repetidas al final; nunca acepta salir de la raíz.
 */
export function validarRutaRepo(crudo: unknown, modo: ModoRuta = "lectura"): RutaValidada {
  if (typeof crudo !== "string") return { ok: false, error: "La ruta tiene que ser un texto." };
  let ruta = crudo.trim();
  while (ruta.startsWith("./")) ruta = ruta.slice(2);
  ruta = ruta.replace(/\/+$/, "");
  if (!ruta) return { ok: false, error: "Falta la ruta." };
  if (ruta.length > MAX_LARGO_RUTA) return { ok: false, error: "La ruta es demasiado larga." };
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(ruta)) return { ok: false, error: "La ruta tiene caracteres no válidos." };
  if (ruta.includes("\\")) return { ok: false, error: "Usá barras normales (/) en la ruta." };
  if (ruta.startsWith("/") || /^[a-z]:/i.test(ruta) || ruta.startsWith("~")) return { ok: false, error: "La ruta tiene que ser relativa a la raíz del repo." };
  const segmentos = ruta.split("/");
  if (segmentos.some((s) => s === "" || s === "." || s === "..")) return { ok: false, error: "La ruta no puede salir del repo ni tener tramos vacíos." };
  if (segmentos.some((s) => s.toLowerCase() === ".git")) return { ok: false, error: "La carpeta .git no se toca." };
  if (esArchivoSecreto(segmentos)) return { ok: false, error: "Ese archivo guarda claves: no lo leo ni lo escribo. Las claves las cargan los dueños en Vercel." };
  if (modo === "escritura" && esZonaProtegida(ruta)) return { ok: false, error: "Esa zona (flujos de GitHub o controles de Claude) no se edita desde el panel." };
  return { ok: true, ruta };
}

/** Carpeta para listar: como una ruta, pero vacía significa la raíz. */
export function validarCarpetaRepo(crudo: unknown): RutaValidada {
  if (crudo === undefined || crudo === null || (typeof crudo === "string" && /^\s*(\.\/?|\/)?\s*$/.test(crudo))) return { ok: true, ruta: "" };
  return validarRutaRepo(crudo, "lectura");
}

/**
 * ¿El texto parece tener una clave adentro? Se usa para no escribir secretos en
 * el repo aunque el pedido lo diga. Pura.
 */
export function pareceSecreto(contenido: string): boolean {
  const patrones = [
    /sk-ant-[a-z0-9]{2,}-[A-Za-z0-9_-]{20,}/, // Anthropic
    /\bgh[pousr]_[A-Za-z0-9]{30,}\b/, // GitHub clásico
    /\bgithub_pat_[A-Za-z0-9_]{40,}\b/, // GitHub de grano fino
    /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
    /\bAKIA[0-9A-Z]{16}\b/, // AWS
    /\bsk_live_[A-Za-z0-9]{20,}\b/, // Stripe
    /\bxox[abpr]-[A-Za-z0-9-]{20,}\b/, // Slack
    /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\b/, // JWT (p. ej. clave de servicio de Supabase)
    /\bEAA[A-Za-z0-9]{60,}\b/, // token de Meta
  ];
  return patrones.some((p) => p.test(contenido));
}
