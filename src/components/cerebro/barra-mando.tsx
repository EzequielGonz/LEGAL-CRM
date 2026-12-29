"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useSondeo } from "@/lib/sondeo/use-sondeo";
import { firmaDe } from "@/lib/sondeo/reglas";
import { PedirAJarvis } from "@/components/resumen/pedir-a-jarvis";
import { pareceDatoPersonal } from "@/lib/bandeja-claude";
import { NOMBRE_TIPO, TIPOS_CONOCIMIENTO, validarEntrada, type TipoConocimiento } from "@/lib/cerebro/conocimiento";
import { pedidoOrden } from "@/lib/cerebro/anillo";
import { idsAConsultar, ordenSeguidaTras, type EventoOrden, type OrdenSeguida } from "@/lib/cerebro/orden-seguida";
import { CIERRE_CONFIRMAR } from "@/lib/resumen/pedidos";
import { NOMBRE_AREA, type Area } from "@/lib/oficina/reglas";
import { pedidoParaSector } from "@/lib/oficina/panel";
import { arrancarConGemini, leerTareasOficina, pideGemini } from "@/lib/oficina/arranque-cliente";
import { ORDEN_SECTORES, SECTORES } from "@/lib/oficina/sectores";
import { OPCIONES_DESTINO, alcanceDeSelector, explicarAlcance, type OpcionDestino } from "@/lib/oficina/alcance-ui";

/**
 * La barra para hablarle al cerebro (vuelta 6): tres modos claros, en botones en relieve que «salen
 * de la pantalla» y se hunden al elegirlos.
 * - Preguntale (06/12: con IA): responde con toda la memoria (los .md, lo enseñado y los informes
 *   semanales) y marca de dónde sale cada parte con [1], [2]…; cada fuente abre su archivo.
 * - Enseñale: guarda una nota o regla en la base, con confirmación; después se le puede preguntar
 *   y lo enseñado pesa más que el resto de la memoria.
 * - Ordenale (06/12): crea la tarea en la Oficina con el alcance elegido (un rubro, los 4 juntos o
 *   por separado, o todo el panel) y muestra su estado real, que se actualiza solo cada 15 s. La
 *   orden seguida es un estado aparte (revisión del 06/12): sigue a la vista después de «Arrancar
 *   ahora» o «Todavía no», hasta que llega otra orden o el dueño toca «Dejar de seguir».
 * Lo que escribe pide confirmación siempre. Sin datos de personas.
 */

export type Modo = "preguntar" | "ensenar" | "ordenar";

const MODOS: { id: Modo; nombre: string; ayuda: string; ejemplo: string; color: string }[] = [
  { id: "preguntar", nombre: "Preguntale", ayuda: "Busca en toda la memoria y te dice de dónde sale", ejemplo: "¿Cada cuánto sale el recontacto?", color: "#d9b96b" },
  { id: "ensenar", nombre: "Enseñale", ayuda: "Guarda una nota o una regla, con tu confirmación", ejemplo: "Los domingos Coberturas no envía mensajes.", color: "#c99a6e" },
  { id: "ordenar", nombre: "Ordenale", ayuda: "Crea el pedido y lo reparte a la Oficina, con tu confirmación", ejemplo: "Armá el plan de reels de la semana para Autos 0 km.", color: "#e8d3a0" },
];

const PERFILES = [
  { slug: "juridico", nombre: "VITA (Jurídico)" },
  { slug: "marketing", nombre: "Kocos Marketing" },
  { slug: "coberturas_medicas", nombre: "Coberturas médicas" },
  { slug: "agencia_0km", nombre: "Autos 0 km" },
] as const;

type Fuente = { n: number; origen: "archivo" | "aprendido" | "informe"; etiqueta: string; titulo: string; texto: string; href: string | null };
type RespuestaCerebro = { respuesta: string; fuentes: Fuente[]; conIA: boolean; aviso: string | null };
type EstadoTarea = { id: string; titulo: string; etapa: string; etiqueta: string; donde: string | null };
type Resultado =
  | { tipo: "respuestas"; pregunta: string; r: RespuestaCerebro }
  | { tipo: "confirmar-ensenar" }
  | { tipo: "ensenado"; titulo: string }
  | { tipo: "confirmar-orden"; pedido: string }
  | { tipo: "ordenado"; titulo: string; ruta: Area[]; plan: string | null; ordenadaPor: string; alcance: string }
  | { tipo: "confirmar-arranque" }
  | { tipo: "arrancado"; nota: string };

