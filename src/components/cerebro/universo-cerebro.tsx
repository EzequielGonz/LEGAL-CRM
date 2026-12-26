"use client";

import dynamic from "next/dynamic";
import { Component, type CSSProperties, type ReactNode, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import {
  enlaceDeRubro,
  QUIEN_SABE_QUE,
  cuandoCorto,
  FICHA_CUERPO,
  NOMBRE_RUBRO,
  ordenesNuevas,
  type CuerpoUniverso,
  type OrdenUniverso,
  type PlanetaUniverso,
  type Universo,
} from "@/lib/cerebro/universo";
import { aristasUniverso, buscarAstros, nombreDe, normalizar, vecinosDe, type Nodo as Elegible, type Arista } from "@/lib/cerebro/universo-red";
import { PALETA_UNIVERSO as P } from "@/lib/cerebro/universo-paleta";
import { Boton } from "@/components/premium/boton";
import { formatoNumero } from "@/lib/premium/anillo";

// Three.js se carga solo al abrir el mapa. La lista y el buscador no dependen del lienzo.
const UniversoEscena = dynamic(() => import("@/components/cerebro/universo-escena"), {
  ssr: false,
  loading: () => <Quieto texto="Encendiendo el universo…" />,
});

const CLAVE_MODO = "v3-cerebro-universo-modo";
const CADA_MS = 60_000;
/** Una lectura que no vuelve se corta antes de la siguiente: así nunca hay dos a la vez. */
const TOPE_MS = 30_000;
const color = (tono: number) => "#" + tono.toString(16).padStart(6, "0");
const cielo = {
  "--uv-cielo": color(P.fondo),
  "--uv-luz": color(P.estrella),
  "--uv-dorado": color(P.oro300),
} as CSSProperties;

type Modo = "3d" | "lista";

function ordenesRecientes(disponibles: boolean, cantidad: number) {
  if (!disponibles) return "Órdenes sin dato";
  return cantidad === 1 ? "1 orden reciente" : `${cantidad} órdenes recientes`;
}

class RespaldoEscena extends Component<{ children: ReactNode; onFallo: () => void }> {
  state = { fallo: false };
  static getDerivedStateFromError() { return { fallo: true }; }
  componentDidCatch() { this.props.onFallo(); }
  render() { return this.state.fallo ? null : this.props.children; }
}

function Buscador({ universo, elegir, campo }: {
  universo: Universo;
  elegir: (id: Elegible, origen: HTMLElement | null) => void;
  campo: RefObject<HTMLInputElement | null>;
}) {
  const [texto, setTexto] = useState("");
  const [indice, setIndice] = useState(0);
  const resultados = buscarAstros(universo, texto);
  const abierto = normalizar(texto).length >= 2;
  const actual = resultados[indice] ?? resultados[0];
  function ir(id: Elegible) {
    setTexto("");
    elegir(id, campo.current);
  }
  return (
    <div className="uv-buscar" onBlur={(e) => {
      if (!e.currentTarget.contains(e.relatedTarget)) setTexto("");
    }}>
      <label htmlFor="uv-busqueda">Buscar en el universo</label>
      <input id="uv-busqueda" type="search" role="combobox" autoComplete="off" ref={campo}
        placeholder="Probá con VITA, envíos o memoria" value={texto}
        aria-autocomplete="list" aria-expanded={abierto} aria-controls="uv-resultados"
        aria-activedescendant={actual ? `uv-op-${actual.id}` : undefined}
        onChange={(e) => { setTexto(e.target.value); setIndice(0); }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Escape" && texto) {
            e.stopPropagation();
            e.preventDefault();
            setTexto("");
          } else if (e.key === "Enter" && actual) {
            e.preventDefault();
            ir(actual.id);
          } else if (actual && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
            e.preventDefault();
            const siguiente = (indice + (e.key === "ArrowDown" ? 1 : -1) + resultados.length) % resultados.length;
            setIndice(siguiente);
            document.getElementById(`uv-op-${resultados[siguiente].id}`)?.scrollIntoView({ block: "nearest" });
          }
        }}
      />
      <div className="uv-resultados" hidden={!abierto}>
        <ul role="listbox" aria-label="Astros encontrados" id="uv-resultados">
          {resultados.map((r, i) => (
            <li key={r.id} role="option" aria-selected={r.id === actual.id} id={`uv-op-${r.id}`}
              onMouseDown={(e) => e.preventDefault()} onMouseMove={() => setIndice(i)} onClick={() => ir(r.id)}>
              {r.nombre}
            </li>
          ))}
        </ul>
        {!actual && <p role="status">Sin coincidencias. Probá con otro nombre o rubro.</p>}
      </div>
    </div>
  );
}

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
    return Boolean(gl);
  } catch {
    return false;
  }
}

