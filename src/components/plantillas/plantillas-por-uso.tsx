"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { previewBody, sourceLabel, VARIABLE_SOURCES } from "@/lib/plantillas/catalogo";
import type { CeldaMatriz, FilaMatriz, Matriz, OpcionCelda } from "@/lib/plantillas/por-uso";

/**
 * «Plantillas por uso» (05/12): para cada uso (primer mensaje, seguimiento, recontacto,
 * reapertura) y cada línea del perfil, qué plantilla sale HOY y cómo cambiarla a mano.
 * Cambiar no envía nada: solo elige cuál usa el panel la próxima vez.
 */
export function PlantillasPorUso({ perfil, matriz }: { perfil: string; matriz: Matriz }) {
  const tituloId = useId();
  return (
    <section aria-labelledby={tituloId} className="space-y-3 text-sm">
      <div>
        <h3 id={tituloId} className="text-base font-semibold text-slate-800">
          Plantillas por uso
        </h3>
        <p className="text-xs text-slate-500">
          Qué mensaje sale en cada momento, línea por línea. Si hay varias, sale la que elijas; si no elegiste ninguna, la más
          nueva que se pueda usar. Cambiarla no envía nada.
        </p>
      </div>

      {matriz.enRevision.length > 0 && (
        <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
          <p className="font-semibold">Plantillas para revisar ({matriz.enRevision.length})</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {matriz.enRevision.map((t) => (
              <li key={t.id}>
                <span className="font-medium">{t.name}</span> ({t.language}): {t.motivo}
              </li>
            ))}
          </ul>
          <p className="mt-1">No se borran ni se bloquean: elegí otra en los usos donde salen.</p>
        </div>
      )}

      {matriz.lineas.length === 0 ? (
        <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
          Este perfil no tiene líneas activas: primero se cargan en «Perfil, nombres y líneas».
        </p>
      ) : (
        <ol className="space-y-3">
          {matriz.filas.map((fila, i) => (
            <FilaUso key={fila.key} fila={fila} numero={i + 1} perfil={perfil} lineas={matriz.lineas} />
          ))}
        </ol>
      )}
    </section>
  );
}

function FilaUso({
  fila,
  numero,
  perfil,
  lineas,
}: {
  fila: FilaMatriz;
  numero: number;
  perfil: string;
  lineas: { id: string; label: string }[];
}) {
  const id = useId();
  return (
    <li aria-labelledby={id} className="rounded-lg border border-slate-200 p-3">
      <p id={id} className="font-medium text-slate-800">
        {numero}. {fila.label}
      </p>
      <p className="text-xs text-slate-500">{fila.cuando}</p>
      <div className={`mt-2 grid gap-2 ${lineas.length > 1 ? "md:grid-cols-2" : ""}`}>
        {fila.celdas.map((c) => (
          <Celda
            key={c.line_id}
            celda={c}
            fila={fila}
            perfil={perfil}
            linea={lineas.find((l) => l.id === c.line_id)?.label ?? "Línea"}
            mostrarLinea={lineas.length > 1}
          />
        ))}
      </div>
    </li>
  );
}

function textoDe(o: OpcionCelda): string {
  if (!o.body_text) return "(sin texto)";
  return previewBody({ bodyText: o.body_text, bodyVariables: o.variables }, (_v, i) => `[${sourceLabel(o.fuentes[i] ?? "")}]`);
}