async function api<T = any>(url: string, cuerpo?: unknown): Promise<T> {
  const r = await fetch(url, { method: "POST", cache: "no-store", headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpo ?? {}) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j?.error ?? "No se pudo completar. Probá de nuevo."), { status: r.status });
  return j as T;
}

function Icono({ modo }: { modo: Modo }) {
  if (modo === "preguntar")
    return (
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
        <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="2.2" />
        <path d="m16 16 4.5 4.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    );
  if (modo === "ensenar")
    return (
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
        <path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2Z" fill="currentColor" />
      </svg>
    );
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
      <path d="M7 4.8v14.4a.8.8 0 0 0 1.2.7l11.4-7.2a.8.8 0 0 0 0-1.4L8.2 4.1A.8.8 0 0 0 7 4.8Z" fill="currentColor" />
    </svg>
  );
}

/** La respuesta con sus citas [n] como enlaces a la fuente de abajo. */
function TextoConCitas({ texto, fuentes, base }: { texto: string; fuentes: Fuente[]; base: string }) {
  const partes = texto.split(/(\[\d{1,2}\])/g);
  const nodos: ReactNode[] = partes.map((p, i) => {
    const m = /^\[(\d{1,2})\]$/.exec(p);
    if (!m) return <span key={i}>{p}</span>;
    const n = Number(m[1]);
    const f = fuentes.find((x) => x.n === n);
    if (!f) return null;
    return (
      <a key={i} href={`#${base}-${n}`} className="cz-citanum" aria-label={`Fuente ${n}: ${f.etiqueta}`}>
        {n}
      </a>
    );
  });
  return <>{nodos}</>;
}

