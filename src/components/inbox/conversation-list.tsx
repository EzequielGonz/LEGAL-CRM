"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSondeo } from "@/lib/sondeo/use-sondeo";
import { firmaDe } from "@/lib/sondeo/reglas";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { pieDeLista } from "@/lib/inbox/total";
import { atencionDeLaLista, esVistaDeLaListaUnica } from "@/lib/inbox/vista-inicial";
import { AreaBadge, PenalBadge } from "@/components/ui/badge";
import { cuandoCorto, iniciales, previaLegible } from "@/lib/cartera";
import { Pastilla } from "@/components/premium/pastilla";
import { esperaHace } from "@/lib/premium/espera";
import { enlaceEsperan } from "@/lib/cifras";
import { esSlugPerfil } from "@/lib/marca";
import { TRATAMIENTO_ATENCION } from "@/lib/captacion/reglas";
import "@/app/chats-campanas.css";

export interface ConversationListItem {
  id: string;
  area: string;
  status: string;
  last_message_at: string | null;
  ai_enabled: boolean;
  contact_name: string | null;
  phone: string | null;
  channel_type: string;
  /** 17/11: por dónde entró un chat de WhatsApp. */
  via?: "meta" | "wasender";
  last_message_preview: string | null;
  last_from_contact: boolean;
  attention_state: string | null;
  attention_reason: string | null;
  detained: "detenido" | "retenido" | null;
  /** 10/12 (orden 18): consulta penal que entró por Civil. */
  etiqueta_penal?: { texto: string; urgente: boolean } | null;
}

/**
 * La lista se vuelve a pedir cada 15 s mientras se ve la pestaña; 11/12 noche (auditoría C8): si no cambia, el
 * ritmo afloja a 30 s y después a 60 s, vuelve a 15 s con el primer cambio, y al volver a la pestaña se pone al día.
 */
const RITMO_LISTA = { baseMs: 15_000, quietoMs: 30_000, dormidoMs: 60_000 };
/** Cada cuántas consultas se vuelve a contar el total (4 × 15 s = un minuto). */
const TOTAL_CADA_CONSULTAS = 4;

const ATTENTION_LABEL: Record<string, string> = {
  requiere_humano: "Requiere atención humana",
  humano_en_curso: "Atención humana en curso",
};

/** Por qué espera a una persona (24/12), en una sola línea. No repite lo que ya dice la marca «Pide persona». */
export function MotivoDeEspera({ estado, motivo }: { estado: string | null; motivo: string | null }) {
  if (!motivo || !estado || !ATTENTION_LABEL[estado]) return null;
  if (estado === "requiere_humano" && motivo === TRATAMIENTO_ATENCION.pide_persona.label) return null;
  return (
    <span title={`Motivo: ${motivo}`} className="mt-1 block truncate text-xs text-[var(--e-texto-2)]">{motivo}</span>
  );
}

/** La búsqueda mira solo la vista puesta: con una búsqueda activa se ofrece ampliarla a todos los chats (24/12). */
export function BuscarEnTodas({ busqueda, atencion, onBuscar }: { busqueda: string | null; atencion: string; onBuscar: () => void }) {
  if (!busqueda?.trim() || atencion === "todas") return null;
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm text-[var(--e-texto-2)]">
      <span>Buscás solo en esta vista.</span>
      <button type="button" onClick={onBuscar} className="pm-boton cc-chico">
        Buscar en todas
      </button>
    </div>
  );
}

/**
 * Lista del Inbox con filtros, búsqueda, total y páginas del lado del
 * servidor (bloques 1.5 y 1.8). Lo que entra se ve sin recargar.
 */
/** Vistas rápidas de la lista (13/11: mismas definiciones que Hoy y la ficha, por el estado real del chat). */
const VISTAS_RAPIDAS = [
  { v: "esperan", t: "Esperan tu respuesta" },
  // 19/12 (auditoría, prioridad 5): la parte de «Esperan» que pidió hablar con alguien; la abre el aviso de Hoy.
  { v: "piden_persona", t: "Piden hablar con alguien" },
  { v: "tomados", t: "Los atiende una persona" },
  { v: "todas", t: "Todas" },
] as const;

