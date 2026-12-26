export interface PhoneNormalizationResult {
  /** Formato final que espera la API de WhatsApp (549 + código de área + abonado), o null si no había nada que interpretar. */
  phone: string | null;
  /** "alta" = confiamos en el resultado. "revisar" = lo normalizamos con una regla genérica pero puede estar mal (otro código de área, error de tipeo, etc.) y conviene que un humano lo confirme antes de una campaña. */
  confidence: "alta" | "revisar";
  original: string;
}

/**
 * Normaliza teléfonos argentinos al formato E.164 sin "+" que usa la API de
 * WhatsApp: 54 + 9 + código de área + abonado (sin el 0 de larga distancia
 * ni el 15 de discado móvil local).
 *
 * Cubre con confianza alta los formatos más comunes: ya en formato
 * internacional (con o sin 9), formato local con o sin el 0 inicial, y el
 * caso particular de CABA/GBA con "15" (área "11" + 15 + 8 dígitos).
 *
 * Para otros códigos de área que también usan "15" en el discado local no
 * hay forma genérica de saber dónde cortar sin una tabla de códigos de área
 * completa, así que en esos casos devolvemos el mejor intento pero con
 * confidence "revisar" en vez de arriesgarnos a inventar un número
 * incorrecto silenciosamente.
 */
export function normalizePhoneAR(raw: string | null | undefined): PhoneNormalizationResult {
  const original = raw ?? "";
  if (!raw || !raw.trim()) {
    return { phone: null, confidence: "revisar", original };
  }

  let digits = raw.replace(/[^\d]/g, "");

  if (digits.startsWith("54")) {
    digits = digits.slice(2);
  }
  if (digits.startsWith("9") && digits.length > 10) {
    digits = digits.slice(1);
  }
  // 0 de larga distancia nacional (ej: "011...")
  digits = digits.replace(/^0/, "");

  // CABA/GBA con "15": área "11" + "15" + 8 dígitos = 12 dígitos.
  if (digits.length === 12 && digits.startsWith("1115")) {
    digits = "11" + digits.slice(4);
  }

  if (digits.length === 10) {
    return { phone: `549${digits}`, confidence: "alta", original };
  }

  // Menos de 9 dígitos nunca puede ser un teléfono argentino completo (ni
  // con el código de área más corto se llega a 10) — típicamente es un DNI
  // (7-8 dígitos) metido por error en la columna de teléfono. Mejor
  // rechazarlo como inválido que inventar un número que WhatsApp va a
  // rechazar de todos modos, silenciosamente creando un contacto con datos
  // basura.
  if (digits.length >= 9) {
    return { phone: `549${digits}`, confidence: "revisar", original };
  }

  return { phone: null, confidence: "revisar", original };
}

/** Qué hacer con el teléfono que alguien escribió a mano en la ficha (25/12). `phone` null = lo dejó vacío. */
export type TelefonoEditado = { phone: string | null } | { error: string };

export const TEXTO_TELEFONO_INVALIDO =
  "Ese teléfono no parece válido. Escribilo con el código de área, sin 0 ni 15 (por ejemplo, 11 2345-6789). Si es de otro país, empezá con + y el código del país.";

export const TEXTO_TELEFONO_CON_54 =
  "Ese número empieza con un código de área argentino. Si es de Argentina, escribilo con +54 adelante (por ejemplo, +54 11 2345-6789). Si es de otro país, revisá el código del país.";

/**
 * Teléfono editado en la ficha → el formato que usa el resto del sistema (solo dígitos, con código de país). Pura.
 * - Si el texto es idéntico al guardado, o no se entiende y tiene las mismas cifras, no se toca (puede ser de otro país).
 * - Con «+» (o 00) y otro país, se guarda tal cual, solo los dígitos: nunca se le antepone 549.
 * - Con «+» (o 00) y 10 cifras que empiezan como un código de área argentino, se pide confirmarlo con +54.
 * - Argentino: se acepta solo lo que se entiende con seguridad; ante la duda, se pide de nuevo en vez de adivinar.
 */
export function telefonoEditado(escrito: unknown, guardado: string | null | undefined): TelefonoEditado {
  if (escrito === null || escrito === undefined) return { phone: null };
  if (typeof escrito !== "string") return { error: TEXTO_TELEFONO_INVALIDO };
  const texto = escrito.trim();
  if (!texto) return { phone: null };
  // Lo guardado puede no tener números («sin dato»): si no lo cambió, tampoco traba el resto de la ficha.
  if (guardado && texto === guardado.trim()) return { phone: guardado };
  const digitos = texto.replace(/\D/g, "");
  const leido = interpretarTelefono(texto, digitos);
  return "error" in leido && guardado && digitos && digitos === guardado.replace(/\D/g, "") ? { phone: guardado } : leido;
}

function interpretarTelefono(texto: string, digitos: string): TelefonoEditado {
  const internacional = texto.startsWith("+") ? digitos : /^00[1-9]/.test(digitos) ? digitos.slice(2) : null;
  if (internacional && !internacional.startsWith("54")) {
    if (/^(11|2|3)\d*$/.test(internacional) && internacional.length === 10) return { error: TEXTO_TELEFONO_CON_54 };
    return /^[1-9]\d{7,14}$/.test(internacional) ? { phone: internacional } : { error: TEXTO_TELEFONO_INVALIDO };
  }
  const r = normalizePhoneAR(internacional ?? texto);
  // Los códigos de área argentinos empiezan con 11, 2 o 3: «15 2345-6789» es un celular sin código de área.
  return r.phone && r.confidence === "alta" && /^549(11|2|3)/.test(r.phone) ? { phone: r.phone } : { error: TEXTO_TELEFONO_INVALIDO };
}