function equipoLento(): boolean {
  const n = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return (n.hardwareConcurrency ?? 8) <= 4 || (n.deviceMemory ?? 8) <= 4 || Boolean(n.connection?.saveData);
}

/**
 * El servidor contesta 200 aunque la base falle: ahí las órdenes vienen sin dato. Es una falla si antes sí se habían leído
 * (la tabla existe) o si no se pudo leer nada de la base; el mapa del código no cuenta, sale de un archivo. Órdenes sin
 * dato con el resto leído es que la tabla no está: la lectura vale.
 */
export function lecturaCaida(u: Universo, previo: Universo | null): boolean {
  if (u.ordenesDisponibles) return false;
  if (previo?.ordenesDisponibles) return true;
  return u.bitacora === null && u.frenadas === null && u.empresaEncendida === null &&
    u.cuerpos.every((c) => c.id === "mapa" || c.cifra === null) && u.planetas.every((p) => p.encendida === null);
}

/**
 * Lee el universo mientras la pestaña está a la vista: enseguida si la última lectura ya tiene un minuto (al volver
 * después de un rato) y después cada minuto. Devuelve cómo cortar; cortar no cuenta como falla ni como lectura.
 */
export function seguirUniverso(ultima: { current: number }, alLeer: (u: Universo) => void, alFallar: () => void, previo: { current: Universo }): () => void {
  let vivo = true;
  let corte: AbortController | undefined;
  const leer = async () => {
    const esta = (corte = new AbortController());
    const tope = setTimeout(() => esta.abort(), TOPE_MS);
    let leido: Universo | null = null;
    try {
      const r = await fetch("/api/cerebro/universo", { cache: "no-store", signal: esta.signal });
      const u = r.ok ? ((await r.json()) as Universo) : null;
      if (u && !lecturaCaida(u, previo.current)) leido = u;
    } catch {
      /* sin red, cortada o respuesta rota: queda lo último leído y se avisa */
    }
    clearTimeout(tope);
    if (!vivo) return;
    ultima.current = Date.now();
    if (leido) alLeer(leido);
    else alFallar();
  };
  if (Date.now() - ultima.current >= CADA_MS) void leer();
  const id = setInterval(leer, CADA_MS);
  return () => {
    vivo = false;
    clearInterval(id);
    corte?.abort();
  };
}

/** Cuándo se leyó bien por última vez (null = todavía nunca). Solo la falla se anuncia; la hora queda afuera para no repetirla cada minuto. */
export function UltimaLectura({ leido, ahora, falla }: { leido: Date | null; ahora: Date; falla: boolean }) {
  if (!leido)
    return (
      <p className="uv-lectura" data-falla>
        <span role="status">No se pudo leer el Cerebro.</span> Se vuelve a intentar cada minuto.
      </p>
    );
  return (
    <p className="uv-lectura" data-falla={falla || undefined}>
      <span role="status">{falla ? "No se pudo actualizar. " : ""}</span>
      Última lectura: <time dateTime={leido.toISOString()}>{cuandoCorto(leido.toISOString(), ahora)}</time>
    </p>
  );
}

