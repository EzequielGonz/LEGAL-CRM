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

/** Cómo empieza un número argentino sin el 0 ni el 15: ningún código de área empieza con otra cosa. */
const EMPIEZA_COMO_ARGENTINO = /^(11|2|3)/;

/**
 * Países cuyo número completo tiene 10 cifras y empieza con 2 o 3, como uno argentino sin el 54 (25/12): código del
 * país → cómo es el número nacional. Los demás códigos con 2 o 3 llevan otro largo, así que con 10 cifras no son de ahí.
 */
const PAISES_DE_10_CIFRAS: Record<string, RegExp> = {
  "32": /^[1-9]\d{7}$/, // Bélgica, fijo
  "36": /^[1-9]\d{7}$/, // Hungría, fijo
  "230": /^[2-8]\d{6}$/, // Mauricio, fijo
  "238": /^[259]\d{6}$/, // Cabo Verde
  "239": /^[29]\d{6}$/, // Santo Tomé y Príncipe
  "248": /^[24]\d{6}$/, // Seychelles
  "269": /^[347]\d{6}$/, // Comoras
  "297": /^(5[2689]|6[0-469]|7[347]|9[69])\d{5}$/, // Aruba (297 también es Comodoro Rivadavia)
  "354": /^[4-8]\d{6}$/, // Islandia
  "372": /^[3-7]\d{6}$/, // Estonia
};

