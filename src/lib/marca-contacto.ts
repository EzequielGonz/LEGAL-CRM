/**
 * Contacto público de la marca al guardar el brief (5/12, auditoría).
 *
 * El formulario solo muestra WhatsApp, web y dirección. Antes, guardar armaba
 * el contacto de cero con esas tres claves y se perdía todo lo demás (correo,
 * redes, horario, teléfono). Ahora lo que el formulario no muestra se conserva
 * y solo se pisan las claves que sí edita. Pura.
 */
export const CLAVES_CONTACTO_DEL_FORMULARIO = ["whatsapp", "web", "direccion"] as const;

const texto = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export function fusionarContactoDeMarca(previo: unknown, enviado: unknown): Record<string, string> {
  const salida: Record<string, string> = {};
  if (previo && typeof previo === "object" && !Array.isArray(previo)) {
    for (const [k, v] of Object.entries(previo as Record<string, unknown>)) {
      const t = texto(v, 200);
      if (t) salida[k] = t;
    }
  }
  const e = enviado && typeof enviado === "object" && !Array.isArray(enviado) ? (enviado as Record<string, unknown>) : {};
  for (const k of CLAVES_CONTACTO_DEL_FORMULARIO) {
    const t = texto(e[k], 200);
    // Lo que el formulario edita manda: vacío a propósito lo quita.
    if (t) salida[k] = t;
    else delete salida[k];
  }
  return salida;
}
