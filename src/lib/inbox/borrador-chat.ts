/**
 * Borrador del chat (24/12, NAV-8): lo escrito sin enviar se guarda en esta pestaña del navegador, por conversación,
 * para que siga ahí al salir y volver o al recargar. No participa del envío. Si el navegador no deja guardar, no pasa nada.
 */
export interface BorradorChat {
  texto: string;
  /** Texto que se mandó sin saber si salió, mientras lo escrito siga siendo ese: hay que avisar para no mandarlo dos veces. */
  dudoso: string | null;
}

/** ¿Lo escrito sigue siendo el texto mandado (o un retoque)? Sí, si conserva más de la mitad entre el comienzo y el final. */
export function sigueEnDuda(mandado: string | null, escrito: string): boolean {
  const a = mandado?.trim() ?? "";
  const b = escrito.trim();
  if (!a || !b) return false;
  if (b.includes(a)) return true;
  const tope = Math.min(a.length, b.length);
  let inicio = 0;
  while (inicio < tope && a[inicio] === b[inicio]) inicio++;
  let fin = 0;
  while (fin < tope - inicio && a[a.length - 1 - fin] === b[b.length - 1 - fin]) fin++;
  return inicio + fin > a.length / 2;
}

const clave = (conversacionId: string) => `crm:chat:borrador:${conversacionId}`;

export function leerBorrador(conversacionId: string): BorradorChat | null {
  try {
    const b = JSON.parse(sessionStorage.getItem(clave(conversacionId)) ?? "null");
    return typeof b?.texto === "string" && b.texto.trim() ? { texto: b.texto, dudoso: typeof b.dudoso === "string" ? b.dudoso : null } : null;
  } catch {
    return null;
  }
}

export function borrarBorrador(conversacionId: string): void {
  try {
    sessionStorage.removeItem(clave(conversacionId));
  } catch {
    /* sin almacenamiento */
  }
}

/** Guarda lo escrito, con la duda solo si sigue siendo el texto mandado; con el cuadro vacío, borra. */
export function guardarBorrador(conversacionId: string, texto: string, mandado: string | null): void {
  if (!texto.trim()) return borrarBorrador(conversacionId);
  try {
    sessionStorage.setItem(clave(conversacionId), JSON.stringify({ texto, dudoso: sigueEnDuda(mandado, texto) ? mandado : null } satisfies BorradorChat));
  } catch {
    /* sin almacenamiento */
  }
}
