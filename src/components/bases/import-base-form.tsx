"use client";

import { ImportFlow, type AreaOption } from "./import-flow";

// 05/12: Jurídico importa solo a Civil (Penal quedó archivada; una sola línea).
const JURIDICO_AREAS: AreaOption[] = [{ value: "civil", label: "Jurídico" }];

/**
 * Importar una base desde la sección Bases. Usa el flujo único de
 * importación (ver ImportFlow): el mismo que la carga desde una campaña y el
 * modo teléfono. Guardar la base no envía mensajes.
 */
export function ImportBaseForm({
  areas = JURIDICO_AREAS,
  basesPath = "/bases",
}: {
  areas?: AreaOption[];
  basesPath?: string;
}) {
  return <ImportFlow areas={areas} basesPath={basesPath} />;
}
