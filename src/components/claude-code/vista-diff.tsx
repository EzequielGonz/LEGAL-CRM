"use client";
/** Diff de un archivo, línea a línea, con números viejo y nuevo (texto plano, sin HTML crudo). */
import type { LineaDiff } from "@/lib/claude-code/diff";

const MAX_LINEAS = 1500;

export function VistaDiff({ lineas }: { lineas: LineaDiff[] | null }) {
  if (lineas === null) return <p className="cl-nota cc-diff-nota">GitHub no muestra el detalle de este archivo (es binario o muy grande). Miralo en GitHub.</p>;
  if (lineas.length === 0) return <p className="cl-nota cc-diff-nota">Sin diferencias de texto.</p>;
  const visibles = lineas.slice(0, MAX_LINEAS);
  return (
    <div className="cc-diff" role="region" aria-label="Diferencias del archivo" tabIndex={0}>
      <pre className="cc-diff-pre">
        {visibles.map((l, k) => {
          const signo = l.tipo === "suma" ? "+" : l.tipo === "resta" ? "−" : l.tipo === "salto" ? "" : " ";
          return (
            <span key={k} className={`cc-dl cc-dl-${l.tipo}`}>
              <span className="cc-dl-n" aria-hidden="true">
                {l.tipo === "salto" ? "" : (l.viejo ?? "")}
              </span>
              <span className="cc-dl-n" aria-hidden="true">
                {l.tipo === "salto" ? "" : (l.nuevo ?? "")}
              </span>
              <span className="cc-dl-t">
                {l.tipo === "suma" ? <span className="sr-only">Sumada: </span> : l.tipo === "resta" ? <span className="sr-only">Quitada: </span> : null}
                <span aria-hidden="true">{signo}</span>
                {l.tipo === "salto" ? "⋯" : l.texto}
              </span>
              {"\n"}
            </span>
          );
        })}
      </pre>
      {lineas.length > MAX_LINEAS ? <p className="cl-nota cc-diff-nota">Muestro {MAX_LINEAS} de {lineas.length} líneas. El resto se ve en GitHub.</p> : null}
    </div>
  );
}