export function UniversoCerebro({ inicial, ahora }: { inicial: Universo; ahora: string }) {
  const [universo, setUniverso] = useState(inicial);
  const [modo, setModo] = useState<Modo>("3d");
  const [listo, setListo] = useState(false);
  const [webgl, setWebgl] = useState(true);
  const [ligero, setLigero] = useState(false);
  const [quieto, setQuieto] = useState(false);
  const [pausado, setPausado] = useState(false);
  const [visible, setVisible] = useState(true);
  const [enPantalla, setEnPantalla] = useState(true);
  const [seleccion, setSeleccion] = useState<Elegible | null>(null);
  const [ultima, setUltima] = useState<Elegible>("nucleo");
  const [resaltado, setResaltado] = useState<Elegible | null>(null);
  const [recientes, setRecientes] = useState<string[]>([]);
  const [aviso, setAviso] = useState("");
  const [reloj, setReloj] = useState(() => new Date(ahora));
  // Si la primera lectura no trajo nada no hay hora que mostrar, y se vuelve a leer apenas abre.
  const [leido, setLeido] = useState(() => (lecturaCaida(inicial, null) ? null : reloj));
  const [falla, setFalla] = useState(false);
  const ultimaLectura = useRef(leido?.getTime() ?? 0);
  const escenario = useRef<HTMLDivElement>(null);
  const panelTit = useRef<HTMLHeadingElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const aristas = useMemo(() => aristasUniverso(universo), [universo]);
  const sinMapa = useCallback(() => {
    setWebgl(false);
    setModo("lista");
    setResaltado(null);
  }, []);
  const origen = useRef<HTMLElement | null>(null);

  // Preferencias del equipo y del navegador (después de pintar: el servidor no las conoce).
  useEffect(() => {
    const gl = hayWebGL();
    setWebgl(gl);
    const lento = equipoLento();
    const celular = matchMedia("(max-width: 767px), (pointer: coarse)");
    const ajustar = () => setLigero(lento || celular.matches);
    ajustar();
    celular.addEventListener("change", ajustar);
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
      celular.removeEventListener("change", ajustar);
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
    const alLeer = (j: Universo) => {
      const anteriores = actual.current;
      const nuevas = ordenesNuevas(anteriores.ordenes, j.ordenes);
      const ya = new Date();
      actual.current = j;
      setUniverso(j);
      setReloj(ya);
      setLeido(ya);
      setFalla(false);
      setRecientes(anteriores.ordenesDisponibles ? nuevas : []);
      if (nuevas.length && anteriores.ordenesDisponibles) {
        const o = j.ordenes.find((x) => x.id === nuevas[0]);
        if (o) setAviso(`Nueva orden del Cerebro: «${o.titulo}», para ${FICHA_CUERPO[o.cuerpo].nombre}${o.rubro ? ` de ${NOMBRE_RUBRO[o.rubro]}` : ""}. ${o.estadoTexto}.`);
      }
    };
    const alFallar = () => {
      setReloj(new Date());
      setFalla(true);
    };
    return seguirUniverso(ultimaLectura, alLeer, alFallar, actual);
  }, [visible]);

  const cambiarModo = (m: Modo) => {
    setResaltado(null);
    setModo(m);
    try {
      localStorage.setItem(CLAVE_MODO, m);
    } catch {
      /* sin almacenamiento */
    }
  };

  const [ordenFoco, setOrdenFoco] = useState<string | null>(null);
  const elegir = useCallback((id: Elegible, el: HTMLElement | null, orden: string | null = null) => {
    // Al recorrer vecinos conservá el control que abrió el panel.
    if (!el?.closest(".uv-panel")) origen.current = el ?? campo.current;
    setResaltado(null);
    setSeleccion(id);
    setUltima(id);
    setOrdenFoco(orden);
    window.requestAnimationFrame(() => {
      const titulo = panelTit.current;
      if (!titulo) return;
      const panel = titulo.closest("aside");
      panel?.scrollTo(0, 0);
      const destino = orden ? panel?.querySelector<HTMLElement>(".uv-orden[data-foco]") ?? titulo : titulo;
      destino.focus({ preventScroll: true });
      destino.scrollIntoView({ block: "nearest" });
      // Desde una orden de la lista, o con el panel debajo del mapa, que entre entero: con su título y el botón de cerrar.
      if (panel && (orden || panel.offsetTop > 0)) panel.scrollIntoView({ block: "nearest" });
    });
  }, []);
  const cerrar = useCallback(() => {
    setSeleccion(null);
    const el = origen.current;
    setResaltado(null);
    window.requestAnimationFrame(() => {
      if (el?.isConnected && getComputedStyle(el).visibility === "visible") el.focus();
      else campo.current?.focus();
    });
  }, []);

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
        return { nombre: c.nombre, cifra, sinDato: cifra === "sin dato", aria: `${c.nombre}: ${c.id === "empresa" || c.cifra == null ? cifra : `${cifra} ${c.unidad}`}. ${ordenesRecientes(universo.ordenesDisponibles, c.ordenes.length)}. Ver detalle.` };
      }
      const p = planetaDe.get(id as PlanetaUniverso["id"])!;
      const cifra = p.encendida == null ? "sin dato" : p.encendida ? "encendido" : "apagado";
      return { nombre: p.nombre, cifra, sinDato: p.encendida == null, aria: `${p.nombre}: ${p.estadoTexto}. ${ordenesRecientes(universo.ordenesDisponibles, p.ordenes.length)}. Ver detalle.` };
    },
    [cuerpoDe, planetaDe, hoy, universo.ordenesDisponibles, universo.empresaEncendida]
  );

  const activa = visible && enPantalla;
  const destacado = resaltado && etiqueta(resaltado);

  return (
    <section className="uv" aria-labelledby="uv-tit" onKeyDown={(e) => {
      if (seleccion && e.key === "Escape" && !e.defaultPrevented) {
        e.preventDefault();
        cerrar();
      }
    }}>
      <div className="uv-cab">
        <div className="czf-tit-bloque">
          <h2 id="uv-tit" className="czf-h2">
            El universo del Cerebro
          </h2>
          <p className="czf-ayuda">
            El tamaño de cada astro refleja su actividad. Elegí uno para ver sus conexiones y sus órdenes.
          </p>
          <UltimaLectura leido={leido} ahora={reloj} falla={falla} />
        </div>
      </div>
      <div className="uv-herramientas">
        <Buscador universo={universo} elegir={elegir} campo={campo} />
        <div className="uv-modos" role="group" aria-label="Vista y movimiento del universo">
          <Boton variante="fantasma" presionado={modo === "3d"} deshabilitado={!webgl}
            title={!webgl ? "Necesitás WebGL 2 para ver el mapa" : undefined} onClick={() => cambiarModo("3d")}>
            Universo
          </Boton>
          <Boton variante="fantasma" presionado={modo === "lista"} onClick={() => cambiarModo("lista")}>Lista</Boton>
          {modo === "3d" && webgl && !quieto && (
            <Boton variante="fantasma" presionado={pausado} onClick={() => setPausado((v) => !v)}>
              {pausado ? "Reanudar movimiento" : "Pausar movimiento"}
            </Boton>
          )}
        </div>
      </div>
      {!webgl && <p role="status" className="uv-vacio">El mapa 3D no está disponible. Podés buscar y recorrer todas las conexiones en la lista.</p>}

      <div className="uv-escenario" ref={escenario} data-modo={modo} data-panel={seleccion ? "abierto" : undefined}>
        {modo === "3d" ? (
          <>
            <div className="uv-lienzo-caja" style={cielo}>
              {listo ? (
                <RespaldoEscena onFallo={sinMapa}>
                  <UniversoEscena
                    onFallo={sinMapa}
                    aristas={aristas}
                    universo={universo}
                    seleccion={seleccion}
                    resaltado={resaltado}
                    onElegir={elegir}
                    onResaltar={setResaltado}
                    etiqueta={etiqueta}
                    activa={activa}
                    quieto={quieto || pausado}
                    ligero={ligero}
                    recientes={recientes}
                  />
                </RespaldoEscena>
              ) : (
                <Quieto texto="Preparando el universo…" />
              )}
            </div>
            <div className="uv-hud">
              <span><i /> Estructura</span>
              <span><i data-t="orden" /> Con órdenes</span>
              <span><i data-t="frenada" /> Rechazo o falla</span>
              <span>{destacado ? `${destacado.nombre} · ${destacado.cifra}` :
                quieto ? "Movimiento reducido" : pausado ? "Movimiento pausado" : "Arrastrá para girar"}</span>
            </div>
          </>
        ) : (
          <VistaLista universo={universo} onElegir={elegir} seleccion={seleccion} />
        )}

        <aside className="uv-panel" data-abierto={seleccion ? "si" : undefined} aria-labelledby="uv-panel-tit" aria-hidden={seleccion ? undefined : true} inert={seleccion ? undefined : true}>
          <PanelAstro aristas={aristas} onElegir={elegir} id={seleccion ?? ultima} ordenFoco={ordenFoco} universo={universo} cuerpoDe={cuerpoDe} planetaDe={planetaDe} ahora={reloj} tituloRef={panelTit} onCerrar={cerrar} />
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
                    {ordenesRecientes(universo.ordenesDisponibles, p.ordenes.length)}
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
  aristas,
  onElegir,
  id,
  ordenFoco,
  universo,
  cuerpoDe,
  planetaDe,
  ahora,
  tituloRef,
  onCerrar,
}: {
  aristas: Arista[];
  onElegir: (id: Elegible, el: HTMLElement) => void;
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
  const titulo = nombreDe(universo, id);
  const vecinos = vecinosDe(aristas, id);
  const ordenes = id === "nucleo" ? universo.ordenes.slice(0, 10) : c ? c.ordenes : p ? p.ordenes : [];
  return (
    <div className="uv-panel__in">
      <header className="uv-panel__cab">
        <h3 id="uv-panel-tit" className="uv-panel__tit" tabIndex={-1} ref={tituloRef}>
          {titulo}
        </h3>
        <button type="button" className="uv-cerrar" onClick={onCerrar} aria-label="Cerrar el detalle (Esc)" aria-keyshortcuts="Escape">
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
            Ver los agentes de {p.nombre} en Captación <span aria-hidden="true">→</span>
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

      <nav aria-label={`Conexiones de ${titulo}`} className="uv-vecinos">
        <h4 className="uv-panel__sub">Conexiones · {vecinos.length}</h4>
        {vecinos.map((v) => (
          <button key={v.id} type="button" onClick={(e) => onElegir(v.id, e.currentTarget)}>
            <span>{nombreDe(universo, v.id)}</span>
            <span>{v.ordenes ? `${v.ordenes} ${v.ordenes === 1 ? "orden" : "órdenes"}` : "Estructura"}</span>
            <span aria-hidden="true">→</span>
          </button>
        ))}
      </nav>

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
    <li className="uv-orden" data-foco={abierta || undefined} tabIndex={abierta ? -1 : undefined}>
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
