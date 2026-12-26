/**
 * Renglón «Línea que envía» del detalle de campaña (4/12 · auditoría). Antes llevaba tilde verde con solo
 * tener una línea asignada, aunque Meta rechazara su token, y más abajo la misma pantalla decía que la
 * línea no estaba lista. Ahora el tilde sale solo si Meta la confirma. Pura.
 */
export interface RenglonLinea {
  ok: boolean;
  texto: string;
}

export function renglonLineaQueEnvia(
  linea: { label: string; phone_display?: string | null } | null | undefined,
  informe: { ok: boolean; estado: string; etiqueta?: string | null } | null | undefined,
  opciones: { wasender?: boolean } = {}
): RenglonLinea {
  if (!linea) return { ok: false, texto: "sin asignar" };
  const nombre = `${linea.label}${linea.phone_display ? ` (${linea.phone_display})` : ""}`;
  // Las líneas por QR tienen su propio estado en la pantalla de Wasender; acá no se le pregunta a Meta.
  if (opciones.wasender) return { ok: true, texto: nombre };
  if (!informe || informe.estado === "no_comprobado") return { ok: false, texto: `${nombre} · no se pudo comprobar con Meta` };
  if (informe.ok) return { ok: true, texto: nombre };
  const motivo = (informe.etiqueta ?? "").trim();
  return { ok: false, texto: `${nombre} · no puede enviar${motivo ? `: ${motivo[0].toLowerCase()}${motivo.slice(1)}` : ""}` };
}
