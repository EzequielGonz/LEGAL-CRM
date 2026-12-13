"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import {
  enlaceDeRubro,
  QUIEN_SABE_QUE,
  cuandoCorto,
  FICHA_CUERPO,
  NOMBRE_RUBRO,
  ordenesNuevas,
  type CuerpoUniverso,
  type IdAstro,
  type OrdenUniverso,
  type PlanetaUniverso,
  type Universo,
} from "@/lib/cerebro/universo";
import { formatoNumero } from "@/lib/premium/anillo";

/**
 * El universo del Cerebro (12/12, pedido del dueño: «la pantalla del cerebro tiene que ser wow, como un
 * universo con muchísimas animaciones») y, sobre todo, lo que el Cerebro decidió. En el centro, el
 * núcleo (el orquestador); alrededor, los órganos y los cuatro rubros como planetas. Cada orden real
 * viaja del núcleo a quien la cumple. Tocar un astro abre su panel con el detalle y sus órdenes.
 *
 * - La escena 3D se baja sola, después de pintar, y solo en esta ruta (no pesa en el resto del panel).
 * - Vista en lista para lectores de pantalla y equipos lentos (se recuerda en este navegador).
 * - «Reducir movimiento»: la escena queda quieta y las órdenes son arcos fijos.
 * - Se pausa con la pestaña oculta o fuera de pantalla. Cada minuto, con la pestaña visible, vuelve a
 *   leer las órdenes: si llegó una, sale del núcleo con un pulso y se avisa por voz.
 * - Interfaz (panel, botones): 100/150/200 ms, entra con ease-out y sale con ease-in, solo transform y opacidad.
 */
const UniversoEscena = dynamic(() => import("@/components/cerebro/universo-escena"), {
  ssr: false,
  loading: () => <Quieto texto="Encendiendo el universo…" />,
});

const CLAVE_MODO = "v3-cerebro-universo-modo";
const CADA_MS = 60_000;

type Modo = "3d" | "lista";
type Elegible = IdAstro | "nucleo";

function Quieto({ texto }: { texto: string }) {
  return (
    <div className="uv-quieto" role="status">
      <span className="uv-quieto__nucleo" aria-hidden="true" />
      <span className="uv-quieto__txt">{texto}</span>
    </div>
  );
}

function hayWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
}

function equipoLento(): boolean {
  const n = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return (n.hardwareConcurrency ?? 8) <= 4 || (n.deviceMemory ?? 8) <= 4 || Boolean(n.connection?.saveData);
}

