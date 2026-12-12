"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { duracionEscena, ETIQUETA_NECESITA, type GuionVideo, type MaquetaPantalla } from "@/lib/oficina/video";
import { hrefDeRuta, menuParaVideo, slugDeTarea, type SeccionVideo } from "@/lib/oficina/menu-video";
import type { TareaOficina } from "@/lib/oficina/reglas";

/**
 * Mini video de una tarea (05/12, pedido del dueño: «que se entienda bien»).
 * «Ver video» pide el guion una sola vez (queda guardado en este navegador
 * hasta que la tarea cambie) y lo muestra como escenas: qué ves hoy, qué vas a
 * ver después, para qué te sirve y qué hace falta. Se reproduce solo, se puede
 * pausar, saltar y escuchar con la voz del navegador (gratis).
 */
type Placa = { clave: string; tipo: "intro" | "donde" | "cambio" | "fin"; k: number; texto: string; voz: string };

function placas(g: GuionVideo): Placa[] {
  const n = g.escenas.length;
  const lista: Placa[] = [{ clave: "intro", tipo: "intro", k: -1, texto: g.resumen, voz: `${g.resumen} Son ${n} ${n === 1 ? "cambio" : "cambios"}.` }];
  g.escenas.forEach((e, k) => {
    if (e.ruta?.length)
      lista.push({ clave: `d${k}`, tipo: "donde", k, texto: [e.titulo, e.ruta.join(" "), e.hoy].join(" "), voz: `Cambio ${k + 1}: ${e.titulo}. Está en ${e.ruta.join(", ")}. Hoy: ${e.hoy}` });
    lista.push({
      clave: `c${k}`,
      tipo: "cambio",
      k,
      texto: [e.titulo, e.hoy, e.despues, e.paraQue, ...(e.pantallaDespues?.elementos.map((x) => x.texto) ?? [])].join(" "),
      voz: `${e.ruta?.length ? "" : `Cambio ${k + 1}: ${e.titulo}. Hoy: ${e.hoy} `}Después: ${e.despues} ${e.paraQue ? `Te sirve para: ${e.paraQue}` : ""} ${ETIQUETA_NECESITA[e.necesita]}.`,
    });
  });
  lista.push({ clave: "fin", tipo: "fin", k: -1, texto: g.siAprobas.join(" "), voz: `Si aprobás: ${g.siAprobas.join(" ")} Debajo del video tenés Aprobar, Pedir cambios o Descartar.` });
  return lista;
}

