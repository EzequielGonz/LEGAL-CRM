"use client";

import { useState, type FormEvent } from "react";
import { ETIQUETA_RUBRO, type RubroCerebro } from "@/lib/cerebro/contenido";
import { TITULO_COLUMNA, pendientesVisibles, type AccionPendiente, type ColumnaPendiente, type PendienteVivo } from "@/lib/cerebro/pendientes";
import { RUBRO_IDS, type RubroSlug } from "@/lib/rubros";
import type { Alcance } from "@/lib/alcance";

/**
 * Tablero de pendientes del Cerebro (06/12: en la base, migración 0690). Antes
 * era texto fijo del 21/11 y «Ya lo hice» solo dejaba una propuesta; ahora:
 *  - «Hecho» lo cierra y queda guardado;
 *  - «Responder» (preguntas) guarda la respuesta y la suma como regla a lo
 *    aprendido, así el Cerebro la usa al contestar;
 *  - «Delegar» deja una tarea en la Oficina con el rubro del pendiente (si es
 *    de todos, se elige: un rubro, los 4 juntos o todo el panel);
 *  - «Archivar» lo saca de la lista sin borrarlo; «Deshacer» lo reabre.
 * La columna «Claude» muestra lo que hay abierto de verdad en la Oficina.
 * Todo lo que escribe pide confirmación. Sin datos de personas.
 */

export interface TareaClaude {
  id: string;
  titulo: string;
  rubro_id: string | null;
  etapa: string;
}

const COLOR: Record<RubroCerebro, string> = {
  todos: "var(--pink)",
  juridico: "var(--vita)",
  coberturas_medicas: "var(--cob)",
  agencia_0km: "var(--auto)",
  marketing: "var(--mkt)",
};
const FILTROS: RubroCerebro[] = ["todos", "juridico", "marketing", "coberturas_medicas", "agencia_0km"];
const SLUG_DE: Record<string, RubroSlug> = Object.fromEntries(Object.entries(RUBRO_IDS).map(([s, id]) => [id, s as RubroSlug]));
const rubroDe = (id: string | null): RubroCerebro => (id ? SLUG_DE[id] ?? "todos" : "todos");

const DESTINOS_GENERALES: { valor: string; etiqueta: string }[] = [
  { valor: "panel", etiqueta: "Todo el panel" },
  { valor: "cuatro_juntos", etiqueta: "Los 4 rubros juntos" },
  { valor: "juridico", etiqueta: "VITA (Jurídico)" },
  { valor: "marketing", etiqueta: "Kocos Marketing" },
  { valor: "coberturas_medicas", etiqueta: "Coberturas médicas" },
  { valor: "agencia_0km", etiqueta: "Autos 0 km" },
];

function alcanceDe(valor: string): Alcance | string {
  if (valor === "panel") return { tipo: "panel" };
  if (valor === "cuatro_juntos") return { tipo: "rubros", rubros: ["juridico", "coberturas_medicas", "agencia_0km", "marketing"], modo: "juntos" };
  return valor;
}

type Abierto = { id: string; accion: AccionPendiente } | null;

async function enviar(metodo: "PATCH" | "POST", cuerpo: unknown) {
  const r = await fetch("/api/cerebro/pendientes", { method: metodo, cache: "no-store", headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpo) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error ?? "No se pudo guardar. Probá de nuevo.");
  return j;
}