export function ConversationList({ perfil = "juridico" }: { perfil?: string }) {
  const params = useParams<{ id?: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  // 21/10: cada perfil tiene su lista; 24/10: en todos, el chat se abre al lado.
  const juridico = perfil === "juridico";
  const lista = juridico ? "/inbox" : `/panel/${perfil}/chats`;
  const [bases, setBases] = useState<{ id: string; nombre: string }[]>([]);
  useEffect(() => {
    fetch(`/api/inbox?opciones=1&perfil=${perfil}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { bases: [] }))
      .then((d) => setBases(d.bases ?? []))
      .catch(() => setBases([]));
  }, [perfil]);
  const [items, setItems] = useState<ConversationListItem[]>([]);
  /** null = todavía no se sabe con estos filtros. */
  const [total, setTotal] = useState<number | null>(null);
  /** 06/12: con «Esperan tu respuesta», cuántos de la cifra no tienen chat (pidieron una persona por otro lado). */
  const [sinChat, setSinChat] = useState(0);
  const [pageSize, setPageSize] = useState(40);
  const [loading, setLoading] = useState(true);
  /** 12/12 (hallazgo VITA-06): si la API falla, la lista dice que no cargó (antes decía «No hay conversaciones»). */
  const [fallo, setFallo] = useState(false);
  const [q, setQ] = useState(searchParams.get("q") ?? "");
  const filtrosPuestos = ["base", "respuesta", "area", "canal"].filter((k) => searchParams.get(k)).length;
  const [verFiltros, setVerFiltros] = useState(filtrosPuestos > 0);

  const page = Math.max(1, Number(searchParams.get("pagina")) || 1);
  const qs = searchParams.toString();
  // 11/12 (pedido del dueño): Chats abre en «Esperan tu respuesta». Sin `atencion` en la dirección se ve esa
  // vista; «Todas» se pide con `atencion=todas` (que no se manda a la API: ahí significa sin filtro).
  const atencion = atencionDeLaLista(searchParams.get("atencion"));

  // 15/11: el total (que cuenta todas las conversaciones de esos filtros) se pide al abrir, al cambiar
  // un filtro y, para que no quede viejo, una vez por minuto; cambiar de página o las consultas
  // periódicas reusan el que ya se tiene.
  const totalDe = useRef<{ filtros: string; consultas: number } | null>(null);
  const firmaLista = useRef<string | null>(null);
  // 25/12: una respuesta que llega tarde, de otros filtros u otra página, no pisa lo que se está viendo.
  const pedido = useRef(0);
  const listaDe = useRef<string | null>(null);
  const load = useCallback(async () => {
    const numero = ++pedido.current;
    const clave = `${qs}|${perfil}|${atencion}`;
    if (listaDe.current !== clave) {
      listaDe.current = clave;
      firmaLista.current = null;
      setItems([]);
      setSinChat(0);
      setFallo(false);
      setLoading(true);
    }
    try {
      const sp = new URLSearchParams(qs);
      sp.set("perfil", perfil);
      if (atencion === "todas") sp.delete("atencion");
      else sp.set("atencion", atencion);
      const filtros = (() => {
        const f = new URLSearchParams(sp);
        f.delete("pagina");
        return f.toString();
      })();
      const conocido = totalDe.current;
      if (conocido?.filtros !== filtros) setTotal(null);
      const reusar = !!conocido && conocido.filtros === filtros && conocido.consultas < TOTAL_CADA_CONSULTAS;
      if (reusar) sp.set("sin_total", "1");
      const res = await fetch(`/api/inbox?${sp.toString()}`, { cache: "no-store" }).catch(() => null);
      if (numero !== pedido.current) return false;
      if (!res || !res.ok) {
        setFallo(true);
        return false;
      }
      const data = await res.json();
      if (numero !== pedido.current) return false;
      setFallo(false);
      // Si la lista no cambió, no se redibuja (y el sondeo afloja).
      const firma = firmaDe(data.items ?? []);
      const cambio = firma !== firmaLista.current;
      firmaLista.current = firma;
      if (cambio) setItems(data.items ?? []);
      setSinChat(typeof data.esperanSinChat === "number" ? data.esperanSinChat : 0);
      if (typeof data.total === "number") {
        setTotal(data.total);
        totalDe.current = { filtros, consultas: 1 };
      } else if (reusar && conocido) {
        totalDe.current = { filtros, consultas: conocido.consultas + 1 };
      }
      setPageSize(data.pageSize ?? 40);
      return cambio;
    } finally {
      if (numero === pedido.current) setLoading(false);
    }
  }, [qs, perfil, atencion]);

  useSondeo(load, RITMO_LISTA, { clave: `${qs}|${perfil}|${atencion}`, alMontar: true });

  function setFilter(key: string, value: string) {
    const sp = new URLSearchParams(searchParams.toString());
    if (value) sp.set(key, value);
    else sp.delete(key);
    sp.delete("pagina");
    const base = params?.id ? `${lista}/${params.id}` : lista;
    router.push(`${base}?${sp.toString()}`);
  }

  function goPage(p: number) {
    const sp = new URLSearchParams(searchParams.toString());
    if (p > 1) sp.set("pagina", String(p));
    else sp.delete("pagina");
    const base = params?.id ? `${lista}/${params.id}` : lista;
    router.push(`${base}?${sp.toString()}`);
  }

  const pie = pieDeLista({ total, pagina: page, tamano: pageSize, filas: items.length, cargando: loading });
  // Solo se usa con la lista ya cargada (después de hidratar), así que no puede desfasar servidor y cliente.
  const ahoraMs = Date.now();
  const keep = qs ? `?${qs}` : "";
  // 24/10: un solo chat. En los cuatro perfiles la conversación se abre al lado de la lista.
  const hrefChat = (id: string) => `${lista}/${id}${keep}`;

  return (
    // Teléfono y tablet chica: lista o conversación, una a la vez (la
    // conversación tiene su «Volver»); desde 768 px, las dos lado a lado.
    <div className={`cc ${params?.id ? "hidden md:flex" : "flex"} h-full w-full shrink-0 flex-col border-r border-[var(--e-borde)] bg-[var(--e-superficie)] md:w-80 lg:w-[22rem] xl:w-[26rem]`}>
      <div className="space-y-2 border-b border-[var(--e-borde)] p-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setFilter("q", q.trim());
          }}
        >
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar nombre o teléfono"
            aria-label="Buscar conversaciones por nombre o teléfono"
            className="min-h-11 w-full rounded-lg border border-[var(--e-control)] bg-[var(--e-superficie-2)] px-3 py-2 text-base text-[var(--e-texto)] placeholder:text-[var(--e-texto-3)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]"
          />
        </form>
        <BuscarEnTodas busqueda={searchParams.get("q")} atencion={atencion} onBuscar={() => setFilter("atencion", "todas")} />
        {/* Simple: los conjuntos de todos los días (19/12: suma «Piden hablar con alguien»). Los filtros detallados, en Avanzado (se siguen aplicando).
            11/12: en una sola fila que se desliza de costado (antes ocupaban tres renglones), con «Más filtros» al final. */}
        <div role="group" aria-label="Vistas rápidas" className="cc-filtros-fila">
          {VISTAS_RAPIDAS.map((o) => (
            <button key={o.v} type="button" aria-pressed={atencion === o.v} onClick={() => setFilter("atencion", o.v)} className="pm-boton cc-chico">
              {o.t}
            </button>
          ))}
          {/* 12/12: Penal a un toque en Jurídico (antes solo dentro de «Más filtros»). */}
          {juridico ? (
            <button type="button" aria-pressed={searchParams.get("area") === "penal"} onClick={() => setFilter("area", searchParams.get("area") === "penal" ? "" : "penal")} className="pm-boton cc-chico">
              Penal
            </button>
          ) : null}
          <button type="button" aria-expanded={verFiltros} aria-controls="cc-mas-filtros" onClick={() => setVerFiltros((v) => !v)} className="pm-boton cc-chico">
            {verFiltros ? "Ocultar filtros" : "Más filtros"}
            {filtrosPuestos > 0 ? <span className="ml-1.5 rounded-full bg-[var(--e-oro-suave)] px-2 py-0.5 text-xs font-semibold text-[var(--e-oro-texto)] tabular-nums">{filtrosPuestos}<span className="sr-only">{filtrosPuestos === 1 ? " puesto" : " puestos"}</span></span> : null}
          </button>
        </div>
        {/* 13/11: la lista primero. Los filtros finos quedan plegados y avisan cuántos hay puestos. */}
        <div id="cc-mas-filtros">
          {verFiltros ? (
          <div className="rounded-lg border border-[var(--e-borde)] p-2">
        <div className="grid grid-cols-2 gap-2">
          <select
            className="col-span-2 min-h-11 w-full rounded-lg border border-[var(--e-control)] bg-[var(--e-superficie-2)] px-3 py-2 text-sm text-[var(--e-texto)] placeholder:text-[var(--e-texto-3)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]"
            aria-label="Base"
            value={searchParams.get("base") ?? ""}
            onChange={(e) => setFilter("base", e.target.value)}
          >
            <option value="">Todas las bases y entrantes</option>
            {bases.map((b) => (
              <option key={b.id} value={b.id}>
                {b.nombre}
              </option>
            ))}
          </select>
          <select
            className="min-h-11 w-full rounded-lg border border-[var(--e-control)] bg-[var(--e-superficie-2)] px-3 py-2 text-sm text-[var(--e-texto)] placeholder:text-[var(--e-texto-3)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]"
            aria-label="Respuesta"
            value={searchParams.get("respuesta") ?? ""}
            onChange={(e) => setFilter("respuesta", e.target.value)}
          >
            <option value="">Con y sin respuesta</option>
            <option value="respondieron">Respondieron</option>
            <option value="sin_respuesta">Sin respuesta</option>
          </select>
          {/* 10/12 (orden 18): Penal no se unifica en Civil; el filtro por área vuelve (solo la línea de Meta es una). */}
          {juridico ? (
            <select
              className="min-h-11 w-full rounded-lg border border-[var(--e-control)] bg-[var(--e-superficie-2)] px-3 py-2 text-sm text-[var(--e-texto)] placeholder:text-[var(--e-texto-3)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]"
              aria-label="Área"
              value={searchParams.get("area") ?? ""}
              onChange={(e) => setFilter("area", e.target.value)}
            >
              <option value="">Civil y Penal</option>
              <option value="civil">Civil</option>
              <option value="penal">Penal</option>
            </select>
          ) : null}
          <select
            className="min-h-11 w-full rounded-lg border border-[var(--e-control)] bg-[var(--e-superficie-2)] px-3 py-2 text-sm text-[var(--e-texto)] placeholder:text-[var(--e-texto-3)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]"
            aria-label="Canal"
            value={searchParams.get("canal") ?? ""}
            onChange={(e) => setFilter("canal", e.target.value)}
          >
            <option value="">Todos los canales</option>
            <option value="whatsapp">WhatsApp (todos)</option>
            <option value="whatsapp_meta">WhatsApp oficial (Meta)</option>
            <option value="whatsapp_wasender">WhatsApp por QR (Wasender)</option>
            <option value="instagram">Instagram</option>
            <option value="facebook">Facebook</option>
            <option value="landing">Landing</option>
          </select>
        </div>
          </div>
          ) : null}
        </div>
        <select
          className="solo-avanzado min-h-11 w-full rounded-lg border border-[var(--e-control)] bg-[var(--e-superficie-2)] px-3 py-2 text-sm text-[var(--e-texto)] placeholder:text-[var(--e-texto-3)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]"
          aria-label="Atención"
          value={atencion}
          onChange={(e) => setFilter("atencion", e.target.value)}
        >
          <option value="todas">Toda la atención</option>
          <option value="esperan">Esperan tu respuesta</option>
          <option value="piden_persona">Piden hablar con alguien</option>
          <option value="tomados">Los atiende una persona</option>
          <option value="requiere_humano">Requiere atención humana</option>
          <option value="humano_en_curso">Atención humana en curso</option>
          <option value="ia">Gestionado por IA</option>
          <option value="detenidos">Detenidos (vista secundaria)</option>
        </select>
      </div>

      <div className="flex-1 overflow-y-auto">
        {/* 06/12 (revisión): la cifra «Esperan respuesta» cuenta también a quienes pidieron una persona y no tienen chat.
            Acá no aparecen (es una lista de chats): se avisa cuántos son y se enlaza la lista completa. */}
        {esVistaDeLaListaUnica(atencion) && sinChat > 0 && esSlugPerfil(perfil) ? (
          <p className="border-b border-[var(--e-borde)] px-3 py-3 text-sm text-[var(--e-texto)]">
            {atencion === "piden_persona"
              ? sinChat === 1
                ? "1 persona pidió hablar con alguien y no tiene chat."
                : `${sinChat.toLocaleString("es-AR")} personas pidieron hablar con alguien y no tienen chat.`
              : sinChat === 1
              ? "1 persona espera respuesta y no tiene chat."
              : `${sinChat.toLocaleString("es-AR")} personas esperan respuesta y no tienen chat.`}{" "}
            <Link prefetch={false} href={enlaceEsperan(perfil, lista)} className="inline-flex min-h-11 items-center font-medium text-[var(--e-oro-texto)] underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]">
              Ver a quiénes responder
            </Link>
          </p>
        ) : null}
        {items.map((item) => (
          <Link prefetch={false}
            key={item.id}
            href={hrefChat(item.id)}
            aria-current={params?.id === item.id ? "page" : undefined}
            title={item.channel_type === "whatsapp" ? `WhatsApp por ${item.via === "wasender" ? "Wasender" : "Meta"}` : undefined}
            className="cc-fila"
          >
            {/* 13/11: fila más clara: quién es, qué dijo último (en palabras) y cuándo. */}
            <span aria-hidden="true" className="cc-fila__avatar grid h-10 w-10 shrink-0 place-items-center rounded-full text-xs font-semibold">
              {iniciales(item.contact_name)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-2">
                <span title={item.contact_name ?? item.phone ?? "Sin nombre"} className={`min-w-0 break-words text-base text-[var(--e-texto)] ${item.last_from_contact ? "font-semibold" : "font-medium"}`}>{item.contact_name ?? item.phone ?? "Sin nombre"}</span>
                {item.last_message_at ? <span className="shrink-0 text-xs font-medium tabular-nums text-[var(--e-texto-3)]">{cuandoCorto(item.last_message_at)}</span> : null}
              </span>
              <span title={previaLegible(item.last_message_preview)} className={`mt-0.5 block break-words text-sm [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2] [overflow:hidden] ${item.last_from_contact ? "font-medium text-[var(--e-texto)]" : "text-[var(--e-texto-2)]"}`}>
                {previaLegible(item.last_message_preview)}
              </span>
              <span className="cc-fila__espera text-xs">
                {item.last_from_contact && !item.detained ? (
                  <Pastilla estado={esperaHace(item.last_message_at, ahoraMs)?.nivel ?? "info"}>Espera {esperaHace(item.last_message_at, ahoraMs)?.texto ?? "respuesta"}</Pastilla>
                ) : null}
                {/* 11/12 tarde (reclamo: «los chats todos distorsionados»): una sola línea de marcas.
                    Civil, el canal y «Requiere atención humana» se repetían en cada fila: el rubro solo se
                    muestra si no es Civil, el canal va en el título de la fila y la atención en corto. */}
                {item.area !== "civil" ? <AreaBadge area={item.area as any} /> : null}
                <PenalBadge etiqueta={item.etiqueta_penal} />
                {item.attention_state && ATTENTION_LABEL[item.attention_state] ? (
                  <Pastilla estado="atencion">{item.attention_state === "requiere_humano" ? "Pide persona" : ATTENTION_LABEL[item.attention_state]}</Pastilla>
                ) : null}
                {!item.ai_enabled && !item.attention_state ? <Pastilla estado="atencion">La atiende una persona</Pastilla> : null}
                {item.detained ? <Pastilla estado="error">{item.detained === "detenido" ? "Detenido" : "Retenido"}</Pastilla> : null}
              </span>
              <MotivoDeEspera estado={item.attention_state} motivo={item.attention_reason} />
            </span>
          </Link>
        ))}
        {fallo ? (
          <div role="alert" className="flex flex-wrap items-center gap-3 border-b border-[var(--e-borde)] p-4 text-sm text-[var(--e-texto)]">
            <span>No se pudo cargar la lista. Revisá tu conexión y volvé a probar.</span>
            <button type="button" onClick={() => void load()} className="pm-boton cc-chico">
              Reintentar
            </button>
          </div>
        ) : null}
        {!loading && !fallo && items.length === 0 && (
          <div className="p-6 text-sm text-[var(--e-texto-2)]">
            <p className="text-base font-semibold text-[var(--e-texto)]">No hay conversaciones con estos filtros</p>
            <p className="mt-1">{atencion !== "todas" ? "Probá con «Todas» o sacá algún filtro para ver más chats." : "Sacá algún filtro o cambiá la búsqueda para ver más chats."}</p>
            {/* Con una búsqueda puesta, el mismo paso ya está arriba como «Buscar en todas». */}
            {atencion !== "todas" && !searchParams.get("q") ? (
              <button type="button" onClick={() => setFilter("atencion", "todas")} className="pm-boton cc-chico mt-3">
                Ver todas
              </button>
            ) : null}
          </div>
        )}
        {loading && (
          <div role="status" aria-label="Cargando conversaciones" className="cc-esqueleto">
            {/* Las regiones en vivo anuncian su texto, no el aria-label: el aviso va como texto oculto. */}
            <span className="sr-only">Cargando conversaciones…</span>
            {[0, 1, 2, 3].map((n) => (
              <div key={n} aria-hidden="true" className="cc-esqueleto__fila">
                <span className="cc-esqueleto__avatar" />
                <span className="cc-esqueleto__lineas">
                  <span className="cc-esqueleto__linea" style={{ width: "55%" }} />
                  <span className="cc-esqueleto__linea" style={{ width: "85%" }} />
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between border-t border-[var(--e-borde)] px-3 py-1 text-xs text-[var(--e-texto-2)]">
        <span className="tabular-nums">{pie.texto}</span>
        <span className="flex items-center gap-2">
          <button type="button" aria-label="Página anterior" disabled={page <= 1} onClick={() => goPage(page - 1)} className="tactil px-2 text-[var(--e-texto)] disabled:text-[var(--e-texto-3)] disabled:opacity-60">
            ←
          </button>
          {pie.paginas}
          <button type="button" aria-label="Página siguiente" disabled={!pie.haySiguiente} onClick={() => goPage(page + 1)} className="tactil px-2 text-[var(--e-texto)] disabled:text-[var(--e-texto-3)] disabled:opacity-60">
            →
          </button>
        </span>
      </div>
    </div>
  );
}
