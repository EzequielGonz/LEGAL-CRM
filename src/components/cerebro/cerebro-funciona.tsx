"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import type { ItemSalud } from "@/lib/salud/reglas";
import { arreglosDe, type Arreglo } from "@/lib/cerebro/salud-cerebro";
import type { AlertaViva } from "@/lib/cerebro/vivo";
import { ETIQUETA_RUBRO, type Gravedad } from "@/lib/cerebro/contenido";

/**
 * Pantallas del Cerebro que ahora funcionan (06/12, pedido del dueño del 05/12):
 *  - SaludCerebro: cada control en rojo o amarillo con sus botones de arreglo
 *    (ir a la pantalla, revisar la línea de Wasender ahora, reintentar los
 *    seguimientos fallidos de ese rubro, o mandarlo a la Oficina con su rubro).
 *  - AlertasVivas: las alertas del momento, cada una con su pantalla.
 *  - BuscadorMapa: busca en el índice del mapa y lleva a la pantalla o al archivo.
 *  - InformesCerebro: lo que el Cerebro aprendió solo cada semana.
 * Todo lo que escribe pide confirmación.
 */

async function pedir<T = any>(url: string, metodo: "GET" | "POST" = "GET", cuerpo?: unknown): Promise<T> {
  const r = await fetch(url, { method: metodo, cache: "no-store", headers: cuerpo ? { "content-type": "application/json" } : undefined, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error ?? "No se pudo completar. Probá de nuevo.");
  return j as T;
}

const ESTADO_LINEA: Record<string, string> = {
  connected: "conectada",
  need_scan: "pide escanear el QR",
  logged_out: "con la sesión cerrada",
  expired: "vencida",
  disconnected: "desconectada",
};

// ---------------------------------------------------------------------------
function BotonArreglo({ a, item }: { a: Arreglo; item: ItemSalud }) {
  const [confirmar, setConfirmar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);

  if (a.tipo === "enlace") {
    return (
      <Link href={a.href} prefetch={false} className="cz-btn chico">
        {a.etiqueta}
      </Link>
    );
  }

  async function correr() {
    setOcupado(true);
    setAviso(null);
    try {
      if (a.tipo === "revisar_linea") {
        const j = await pedir<{ linea?: { estado?: string | null } }>(`/api/wasender/lineas/${a.lineaId}/estado?perfil=${a.perfil}`);
        const e = j.linea?.estado ?? "";
        setAviso({ ok: e === "connected", texto: e === "connected" ? "Ya está conectada. Si los envíos siguen apagados, prendelos en Wasender." : `Sigue ${ESTADO_LINEA[e] ?? "sin conexión"}: hay que escanear el QR en Wasender.` });
      } else if (a.tipo === "reintentar_seguimientos") {
        const j = await pedir<{ reintentados: number; saltados: number; quedan: number }>("/api/cerebro/arreglar", "POST", { accion: "reintentar_seguimientos", perfil: a.perfil });
        setAviso({ ok: true, texto: `Listo: ${j.reintentados} volvieron a la cola${j.saltados ? ` (${j.saltados} ya habían cambiado)` : ""}. El motor repite todos sus controles antes de enviar.${j.quedan ? ` Quedan ${j.quedan}: volvé a tocar en un rato.` : ""}` });
      } else if (a.tipo === "oficina") {
        await pedir("/api/oficina", "POST", { alcance: a.alcance, pedido: a.pedido });
        setAviso({ ok: true, texto: "Listo: quedó en la mesa de entrada de la Oficina." });
      }
    } catch (e) {
      setAviso({ ok: false, texto: (e as Error).message });
    } finally {
      setOcupado(false);
      setConfirmar(false);
    }
  }

  const pideConfirmar = a.tipo !== "revisar_linea";
  const pregunta =
    a.tipo === "reintentar_seguimientos"
      ? `¿Vuelvo a poner en cola los que fallaron de ${ETIQUETA_RUBRO[a.perfil]} (hasta 25)? No toca los que no se sabe si llegaron.`
      : a.tipo === "oficina"
        ? `¿Lo mando a la Oficina${a.alcance.tipo === "rubros" ? ` solo para ${ETIQUETA_RUBRO[a.alcance.rubros[0]]}` : " para todo el panel"}?`
        : "";

  return (
    <span className="cz-arreglo">
      {confirmar ? (
        <span className="cz-ens-acc" role="group" aria-label={`Confirmar: ${a.etiqueta}`}>
          <span>{pregunta}</span>
          <button type="button" className="cz-btn chico" disabled={ocupado} onClick={correr}>
            {ocupado ? "Un momento…" : "Sí"}
          </button>
          <button type="button" className="cz-btn sec chico" disabled={ocupado} onClick={() => setConfirmar(false)}>
            No
          </button>
        </span>
      ) : (
        <button type="button" className="cz-btn sec chico" disabled={ocupado} onClick={() => (pideConfirmar ? setConfirmar(true) : correr())}>
          {ocupado ? "Revisando…" : a.etiqueta}
        </button>
      )}
      {aviso && (
        <small role="status" className={aviso.ok ? "cz-ok" : "cz-err"}>
          {aviso.texto}
        </small>
      )}
      <span className="cz-sr">{item.titulo}</span>
    </span>
  );
}

export function SaludCerebro({ items, reintentables }: { items: ItemSalud[] | null; reintentables: Record<string, number> }) {
  if (!items) return <p className="cz-muted">No pude leer la salud ahora.</p>;
  const problemas = items.filter((i) => i.estado !== "verde").sort((a, b) => (a.estado === b.estado ? 0 : a.estado === "rojo" ? -1 : 1));
  if (problemas.length === 0) return <p className="cz-muted">Todo en orden ({items.length} controles, con las líneas de Wasender y los seguimientos).</p>;
  return (
    <ul className="cz-salud">
      {problemas.slice(0, 12).map((i) => {
        const arreglos = arreglosDe(i, { reintentables: i.perfil ? reintentables[i.perfil] ?? 0 : 0 });
        return (
          <li key={i.clave} data-estado={i.estado} style={{ ["--sev" as string]: i.estado === "rojo" ? "var(--red)" : "var(--amber)" }}>
            <p>
              <span className={`cz-chip ${i.estado === "rojo" ? "c-bad" : "c-warn"}`}>{i.estado === "rojo" ? "Ahora" : "Revisar"}</span> {i.titulo}
              <small>{i.detalle}</small>
            </p>
            <div className="cz-salud__acc">
              {arreglos.map((a, k) => (
                <BotonArreglo key={`${a.tipo}-${k}`} a={a} item={i} />
              ))}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

// ---------------------------------------------------------------------------
const SEV: Record<Gravedad, { color: string; chip: string; texto: string }> = {
  alta: { color: "var(--red)", chip: "c-bad", texto: "Alta" },
  media: { color: "var(--amber)", chip: "c-warn", texto: "Media" },
  info: { color: "var(--cyan)", chip: "c-idk", texto: "Para tener en cuenta" },
};

export function AlertasVivas({ alertas }: { alertas: AlertaViva[] }) {
  if (alertas.length === 0) return <p className="cz-muted">No hay alertas ahora.</p>;
  return (
    <div className="cz-facts">
      {alertas.map((a) => (
        <div key={a.clave} className="cz-alert" style={{ ["--sev" as string]: SEV[a.gravedad].color }}>
          <span className={`cz-chip ${SEV[a.gravedad].chip}`}>{SEV[a.gravedad].texto}</span>
          <p>
            {a.titulo}
            <small>
              {a.perfil ? `${ETIQUETA_RUBRO[a.perfil]} · ` : ""}
              {a.detalle}
            </small>
            {a.href && (
              <Link href={a.href} prefetch={false} className="cz-link">
                Ir a verlo
              </Link>
            )}
          </p>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
type ResultadoMapa = { tipo: string; tipoNombre: string; nombre: string; archivo: string; linea: number | null; href: string; externo: boolean; texto: string };

export function BuscadorMapa() {
  const [q, setQ] = useState("");
  const [res, setRes] = useState<ResultadoMapa[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const id = useId();

  useEffect(() => {
    const t = q.trim();
    if (t.length < 2) {
      setRes(null);
      setError(null);
      return;
    }
    const ctrl = new AbortController();
    const espera = setTimeout(async () => {
      try {
        const r = await fetch(`/api/cerebro/mapa?q=${encodeURIComponent(t)}`, { cache: "no-store", signal: ctrl.signal });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j?.error ?? "No pude buscar en el mapa.");
        setRes(j.resultados ?? []);
        setError(null);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setError((e as Error).message);
      }
    }, 250);
    return () => {
      clearTimeout(espera);
      ctrl.abort();
    };
  }, [q]);

  return (
    <div className="cz-viv">
      <div className="cz-busca">
        <label htmlFor={`${id}-q`}>Buscar una pantalla, un archivo o un tema de la memoria</label>
        <input id={`${id}-q`} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ej.: seguimiento, Wasender, órdenes vigentes…" autoComplete="off" aria-describedby={`${id}-ayuda`} />
        <small id={`${id}-ayuda`} className="cz-muted">
          Las pantallas se abren acá; la memoria, en el visor del Cerebro; el código, en el repositorio.
        </small>
      </div>
      <div aria-live="polite">
        {error && <p className="cz-err">{error}</p>}
        {res && res.length === 0 && <p className="cz-muted">No encontré nada con «{q.trim()}».</p>}
        {res && res.length > 0 && (
          <ul className="cz-mapa-res">
            {res.map((r, i) => (
              <li key={`${r.archivo}-${r.linea}-${i}`} data-tipo={r.tipo}>
                <span className="cz-tag">{r.tipoNombre}</span>
                <b>{r.nombre}</b>
                <code>
                  {r.archivo}
                  {r.linea ? `:${r.linea}` : ""}
                </code>
                {r.externo ? (
                  <a href={r.href} target="_blank" rel="noreferrer noopener" className="cz-link">
                    {r.texto} <span aria-hidden="true">↗</span>
                    <span className="cz-sr"> (se abre en otra pestaña)</span>
                  </a>
                ) : (
                  <Link href={r.href} prefetch={false} className="cz-link">
                    {r.texto}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
export interface InformeVista {
  id: string;
  semana: string;
  version: number;
  titulo: string;
  texto: string;
  origen: string;
}

export function InformesCerebro({ informes }: { informes: InformeVista[] | null }) {
  const [confirmar, setConfirmar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [abierto, setAbierto] = useState<string | null>(informes?.[0]?.id ?? null);

  async function armar() {
    setOcupado(true);
    setAviso(null);
    try {
      const j = await pedir<{ titulo: string; version: number }>("/api/cerebro/informe-semanal", "POST", {});
      setAviso({ ok: true, texto: `Listo: guardé «${j.titulo}»${j.version > 1 ? ` (versión ${j.version}, la anterior queda)` : ""}. Recargá para verlo.` });
    } catch (e) {
      setAviso({ ok: false, texto: (e as Error).message });
    } finally {
      setOcupado(false);
      setConfirmar(false);
    }
  }

  return (
    <div className="cz-viv">
      {informes === null ? (
        <p className="cz-muted">Todavía falta activar los informes (migración 0690).</p>
      ) : informes.length === 0 ? (
        <p className="cz-muted">Todavía no hay informes. Se arma solo cada lunes; también podés armarlo ahora.</p>
      ) : (
        <ul className="cz-informes">
          {informes.map((inf) => (
            <li key={inf.id}>
              <button type="button" className="cz-link" aria-expanded={abierto === inf.id} onClick={() => setAbierto(abierto === inf.id ? null : inf.id)}>
                {inf.titulo}
                {inf.version > 1 ? ` · versión ${inf.version}` : ""}
                {inf.origen === "panel" ? " · armado a mano" : ""}
              </button>
              {abierto === inf.id && <pre className="cz-informe">{inf.texto}</pre>}
            </li>
          ))}
        </ul>
      )}
      <p role="status" aria-live="polite" className={aviso?.ok === false ? "cz-err" : "cz-ok"}>
        {aviso?.texto ?? ""}
      </p>
      {informes !== null &&
        (confirmar ? (
          <span className="cz-ens-acc" role="group" aria-label="Confirmar el informe">
            <span>¿Armo el informe de esta semana ahora? Solo cifras, y no pisa ninguno.</span>
            <button type="button" className="cz-btn chico" disabled={ocupado} onClick={armar}>
              {ocupado ? "Armando…" : "Sí"}
            </button>
            <button type="button" className="cz-btn sec chico" disabled={ocupado} onClick={() => setConfirmar(false)}>
              No
            </button>
          </span>
        ) : (
          <button type="button" className="cz-btn sec chico" onClick={() => setConfirmar(true)}>
            Armar el informe ahora
          </button>
        ))}
    </div>
  );
}