export function TableroPendientes({ disponible, items: inicial, claude }: { disponible: boolean; items: PendienteVivo[]; claude: TareaClaude[] | null }) {
  const [items, setItems] = useState<PendienteVivo[]>(inicial);
  const [rubro, setRubro] = useState<RubroCerebro>("todos");
  const [abierto, setAbierto] = useState<Abierto>(null);
  const [respuesta, setRespuesta] = useState("");
  const [destino, setDestino] = useState("panel");
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string; deshacer?: string } | null>(null);
  const [nuevo, setNuevo] = useState<{ columna: ColumnaPendiente; texto: string } | null>(null);

  if (!disponible) {
    return <p className="cz-muted">Todavía falta activar los pendientes en la base (migración 0690). Hasta entonces no se pueden marcar ni delegar.</p>;
  }

  const rubroId = rubro === "todos" ? null : RUBRO_IDS[rubro];
  const visibles = pendientesVisibles(items, rubroId);
  const deClaude = (claude ?? []).filter((t) => !rubroId || t.rubro_id == null || t.rubro_id === rubroId);

  function abrir(p: PendienteVivo, accion: AccionPendiente) {
    setAbierto({ id: p.id, accion });
    setRespuesta("");
    setDestino(p.rubro_id ? SLUG_DE[p.rubro_id] ?? "panel" : "panel");
    setAviso(null);
  }

  async function aplicar(p: PendienteVivo, accion: AccionPendiente) {
    setOcupado(true);
    setAviso(null);
    try {
      const cuerpo: Record<string, unknown> = { id: p.id, accion };
      if (accion === "responder") cuerpo.respuesta = respuesta;
      if (accion === "delegar") cuerpo.alcance = alcanceDe(destino);
      const j = await enviar("PATCH", cuerpo);
      const actualizado = j.item as PendienteVivo | null;
      if (actualizado) setItems((xs) => xs.map((x) => (x.id === actualizado.id ? actualizado : x)));
      const textos: Record<AccionPendiente, string> = {
        hecho: "Listo: quedó como hecho.",
        responder: j.aprendido ? "Listo: guardé la respuesta y el Cerebro ya la usa al contestar." : "Listo: guardé la respuesta.",
        delegar: "Listo: quedó en la mesa de entrada de la Oficina.",
        archivar: "Listo: lo archivé (no se borra).",
        reabrir: "Listo: volvió a la lista.",
      };
      setAviso({ ok: true, texto: textos[accion], deshacer: accion === "reabrir" || accion === "delegar" ? undefined : p.id });
      setAbierto(null);
    } catch (e) {
      setAviso({ ok: false, texto: (e as Error).message });
    } finally {
      setOcupado(false);
    }
  }

  async function deshacer(id: string) {
    const p = items.find((x) => x.id === id);
    if (p) await aplicar(p, "reabrir");
  }

  async function agregar(e: FormEvent) {
    e.preventDefault();
    if (!nuevo) return;
    setOcupado(true);
    setAviso(null);
    try {
      const j = await enviar("POST", { columna: nuevo.columna, texto: nuevo.texto, perfil: rubro === "todos" ? undefined : rubro });
      if (j.item) setItems((xs) => [...xs, j.item as PendienteVivo]);
      setNuevo(null);
      setAviso({ ok: true, texto: "Listo: lo sumé a la lista." });
    } catch (er) {
      setAviso({ ok: false, texto: (er as Error).message });
    } finally {
      setOcupado(false);
    }
  }

  const columna = (c: ColumnaPendiente) => {
    const lista = visibles.filter((p) => p.columna === c);
    const t = TITULO_COLUMNA[c];
    return (
      <div key={c} className="cz-col">
        <header>
          <div>
            <h3>{t.titulo}</h3>
            <small>{t.ayuda}</small>
          </div>
          <span>{lista.length}</span>
        </header>
        {lista.length === 0 && <p className="cz-muted">Nada abierto.</p>}
        {lista.map((p) => {
          const r = rubroDe(p.rubro_id);
          const esta = abierto?.id === p.id ? abierto.accion : null;
          return (
            <article key={p.id} className="cz-task" style={{ ["--tc" as string]: COLOR[r] }}>
              <p>{p.texto}</p>
              <div className="cz-tags">
                <span className="cz-tag" style={{ color: COLOR[r] }}>
                  {ETIQUETA_RUBRO[r]}
                </span>
                {p.urgente && <span className="cz-tag urg">Urgente</span>}
              </div>
              {esta === "hecho" || esta === "archivar" ? (
                <div className="cz-ens-acc" role="group" aria-label="Confirmar">
                  <span>{esta === "hecho" ? "¿Lo marco como hecho?" : "¿Lo archivo? No se borra."}</span>
                  <button type="button" className="cz-btn chico" disabled={ocupado} onClick={() => aplicar(p, esta)}>
                    {ocupado ? "Guardando…" : "Sí"}
                  </button>
                  <button type="button" className="cz-btn sec chico" disabled={ocupado} onClick={() => setAbierto(null)}>
                    No
                  </button>
                </div>
              ) : esta === "responder" ? (
                <div className="cz-ens-acc cz-ens-acc--col" role="group" aria-label="Responder">
                  <label>
                    Tu respuesta
                    <textarea rows={3} maxLength={2000} value={respuesta} onChange={(e) => setRespuesta(e.target.value)} />
                  </label>
                  <small className="cz-muted">Se guarda y queda como regla en lo aprendido.</small>
                  <div className="cz-resp-acc">
                    <button type="button" className="cz-btn chico" disabled={ocupado || respuesta.trim().length < 2} onClick={() => aplicar(p, "responder")}>
                      {ocupado ? "Guardando…" : "Guardar respuesta"}
                    </button>
                    <button type="button" className="cz-btn sec chico" disabled={ocupado} onClick={() => setAbierto(null)}>
                      Volver
                    </button>
                  </div>
                </div>
              ) : esta === "delegar" ? (
                <div className="cz-ens-acc cz-ens-acc--col" role="group" aria-label="Delegar a la Oficina">
                  {p.rubro_id ? (
                    <span>Va a la Oficina solo para {ETIQUETA_RUBRO[r]}.</span>
                  ) : (
                    <label>
                      Para quién
                      <select value={destino} onChange={(e) => setDestino(e.target.value)}>
                        {DESTINOS_GENERALES.map((d) => (
                          <option key={d.valor} value={d.valor}>
                            {d.etiqueta}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <small className="cz-muted">Queda en la mesa de entrada; el resultado vuelve para tu OK.</small>
                  <div className="cz-resp-acc">
                    <button type="button" className="cz-btn chico" disabled={ocupado} onClick={() => aplicar(p, "delegar")}>
                      {ocupado ? "Mandando…" : "Sí, delegar"}
                    </button>
                    <button type="button" className="cz-btn sec chico" disabled={ocupado} onClick={() => setAbierto(null)}>
                      Volver
                    </button>
                  </div>
                </div>
              ) : (
                <div className="cz-task__acc">
                  {p.columna === "pregunta" ? (
                    <button type="button" className="cz-btn chico" onClick={() => abrir(p, "responder")}>
                      Responder
                    </button>
                  ) : (
                    <button type="button" className="cz-btn chico" onClick={() => abrir(p, "hecho")}>
                      Hecho
                    </button>
                  )}
                  <button type="button" className="cz-btn sec chico" onClick={() => abrir(p, "delegar")}>
                    Delegar
                  </button>
                  <button type="button" className="cz-btn sec chico" onClick={() => abrir(p, "archivar")}>
                    Archivar
                  </button>
                </div>
              )}
            </article>
          );
        })}
        {nuevo?.columna === c ? (
          <form className="cz-ens-acc cz-ens-acc--col" onSubmit={agregar}>
            <label>
              Nuevo en «{t.titulo}»{rubro !== "todos" ? ` · ${ETIQUETA_RUBRO[rubro]}` : ""}
              <input value={nuevo.texto} maxLength={300} onChange={(e) => setNuevo({ columna: c, texto: e.target.value })} autoFocus />
            </label>
            <div className="cz-resp-acc">
              <button type="submit" className="cz-btn chico" disabled={ocupado || nuevo.texto.trim().length < 3}>
                Sumar
              </button>
              <button type="button" className="cz-btn sec chico" onClick={() => setNuevo(null)}>
                Volver
              </button>
            </div>
          </form>
        ) : (
          <button type="button" className="cz-link" onClick={() => setNuevo({ columna: c, texto: "" })}>
            + Sumar uno
          </button>
        )}
      </div>
    );
  };

  return (
    <>
      <p role="status" aria-live="polite" className={aviso?.ok === false ? "cz-err" : "cz-ok"}>
        {aviso?.texto ?? ""}
        {aviso?.deshacer && (
          <>
            {" "}
            <button type="button" className="cz-link" disabled={ocupado} onClick={() => deshacer(aviso.deshacer!)}>
              Deshacer
            </button>
          </>
        )}
      </p>
      <div className="cz-rfilter" role="group" aria-label="Filtrar por rubro">
        {FILTROS.map((r) => (
          <button key={r} type="button" aria-pressed={rubro === r} onClick={() => setRubro(r)}>
            {ETIQUETA_RUBRO[r]}
          </button>
        ))}
      </div>
      <div className="cz-board cz-board--4">
        {columna("duenos")}
        {columna("pregunta")}
        <div className="cz-col">
          <header>
            <div>
              <h3>Claude y la Oficina</h3>
              <small>Tareas abiertas de verdad</small>
            </div>
            <span>{claude ? deClaude.length : "—"}</span>
          </header>
          {!claude ? (
            <p className="cz-muted">No pude leer la Oficina ahora.</p>
          ) : deClaude.length === 0 ? (
            <p className="cz-muted">Nada abierto.</p>
          ) : (
            deClaude.slice(0, 12).map((t) => {
              const r = rubroDe(t.rubro_id);
              return (
                <article key={t.id} className="cz-task" style={{ ["--tc" as string]: COLOR[r] }}>
                  <p>{t.titulo}</p>
                  <div className="cz-tags">
                    <span className="cz-tag" style={{ color: COLOR[r] }}>
                      {r === "todos" ? "Panel" : ETIQUETA_RUBRO[r]}
                    </span>
                    <span className="cz-tag">{t.etapa}</span>
                  </div>
                </article>
              );
            })
          )}
          <a href="/oficina" className="cz-link">
            Abrir la Oficina
          </a>
        </div>
        {columna("despues")}
      </div>
    </>
  );
}