export function UniversoCerebro({ inicial, ahora }: { inicial: Universo; ahora: string }) {
  const [universo, setUniverso] = useState(inicial);
  const [modo, setModo] = useState<Modo>("3d");
  const [listo, setListo] = useState(false);
  const [webgl, setWebgl] = useState(true);
  const [ligero, setLigero] = useState(false);
  const [quieto, setQuieto] = useState(false);
  // WCAG 2.2.2: el movimiento continuo se puede pausar a mano (además de «reducir movimiento» y la Lista).
  const [pausado, setPausado] = useState(false);
  const [visible, setVisible] = useState(true);
  const [enPantalla, setEnPantalla] = useState(true);
  const [seleccion, setSeleccion] = useState<Elegible | null>(null);
  const [ultima, setUltima] = useState<Elegible>("nucleo");
  const [resaltado, setResaltado] = useState<Elegible | null>(null);
  const [recientes, setRecientes] = useState<string[]>([]);
  const [aviso, setAviso] = useState("");
  const [sinConexion, setSinConexion] = useState(false);
  const [reloj, setReloj] = useState(() => new Date(ahora));
  const escenario = useRef<HTMLDivElement>(null);
  const panelTit = useRef<HTMLHeadingElement>(null);
  const origen = useRef<HTMLElement | null>(null);

  // Preferencias del equipo y del navegador (después de pintar: el servidor no las conoce).
  useEffect(() => {
    const gl = hayWebGL();
    setWebgl(gl);
    const lento = equipoLento();
    setLigero(lento);
    let guardado: string | null = null;
    try {
      guardado = localStorage.getItem(CLAVE_MODO);
    } catch {
      /* sin almacenamiento */
    }
    setModo(!gl ? "lista" : guardado === "lista" || guardado === "3d" ? guardado : "3d");
    const mq = matchMedia("(prefers-reduced-motion: reduce)");
    const leerMq = () => setQuieto(mq.matches);
    leerMq();
    mq.addEventListener("change", leerMq);
    const vis = () => setVisible(document.visibilityState === "visible");
    vis();
    document.addEventListener("visibilitychange", vis);
    // La escena se baja cuando el navegador queda libre: la caja de mando y las tarjetas salen primero.
    const w = window as Window & { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    let idle: number | undefined;
    let t: number | undefined;
    if (w.requestIdleCallback) idle = w.requestIdleCallback(() => setListo(true), { timeout: 1200 });
    else t = window.setTimeout(() => setListo(true), 250);
    return () => {
      mq.removeEventListener("change", leerMq);
      document.removeEventListener("visibilitychange", vis);
      if (idle != null) w.cancelIdleCallback?.(idle);
      if (t != null) window.clearTimeout(t);
    };
  }, []);

  // Pausa fuera de pantalla.
  useEffect(() => {
    const el = escenario.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setEnPantalla(e.isIntersecting), { rootMargin: "80px" });
    io.observe(el);
    return () => io.disconnect();
  }, [modo]);

  // Cada minuto se actualizan los órganos y se destacan las órdenes nuevas.
  const actual = useRef(universo);
  useEffect(() => {
    actual.current = universo;
  }, [universo]);
  useEffect(() => {
    if (!visible) return;
    let vivo = true;
    const consulta = new AbortController();
    let leyendo = false;
    const leer = async () => {
      if (leyendo) return;
      leyendo = true;
      try {
        const r = await fetch("/api/cerebro/universo", { cache: "no-store", signal: consulta.signal });
        if (!r.ok) throw new Error("Lectura fallida");
        const j = (await r.json()) as Universo;
        if (!vivo) return;
        const anteriores = actual.current;
        const nuevas = ordenesNuevas(anteriores.ordenes, j.ordenes);
        actual.current = j;
        setSinConexion(false);
        setUniverso(j);
        setReloj(new Date());
        if (nuevas.length && anteriores.ordenesDisponibles) {
          setRecientes(nuevas);
          const o = j.ordenes.find((x) => x.id === nuevas[0]);
          if (o) setAviso(`Nueva orden del Cerebro: «${o.titulo}», para ${FICHA_CUERPO[o.cuerpo].nombre}${o.rubro ? ` de ${NOMBRE_RUBRO[o.rubro]}` : ""}. ${o.estadoTexto}.`);
        }
      } catch {
        if (vivo) setSinConexion(true);
      } finally {
        leyendo = false;
      }
    };
    if (Date.now() - reloj.getTime() >= CADA_MS) void leer();
    const id = window.setInterval(leer, CADA_MS);
    return () => {
      vivo = false;
      consulta.abort();
      window.clearInterval(id);
    };
  }, [visible, reloj]);

  const cambiarModo = (m: Modo) => {
    setModo(m);
    try {
      localStorage.setItem(CLAVE_MODO, m);
    } catch {
      /* sin almacenamiento */
    }
  };

  const [ordenFoco, setOrdenFoco] = useState<string | null>(null);
  const elegir = useCallback((id: Elegible, el: HTMLElement | null, orden: string | null = null) => {
    origen.current = el ?? (document.activeElement as HTMLElement | null);
    setSeleccion(id);
    setUltima(id);
    setOrdenFoco(orden);
    window.requestAnimationFrame(() => {
      // Desde una tarjeta de abajo el panel se abre en el escenario: se lo trae a la vista.
      const panel = panelTit.current?.closest("aside");
      if (panel) {
        const elegida = orden ? panel.querySelector<HTMLElement>("[data-foco]") : null;
        panel.scrollTop = elegida ? Math.max(0, elegida.offsetTop - 72) : 0;
        panelTit.current?.focus({ preventScroll: true });
        panel.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      }
    });
  }, []);
  const cerrar = useCallback(() => {
    setSeleccion(null);
    const el = origen.current;
    if (el && document.contains(el)) el.focus();
  }, []);

  useEffect(() => {
    if (!seleccion) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        cerrar();
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [seleccion, cerrar]);

  const cuerpoDe = useMemo(() => new Map(universo.cuerpos.map((c) => [c.id, c])), [universo.cuerpos]);
  const planetaDe = useMemo(() => new Map(universo.planetas.map((p) => [p.id, p])), [universo.planetas]);
  const hoy = universo.nucleo.ordenesHoy;

  const etiqueta = useCallback(
    (id: Elegible) => {
      if (id === "nucleo") {
        const cifra = hoy == null ? "sin dato" : `${formatoNumero(hoy)} ${hoy === 1 ? "orden hoy" : "órdenes hoy"}`;
        return { nombre: "Cerebro", cifra, sinDato: hoy == null, aria: `Cerebro, el núcleo: ${cifra}. Ver lo que decidió.` };
      }
      const c = cuerpoDe.get(id as CuerpoUniverso["id"]);
      if (c) {
        const cifra = estadoCuerpo(c, universo.empresaEncendida);
        return { nombre: c.nombre, cifra, sinDato: cifra === "sin dato", aria: `${c.nombre}: ${c.id === "empresa" || c.cifra == null ? cifra : `${cifra} ${c.unidad}`}. ${universo.ordenesDisponibles ? `${c.ordenes.length} órdenes recientes` : "Órdenes sin dato"}. Ver detalle.` };
      }
      const p = planetaDe.get(id as PlanetaUniverso["id"])!;
      const cifra = p.encendida == null ? "sin dato" : p.encendida ? "encendido" : "apagado";
      return { nombre: p.nombre, cifra, sinDato: p.encendida == null, aria: `${p.nombre}: ${p.estadoTexto}. ${universo.ordenesDisponibles ? `${p.ordenes.length} órdenes recientes` : "Órdenes sin dato"}. Ver detalle.` };
    },
    [cuerpoDe, planetaDe, hoy, universo.ordenesDisponibles, universo.empresaEncendida]
  );

  const activa = visible && enPantalla;
  const foco = seleccion && seleccion !== "nucleo" ? cuerpoDe.get(seleccion as CuerpoUniverso["id"]) ?? planetaDe.get(seleccion as PlanetaUniverso["id"]) : null;
  const accesos = [
    { id: "oficina", nombre: "Oficina", dato: cuerpoDe.get("oficina")?.cifra, unidad: "Tareas abiertas" },
    { id: "empresa", nombre: "Empresa", dato: universo.empresaEncendida == null ? null : universo.empresaEncendida ? "Activos" : "En pausa", unidad: "Turnos automáticos" },
    { id: "campanas", nombre: "Campañas", dato: cuerpoDe.get("campanas")?.cifra, unidad: cuerpoDe.get("campanas")?.unidad ?? "En curso" },
    { id: "bitacora", nombre: "Bitácora", dato: universo.bitacora?.length, unidad: "Notas recientes" },
  ] as const;

  return (
    <section className="uv" aria-labelledby="uv-tit">
      <div className="uv-cab">
        <div className="czf-tit-bloque">
          <h2 id="uv-tit" className="czf-h2">
            El universo del Cerebro
          </h2>
          <p className="czf-ayuda">
            Cada luz recorre el camino de una orden reciente. Elegí un rubro o un área para seguir sus órdenes y consultar los resultados.
          </p>
        </div>
        <div className="uv-modos" role="group" aria-label="Vista y movimiento del universo">
          <button type="button" className="uv-modo" aria-pressed={modo === "3d"} disabled={!webgl} onClick={() => cambiarModo("3d")}>
            Universo
          </button>
          <button type="button" className="uv-modo" aria-pressed={modo === "lista"} onClick={() => cambiarModo("lista")}>
            Lista
          </button>
          {modo === "3d" && webgl && !quieto ? (
            <button type="button" className="uv-modo uv-modo--pausa" aria-pressed={pausado} onClick={() => setPausado((v) => !v)}>
              {pausado ? "Reanudar movimiento" : "Pausar movimiento"}
            </button>
          ) : null}
        </div>
      </div>

      <div className="uv-actividad">
        <div className="uv-decidio__cab">
          <a href="/perfiles#central" className="uv-central">Centro de actividad <span aria-hidden="true">↗</span></a>
          <span role="status" className="uv-lectura" data-error={sinConexion || undefined}>
            {sinConexion ? "No se pudo actualizar · " : ""}Última lectura <time dateTime={reloj.toISOString()}>{cuandoCorto(reloj.toISOString(), reloj)} AR</time>
          </span>
        </div>
        <div className="uv-accesos" role="group" aria-label="Ver actividad por área">
          {accesos.map(({ id, nombre, dato, unidad }) => (
            <button type="button" className="uv-fila" key={id} aria-pressed={seleccion === id} onClick={(e) => elegir(id, e.currentTarget)}>
              <span className="uv-fila__nom">{nombre}</span>
              <span className="uv-fila__cif">{dato == null ? "Sin dato" : typeof dato === "number" ? formatoNumero(dato) : dato}</span>
              <span className="uv-fila__det">{unidad}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="uv-escenario" ref={escenario} data-modo={modo} data-panel={seleccion ? "abierto" : undefined}>
        {modo === "3d" ? (
          <>
            <div className="uv-lienzo-caja">
              {listo ? (
                <UniversoEscena
                  universo={universo}
                  seleccion={seleccion === "nucleo" ? null : seleccion}
                  resaltado={resaltado}
                  onElegir={elegir}
                  onResaltar={setResaltado}
                  etiqueta={etiqueta}
                  activa={activa}
                  quieto={quieto}
                  detenido={pausado}
                  ligero={ligero}
                  recientes={recientes}
                />
              ) : (
                <Quieto texto="Preparando el universo…" />
              )}
            </div>
            <div className="uv-hud" aria-hidden="true">
              <span className="uv-hud__vivo" data-vivo={!sinConexion && universo.ordenesDisponibles || undefined}>
                <i />
                {!universo.ordenesDisponibles ? "Órdenes sin dato" : foco ? `${foco.nombre} · ${foco.ordenes.length ? "Órdenes recientes" : "Sin órdenes recientes"}` : "Órdenes recientes"}
                {quieto || pausado ? " · Movimiento pausado" : ""}
              </span>
              <span className="uv-hud__ley">
                <i data-t="orden" /> Orden en viaje <i data-t="frenada" /> Rechazada o falló <i data-t="apagado" /> Rubro apagado
              </span>
            </div>
            <p className="sr-only">Cada astro es un botón: recorrelos con Tab y abrí el detalle con Enter. La misma información está en la vista Lista.</p>
          </>
        ) : (
          <VistaLista universo={universo} onElegir={elegir} seleccion={seleccion} />
        )}

        <aside className="uv-panel" data-abierto={seleccion ? "si" : undefined} aria-labelledby="uv-panel-tit" aria-hidden={seleccion ? undefined : true} inert={seleccion ? undefined : true}>
          <PanelAstro id={seleccion ?? ultima} ordenFoco={ordenFoco} universo={universo} cuerpoDe={cuerpoDe} planetaDe={planetaDe} ahora={reloj} tituloRef={panelTit} onCerrar={cerrar} />
        </aside>
      </div>

      <UltimasOrdenes universo={universo} ahora={reloj} onElegir={elegir} />
      <QuienSabeQue />
      <ResumenArnes universo={universo} ahora={reloj} />

      <p className="sr-only" role="status" aria-live="polite">
        {aviso}
      </p>
    </section>
  );
}

// --- Lista (alternativa 2D) -----------------------------------------------------------------------------

function estadoCuerpo(cuerpo: CuerpoUniverso, empresaEncendida: boolean | null): string {
  if (cuerpo.id === "empresa" && empresaEncendida != null) return empresaEncendida ? "Encendida" : "Apagada";
  return cuerpo.cifra == null ? "sin dato" : formatoNumero(cuerpo.cifra);
}

function VistaLista({ universo, onElegir, seleccion }: { universo: Universo; onElegir: (id: Elegible, el: HTMLElement | null) => void; seleccion: Elegible | null }) {
  const grupos: { titulo: string; ids: CuerpoUniverso[] }[] = [
    { titulo: "Memoria", ids: universo.cuerpos.filter((c) => c.grupo === "memoria") },
    { titulo: "Gobierno y voz", ids: universo.cuerpos.filter((c) => c.grupo === "gobierno") },
    { titulo: "Manos", ids: universo.cuerpos.filter((c) => c.grupo === "manos") },
  ];
  return (
    <div className="uv-lista">
      <button type="button" className="uv-fila uv-fila--nucleo" aria-pressed={seleccion === "nucleo"} onClick={(e) => onElegir("nucleo", e.currentTarget)}>
        <span className="uv-fila__nom">Cerebro · el núcleo</span>
        <span className="uv-fila__det">{universo.nucleo.resumen}</span>
      </button>
      <div className="uv-lista__grilla">
        <div>
          <h3 className="uv-lista__tit">Rubros</h3>
          <ul className="uv-lista__ul">
            {universo.planetas.map((p) => (
              <li key={p.id}>
                <button type="button" className="uv-fila" aria-pressed={seleccion === p.id} onClick={(e) => onElegir(p.id, e.currentTarget)}>
                  <span className="uv-fila__nom">{p.nombre}</span>
                  <span className="uv-fila__chip" data-estado={p.encendida == null ? "sin" : p.encendida ? "si" : "no"}>
                    {p.encendida == null ? "Sin dato" : p.encendida ? "Encendido" : "Apagado"}
                  </span>
                  <span className="uv-fila__det">
                    {universo.ordenesDisponibles ? `${p.ordenes.length} órdenes recientes` : "Órdenes sin dato"}
                    {p.salieron != null ? ` · ${p.salieron} ${p.salieron === 1 ? "acción permitida" : "acciones permitidas"} en 7 días` : ""}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        {grupos.map((g) => (
          <div key={g.titulo}>
            <h3 className="uv-lista__tit">{g.titulo}</h3>
            <ul className="uv-lista__ul">
              {g.ids.map((c) => (
                <li key={c.id}>
                  <button type="button" className="uv-fila" aria-pressed={seleccion === c.id} onClick={(e) => onElegir(c.id, e.currentTarget)}>
                    <span className="uv-fila__nom">{c.nombre}</span>
                    <span className="uv-fila__cif">{estadoCuerpo(c, universo.empresaEncendida)}</span>
                    <span className="uv-fila__det">{c.cifra == null ? c.detalle : c.unidad}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

// --- Panel lateral ---------------------------------------------------------------------------------------

function PanelAstro({
  id,
  ordenFoco,
  universo,
  cuerpoDe,
  planetaDe,
  ahora,
  tituloRef,
  onCerrar,
}: {
  id: Elegible;
  ordenFoco: string | null;
  universo: Universo;
  cuerpoDe: Map<string, CuerpoUniverso>;
  planetaDe: Map<string, PlanetaUniverso>;
  ahora: Date;
  tituloRef: RefObject<HTMLHeadingElement | null>;
  onCerrar: () => void;
}) {
  const c = id !== "nucleo" ? cuerpoDe.get(id) : undefined;
  const p = id !== "nucleo" ? planetaDe.get(id) : undefined;
  const titulo = id === "nucleo" ? "Cerebro · el núcleo" : c ? c.nombre : p ? p.nombre : "";
  const ordenes = id === "nucleo" ? universo.ordenes.slice(0, 10) : c ? c.ordenes : p ? p.ordenes : [];
  return (
    <div className="uv-panel__in">
      <header className="uv-panel__cab">
        <h3 id="uv-panel-tit" className="uv-panel__tit" tabIndex={-1} ref={tituloRef}>
          {titulo}
        </h3>
        <button type="button" className="uv-cerrar" onClick={onCerrar} aria-label="Cerrar el detalle" title="Cerrar (Esc)">
          <span aria-hidden="true">×</span>
        </button>
      </header>

      {id === "nucleo" ? (
        <p className="uv-panel__que">El orquestador: cada 30 minutos mira el panel, decide órdenes con prioridad (VITA primero), las pasa por el arnés y las reparte. {universo.nucleo.resumen}</p>
      ) : c ? (
        <>
          <p className="uv-panel__que">{c.queEs}</p>
          <p className="uv-panel__cifra">
            <b>{c.cifra == null ? "—" : formatoNumero(c.cifra)}</b> <span>{c.cifra == null ? "sin dato" : c.unidad}</span>
          </p>
          <p className="uv-panel__det">{c.detalle}</p>
        </>
      ) : p ? (
        <>
          <p className="uv-panel__estado" data-estado={p.encendida == null ? "sin" : p.encendida ? "si" : "no"}>
            {p.estadoTexto}
          </p>
          {p.motivo ? <p className="uv-panel__det">{p.motivo}</p> : null}
          <a className="uv-ir" href={`/oficina?sector=bots&mesa=${p.id}#oficina`}>
            Ver agentes de {p.nombre} en Captación <span aria-hidden="true">→</span>
          </a>
          <p className="uv-panel__det">
            {p.salieron == null
              ? "Sin dato del arnés todavía."
              : `En 7 días: ${p.salieron} ${p.salieron === 1 ? "acción permitida" : "acciones permitidas"} y ${p.frenadas} ${p.frenadas === 1 ? "frenada" : "frenadas"} por el arnés.`}
          </p>
          {p.ultimasAcciones.length ? (
            <ul className="uv-acciones" aria-label="Últimas acciones del arnés">
              {p.ultimasAcciones.map((a, i) => (
                <li key={i}>
                  <span className="uv-chip" data-estado={a.permitida ? "si" : "no"}>
                    {a.permitida ? "Permitida" : "Frenada"}
                  </span>{" "}
                  {a.accion} · {cuandoCorto(a.cuando, ahora)}
                  {a.motivo && !a.permitida ? <small>{a.motivo}</small> : null}
                </li>
              ))}
            </ul>
          ) : null}
        </>
      ) : null}

      {id === "empresa" && c ? (
        <>
          <p className="uv-panel__det">Turnos automáticos · {universo.empresaEncendida === null ? "sin dato" : universo.empresaEncendida ? "encendidos" : "apagados"}</p>
          <RankingPanel ranking={universo.ranking} />
        </>
      ) : null}
      {id === "arnes" ? <DetalleArnes universo={universo} ahora={ahora} /> : null}
      {c && (c.id === "campanas" || c.id === "plantillas" || c.id === "redes") ? (
        <ul className="uv-acciones" aria-label={`Abrir ${c.nombre.toLowerCase()} por rubro`}>
          {universo.planetas.map((rubro) => (
            <li key={rubro.id}><a className="uv-ir" href={enlaceDeRubro(c.id, rubro.id) ?? c.href}>{rubro.nombre} <span aria-hidden="true">→</span></a></li>
          ))}
        </ul>
      ) : null}
      {id === "bitacora" ? (
        <BitacoraPanel universo={universo} ahora={ahora} />
      ) : id !== "arnes" && id !== "empresa" ? (
        <>
          <h4 className="uv-panel__sub">{id === "nucleo" ? "Lo que decidió" : "Órdenes recientes"}</h4>
          {!universo.ordenesDisponibles ? (
            <p className="uv-vacio">Órdenes del Cerebro · sin dato</p>
          ) : ordenes.length === 0 ? (
            <p className="uv-vacio">{id === "nucleo" ? "Todavía no decidió ninguna orden. En el próximo latido aparecen acá." : "El Cerebro no le dio órdenes todavía."}</p>
          ) : (
            <ol className="uv-ordenes">
              {ordenes.map((o) => (
                <OrdenItem key={o.id} o={o} ahora={ahora} abierta={o.id === ordenFoco} />
              ))}
            </ol>
          )}
        </>
      ) : null}

      {c && !enlaceDeRubro(c.id, "juridico") ? (
        <a className="uv-ir" href={c.href} onClick={onCerrar}>
          {c.id === "empresa" ? "Abrir la Oficina" : c.id === "claude" ? "Abrir Claude" : c.id === "jarvis" ? "Abrir Jarvis" : `Abrir ${c.nombre.toLowerCase()}`} <span aria-hidden="true">→</span>
        </a>
      ) : id === "nucleo" ? (
        <a className="uv-ir" href="#decisiones" onClick={onCerrar}>
          Ver decisiones y órdenes del dueño <span aria-hidden="true">→</span>
        </a>
      ) : null}
    </div>
  );
}

function QuienSabeQue() {
  return (
    <section className="uv-decidio" aria-labelledby="uv-quien-tit">
      <h3 id="uv-quien-tit" className="czf-h3">Quién sabe qué</h3>
      <dl className="uv-decidio__lista">
        {QUIEN_SABE_QUE.map(({ id, texto }) => (
          <div key={id} className="uv-decidio__item">
            <dt className="uv-orden__tit"><a href={FICHA_CUERPO[id].href}>{FICHA_CUERPO[id].nombre}</a></dt>
            <dd className="uv-panel__det">{texto}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function ResumenArnes({ universo, ahora }: { universo: Universo; ahora: Date }) {
  return (
    <section id="arnes" className="uv-decidio" aria-labelledby="uv-arnes-tit">
      <h3 id="uv-arnes-tit" className="czf-h3">Arnés</h3>
      <DetalleArnes universo={universo} ahora={ahora} />
    </section>
  );
}

function DetalleArnes({ universo, ahora }: { universo: Universo; ahora: Date }) {
  return (
    <>
      <ul className="uv-acciones" aria-label="Interruptores por rubro">
        {universo.planetas.map((p) => (
          <li key={p.id}>
            {p.nombre}
            <span className="uv-chip" data-estado={p.encendida == null ? "sin" : p.encendida ? "si" : "no"}>{p.estadoTexto}</span>
            {p.motivo ? <small>{p.motivo}</small> : null}
          </li>
        ))}
      </ul>
      <h4 className="uv-panel__sub">Últimas acciones frenadas</h4>
      {universo.frenadas === null ? <p className="uv-vacio">Sin dato</p> : universo.frenadas.length === 0 ? (
        <p className="uv-vacio">No hay acciones frenadas registradas.</p>
      ) : (
        <ul className="uv-acciones">
          {universo.frenadas.map((a, i) => (
            <li key={i}>
              {a.accion} · {NOMBRE_RUBRO[a.rubro]} · {cuandoCorto(a.cuando, ahora)}
              {a.motivo ? <small>{a.motivo}</small> : null}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function RankingPanel({ ranking }: { ranking: Universo["ranking"] }) {
  if (!ranking) return <p className="uv-vacio">Ranking · sin dato</p>;
  return (
    <>
      {([["Agentes", ranking.agentes], ["Equipos", ranking.equipos]] as const).map(([titulo, filas]) => (
        <div key={titulo}>
          <h4 className="uv-panel__sub">{titulo}</h4>
          <ul className="uv-acciones">
            {filas.map((f) => <li key={f.puesto}>{f.puesto}.º · {f.nombre} · {formatoNumero(f.puntos)} puntos</li>)}
          </ul>
        </div>
      ))}
    </>
  );
}

function OrdenItem({ o, ahora, abierta }: { o: OrdenUniverso; ahora: Date; abierta: boolean }) {
  return (
    <li className="uv-orden" data-foco={abierta || undefined}>
      <div className="uv-orden__cab">
        <span className="uv-chip" data-estado={o.estado === "rechazada" || o.estado === "fallida" ? "no" : o.estado === "ejecutada" ? "si" : "medio"}>
          {o.estadoTexto}
        </span>
        <span className="uv-orden__cuando">{cuandoCorto(o.creada, ahora)}</span>
      </div>
      <p className="uv-orden__tit">{o.titulo}</p>
      <p className="uv-orden__meta">
        {FICHA_CUERPO[o.cuerpo].nombre}
        {o.rubro ? ` · ${NOMBRE_RUBRO[o.rubro]}` : ""} · aprobó: {o.aprobo}
      </p>
      {o.motivo || o.votos.length || o.resultado ? (
        <details className="uv-orden__mas" open={abierta || undefined}>
          <summary>Por qué</summary>
          {o.motivo ? <p>{o.motivo}</p> : null}
          {o.resultado ? <p>Resultado: {o.resultado}</p> : null}
          {o.votos.length ? (
            <ul aria-label="Votos del directorio">
              {o.votos.map((v) => (
                <li key={v.miembro}>
                  {v.miembro}: <b>{v.aFavor ? "a favor" : "en contra"}</b>
                  {v.porque ? ` · ${v.porque}` : ""}
                </li>
              ))}
            </ul>
          ) : null}
        </details>
      ) : null}
    </li>
  );
}

function BitacoraPanel({ universo, ahora }: { universo: Universo; ahora: Date }) {
  if (!universo.bitacora) return <p className="uv-vacio">Bitácora · sin dato</p>;
  if (!universo.bitacora.length) return <p className="uv-vacio">Todavía nadie anotó nada.</p>;
  return (
    <>
      <h4 className="uv-panel__sub">Lo último anotado</h4>
      <ol className="uv-ordenes">
        {universo.bitacora.map((b, i) => (
          <li key={i} className="uv-orden">
            <div className="uv-orden__cab">
              <span className="uv-orden__meta">{b.quien}</span>
              <span className="uv-orden__cuando">{cuandoCorto(b.cuando, ahora)}</span>
            </div>
            <p className="uv-orden__tit">{b.queHizo}</p>
          </li>
        ))}
      </ol>
    </>
  );
}

// --- Lo que decidió (siempre a la vista, en texto) ----------------------------------------------------------

function UltimasOrdenes({ universo, ahora, onElegir }: { universo: Universo; ahora: Date; onElegir: (id: Elegible, el: HTMLElement | null, orden: string | null) => void }) {
  const ultimas = universo.ordenes.slice(0, 6);
  return (
    <div className="uv-decidio" aria-labelledby="uv-decidio-tit">
      <div className="uv-decidio__cab">
        <h3 id="uv-decidio-tit" className="czf-h3">
          Lo que decidió el Cerebro
        </h3>
        <span className="czf-ayuda">{universo.nucleo.ordenesHoy == null ? "Sin dato" : `${universo.nucleo.ordenesHoy} ${universo.nucleo.ordenesHoy === 1 ? "orden" : "órdenes"} hoy`}</span>
      </div>
      {!universo.ordenesDisponibles ? (
        <p className="uv-vacio">Órdenes del Cerebro · sin dato</p>
      ) : ultimas.length === 0 ? (
        <p className="uv-vacio">Todavía no hay órdenes. El Cerebro late cada 30 minutos: lo que decida va a aparecer acá y a viajar en el universo.</p>
      ) : (
        <ol className="uv-decidio__lista">
          {ultimas.map((o) => (
            <li key={o.id}>
              <button type="button" className="uv-decidio__item" onClick={(e) => onElegir(o.rubro ?? o.cuerpo, e.currentTarget, o.id)}>
                <span className="uv-chip" data-estado={o.estado === "rechazada" || o.estado === "fallida" ? "no" : o.estado === "ejecutada" ? "si" : "medio"}>
                  {o.estadoTexto}
                </span>
                <span className="uv-decidio__tit">{o.titulo}</span>
                <span className="uv-decidio__meta">
                  {FICHA_CUERPO[o.cuerpo].nombre}
                  {o.rubro ? ` · ${NOMBRE_RUBRO[o.rubro]}` : ""} · {o.aprobo} · {cuandoCorto(o.creada, ahora)}
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
