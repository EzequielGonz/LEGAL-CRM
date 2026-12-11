"use client";
/** Dibuja el Markdown de Claude con elementos de React (sin HTML crudo). */
import { memo, useState } from "react";
import { bloques, type Bloque, type Linea } from "@/lib/claude/markdown";

function EnLinea({ v }: { v: Linea[] }) {
  return (
    <>
      {v.map((x, i) => {
        if (x.t === "texto")
          return x.v.split("\n").map((parte, k, todas) => (
            <span key={`${i}-${k}`}>
              {parte}
              {k < todas.length - 1 ? <br /> : null}
            </span>
          ));
        if (x.t === "codigo") return <code key={i}>{x.v}</code>;
        if (x.t === "negrita") return <strong key={i}><EnLinea v={x.v} /></strong>;
        if (x.t === "cursiva") return <em key={i}><EnLinea v={x.v} /></em>;
        return (
          <a key={i} href={x.href} target="_blank" rel="noopener noreferrer">
            <EnLinea v={x.v} />
          </a>
        );
      })}
    </>
  );
}

function BloqueCodigo({ lenguaje, v }: { lenguaje: string; v: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <div className="cl-codigo">
      <div className="cl-codigo-cab">
        <span>{lenguaje || "código"}</span>
        <button
          type="button"
          className="cl-mini"
          onClick={() => {
            void navigator.clipboard?.writeText(v).then(() => {
              setCopiado(true);
              window.setTimeout(() => setCopiado(false), 1600);
            });
          }}
        >
          {copiado ? "Copiado" : "Copiar"}
        </button>
      </div>
      <pre>
        <code>{v}</code>
      </pre>
    </div>
  );
}

function Bloques({ v }: { v: Bloque[] }) {
  return (
    <>
      {v.map((b, i) => {
        switch (b.t) {
          case "titulo": {
            const Tag = (["h3", "h3", "h4", "h5"] as const)[b.nivel - 1];
            return <Tag key={i}><EnLinea v={b.v} /></Tag>;
          }
          case "parrafo":
            return <p key={i}><EnLinea v={b.v} /></p>;
          case "codigo":
            return <BloqueCodigo key={i} lenguaje={b.lenguaje} v={b.v} />;
          case "lista": {
            const items = b.items.map((it, k) => <li key={k}><EnLinea v={it} /></li>);
            return b.ordenada ? <ol key={i} start={b.inicio}>{items}</ol> : <ul key={i}>{items}</ul>;
          }
          case "cita":
            return <blockquote key={i}><Bloques v={b.v} /></blockquote>;
          case "tabla":
            return (
              <div key={i} className="cl-tabla" role="region" aria-label="Tabla" tabIndex={0}>
                <table>
                  <thead>
                    <tr>{b.cabecera.map((c, k) => <th key={k} scope="col"><EnLinea v={c} /></th>)}</tr>
                  </thead>
                  <tbody>
                    {b.filas.map((f, k) => (
                      <tr key={k}>{f.map((c, j) => <td key={j}><EnLinea v={c} /></td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case "separador":
            return <hr key={i} />;
        }
      })}
    </>
  );
}

export const Markdown = memo(function Markdown({ texto }: { texto: string }) {
  return (
    <div className="cl-md">
      <Bloques v={bloques(texto)} />
    </div>
  );
});