export function BarraMando({ alPensar }: { alPensar: (pensando: boolean) => void }) {
  const [modo, setModo] = useState<Modo>("preguntar");
  const [texto, setTexto] = useState("");
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [res, setRes] = useState<Resultado | null>(null);
  // Enseñale
  const [tipo, setTipo] = useState<TipoConocimiento>("nota");
  const [titulo, setTitulo] = useState("");
  const [fuente, setFuente] = useState("");
  const [perfil, setPerfil] = useState("");
  // Ordenale
  const [destinoOrden, setDestinoOrden] = useState<OpcionDestino>("juridico");
  const [estados, setEstados] = useState<EstadoTarea[] | null>(null);
  const [seguida, setSeguida] = useState<OrdenSeguida | null>(null);
  const [ultimoOrdenado, setUltimoOrdenado] = useState<Extract<Resultado, { tipo: "ordenado" }> | null>(null);
  const seguir = (e: EventoOrden) => setSeguida((s) => ordenSeguidaTras(s, e));
  const [deptoOrden, setDeptoOrden] = useState<Area | "">("");
  const campo = useRef<HTMLTextAreaElement>(null);
  const idAyuda = useId();
  const idCitas = useId().replace(/:/g, "");
  const actual = MODOS.find((m) => m.id === modo)!;

  function elegir(m: Modo) {
    setModo(m);
    setError(null);
    setRes(null);
    seguir({ tipo: "cambiar-modo" });
    campo.current?.focus();
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (cargando) return;
    const t = texto.trim();
    setError(null);
    if (modo !== "preguntar" && pareceDatoPersonal(t)) return setError("Sacá teléfonos, documentos o correos: el cerebro no guarda datos de personas.");
    if (modo === "preguntar") return preguntar(t);
    if (modo === "ensenar") {
      const tit = titulo.trim() || t.split(/[.!?\n]/)[0].slice(0, 80);
      const v = validarEntrada({ tipo, titulo: tit, contenido: t, fuente });
      if (!v.ok) return setError(v.error);
      setTitulo(tit);
      setRes({ tipo: "confirmar-ensenar" });
      return;
    }
    const o = pedidoOrden(t);
    if (!o.ok) return setError(o.error);
    setRes({ tipo: "confirmar-orden", pedido: o.pedido });
  }

  async function preguntar(t: string) {
    if (t.length < 3) return setError("Escribí una pregunta (al menos 3 letras).");
    setCargando(true);
    alPensar(true);
    setError(null);
    try {
      const j = await api<RespuestaCerebro>("/api/cerebro/preguntar", { pregunta: t });
      setRes({ tipo: "respuestas", pregunta: t, r: j });
    } catch (er) {
      setError((er as Error).message);
    } finally {
      setCargando(false);
      alPensar(false);
    }
  }

  /** Después de enseñar: preguntarle sobre eso mismo para ver que lo usa. */
  function preguntarSobre(tema: string) {
    setModo("preguntar");
    setTexto(tema);
    void preguntar(tema);
  }

  // Ordenale: el estado real de las tareas creadas, cada 15 s mientras se siga la orden
  // (no depende del paso de la barra: sigue después de arrancar).
  // 11/12 noche (auditoría C8): con la pestaña oculta no consulta, al volver se pone al día y, si las tareas no
  // cambian, afloja a 30 s y 60 s.
  const idsOrden = idsAConsultar(seguida);
  const firmaTareas = useRef<string | null>(null);
  const leerTareas = useCallback(async () => {
    if (!idsOrden) return false;
    const r = await fetch(`/api/cerebro/tareas?ids=${encodeURIComponent(idsOrden)}`, { cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return false;
    const firma = firmaDe(j.tareas ?? []);
    if (firma === firmaTareas.current) return false;
    firmaTareas.current = firma;
    setEstados(j.tareas ?? []);
    return true;
  }, [idsOrden]);
  useSondeo(leerTareas, { baseMs: 15_000, quietoMs: 30_000, dormidoMs: 60_000 }, { clave: idsOrden ?? "", activo: !!idsOrden, alMontar: true });

  async function guardarEnsenanza() {
    setCargando(true);
    alPensar(true);
    setError(null);
    try {
      await api("/api/cerebro/conocimiento", { tipo, titulo: titulo.trim(), contenido: texto.trim(), fuente: fuente.trim(), perfil: perfil || undefined });
      setRes({ tipo: "ensenado", titulo: titulo.trim() });
      setTexto("");
      setTitulo("");
      setFuente("");
    } catch (er) {
      setError((er as Error).message);
    } finally {
      setCargando(false);
      alPensar(false);
    }
  }

  async function mandarOrden(pedido: string) {
    setCargando(true);
    alPensar(true);
    setError(null);
    try {
      const alcance = alcanceDeSelector(destinoOrden);
      if (!alcance) throw new Error("Elegí para qué rubro es la tarea.");
      const j = await api<{ tareas: { id: string; titulo: string; ruta: Area[] }[]; tarea: { titulo: string; ruta: Area[] } | null; plan: string | null; ordenadaPor: string }>("/api/oficina", { alcance, pedido: pedidoParaSector(deptoOrden || null, pedido) });
      setEstados(null);
      const hecho: Extract<Resultado, { tipo: "ordenado" }> = { tipo: "ordenado", titulo: j.tarea?.titulo ?? "Pedido nuevo", ruta: j.tarea?.ruta ?? [], plan: j.plan, ordenadaPor: j.ordenadaPor, alcance: explicarAlcance(alcance) };
      setRes(hecho);
      setUltimoOrdenado(hecho);
      seguir({ tipo: "ordenada", orden: { titulo: hecho.titulo, ids: (j.tareas ?? []).map((x) => x.id), alcance: hecho.alcance } });
      setTexto("");
    } catch (er) {
      setError((er as Error).message);
    } finally {
      setCargando(false);
      alPensar(false);
    }
  }

  async function arrancar() {
    setCargando(true);
    alPensar(true);
    setError(null);
    try {
      const j = await api<{ arranque: { nota?: string; estado?: string } }>("/api/oficina/arrancar", {});
      setRes({ tipo: "arrancado", nota: j.arranque?.nota || "Los agentes ya arrancaron. Mirá cómo avanzan en la Oficina." });
      seguir({ tipo: "arrancada" });
    } catch (er) {
      // 27/11: sin Claude conectado (503/502), arranca Gemini igual (orden del dueño).
      if (pideGemini((er as { status?: number }).status ?? 0)) {
        const aviso = await arrancarConGemini({ tareas: await leerTareasOficina(), alAvisar: (a) => setRes({ tipo: "arrancado", nota: a.texto }), recargar: () => {} });
        if (aviso.tipo === "err") {
          setRes(null);
          setError(aviso.texto);
        }
      } else setError((er as Error).message);
    } finally {
      setCargando(false);
      alPensar(false);
    }
  }

  const listo = texto.trim().length >= 3;

  return (
    <div className="cz-mando" data-modo={modo}>
      <div className="cz-modos" role="radiogroup" aria-label="Qué querés hacer con el cerebro">
        {MODOS.map((m) => (
          <button
            key={m.id}
            type="button"
            role="radio"
            aria-checked={modo === m.id}
            className="cz-neu"
            style={{ ["--ic" as string]: m.color }}
            onClick={() => elegir(m.id)}
            onKeyDown={(e) => {
              const paso = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
              if (!paso) return;
              e.preventDefault();
              const i = (MODOS.findIndex((x) => x.id === modo) + paso + MODOS.length) % MODOS.length;
              elegir(MODOS[i].id);
              (e.currentTarget.parentElement?.children[i] as HTMLElement | undefined)?.focus();
            }}
            tabIndex={modo === m.id ? 0 : -1}
          >
            <span className="cz-neu__ic">
              <Icono modo={m.id} />
            </span>
            <span className="cz-neu__tx">{m.nombre}</span>
          </button>
        ))}
      </div>

      <form className="cz-mando__form" onSubmit={enviar} aria-label={`${actual.nombre} al cerebro`}>
        <label htmlFor="cz-mando-q" className="cz-sr">
          {actual.nombre}: {actual.ayuda}
        </label>
        <textarea
          id="cz-mando-q"
          ref={campo}
          rows={1}
          value={texto}
          maxLength={modo === "preguntar" ? 300 : modo === "ensenar" ? 4000 : 1500}
          onChange={(e) => {
            setTexto(e.target.value);
            if (res && (res.tipo === "confirmar-ensenar" || res.tipo === "confirmar-orden")) setRes(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
          placeholder={`${actual.nombre}… Ej.: ${actual.ejemplo}`}
          aria-describedby={idAyuda}
          autoComplete="off"
          data-escribiendo={texto ? "1" : "0"}
        />
        <button type="submit" className="cz-neu cz-neu--ir" style={{ ["--ic" as string]: actual.color }} disabled={cargando || !listo} aria-label={modo === "preguntar" ? "Preguntar" : modo === "ensenar" ? "Revisar lo que va a aprender" : "Revisar la orden"}>
          {cargando ? <span className="cz-giro" aria-hidden="true" /> : <Icono modo="ordenar" />}
        </button>
      </form>
      <p id={idAyuda} className="cz-mando__ayuda">
        <b>{actual.nombre}:</b> {actual.ayuda}. <span className="cz-mando__tecla">Enter</span> para seguir.
      </p>

      <div className="cz-resp-zona" aria-live="polite">
        {error && <p className="cz-err cz-aparece">{error}</p>}

        {res?.tipo === "respuestas" && (
          <div className="cz-resp-caja cz-aparece">
            <p className="cz-resp-cab">
              Sobre <em>«{res.pregunta}»</em>
              {res.r.conIA ? " · respondió la IA con tu memoria" : ""}
            </p>
            {res.r.aviso && <p className="cz-muted">{res.r.aviso}</p>}
            <p className="cz-resp-texto">
              <TextoConCitas texto={res.r.respuesta} fuentes={res.r.fuentes} base={idCitas} />
            </p>
            {res.r.fuentes.length === 0 ? (
              <p>
                Probá con otras palabras o <button type="button" className="cz-link" onClick={() => elegir("ensenar")}>enseñáselo</button>.
              </p>
            ) : (
              <>
                <p className="cz-resp-sub">De dónde sale</p>
                <ol className="cz-fuentes">
                  {res.r.fuentes.map((f, i) => (
                    <li key={f.n} id={`${idCitas}-${f.n}`} style={{ ["--i" as string]: i }} data-origen={f.origen}>
                      <span className="cz-fuente-chip">
                        [{f.n}] {f.etiqueta}
                      </span>
                      <b>{f.titulo}</b>
                      {!res.r.conIA && <p>{f.texto}</p>}
                      {f.href && (
                        <Link href={f.href} prefetch={false} className="cz-link">
                          Abrir el archivo
                        </Link>
                      )}
                    </li>
                  ))}
                </ol>
              </>
            )}
            <div className="cz-resp-acc">
              <PedirAJarvis pedido={`Explicame en simple lo que dice el cerebro sobre: ${res.pregunta}`} className="cz-btn sec chico">
                Que Jarvis me lo explique
              </PedirAJarvis>
              <button type="button" className="cz-btn sec chico" onClick={() => setRes(null)}>
                Cerrar
              </button>
            </div>
          </div>
        )}

        {res?.tipo === "confirmar-ensenar" && (
          <div className="cz-resp-caja cz-aparece" role="group" aria-label="Confirmar lo que aprende">
            <div className="cz-ens-fila">
              <label>
                Qué es
                <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoConocimiento)}>
                  {TIPOS_CONOCIMIENTO.map((t) => (
                    <option key={t} value={t}>
                      {NOMBRE_TIPO[t]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                De qué rubro
                <select value={perfil} onChange={(e) => setPerfil(e.target.value)}>
                  <option value="">Todos los rubros</option>
                  {PERFILES.map((p) => (
                    <option key={p.slug} value={p.slug}>
                      {p.nombre}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="cz-ens-fila">
              <label>
                Título corto
                <input value={titulo} maxLength={120} onChange={(e) => setTitulo(e.target.value)} />
              </label>
              <label>
                De dónde sale (opcional)
                <input value={fuente} maxLength={500} onChange={(e) => setFuente(e.target.value)} placeholder="«lo dijo el dueño el 22/11»" />
              </label>
            </div>
            <p>
              Se guarda en la memoria del cerebro: <b>{titulo || "sin título"}</b>. Desde ahora «Preguntale» y Jarvis lo usan, y pesa más que el resto de la memoria. ¿Lo guardo?
            </p>
            <div className="cz-resp-acc">
              <button type="button" className="cz-btn" disabled={cargando || !titulo.trim()} onClick={guardarEnsenanza}>
                {cargando ? "Guardando…" : "Sí, guardar"}
              </button>
              <button type="button" className="cz-btn sec" disabled={cargando} onClick={() => setRes(null)}>
                No, volver
              </button>
            </div>
          </div>
        )}
        {res?.tipo === "ensenado" && (
          <div className="cz-resp-caja cz-resp-caja--ok cz-aparece">
            <p>
              Listo: el cerebro ya sabe <b>«{res.titulo}»</b>. Lo ves en la pantalla «Lo aprendido» y Jarvis lo usa desde ahora.
            </p>
            <div className="cz-resp-acc">
              <button type="button" className="cz-btn sec chico" onClick={() => preguntarSobre(res.titulo)}>
                Preguntale sobre esto
              </button>
            </div>
          </div>
        )}

        {res?.tipo === "confirmar-orden" && (
          <div className="cz-resp-caja cz-aparece" role="group" aria-label="Confirmar la orden">
            <label className="cz-inline">
              Para qué rubro
              <select value={destinoOrden} onChange={(e) => setDestinoOrden(e.target.value as OpcionDestino)}>
                {OPCIONES_DESTINO.map((g) => (
                  <optgroup key={g.grupo} label={g.grupo}>
                    {g.opciones
                      .filter((o) => o.valor !== "varios")
                      .map((o) => (
                        <option key={o.valor} value={o.valor}>
                          {o.etiqueta}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            </label>
            <p className="cz-muted">{explicarAlcance(alcanceDeSelector(destinoOrden))}</p>
            <label className="cz-inline">
              Para qué departamento
              <select value={deptoOrden} onChange={(e) => setDeptoOrden((e.target.value || "") as Area | "")}>
                <option value="">El Cerebro reparte</option>
                {ORDEN_SECTORES.filter((a) => a !== "direccion").map((a) => (
                  <option key={a} value={a}>
                    {SECTORES[a].titulo}
                  </option>
                ))}
              </select>
            </label>
            <p>
              Va a la <b>Oficina</b>: Gemini la ordena por escritorios y queda en la mesa de entrada. Nadie arranca hasta que toques «Arrancar ahora». El resultado vuelve como borrador para tu OK. ¿La mando?
            </p>
            <div className="cz-resp-acc">
              <button type="button" className="cz-btn" disabled={cargando} onClick={() => mandarOrden(res.pedido)}>
                {cargando ? "Mandando…" : "Sí, mandar a la Oficina"}
              </button>
              <PedirAJarvis pedido={`${texto.trim()} ${CIERRE_CONFIRMAR}`} className="cz-btn sec">
                Mejor que lo haga Jarvis
              </PedirAJarvis>
              <button type="button" className="cz-btn sec" disabled={cargando} onClick={() => setRes(null)}>
                Volver
              </button>
            </div>
          </div>
        )}
        {res?.tipo === "ordenado" && (
          <div className="cz-resp-caja cz-resp-caja--ok cz-aparece">
            <p>
              Listo: <b>{res.titulo}</b> quedó en la mesa de entrada de la Oficina{res.ordenadaPor === "gemini" ? ", ordenada por Gemini" : ""}.
            </p>
            {res.ruta.length > 0 && (
              <ol className="cz-ruta" aria-label="Recorrido por los escritorios">
                {res.ruta.map((a, i) => (
                  <li key={`${a}-${i}`} style={{ ["--i" as string]: i }}>
                    {NOMBRE_AREA[a] ?? a}
                  </li>
                ))}
              </ol>
            )}
            {res.plan && <p className="cz-muted">{res.plan}</p>}
            <div className="cz-resp-acc">
              <button
                type="button"
                className="cz-btn"
                onClick={() => {
                  setRes({ tipo: "confirmar-arranque" });
                  seguir({ tipo: "pedir-arranque" });
                }}
              >
                Arrancar ahora
              </button>
            </div>
          </div>
        )}
        {res?.tipo === "confirmar-arranque" && (
          <div className="cz-resp-caja cz-aparece" role="group" aria-label="Confirmar el arranque">
            <p>Despierto a los agentes para que trabajen todo lo que está en la mesa de entrada. Cada vuelta usa el plan de Claude y no se repite en menos de 15 minutos. ¿Arranco?</p>
            <div className="cz-resp-acc">
              <button type="button" className="cz-btn" disabled={cargando} onClick={arrancar}>
                {cargando ? "Arrancando…" : "Sí, arrancar"}
              </button>
              <button
                type="button"
                className="cz-btn sec"
                disabled={cargando}
                onClick={() => {
                  // Vuelve a la orden recién mandada (con su estado real), no a la nada.
                  setRes(ultimoOrdenado);
                  seguir({ tipo: "todavia-no" });
                }}
              >
                Todavía no
              </button>
            </div>
          </div>
        )}
        {res?.tipo === "arrancado" && (
          <div className="cz-resp-caja cz-resp-caja--ok cz-aparece">
            <p>{res.nota}</p>
            <Link href="/oficina" prefetch={false} className="cz-btn sec chico">
              Mirar la Oficina
            </Link>
          </div>
        )}
      </div>

      {seguida && (
        <section className="cz-resp-caja cz-estado-tareas" aria-label={`Estado real de la orden: ${seguida.titulo}`}>
          <p className="cz-resp-sub">
            Estado real de «{seguida.titulo}» {estados ? "(se actualiza cada 15 s)" : "· leyendo…"}
          </p>
          <p className="cz-muted">{seguida.alcance}</p>
          {estados && estados.length > 0 && (
            <ul aria-live="polite">
              {estados.map((t) => (
                <li key={t.id} data-etapa={t.etapa}>
                  <i aria-hidden="true" />
                  <b>{t.titulo}</b>
                  <span>
                    {t.etiqueta}
                    {t.donde ? ` · en ${t.donde}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {estados && estados.length === 0 && <p className="cz-muted">No encontré la tarea en la Oficina: puede que la hayan archivado.</p>}
          <div className="cz-resp-acc">
            <Link href="/oficina" prefetch={false} className="cz-btn sec chico">
              Ver en la Oficina
            </Link>
            <button
              type="button"
              className="cz-btn sec chico"
              onClick={() => {
                seguir({ tipo: "dejar-de-seguir" });
                setEstados(null);
                campo.current?.focus();
              }}
            >
              Dejar de seguir
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
