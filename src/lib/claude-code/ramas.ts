/**
 * Nombres de ramas y respaldos del agente programador (11/12, ORDENES 20). Pura.
 *
 *  - Cada sesión trabaja en una rama nueva `claude-panel/AAAAMMDD-xxxx`, nunca en main.
 *  - Publicar guarda antes una etiqueta `respaldo/main-AAAAMMDD-HHMM` apuntando
 *    al main de ese momento (misma convención que `.claude/hooks/bloqueos.py`),
 *    con la hora de Buenos Aires.
 */

export const REPO_DUENO = "EzequielGonz";
export const REPO_NOMBRE = "LEGAL-CRM";
export const RAMA_PRINCIPAL = "main";
export const PREFIJO_RAMA = "claude-panel/";

const ZONA = "America/Argentina/Buenos_Aires";

function partesAr(fecha: Date): Record<string, string> {
  const f = new Intl.DateTimeFormat("en-GB", { timeZone: ZONA, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
  const p: Record<string, string> = {};
  for (const x of f.formatToParts(fecha)) p[x.type] = x.value;
  return p;
}

/** AAAAMMDD en hora argentina. */
export function fechaCortaAr(fecha: Date): string {
  const p = partesAr(fecha);
  return `${p.year}${p.month}${p.day}`;
}

/** Deja solo minúsculas y números (4 a 12). */
export function normalizarCorto(corto: string): string {
  const limpio = String(corto ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 12);
  return limpio.length >= 4 ? limpio : limpio.padEnd(4, "0");
}

/** `claude-panel/AAAAMMDD-xxxx` para una sesión nueva. */
export function nombreRamaSesion(fecha: Date, corto: string): string {
  return `${PREFIJO_RAMA}${fechaCortaAr(fecha)}-${normalizarCorto(corto)}`;
}

/** ¿Es una rama creada por el panel? (las únicas que el agente puede tocar o fusionar). */
export function esRamaDelPanel(rama: unknown): rama is string {
  return typeof rama === "string" && /^claude-panel\/[0-9]{8}-[a-z0-9]{4,12}$/.test(rama);
}

/**
 * Etiqueta del respaldo de main antes de publicar. Si ya existe una con ese
 * minuto (intento 1) se agregan los segundos; si también existe, un número.
 */
export function nombreRespaldo(fecha: Date, intento = 0): string {
  const p = partesAr(fecha);
  const base = `respaldo/main-${p.year}${p.month}${p.day}-${p.hour}${p.minute}`;
  if (intento <= 0) return base;
  if (intento === 1) return `${base}${p.second}`;
  return `${base}${p.second}-${intento}`;
}

/** URL de la rama en GitHub (para el botón «Ver en GitHub»). */
export function urlRama(rama: string): string {
  return `https://github.com/${REPO_DUENO}/${REPO_NOMBRE}/tree/${rama.split("/").map(encodeURIComponent).join("/")}`;
}

/** URL de la comparación main…rama en GitHub. */
export function urlComparacion(rama: string): string {
  return `https://github.com/${REPO_DUENO}/${REPO_NOMBRE}/compare/${RAMA_PRINCIPAL}...${rama.split("/").map(encodeURIComponent).join("/")}`;
}
