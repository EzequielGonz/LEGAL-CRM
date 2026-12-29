"use client";

import { useEffect, useState } from "react";
import type { DireccionChats } from "@/lib/chats/direccion";
import type { GrupoChats } from "@/lib/chats/tipos";
import type { SlugPerfil } from "@/lib/marca";

type Cambio = Partial<DireccionChats>;
type Alternativa = readonly [valor: string, texto: string];

const FOCO = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]";
const CAMPO = `min-h-11 w-full rounded-lg border border-[var(--e-control)] bg-[var(--e-superficie-2)] px-3 text-sm text-[var(--e-texto)] ${FOCO}`;
export const BOTON_CHICO = `inline-flex min-h-11 items-center justify-center rounded-lg border border-[var(--e-control)] bg-[var(--e-superficie)] px-3 text-sm font-medium text-[var(--e-texto)] hover:bg-[var(--e-superficie-2)] ${FOCO}`;

const RESPUESTAS: readonly Alternativa[] = [["respondieron", "Respondieron"], ["sin_respuesta", "Sin respuesta"]];
const CANALES: readonly Alternativa[] = [
  ["whatsapp", "WhatsApp (todos)"], ["whatsapp_meta", "WhatsApp oficial (Meta)"], ["whatsapp_wasender", "WhatsApp por QR (Wasender)"],
  ["instagram", "Instagram"], ["facebook", "Facebook"], ["landing", "Landing"],
];
const ATENCIONES: readonly Alternativa[] = [
  ["esperan", "Espera respuesta"], ["tomados", "Atendés vos"], ["requiere_humano", "Requiere atención humana"],
  ["humano_en_curso", "Atención humana en curso"], ["ia", "Atiende el asistente"], ["detenidos", "Detenidos"],
];

/** Un filtro que se prende y se apaga. Con mouse baja a 36 px para dejarle lugar a la lista. */
export function Interruptor({ puesto, alTocar, children }: { puesto: boolean; alTocar: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={puesto}
      onClick={alTocar}
      className={`inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-full border px-2 text-sm font-medium [@media(pointer:fine)]:min-h-9 ${FOCO} ${
        puesto ? "border-[var(--e-aro-fuerte)] bg-[var(--e-oro-suave)] text-[var(--e-oro-texto)]" : "border-[var(--e-control)] text-[var(--e-texto)] hover:bg-[var(--e-superficie-2)]"
      }`}
    >
      {children}
    </button>
  );
}

function Lista({ nombre, valor, vacio, alternativas, alElegir }: { nombre: string; valor: string | null; vacio: string; alternativas: readonly Alternativa[]; alElegir: (v: string | null) => void }) {
  return (
    <select aria-label={nombre} value={valor ?? ""} onChange={(e) => alElegir(e.target.value || null)} className={CAMPO}>
      <option value="">{vacio}</option>
      {alternativas.map(([v, t]) => (
        <option key={v} value={v}>
          {t}
        </option>
      ))}
    </select>
  );
}

