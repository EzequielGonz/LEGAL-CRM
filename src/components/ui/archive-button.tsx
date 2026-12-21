"use client";

import { Boton } from "@/components/premium/boton";
import { pedirConfirmacion } from "@/components/ui/dialogo-confirmar";
import { useState } from "react";
import { useRouter } from "next/navigation";

/** Para archivar pedimos confirmación. Recuperar sigue siendo directo. */
export function ArchiveButton({
  endpoint,
  name,
  archived,
  kind,
  redirectTo,
}: {
  endpoint: string;
  name: string;
  archived: boolean;
  kind: "base" | "campaña";
  redirectTo?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const accion = archived ? "Recuperar" : "Archivar";
  const objeto = kind === "base" ? "la base" : "la campaña";

  async function run(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    if (!archived) {
      const aceptado = await pedirConfirmacion({
        titulo: `¿Archivar ${objeto} «${name}»?`,
        texto: kind === "campaña"
          ? "No se borra nada. Si está en curso queda pausada y al recuperarla sigue pausada."
          : "No se borra nada. Podés recuperarla cuando quieras.",
        confirmar: "Sí, archivar",
        peligro: true,
      });
      if (!aceptado) return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accion: archived ? "recuperar" : "archivar" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "No se pudo completar.");
        return;
      }
      if (redirectTo && !archived) router.push(redirectTo);
      else router.refresh();
    } catch {
      setError("No se pudo conectar. Revisá la conexión y volvé a intentar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="flex flex-col items-end gap-1">
      <Boton
        variante={archived ? "secundario" : "peligro"}
        tamano="sm"
        onClick={run}
        cargando={busy}
        etiqueta={`${accion} ${objeto} «${name}»`}
        title={`${accion} ${objeto}`}
      >
        {busy ? (archived ? "Recuperando…" : "Archivando…") : accion}
      </Boton>
      {error && <span role="alert" className="text-xs text-[var(--e-error)]">{error}</span>}
    </span>
  );
}