/** Cifras de un número escrito con «+» o 00 adelante; null si no viene así. */
function cifrasInternacionales(texto: string): string | null {
  const digitos = texto.replace(/\D/g, "");
  return /^\(?\s*\+/.test(texto.trim()) ? digitos : /^00[1-9]/.test(digitos) ? digitos.slice(2) : null;
}

/**
 * Número de otro país escrito con «+» o 00, o null si no lo es o puede ser uno argentino mal escrito. Pura.
 * Si las primeras cifras también son un código de área argentino (3546 es Calamuchita), se acepta solo con el código
 * del país separado del resto.
 */
function deOtroPais(texto: string, cifras: string): string | null {
  if (/^11\d{8}$/.test(cifras) || /^[23]\d\d15\d{7}$/.test(cifras)) return null;
  if (!/^[23]\d{9}$/.test(cifras)) return /^[1-9]\d{7,14}$/.test(cifras) ? cifras : null;
  const codigo = Object.keys(PAISES_DE_10_CIFRAS).find((c) => cifras.startsWith(c));
  if (!codigo || !PAISES_DE_10_CIFRAS[codigo].test(cifras.slice(codigo.length))) return null;
  const separado = texto.replace(/^\D*(00)?\D*/, "").match(/^\d+/)?.[0] === codigo;
  return separado || !/^(2[234689]|3[3-8])/.test(cifras) ? cifras : null;
}

/**
 * Teléfono escrito por una persona en una planilla o un formulario (25/12). Pura. Lee igual que `normalizePhoneAR` lo
 * que ya se entendía y, además, saca los ceros de más, toma el primer número completo si hay varios y respeta el de
 * otro país con «+». Lo que no puede ser un número argentino da null: antes quedaba como contacto imposible de contactar.
 *
 * `normalizePhoneAR` no cambia a propósito: se usa contra teléfonos ya guardados y tiene que dar lo mismo que
 * `normalize_phone_ar` en la base, o una baja anterior dejaría de encontrarse.
 */
export function telefonoEscrito(raw: string | null | undefined): PhoneNormalizationResult {
  const original = raw ?? "";
  const partes = original.split(/[^\d\s()+.-]+|\s-\s/).filter((p) => /\d/.test(p));
  const completo = partes.map(leerUnTelefono).find(estaCompleto);
  return { ...(completo ?? leerUnTelefono(original)), original };
}

const estaCompleto = (r: { phone: string | null; confidence: string }) => !!r.phone && (r.confidence === "alta" || /^549\d{10}$/.test(r.phone));

function leerUnTelefono(texto: string): Pick<PhoneNormalizationResult, "phone" | "confidence"> {
  const internacional = cifrasInternacionales(texto);
  const { phone, confidence } = normalizePhoneAR(texto.replace(/\D/g, "").replace(/^0+/, ""));
  const nacional = phone?.slice(3) ?? "";
  const argentino = confidence === "alta" && EMPIEZA_COMO_ARGENTINO.test(nacional);
  if (internacional && !internacional.startsWith("54")) {
    const otro = deOtroPais(texto, internacional);
    // Acá no se puede preguntar: si también se lee como argentino, gana el argentino, salvo que el código del país sea claro.
    if (otro && (!argentino || (otro.length === 10 && !otro.startsWith("297")))) return { phone: otro, confidence: "alta" };
  }
  if (argentino) return { phone, confidence };
  // Con 12 cifras sobran las dos del 15: están justo después de un código de área de 3 o de 4.
  const con15 = nacional.match(/^([23]\d\d)15(\d{7})$/) ?? nacional.match(/^([23]\d{3})15(\d{6})$/);
  if (con15) return { phone: `549${con15[1]}${con15[2]}`, confidence: "revisar" };
  return { phone: EMPIEZA_COMO_ARGENTINO.test(nacional) && nacional.length <= 12 ? phone : null, confidence: "revisar" };
}

/** Teléfono de un formulario público: el número completo, o el texto para pedirle a la persona que lo corrija. Pura. */
export function telefonoDeFormulario(escrito: string): { phone: string } | { error: string } {
  const r = telefonoEscrito(escrito);
  return r.phone && estaCompleto(r) ? { phone: r.phone } : { error: TEXTO_TELEFONO_INVALIDO };
}

/** Qué hacer con el teléfono que alguien escribió a mano en la ficha (25/12). `phone` null = lo dejó vacío. */
export type TelefonoEditado = { phone: string | null } | { error: string };

export const TEXTO_TELEFONO_INVALIDO =
  "Ese teléfono no parece válido. Escribilo con el código de área, sin 0 ni 15 (por ejemplo, 11 2345-6789). Si es de otro país, empezá con + y el código del país.";

export const TEXTO_TELEFONO_CON_54 =
  "Ese número empieza con un código de área argentino. Si es de Argentina, escribilo con +54 adelante (por ejemplo, +54 11 2345-6789). Si es de otro país, separá el código del país con un espacio (por ejemplo, +598 99 123 456).";

/**
 * Teléfono editado en la ficha → el formato que usa el resto del sistema (solo dígitos, con código de país). Pura.
 * - Si el texto es idéntico al guardado, o no se entiende y tiene las mismas cifras, no se toca (puede ser de otro país).
 * - Con «+» (o 00) y otro país, se guarda tal cual, solo los dígitos: nunca se le antepone 549.
 * - Con «+» (o 00) y 10 cifras que empiezan como un código de área argentino, se pide confirmarlo con +54, salvo que
 *   el código del país y el largo existan de verdad (Islandia, Bélgica, Aruba).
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
  const leido = interpretarTelefono(texto);
  return "error" in leido && guardado && digitos && digitos === guardado.replace(/\D/g, "") ? { phone: guardado } : leido;
}

function interpretarTelefono(texto: string): TelefonoEditado {
  const internacional = cifrasInternacionales(texto);
  if (internacional && !internacional.startsWith("54")) {
    const otro = deOtroPais(texto, internacional);
    if (otro) return { phone: otro };
    return { error: /^(11|2[234689]|3[3-8])\d{8}(\d\d)?$/.test(internacional) ? TEXTO_TELEFONO_CON_54 : TEXTO_TELEFONO_INVALIDO };
  }
  const r = normalizePhoneAR(internacional ?? texto);
  // «15 2345-6789» es un celular sin código de área.
  return r.phone && r.confidence === "alta" && EMPIEZA_COMO_ARGENTINO.test(r.phone.slice(3)) ? { phone: r.phone } : { error: TEXTO_TELEFONO_INVALIDO };
}
