import type { Intento } from "@/lib/chat/envio-unico";

/**
 * Borrador del chat (24/12, NAV-8): lo escrito sin enviar se guarda en esta pestaña del navegador, por conversación,
 * para que siga ahí al salir y volver o al recargar. Lleva la clave del
 * último intento de envío (25/12): al recargar, reintentar lo mismo no lo manda dos veces. Si el navegador no deja guardar, no pasa nada.
 */
export interface BorradorChat {
  texto: string;
  /** Texto que se mandó sin saber si salió, mientras lo escrito siga siendo ese: hay que avisar para no mandarlo dos veces. */
  dudoso: string | null;
  /** El último intento que no terminó bien, para repetirlo con la misma clave. */
  intento?: Intento;
}

function leerIntento(v: unknown): { intento?: Intento } {
  const { clave, firma, enDuda, despuesDe } = (v ?? {}) as Partial<Intento>;
  if (typeof clave !== "string" || typeof firma !== "string") return {};
  return { intento: { clave, firma, ...(enDuda === true ? { enDuda } : {}), ...(typeof despuesDe === "string" ? { despuesDe } : {}) } };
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
    if (typeof b?.texto !== "string") return null;
    const conIntento = leerIntento(b.intento);
    return b.texto.trim() || conIntento.intento ? { texto: b.texto, dudoso: typeof b.dudoso === "string" ? b.dudoso : null, ...conIntento } : null;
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

/**
 * Guarda lo escrito, con la duda solo si sigue siendo el texto mandado; con el cuadro vacío, borra. Un intento sin
 * confirmar se conserva igual: pudo ser solo un adjunto, o se puede volver a escribir lo mismo.
 */
export function guardarBorrador(conversacionId: string, texto: string, mandado: string | null, intento: Intento | null = null): void {
  if (!texto.trim() && !intento) return borrarBorrador(conversacionId);
  try {
    sessionStorage.setItem(clave(conversacionId), JSON.stringify({ texto, dudoso: sigueEnDuda(mandado, texto) ? mandado : null, ...(intento ? { intento } : {}) } satisfies BorradorChat));
  } catch {
    /* sin almacenamiento */
  }
}

/** 26/12: suma un texto sugerido a lo que ya estaba escrito, sin pisarlo ni repetirlo. En un renglón: el campo es así. Pura. */
export function sumarAlBorrador(escrito: string, sugerido: string): string {
  const nuevo = sugerido.replace(/\s+/g, " ").trim();
  const previo = escrito.trimEnd();
  if (!nuevo || previo.endsWith(nuevo)) return escrito;
  return previo ? `${previo} ${nuevo}` : nuevo;
}