function Celda({
  celda,
  fila,
  perfil,
  linea,
  mostrarLinea,
}: {
  celda: CeldaMatriz;
  fila: FilaMatriz;
  perfil: string;
  linea: string;
  mostrarLinea: boolean;
}) {
  const router = useRouter();
  const baseId = useId();
  const [elegida, setElegida] = useState<string>("");
  const opcion = celda.opciones.find((o) => o.template_id === elegida) ?? null;
  const [fuentes, setFuentes] = useState<string[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  function elegir(templateId: string) {
    setElegida(templateId);
    setMsg(null);
    setFuentes(celda.opciones.find((o) => o.template_id === templateId)?.fuentes ?? []);
  }

  async function guardar(templateId: string | null) {
    setOcupado(true);
    setMsg(null);
    try {
      const res = await fetch("/api/plantillas/por-uso", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          perfil,
          line_id: celda.line_id,
          purpose: fila.purpose,
          template_id: templateId,
          ...(templateId && opcion && !opcion.asignada ? { variable_sources: fuentes } : {}),
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        setMsg({ ok: true, text: templateId ? "Listo: desde ahora sale esta." : "Listo: vuelve a salir la más nueva." });
        setElegida("");
        router.refresh();
      } else setMsg({ ok: false, text: d.error ?? "No se pudo guardar." });
    } finally {
      setOcupado(false);
    }
  }

  const sale = celda.sale;
  const selectId = `${baseId}-sel`;
  const noUsables = celda.opciones.filter((o) => !o.usable).length;
  return (
    <div className="rounded-md bg-slate-50 p-2">
      {mostrarLinea && <p className="text-xs font-semibold uppercase text-slate-500">{linea}</p>}

      {sale ? (
        <div>
          <p className="text-slate-800">
            <span className="text-xs text-slate-500">Sale hoy: </span>
            <span className="font-medium">{sale.name}</span> <span className="text-xs text-slate-500">({sale.language})</span>
            {celda.estado === "elegida" && <span className="ml-1 rounded-full bg-slate-200 px-2 py-0.5 text-xs text-slate-700">Elegida a mano</span>}
            {sale.revision && (
              <span className="ml-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">En revisión</span>
            )}
          </p>
          {sale.revision && <p className="text-xs text-amber-800">{sale.revision}</p>}
          <details className="mt-1">
            <summary className="cursor-pointer text-xs font-medium text-slate-700 underline focus-visible:outline focus-visible:outline-2">
              Ver el texto
            </summary>
            <p className="mt-1 whitespace-pre-wrap rounded bg-white p-2 text-xs text-slate-700">{textoDe(sale)}</p>
          </details>
        </div>
      ) : (
        <p className="text-slate-700">
          <span className="font-medium">No sale nada.</span> <span className="text-xs text-slate-500">{fila.siFalta}</span>
        </p>
      )}
      {celda.aviso && <p className="mt-1 text-xs text-amber-800">{celda.aviso}</p>}

      {celda.opciones.length === 0 ? (
        <p className="mt-2 text-xs text-slate-500">
          No hay plantillas aprobadas de este perfil en la cuenta de esta línea: sincronizalas desde Meta con «Leer plantillas de
          Meta», más abajo en esta misma sección.
        </p>
      ) : (
        <div className="mt-2 space-y-2">
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-0 flex-1">
              <label htmlFor={selectId} className="block text-xs text-slate-600">
                Cambiar la que sale
              </label>
              <select
                id={selectId}
                value={elegida}
                onChange={(e) => elegir(e.target.value)}
                disabled={ocupado}
                aria-describedby={noUsables > 0 ? `${selectId}-nota` : undefined}
                className="mt-0.5 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm"
              >
                <option value="">Elegí una plantilla…</option>
                {celda.opciones.map((o) => (
                  <option key={o.template_id} value={o.template_id} disabled={!o.usable}>
                    {o.name} ({o.language}){o.asignada ? "" : " · nueva para este uso"}
                    {o.revision ? " · en revisión" : ""}
                    {o.usable ? "" : ` — no disponible: ${o.problemas[0] ?? "no se puede usar en esta línea"}`}
                  </option>
                ))}
              </select>
              {noUsables > 0 && (
                <p id={`${selectId}-nota`} className="mt-0.5 text-xs text-slate-500">
                  {noUsables === 1 ? "Una no se puede elegir" : `${noUsables} no se pueden elegir`}: el motivo está al lado del nombre.
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => guardar(elegida)}
              disabled={!opcion || !opcion.usable || ocupado}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 disabled:opacity-50"
            >
              {ocupado ? "Guardando…" : "Usar esta"}
            </button>
            {celda.estado === "elegida" || celda.estado === "reemplazo" ? (
              <button
                type="button"
                onClick={() => guardar(null)}
                disabled={ocupado}
                className="rounded-lg px-2 py-1.5 text-xs text-slate-600 underline focus-visible:outline focus-visible:outline-2 disabled:opacity-50"
              >
                Quitar la elección
              </button>
            ) : null}
          </div>

          {opcion && (
            <div className="rounded bg-white p-2 text-xs text-slate-700">
              {opcion.revision && <p className="mb-1 font-medium text-amber-800">En revisión: {opcion.revision}</p>}
              {!opcion.asignada && opcion.variables.length > 0 && (
                <fieldset className="mb-1 space-y-1">
                  <legend className="text-slate-600">Con qué dato se completa cada variable</legend>
                  {opcion.variables.map((v, i) => {
                    const fid = `${baseId}-v${i}`;
                    return (
                      <div key={v} className="flex items-center gap-2">
                        <label htmlFor={fid} className="w-12 font-mono">{`{{${v}}}`}</label>
                        <select
                          id={fid}
                          value={fuentes[i] ?? ""}
                          onChange={(e) => setFuentes((f) => f.map((x, j) => (j === i ? e.target.value : x)))}
                          className="rounded-md border border-slate-300 bg-white px-2 py-1"
                        >
                          {VARIABLE_SOURCES.map((s) => (
                            <option key={s.key} value={s.key}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                </fieldset>
              )}
              <p className="whitespace-pre-wrap">{textoDe({ ...opcion, fuentes })}</p>
            </div>
          )}
        </div>
      )}
      <p role="status" className={`mt-1 text-xs ${msg?.ok ? "text-green-700" : "font-medium text-red-700"}`}>
        {msg?.text ?? ""}
      </p>
    </div>
  );
}