/** Filtros de Todas: los de todos los días a la vista; el resto, plegado y con la cuenta de los puestos. */
export function FiltrosTodas({ perfil, direccion, alCambiar }: { perfil: SlugPerfil; direccion: DireccionChats; alCambiar: (cambio: Cambio) => void }) {
  const [abiertos, setAbiertos] = useState(false);
  const [bases, setBases] = useState<readonly Alternativa[] | "error" | null>(null);
  const { atencion } = direccion;
  const aLaVista = atencion === "esperan" || atencion === "tomados";
  const puestos = [direccion.base, direccion.respuesta, direccion.canal, direccion.area, aLaVista ? null : atencion].filter(Boolean).length;

  useEffect(() => {
    if (!abiertos || Array.isArray(bases)) return;
    const control = new AbortController();
    fetch(`/api/inbox?opciones=1&perfil=${perfil}`, { cache: "no-store", signal: control.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: { bases: { id: string; nombre: string }[] }) => setBases(d.bases.map((b) => [b.id, b.nombre] as const)))
      .catch(() => control.signal.aborted || setBases("error"));
    return () => control.abort();
    // Con «bases» en la lista, un error se volvería a pedir solo sin parar: se reintenta al volver a abrir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abiertos, perfil]);

  // El valor llega de una de las listas de arriba y la dirección lo vuelve a comprobar.
  const cambiar = (clave: "base" | "respuesta" | "canal" | "area" | "atencion") => (v: string | null) => alCambiar({ [clave]: v } as Cambio);

  return (
    <div className="space-y-2">
      <div role="group" aria-label="Filtros" className="flex flex-wrap gap-1">
        <Interruptor puesto={atencion === "esperan"} alTocar={() => alCambiar({ atencion: atencion === "esperan" ? null : "esperan" })}>
          Espera respuesta
        </Interruptor>
        <Interruptor puesto={atencion === "tomados"} alTocar={() => alCambiar({ atencion: atencion === "tomados" ? null : "tomados" })}>
          Atendés vos
        </Interruptor>
        <button
          type="button"
          aria-label={puestos ? `Más filtros (${puestos} ${puestos === 1 ? "puesto" : "puestos"})` : "Más filtros"}
          aria-expanded={abiertos}
          aria-controls="chats-mas-filtros"
          onClick={() => setAbiertos((v) => !v)}
          title="Más filtros"
          className={`ml-auto inline-flex min-h-11 min-w-11 items-center justify-center gap-1 whitespace-nowrap rounded-full px-2 text-sm font-medium [@media(pointer:fine)]:min-h-9 ${FOCO} ${puestos || abiertos ? "bg-[var(--e-oro-suave)] text-[var(--e-oro-texto)]" : "text-[var(--e-texto-2)] hover:bg-[var(--e-superficie-2)] hover:text-[var(--e-texto)]"}`}
        >
          <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
            <path d="M2.5 5h5m4 0h2m-11 6h2m4 0h5M9.5 3.25v3.5m-3 2.5v3.5" />
          </svg>
          {/* En la columna de 320 px los tres botones entran en un renglón solo con el ícono. */}
          <span className="md:max-2xl:hidden">Filtros</span>
          {puestos ? <span className="tabular-nums">{puestos}</span> : null}
        </button>
      </div>
      <div id="chats-mas-filtros" hidden={!abiertos}>
        {abiertos ? (
          <div className="grid gap-1">
            <Lista nombre="Base" valor={direccion.base} vacio={bases === "error" ? "No se pudieron leer las bases" : "Todas las bases y entrantes"} alternativas={Array.isArray(bases) ? bases : direccion.base ? [[direccion.base, "La base elegida"]] : []} alElegir={cambiar("base")} />
            <Lista nombre="Respuesta" valor={direccion.respuesta} vacio="Con y sin respuesta" alternativas={RESPUESTAS} alElegir={cambiar("respuesta")} />
            <Lista nombre="Canal" valor={direccion.canal} vacio="Todos los canales" alternativas={CANALES} alElegir={cambiar("canal")} />
            {/* Penal tiene su botón arriba, porque sirve en los cinco grupos. */}
            {perfil === "juridico" ? <Lista nombre="Área" valor={direccion.area} vacio="Civil y Penal" alternativas={[["civil", "Solo Civil"]]} alElegir={(v) => alCambiar({ area: v as DireccionChats["area"], penal: false })} /> : null}
            <Lista nombre="Atención" valor={atencion} vacio="Toda la atención" alternativas={ATENCIONES} alElegir={cambiar("atencion")} />
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** La búsqueda mira solo el grupo abierto: con una puesta se ofrece ampliarla a todos los chats (24/12). */
export function BuscarEnTodas({ busqueda, grupo, alBuscar }: { busqueda: string | null; grupo: GrupoChats | null; alBuscar: () => void }) {
  if (!busqueda?.trim() || !grupo || grupo === "todas") return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[var(--e-texto-2)]">
      <span>Solo en este grupo.</span>
      <button type="button" onClick={alBuscar} className={BOTON_CHICO}>
        Buscar en todas
      </button>
    </div>
  );
}
