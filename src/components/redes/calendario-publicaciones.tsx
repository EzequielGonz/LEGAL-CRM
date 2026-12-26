"use client";

import { useMemo, useState } from "react";
import { pedirConfirmacion } from "@/components/ui/dialogo-confirmar";

export interface PiezaCalendario {
  id: string;
  canal: string;
  formato: string;
  titulo: string | null;
  texto: string;
  estado: string;
  motivo: string | null;
  programada_para: string | null;
  publicada_at: string | null;
  proveedor_id: string | null;
  url_publicada: string | null;
  imagen: string | null;
}

const RED: Record<string, string> = { instagram: "Instagram", facebook: "Facebook", landing: "Web" };
const FORMATO: Record<string, string> = { post: "Posteo", carrusel: "Carrusel", historia: "Historia", video: "Video", articulo: "Artículo" };
const SIGUE_ALLA = "No se borró en Metricool y va a salir igual. Borrala allá.";
const TZ = "America/Argentina/Buenos_Aires";

/** En Metricool y con la fecha cumplida: puede haber salido, así que ya no se cancela desde acá. */
const yaPaso = (p: PiezaCalendario) => p.estado === "programada" && !!p.proveedor_id && !!p.programada_para && new Date(p.programada_para).getTime() <= Date.now();

function estadoVisible(p: PiezaCalendario): { texto: string; clase: string } {
  if (yaPaso(p)) return { texto: "Sin confirmar", clase: "bg-amber-50 text-amber-800" };
  if (p.estado === "programada" && p.proveedor_id) return { texto: "En Metricool", clase: "bg-emerald-50 text-emerald-800" };
  // Guardada con fecha y sin el dato de Metricool: no se sabe si llegó.
  if (p.estado === "programada") return { texto: "Sin confirmar", clase: "bg-amber-50 text-amber-800" };
  if (p.estado === "publicada") return { texto: "Publicada", clase: "bg-slate-100 text-slate-700" };
  if (p.estado === "lista") return { texto: "Espera conexión", clase: "bg-amber-50 text-amber-800" };
  if (p.estado === "retenida") return { texto: "Retenida", clase: "bg-amber-50 text-amber-800" };
  if (p.estado === "cancelada") return { texto: "Sigue en Metricool", clase: "bg-red-50 text-red-800" };
  if (p.estado === "error" || p.estado === "incierta") return { texto: "Con error", clase: "bg-red-50 text-red-800" };
  return { texto: p.estado, clase: "bg-slate-100 text-slate-700" };
}

/**
 * Calendario de publicaciones (18/10): lo que viene, agrupado por día, con
 * la imagen, la red y el estado real. Se puede cancelar lo que todavía no
 * salió (queda cancelado con su historial, no se borra).
 */
