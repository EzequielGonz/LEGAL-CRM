"use client";

import { useRef, useState } from "react";
import { Boton } from "@/components/premium/boton";

const normalizar = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export interface GrupoNav {
  id: string;
  titulo: string;
  resumen?: string;
}

/**
 * Buscador de Configuración (reorganización 2, 18/10). Los grupos son
 * tarjetas plegadas; buscar abre las que tienen coincidencias y oculta el
 * resto (solo presentación: no desmonta formularios ni descarta lo escrito).
 */
export function NavegacionAjustes({ grupos: _grupos }: { grupos: GrupoNav[] }) {
  const campo = useRef<HTMLInputElement>(null);
  const abiertos = useRef(new Map<HTMLDetailsElement, boolean>());
  const [q, setQ] = useState("");
  const [aviso, setAviso] = useState("");
  const filtrar = (texto: string) => {
    setQ(texto);
    const palabras = normalizar(texto.trim()).split(/\s+/).filter(Boolean);
    const buscando = palabras.length > 0;
    let visibles = 0;
    document.querySelectorAll<HTMLElement>("[data-grupo-ajustes]").forEach((g) => {
      let enGrupo = 0;
      const titulo = normalizar(g.querySelector("summary")?.textContent ?? "");
      g.querySelectorAll<HTMLElement>("[data-buscar]").forEach((s) => {
        const contenido = titulo + " " + normalizar(s.dataset.buscar ?? "");
        const ok = palabras.every(palabra => contenido.includes(palabra));
        s.hidden = !ok;
        if (ok) enGrupo++;
      });
      g.hidden = buscando && enGrupo === 0 && !palabras.every(palabra => titulo.includes(palabra));
      if (g instanceof HTMLDetailsElement) {
        if (buscando) {
          if (!abiertos.current.has(g)) abiertos.current.set(g, g.open);
          g.open = !g.hidden;
        } else {
          g.open = abiertos.current.get(g) ?? g.open;
          abiertos.current.delete(g);
        }
      }
      visibles += enGrupo;
    });
    if (buscando && !visibles) {
      setAviso("No encontramos ese ajuste. Probá con otra palabra o limpiá la búsqueda.");
      return;
    }
    setAviso(buscando ? `${visibles} ${visibles === 1 ? "sección coincide" : "secciones coinciden"} con «${texto.trim()}».` : "");
  };
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <label className="min-w-0 flex-1">
          <span className="sr-only">Buscar en Configuración</span>
          <input
            ref={campo}
            type="search"
            onKeyDown={e => {
              if (e.key === "Escape" && q) {
                e.preventDefault();
                e.stopPropagation();
                filtrar("");
              }
            }}
            value={q}
            onChange={(e) => filtrar(e.target.value)}
            placeholder="Buscar un ajuste (por ejemplo: horario, PIN, plantillas)"
            className="tactil w-full rounded-xl border border-[var(--e-borde)] bg-[var(--e-superficie)] px-4 [box-shadow:var(--e-sombra)]"
          />
        </label>
        {q && <Boton variante="secundario" tamano="sm" onClick={() => { filtrar(""); campo.current?.focus(); }}>Limpiar</Boton>}
      </div>
      <p role="status" aria-live="polite" className={aviso ? "text-sm text-[var(--e-texto-2)]" : "sr-only"}>
        {aviso}
      </p>
    </div>
  );
}