/** Menú del panel dibujado, con la sección donde cambia encendida. */
function MenuDibujado({ ruta, slug }: { ruta: string[]; slug: ReturnType<typeof slugDeTarea> }) {
  const menu = useMemo(() => menuParaVideo(slug), [slug]);
  const aqui = ruta[0]?.toLowerCase();
  const sec = menu.find((s) => s.label.toLowerCase() === aqui);
  const grupos: [string, SeccionVideo[]][] = [
    ["Barra", menu.filter((s) => s.grupo === "trabajo")],
    ["Más", menu.filter((s) => s.grupo === "mas")],
    ["Aparte", menu.filter((s) => s.grupo === "aparte")],
  ];
  return (
    <div className="of3-vid-menu">
      <div className="nav" aria-hidden="true">
        {grupos.map(([g, ss]) => (
          <div key={g} className="g">
            <small>{g}</small>
            {ss.map((s) => (
              <span key={s.label} className={s.label.toLowerCase() === aqui ? "on" : undefined}>
                {s.label}
              </span>
            ))}
          </div>
        ))}
      </div>
      <div className="of3-vid-menu-der">
        <ol className="of3-vid-camino" aria-label="Dónde está">
          {ruta.map((r, i) => (
            <li key={`${r}${i}`} className={i === ruta.length - 1 ? "fin" : undefined}>
              {r}
            </li>
          ))}
        </ol>
        {sec && sec.tabs.length > 0 && (
          <div className="of3-vid-tabs">
            {sec.tabs.slice(0, 7).map((t) => (
              <span key={t} className={ruta.some((r) => r.toLowerCase() === t.toLowerCase()) ? "on" : undefined}>
                {t}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** Pantalla dibujada: título y sus piezas; lo nuevo resaltado y lo que se va, tachado. */
function Maqueta({ m, lado }: { m: MaquetaPantalla; lado: "antes" | "despues" }) {
  return (
    <div className={`of3-vid-maq ${lado}`}>
      <div className="barra-sup">
        <i />
        <i />
        <i />
        <span>{m.titulo}</span>
      </div>
      <div className="cuerpo">
        {m.elementos.map((x, i) => (
          <div key={`${x.texto}${i}`} className={`pz t-${x.tipo}${x.nuevo ? " nuevo" : ""}${x.quitado ? " quitado" : ""}`}>
            {x.tipo === "tabla" ? (
              <>
                <b>{x.texto}</b>
                <span className="filas">
                  <i />
                  <i />
                </span>
              </>
            ) : (
              x.texto
            )}
            {x.nuevo && <em>Nuevo</em>}
            {x.quitado && <span className="sr-only"> (se quita)</span>}
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * El panel real, tal como se ve hoy (05/12, pedido del dueño: «que muestre la
 * parte del panel como sería ahora y como pasaría a ser»). Es la misma página
 * del panel, achicada y sin poder tocarla. En «después», encima se marca lo que
 * se suma o se va.
 */
function PantallaReal({ href, titulo, despues }: { href: string; titulo: string; despues?: MaquetaPantalla }) {
  const caja = useRef<HTMLDivElement>(null);
  // Entra ENTERA en el espacio disponible: escala = min(ancho/1280, alto/800), centrada.
  const [medida, setMedida] = useState({ w: 0, h: 0 });
  const [listo, setListo] = useState(false);
  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    const leer = () => setMedida((m) => (m.w === el.clientWidth && m.h === el.clientHeight ? m : { w: el.clientWidth, h: el.clientHeight }));
    leer();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(leer);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const escala = Math.max(0.05, Math.min(medida.w / 1280, medida.h / 800));
  const ancho = Math.round(1280 * escala);
  const alto = Math.round(800 * escala);
  const nuevos = despues?.elementos.filter((x) => x.nuevo || x.quitado) ?? [];
  return (
    <div ref={caja} className={`of3-vid-real${despues ? " despues" : ""}`}>
      <div className="marco" style={{ width: ancho, height: alto, visibility: medida.w ? "visible" : "hidden" }}>
      <iframe
        src={href}
        // Solo mirar: carga como siempre (con sus datos), pero sin foco, teclado ni clics.
        inert
        title={`Pantalla real: ${titulo}`}
        tabIndex={-1}
        aria-hidden="true"
        loading="lazy"
        onLoad={() => setListo(true)}
        style={{ transform: `scale(${escala})` }}
      />
      {!listo && <span className="cargando">Cargando la pantalla real…</span>}
      {despues && (
        <div className="marcas">
          {(nuevos.length ? nuevos : despues.elementos).slice(0, 3).map((x, i) => (
            <span key={`${x.texto}${i}`} className={x.quitado ? "quitado" : "nuevo"}>
              <em>{x.quitado ? "Se va" : "Nuevo"}</em> {x.texto}
            </span>
          ))}
        </div>
      )}
      </div>
    </div>
  );
}

function sinRotulo(t: string): string {
  return t.replace(/^(Dónde|Qué se propone):\s*/, "");
}

export function VideoTarea({ t }: { t: TareaOficina }) {
  const [guion, setGuion] = useState<GuionVideo | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const clave = `oficina-video:v2:${t.id}:${t.updated_at}`;

  async function abrir() {
    setError("");
    try {
      const guardado = localStorage.getItem(clave);
      if (guardado) {
        const g = JSON.parse(guardado);
        if (Array.isArray(g?.escenas) && typeof g?.resumen === "string") return setGuion(g);
        localStorage.removeItem(clave);
      }
    } catch {
      /* sin almacenamiento: se pide de nuevo */
    }
    setCargando(true);
    try {
      const r = await fetch(`/api/oficina/${t.id}/video`, { method: "POST" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d?.guion) throw new Error(d?.error || "No se pudo armar el video.");
      setGuion(d.guion);
      try {
        if (d.guion.fuente === "gemini") localStorage.setItem(clave, JSON.stringify(d.guion));
      } catch {
        /* ignorado */
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo armar el video.");
    } finally {
      setCargando(false);
    }
  }

  if (!t.resultado) return null;
  return (
    <div className="of3-bloque">
      <h5>Video</h5>
      {guion ? (
        <Reproductor guion={guion} slug={slugDeTarea(t.rubro_id)} alCerrar={() => setGuion(null)} />
      ) : (
        <div className="acciones">
          <button type="button" className="cz-btn chico" onClick={abrir} disabled={cargando}>
            {cargando ? "Armando el video…" : "▶ Ver video de los cambios"}
          </button>
          <span className="cz-muted">Te explica en un minuto qué cambia y para qué.</span>
        </div>
      )}
      {error && <p className="cz-err" role="alert">{error}</p>}
    </div>
  );
}

export function Reproductor({ guion, slug = "juridico", alCerrar }: { guion: GuionVideo; slug?: ReturnType<typeof slugDeTarea>; alCerrar: () => void }) {
  const lista = useMemo(() => placas(guion), [guion]);
  const [i, setI] = useState(0);
  const [pausa, setPausa] = useState(false);
  const [voz, setVoz] = useState(false);
  const [avance, setAvance] = useState(0);
  const reloj = useRef<{ inicio: number; acumulado: number }>({ inicio: 0, acumulado: 0 });
  const hayVoz = typeof window !== "undefined" && "speechSynthesis" in window;
  const final = i === lista.length - 1;

  const ir = useCallback(
    (k: number) => {
      reloj.current = { inicio: performance.now(), acumulado: 0 };
      setAvance(0);
      setI(Math.max(0, Math.min(lista.length - 1, k)));
    },
    [lista.length],
  );

  // Reloj de la escena (sin voz): avanza solo al terminar el tiempo de lectura.
  useEffect(() => {
    if (pausa || voz) return;
    const dur = duracionEscena(lista[i].texto);
    reloj.current.inicio = performance.now();
    let raf = 0;
    const tic = (ahora: number) => {
      const t = reloj.current.acumulado + (ahora - reloj.current.inicio);
      const a = Math.round(Math.min(1, t / dur) * 100) / 100;
      setAvance((p) => (p === a ? p : a));
      if (t >= dur) {
        if (!final) ir(i + 1);
        else setPausa(true);
        return;
      }
      raf = requestAnimationFrame(tic);
    };
    raf = requestAnimationFrame(tic);
    return () => {
      cancelAnimationFrame(raf);
      reloj.current.acumulado += performance.now() - reloj.current.inicio;
    };
  }, [i, pausa, voz, final, ir, lista]);

  // Con voz: lee la escena y pasa a la siguiente cuando termina de hablar.
  useEffect(() => {
    if (!hayVoz) return;
    window.speechSynthesis.cancel();
    if (!voz || pausa) return;
    let vivo = true;
    const u = new SpeechSynthesisUtterance(lista[i].voz);
    u.lang = "es-AR";
    u.rate = 1.1;
    const es = window.speechSynthesis.getVoices().find((v) => v.lang.startsWith("es-AR")) ?? window.speechSynthesis.getVoices().find((v) => v.lang.startsWith("es"));
    if (es) u.voice = es;
    // Safari y Firefox disparan «end» al cancelar: solo avanza la locución viva.
    u.onend = () => {
      if (vivo) (final ? setPausa(true) : ir(i + 1));
    };
    // Sin voz en español o si falla: se apaga la voz y sigue el reloj.
    u.onerror = () => {
      if (vivo) setVoz(false);
    };
    setAvance(1);
    const espera = window.setTimeout(() => window.speechSynthesis.speak(u), 60);
    // Chrome a veces nunca avisa que terminó de hablar: si pasa el doble de lo esperable, sigue igual.
    const tope = window.setTimeout(() => {
      if (vivo) (final ? setPausa(true) : ir(i + 1));
    }, duracionEscena(lista[i].texto) * 2 + 4000);
    return () => {
      vivo = false;
      window.clearTimeout(espera);
      window.clearTimeout(tope);
      window.speechSynthesis.cancel();
    };
  }, [i, voz, pausa, hayVoz, final, ir, lista]);

  useEffect(() => () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
  }, []);

  const p = lista[i];
  // Video armado sin Gemini: las cajas dicen «Dónde» y «Qué se propone», sin repetir el rótulo en el texto.
  const planB = guion.fuente === "resultado";
  return (
    <div className="of3-vid" role="region" aria-label="Video de los cambios">
      <div className="of3-vid-escena" aria-live={voz ? "off" : "polite"}>
        {p.tipo === "intro" && (
          <div className="of3-vid-centro">
            <span className="of3-vid-tag">Lo que propone esta tarea</span>
            <span className="of3-vid-num">{guion.escenas.length}</span>
            <span className="of3-vid-sub">{guion.escenas.length === 1 ? "cambio" : "cambios"}</span>
            <p className="of3-vid-resumen">{guion.resumen}</p>
          </div>
        )}
        {p.tipo === "donde" &&
          (() => {
            const e = guion.escenas[p.k];
            return (
              <div className="of3-vid-cambio" key={p.clave}>
                <span className="of3-vid-tag">
                  Cambio {p.k + 1} de {guion.escenas.length} · Dónde está
                </span>
                <h6 className="of3-vid-tit">{e.titulo}</h6>
                <div className="of3-vid-cuerpo uno">
                {hrefDeRuta(e.ruta, slug) ? (
                  <>
                    <ol className="of3-vid-camino" aria-label="Dónde está">
                      {(e.ruta ?? []).map((r, n) => (
                        <li key={`${r}${n}`} className={n === (e.ruta ?? []).length - 1 ? "fin" : undefined}>
                          {r}
                        </li>
                      ))}
                    </ol>
                    <PantallaReal href={hrefDeRuta(e.ruta, slug)!} titulo={e.titulo} />
                  </>
                ) : (
                  <MenuDibujado ruta={e.ruta ?? []} slug={slug} />
                )}
                </div>
                <p className="of3-vid-hoytxt">
                  <b>Hoy:</b> {e.hoy}
                </p>
              </div>
            );
          })()}
        {p.tipo === "cambio" &&
          (() => {
            const e = guion.escenas[p.k];
            const real = hrefDeRuta(e.ruta, slug);
            const conMaqueta = real || e.pantallaAntes || e.pantallaDespues;
            return (
              <div className="of3-vid-cambio" key={p.clave}>
                <span className="of3-vid-tag">
                  Cambio {p.k + 1} de {guion.escenas.length}
                  {e.ruta?.length ? ` · ${e.ruta.join(" › ")}` : e.donde ? ` · ${e.donde}` : ""}
                </span>
                <h6 className="of3-vid-tit">{e.titulo}</h6>
                <div className={`of3-vid-cuerpo${real ? "" : " uno"}`}>
                {real && <PantallaReal href={real} titulo={e.titulo} despues={e.pantallaDespues ?? { titulo: e.titulo, elementos: [{ tipo: "texto", texto: sinRotulo(e.despues), nuevo: true }] }} />}
                <div className="of3-vid-dos">
                  <div className="of3-vid-hoy">
                    <b>{planB ? "Dónde" : "Antes"}</b>
                    {!real && e.pantallaAntes ? <Maqueta m={e.pantallaAntes} lado="antes" /> : null}
                    <p>{sinRotulo(e.hoy)}</p>
                  </div>
                  <span className="of3-vid-flecha" aria-hidden="true">
                    →
                  </span>
                  <div className="of3-vid-despues">
                    <b>{planB ? "Qué se propone" : "Después"}</b>
                    {!real && e.pantallaDespues ? <Maqueta m={e.pantallaDespues} lado="despues" /> : null}
                    <p>{sinRotulo(e.despues)}</p>
                  </div>
                </div>
                </div>
                <div className="of3-vid-pie">
                  {e.paraQue && (
                    <p>
                      <b>Para qué te sirve:</b> {e.paraQue}
                    </p>
                  )}
                  {!conMaqueta && <span className="cz-muted">Este cambio no se ve en pantalla.</span>}
                  <span className={`of3-vid-chip n-${e.necesita}`}>{ETIQUETA_NECESITA[e.necesita]}</span>
                </div>
              </div>
            );
          })()}
        {p.tipo === "fin" && (
          <div className="of3-vid-fin">
            <span className="of3-vid-tag">Si aprobás</span>
            <ol>
              {guion.siAprobas.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
            <p className="cz-muted">Debajo del video tenés Aprobar, Pedir cambios o Descartar. Nada se toca sin tu OK.</p>
          </div>
        )}
      </div>
      <div className="of3-vid-barra">
        {lista.map((x, k) => (
          <button key={x.clave} type="button" aria-label={`Ir a la escena ${k + 1}`} aria-current={k === i} onClick={() => ir(k)}>
            <i style={{ width: `${k < i ? 100 : k === i ? Math.round(avance * 100) : 0}%` }} />
          </button>
        ))}
      </div>
      <div className="acciones">
        <button type="button" className="cz-btn sec chico" onClick={() => ir(i - 1)} disabled={i === 0}>
          ← Anterior
        </button>
        <button
          type="button"
          className="cz-btn chico"
          onClick={() => {
            if (pausa && final) ir(0);
            setPausa((v) => !v);
          }}
        >
          {pausa ? (final ? "Ver de nuevo" : "Seguir") : "Pausar"}
        </button>
        <button type="button" className="cz-btn sec chico" onClick={() => ir(i + 1)} disabled={final}>
          Siguiente →
        </button>
        {hayVoz && (
          <button type="button" className="cz-btn sec chico" aria-pressed={voz} onClick={() => setVoz((v) => !v)}>
            {voz ? "Silenciar" : "Escuchar"}
          </button>
        )}
        <button type="button" className="cz-btn sec chico" onClick={alCerrar}>
          Cerrar
        </button>
      </div>
      {guion.fuente === "resultado" && <p className="cz-muted">Video armado con el texto del resultado (Gemini no estaba disponible). Cerralo y volvé a abrirlo para reintentar.</p>}
    </div>
  );
}