export function CalendarioPublicaciones({ piezas: inicial }: { piezas: PiezaCalendario[] }) {
  const [piezas, setPiezas] = useState(inicial);
  const [abierta, setAbierta] = useState<string | null>(null);
  const [ocupada, setOcupada] = useState<string | null>(null);
  const [avisos, setAvisos] = useState<Record<string, string>>({});

  const dias = useMemo(() => {
    const m = new Map<string, PiezaCalendario[]>();
    for (const p of piezas) {
      const fecha = p.programada_para ?? p.publicada_at;
      const clave = fecha ? new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(fecha)) : "sin-fecha";
      m.set(clave, [...(m.get(clave) ?? []), p]);
    }
    return Array.from(m.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [piezas]);

  async function cancelar(id: string, incierta: boolean) {
    const texto = incierta ? "No se sabe si Metricool la programó. Buscala allá y borrala si está: si no, sale igual. Acá queda en el historial." : "No se publica y queda en el historial.";
    if (!(await pedirConfirmacion({ titulo: "¿Cancelar esta publicación?", texto, confirmar: incierta ? "Ya la revisé: cancelar" : "Cancelar la publicación", cancelar: "Volver", peligro: true }))) return;
    setOcupada(id);
    const avisar = (texto: string) => setAvisos((a) => ({ ...a, [id]: texto }));
    avisar("");
    try {
      const res = await fetch(`/api/redes/piezas/${id}`, { method: "DELETE", ...(incierta ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ revisada: true }) } : {}) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        avisar(`${data?.error ?? "No se pudo cancelar."}${data?.metricool === true ? " En Metricool ya se borró." : ""}`);
      } else if (data?.metricool === false) {
        // 25/12: Metricool no la borró y la publica igual. La tarjeta se queda a la vista hasta su fecha.
        setPiezas((ps) => ps.map((p) => (p.id === id ? { ...p, estado: "cancelada", motivo: null } : p)));
        avisar(SIGUE_ALLA);
      } else {
        setPiezas((ps) => ps.filter((p) => p.id !== id));
      }
    } catch {
      avisar("Se cortó la conexión y no se sabe si se canceló. Recargá la página antes de repetir.");
    } finally {
      setOcupada(null);
    }
  }

  if (piezas.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
        <p className="text-base font-semibold text-slate-900">Todavía no hay publicaciones programadas</p>
        <p className="mt-1 text-sm text-slate-600">Pedile al asistente un calendario y lo vas a ver acá, día por día.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {dias.map(([dia, lista]) => (
        <section key={dia}>
          <h3 className="mb-2 text-sm font-semibold text-slate-700">
            {dia === "sin-fecha" ? "Sin fecha" : new Date(`${dia}T12:00:00Z`).toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })}
          </h3>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {lista.map((p) => {
              const e = estadoVisible(p);
              const hora = p.programada_para ? new Date(p.programada_para).toLocaleTimeString("es-AR", { timeZone: TZ, hourCycle: "h23", hour: "2-digit", minute: "2-digit" }) : "";
              const abiertaEsta = abierta === p.id;
              return (
                <li key={p.id} className="flex gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
                  {p.imagen ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.imagen} alt="" loading="lazy" className={`shrink-0 rounded-lg bg-slate-100 object-cover ${p.formato === "historia" ? "h-28 w-16" : "h-20 w-20"}`} />
                  ) : (
                    <div className="h-20 w-20 shrink-0 rounded-lg bg-slate-100" aria-hidden="true" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="font-semibold text-slate-900">{RED[p.canal] ?? p.canal}</span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-600">{FORMATO[p.formato] ?? p.formato}</span>
                      {hora && <span className="text-slate-500">· {hora}</span>}
                      <span className={`ml-auto rounded-full px-2 py-0.5 text-xs font-semibold ${e.clase}`}>{e.texto}</span>
                    </div>
                    <p title={p.titulo || p.texto} className="mt-1 line-clamp-2 text-sm font-medium text-slate-900">{p.titulo || p.texto}</p>
                    {(avisos[p.id] || p.estado === "cancelada") && <p role="alert" className="mt-1 text-xs font-medium text-red-700">{avisos[p.id] || SIGUE_ALLA}</p>}
                    {p.estado === "programada" && !p.proveedor_id && <p className="mt-1 text-xs text-amber-800">No se confirmó en Metricool. Fijate allá si está antes de volver a programarla.</p>}
                    {p.motivo && !["programada", "cancelada"].includes(p.estado) && <p title={p.motivo} className="mt-1 line-clamp-2 text-xs text-amber-800">{p.motivo}</p>}
                    <div className="mt-2 flex flex-wrap gap-3 text-xs font-medium">
                      <button type="button" onClick={() => setAbierta(abiertaEsta ? null : p.id)} className="text-slate-700 underline underline-offset-2">
                        {abiertaEsta ? "Ocultar texto" : "Ver texto"}
                      </button>
                      {p.url_publicada && (
                        <a href={p.url_publicada} target="_blank" rel="noreferrer" className="text-slate-700 underline underline-offset-2">
                          Abrir
                        </a>
                      )}
                      {!["publicada", "publicando", "cancelada"].includes(p.estado) && !yaPaso(p) && (
                        <button type="button" disabled={ocupada === p.id} onClick={() => cancelar(p.id, p.estado === "incierta")} className="text-red-700 underline underline-offset-2">
                          {ocupada === p.id ? "Cancelando…" : "Cancelar"}
                        </button>
                      )}
                    </div>
                    {abiertaEsta && <p className="mt-2 whitespace-pre-wrap rounded-lg bg-slate-50 p-2 text-xs text-slate-700">{p.texto}</p>}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
