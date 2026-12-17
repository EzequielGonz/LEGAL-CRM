/**
 * 11/12 (auditoría B, P5): teléfonos fuera de los registros de Vercel.
 * Los registros (console.log/console.error) no son la base: se copian, se
 * comparten para depurar y no tienen permisos por perfil. Ahí van solo ids y,
 * si hace falta reconocer un número, tapado. Funciones puras.
 */

/** Teléfono tapado para registros: dos primeros dígitos y los cuatro últimos («54••••1234»). */
export function taparTelefono(v: unknown): string {
  const d = String(v ?? "").replace(/\D/g, "");
  if (d.length < 7) return "••••";
  return `${d.slice(0, 2)}••••${d.slice(-4)}`;
}

/** Claves que en las respuestas de Meta y Wasender traen un número de teléfono. */
const CLAVES_TELEFONO = new Set(["input", "wa_id", "to", "from", "phone", "phone_number", "number", "recipient", "recipient_id", "jid", "remotejid", "msisdn"]);

/** Números largos sueltos dentro de un texto (con o sin «+» y «@s.whatsapp.net»). */
const NUMERO_EN_TEXTO = /\+?\d[\d\s-]{8,}\d(@[a-z.]+)?/gi;

/** Copia de un objeto con los teléfonos tapados (por nombre de clave y dentro de los textos). */
export function taparTelefonosEnObjeto(valor: unknown, profundidad = 0): unknown {
  if (profundidad > 8) return "[…]";
  if (typeof valor === "string") return valor.replace(NUMERO_EN_TEXTO, (m) => taparTelefono(m));
  if (typeof valor === "number") return String(valor).length >= 9 ? taparTelefono(valor) : valor;
  if (Array.isArray(valor)) return valor.map((x) => taparTelefonosEnObjeto(x, profundidad + 1));
  if (valor && typeof valor === "object") {
    const salida: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(valor as Record<string, unknown>)) {
      salida[k] = CLAVES_TELEFONO.has(k.toLowerCase()) && (typeof v === "string" || typeof v === "number") ? taparTelefono(v) : taparTelefonosEnObjeto(v, profundidad + 1);
    }
    return salida;
  }
  return valor;
}
