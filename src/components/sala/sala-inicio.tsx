"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { sondearEquipo } from "@/components/inicio/sonda-equipo";
import { LogoutButton } from "@/components/acceso/logout-button";
import { abrirBuscador, verRecorrido } from "@/components/ayuda/eventos";
import { EditarPerfil, MenuAcciones, usePerfilesEnVivo, type MarcaTarjeta } from "@/components/perfiles/perfil-selector";
import { CLAVE_3D, CLAVE_TRABA, CLAVE_VISTA, useMotor } from "@/components/sala/usar-motor";
import type { ResumenCifras } from "@/lib/cartera-servidor";
import { conservarCifras, conservarPerfiles, type CifrasEnPantalla } from "@/lib/cifras/anterior";
import { avisoTextoLargo, MAX_MENSAJE_JARVIS } from "@/lib/jarvis/largo";
import { temaDe, type SlugPerfil } from "@/lib/marca";
import { hrefDeAviso, hrefDeCifra } from "@/lib/perfil-accesos";
import { conVolver } from "@/lib/navegacion";
import { destinoConPerfil, enlaceDePerfil } from "@/lib/perfil-ruta";
import type { PerfilStats } from "@/lib/perfiles-stats";
import { dejarPedido } from "@/lib/portada/pedido";
import { esquinasDePared, matrizHacia } from "@/lib/portada/encuadre";
import { avisoViejo, IDEAS, ideaDePregunta, negociosDeSala, pendientesDe, respuestaDeIdea, saludo, type ClaveIdea, type NegocioSala } from "@/lib/portada/sala";
import { tieneClaves } from "@/lib/seguridad/claves";
import { Icono, Relieve } from "./relieve";
import "./sala.css";

export interface PrimeraLectura {
  perfiles: PerfilStats[];
  cifras: Record<string, ResumenCifras | null>;
}
/** Lo más urgente de «Depende de vos», para verlo de entrada donde la columna no entra. */
export type Urgente = { cuantas: number; titulo: string; frena: boolean } | null;
/** Qué hay abierto. Va en el historial: «atrás» lo cierra y volver de un chat lo encuentra como estaba. */
type Abierto = { negocio: number } | { idea: ClaveIdea } | { decisiones: true } | null;

const VACIO: PerfilStats[] = [];
const ACCESOS = [
  { href: "/resumen", texto: "Resumen de todo" },
  { href: "/asistente", texto: "Jarvis completo" },
  { href: "/oficina", texto: "Oficina" },
  { href: "/cerebro", texto: "Cerebro" },
  { href: "/claude", texto: "Claude" },
  { href: "/laboratorio", texto: "Laboratorio de bots" },
  { href: "/perfiles/detalle", texto: "Detalle de los negocios" },
  { href: "/perfiles/detalle#central", texto: "Buscar en la memoria con IA" },
  { href: "/perfiles/detalle#empresa", texto: "Actividad de la empresa" },
];

/** «Depende de vos» va al costado, sin tapar nada, solo en una pantalla grande y con la sala a la vista. */
const CON_COLUMNA = "(min-width: 1380px) and (min-height: 700px)";

function leerPreferencia(clave: string): string | null {
  try {
    return localStorage.getItem(clave);
  } catch {
    return null;
  }
}
function guardarPreferencia(clave: string, valor: string) {
  try {
    localStorage.setItem(clave, valor);
  } catch {
    /* sin almacenamiento: vale para esta visita */
  }
}
const esPrimeraVez = () => {
  try {
    const vista = sessionStorage.getItem(CLAVE_VISTA) === "1";
    sessionStorage.setItem(CLAVE_VISTA, "1");
    return !vista;
  } catch {
    return false;
  }
};
const listaDe = (n: NegocioSala, que: "esperan" | "sin_derivar" | "escribieron" | "captados") => (que === "esperan" || que === "sin_derivar" ? hrefDeAviso(n.slug, que) : hrefDeCifra(n.slug, que));

/**
 * Lo que un efecto cambia mientras la página se activa, React lo deja para «cuando no haya otra cosa»: la fecha y las
 * preferencias llegaban hasta 10 s tarde. En su propio turno salen enseguida.
 */
const alTerminar = (f: () => void) => setTimeout(f, 0);

const horaArgentina = (d: Date) => Number(new Intl.DateTimeFormat("es-AR", { hour: "2-digit", hourCycle: "h23", timeZone: "America/Argentina/Buenos_Aires" }).format(d));

/**
 * Portada del panel como sala (26/12, orden 59). Los cuatro negocios son escritorios con sus cifras de verdad; se usa
 * desde el primer momento sobre una foto y el 3D entra después, en el mismo lugar. Sin 3D no se pierde nada.
 */
export function SalaInicio({
  lectura,
  marcas: marcasIniciales,
  marcasSinLeer,
  destino,
  hora: horaAlAbrir,
  urgente: urgenteAlAbrir,
  decisiones,
}: {
  lectura: Promise<PrimeraLectura>;
  marcas: Partial<Record<SlugPerfil, MarcaTarjeta>>;
  marcasSinLeer: boolean;
  /** Pantalla que pidió perfil (?next=): elegir un negocio la abre en ese negocio. */
  destino: string | null;
  /** Hora de Argentina al abrir, para el saludo y la foto. */
  hora: number;
  urgente: Promise<Urgente>;
  decisiones: ReactNode;
}) {
  const router = useRouter();
  const mundo = useRef<HTMLElement>(null);
  const chapas = useRef<(HTMLDivElement | null)[]>([]);
  const cuadros = useRef<(HTMLAnchorElement | null)[]>([]);
  const tele = useRef<HTMLCanvasElement>(null);
  const caja = useRef<HTMLElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const botonDecisiones = useRef<HTMLButtonElement>(null);
  const columna = useRef<HTMLDivElement>(null);

  const { perfiles, setPerfiles, aviso, avisoError, pausar, cifras: vivas, datosViejos, reintentar, ultimoOk } = usePerfilesEnVivo<Record<string, ResumenCifras | null>>(VACIO, { cifras: {} });
  const [primeras, setPrimeras] = useState<{ cifras: PrimeraLectura["cifras"]; leida: string }>({ cifras: {}, leida: "" });
  const [leyendo, setLeyendo] = useState(true);
  const [marcas, setMarcas] = useState(marcasIniciales);
  const [abierto, setAbierto] = useState<Abierto>(null);
  const [lista, setLista] = useState(true);
  const [semana, setSemana] = useState(true);
  const [visitoSala, setVisitoSala] = useState(false);
  const [quieto, setQuieto] = useState(false);
  /** Qué ofrece el menú sobre el 3D: nada si el navegador no lo abre. */
  const [menu3d, setMenu3d] = useState({ puede: false, forzado: false });
  const [masAbierto, setMasAbierto] = useState(false);
  const [verDecisiones, setVerDecisiones] = useState<boolean | null>(null);
  const [editando, setEditando] = useState(false);
  const [avisoJarvis, setAvisoJarvis] = useState("");
  const [reloj, setReloj] = useState("");
  const [hora, setHora] = useState(horaAlAbrir);
  const [urgente, setUrgente] = useState<Urgente>(null);

  useEffect(() => {
    let sigue = true;
    lectura.then(
      (d) =>
        alTerminar(() => {
          if (!sigue) return;
          // Si la consulta automática llegó antes con un hueco, esta lectura lo completa.
          const leida = new Date().toISOString();
          if (d.perfiles.length) ultimoOk.current ??= Date.now();
          setPerfiles((antes) => (antes.length ? conservarPerfiles(d.perfiles, antes, leida) : d.perfiles));
          setPrimeras({ cifras: d.cifras, leida });
        }),
      () => {} // la consulta periódica ya lo está pidiendo de nuevo
    );
    return () => {
      sigue = false;
    };
  }, [lectura, setPerfiles, ultimoOk]);
  useEffect(() => {
    let sigue = true;
    urgenteAlAbrir.then((u) => alTerminar(() => sigue && setUrgente(u)), () => {});
    return () => {
      sigue = false;
    };
  }, [urgenteAlAbrir]);
  useEffect(() => {
    if (perfiles.length || datosViejos) setLeyendo(false);
  }, [perfiles, datosViejos]);

  const negocios = useMemo(() => {
    const c: Record<string, CifrasEnPantalla | null> = { ...primeras.cifras, ...conservarCifras(primeras.cifras, vivas ?? {}, primeras.leida) };
    // Si la actualización falló entera, todo lo que se ve es de la última que llegó.
    return negociosDeSala(perfiles, c, marcas, datosViejos && ultimoOk.current ? new Date(ultimoOk.current).toISOString() : undefined);
  }, [perfiles, vivas, primeras, marcas, datosViejos, ultimoOk]);
  const logos = useMemo(() => Object.fromEntries(Object.entries(marcas).map(([s, m]) => [s, m?.logo])), [marcas]);
  const { estado, motor, trabado } = useMotor({ mundo, negocios, logos, quieto, tapada: lista, listo: visitoSala && !leyendo });
  const sala = motor?.sala ?? null;

  const decidiendo = !!abierto && "decisiones" in abierto;
  const elegido = abierto && "negocio" in abierto ? abierto.negocio : null;
  const idea = abierto && "idea" in abierto ? abierto.idea : null;
  // Lo que se estaba editando era de ese negocio: si se cierra o se cambia, no queda abierto para el siguiente.
  useEffect(() => setEditando(false), [elegido]);
  // Si la ventana se achica, la columna deja de estar al costado: vuelve a abrirse como panel, que sí se cierra.
  useEffect(() => {
    const mq = matchMedia(CON_COLUMNA);
    const alCambiar = () => setVerDecisiones(null);
    mq.addEventListener("change", alCambiar);
    return () => mq.removeEventListener("change", alCambiar);
  }, []);
  const respuesta = useMemo(() => (idea ? respuestaDeIdea(idea, negocios, leyendo) : null), [idea, negocios, leyendo]);
  const dicho = saludo(negocios, hora, leyendo);

  /** Si lo abierto sumó un paso al historial. Va acá porque recargar los datos borra la marca de `history.state`. */
  const paso = useRef(false);
  /** Cuándo se tocó el negocio: un segundo toque enseguida no cae en la ficha recién abierta. */
  const abrioA = useRef(-1000);

  // Preferencias, reloj y direcciones viejas (/perfiles#central y #empresa viven ahora en el detalle).
  useEffect(() => {
    if (window.location.hash === "#central" || window.location.hash === "#empresa") return window.location.replace(`/perfiles/detalle${window.location.hash}`); // router.replace no llega a tiempo en la primera carga
    const marcar = () => {
      setHora(horaArgentina(new Date()));
      setReloj(new Date().toLocaleString("es-AR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "America/Argentina/Buenos_Aires" }));
    };
    const preferencias = alTerminar(() => {
      const productivo = leerPreferencia("sala-lista") !== "";
      setLista(productivo);
      setVisitoSala(!productivo);
      setSemana(leerPreferencia("sala-semana") !== "0");
      const guardada = leerPreferencia("sala-quieta");
      setQuieto(guardada ? guardada === "1" : matchMedia("(prefers-reduced-motion: reduce)").matches);
      marcar();
      const guardado = (window.history.state as { sala?: Abierto } | null)?.sala;
      paso.current = !!guardado;
      if (guardado) setAbierto(guardado);
      setMenu3d({ puede: sondearEquipo().webgl, forzado: leerPreferencia(CLAVE_3D) === "si" });
    });
    const cada = setInterval(marcar, 10_000);
    return () => {
      clearTimeout(preferencias);
      clearInterval(cada);
    };
  }, []);

  // «Atrás» cierra lo abierto en vez de salir de la página. Un doble clic en «Volver» retrocede una sola vez.
  const cerrando = useRef(false);
  useEffect(() => {
    const alVolver = (e: PopStateEvent) => {
      const queda = (e.state as { sala?: Abierto } | null)?.sala ?? null;
      cerrando.current = false;
      paso.current = !!queda;
      setAbierto(queda);
    };
    window.addEventListener("popstate", alVolver);
    return () => window.removeEventListener("popstate", alVolver);
  }, []);
  const abrir = useCallback((que: NonNullable<Abierto>) => {
    window.history[paso.current ? "replaceState" : "pushState"]({ ...window.history.state, sala: que }, "");
    paso.current = true;
    setAvisoJarvis("");
    setAbierto(que);
  }, []);
  // Recargar los datos del servidor borra la marca: se repone, para que al volver de otra página siga abierto.
  const loAbierto = useRef(abierto);
  loAbierto.current = abierto;
  useEffect(() => {
    if (loAbierto.current && paso.current && !cerrando.current && !(window.history.state as { sala?: Abierto } | null)?.sala)
      window.history.replaceState({ ...window.history.state, sala: loAbierto.current }, "");
  }, [lectura]);
  const cerrar = useCallback(() => {
    if (cerrando.current) return;
    if (paso.current) {
      cerrando.current = true;
      window.history.back();
    }
    else setAbierto(null);
  }, []);
  useEffect(() => {
    if (!masAbierto) return;
    const salir = (e: Event) => (e instanceof KeyboardEvent ? e.key === "Escape" : !(e.target as Element).closest("#sv-mas, [popovertarget]")) && setMasAbierto(false);
    window.addEventListener("keydown", salir);
    window.addEventListener("pointerdown", salir);
    return () => {
      window.removeEventListener("keydown", salir);
      window.removeEventListener("pointerdown", salir);
    };
  }, [masAbierto]);
  useEffect(() => {
    if (!abierto) return;
    const alSalir = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector(`dialog[open], [role=dialog]${CSS.supports("selector(:popover-open)") ? ", [popover]:popover-open" : ""}`)) cerrar();
    };
    window.addEventListener("keydown", alSalir);
    return () => window.removeEventListener("keydown", alSalir);
  }, [abierto, cerrar]);

  // El foco acompaña: entra a lo que se abrió y vuelve al escritorio o a la caja de Jarvis.
  const previo = useRef<Abierto>(null);
  useEffect(() => {
    const de = previo.current;
    previo.current = abierto;
    if (abierto && "decisiones" in abierto) columna.current?.focus({ preventScroll: true });
    else if (abierto) caja.current?.querySelector<HTMLElement>("[data-foco]")?.focus({ preventScroll: true });
    else if (de && "negocio" in de) (lista ? cuadros.current[de.negocio]?.closest("li")?.querySelector("button") : chapas.current[de.negocio]?.querySelector("a"))?.focus({ preventScroll: true });
    else if (de && "decisiones" in de) botonDecisiones.current?.focus({ preventScroll: true });
    else if (de) campo.current?.focus({ preventScroll: true });
    // Solo cuando se abre o se cierra algo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto]);

  // Si llega un dato nuevo y se va el botón que tenía el foco («Responder en VITA»), el foco queda en la respuesta.
  const ofrece = !!respuesta?.abrir;
  useEffect(() => {
    if (!ofrece && document.activeElement === document.body) caja.current?.querySelector<HTMLElement>("[data-foco]")?.focus({ preventScroll: true });
  }, [ofrece]);

  // Al llegar el 3D: la primera vez de la sesión se entra desde afuera y se prenden las luces; después ya está ahí.
  const llego = useRef(false);
  useEffect(() => {
    if (!sala) return;
    sala.anclas.splice(0, sala.anclas.length, ...chapas.current.filter((c): c is HTMLDivElement => !!c));
    const primera = esPrimeraVez() && !quieto;
    sala.luz(primera ? 0 : 1, true);
    sala.luz(1);
    llego.current = false;
    void sala.ir(sala.vista.general, primera ? 2600 : 1).then(() => (llego.current = true));
    // `quieto` se mira solo al entrar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sala]);

  // Los cuatro negocios pasan de la fila a su escritorio cuando la cámara llegó y nadie los está por tocar.
  const [anclado, setAnclado] = useState(false);
  const [entran, setEntran] = useState(false);
  useEffect(() => {
    // En una pantalla más angosta pisarían el saludo o se saldrían: quedan en fila.
    const mq = matchMedia("(min-width: 1200px)");
    const ver = () => setEntran(mq.matches);
    ver();
    mq.addEventListener("change", ver);
    return () => mq.removeEventListener("change", ver);
  }, []);
  const desde = useRef<(DOMRect | undefined)[]>([]);
  useEffect(() => {
    if (!sala || !entran || lista) return setAnclado(false);
    const cada = setInterval(() => {
      const botones = chapas.current.map((c) => c?.querySelector("a"));
      if (!llego.current || !chapas.current[0]?.style.transform || botones.some((b) => b?.matches(":hover, :focus"))) return;
      clearInterval(cada);
      desde.current = botones.map((b) => b?.getBoundingClientRect());
      setAnclado(true);
    }, 120);
    return () => clearInterval(cada);
  }, [sala, entran, lista]);
  useLayoutEffect(() => {
    if (!anclado || quieto || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    chapas.current.forEach((c, i) => {
      const [b, antes] = [c?.querySelector("a"), desde.current[i]];
      const ahora = b?.getBoundingClientRect();
      if (b && antes?.width && ahora?.width) b.animate([{ translate: `${antes.x - ahora.x}px ${antes.y - ahora.y}px` }, { translate: "0 0" }], { duration: 300, easing: "ease-out" });
    });
    // Solo al pasar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anclado]);

  // La cámara va a lo que está abierto.
  const quieta = useRef(true);
  useEffect(() => {
    if (!sala) return;
    if (quieta.current && !abierto) return; // recién llegada: la lleva el efecto de arriba
    quieta.current = false;
    const angosto = window.innerWidth <= 760 || window.innerWidth <= window.innerHeight;
    if (elegido !== null) {
      sala.correr(angosto ? 0 : 0.13, angosto ? 0.24 : 0);
      void sala.ir(() => sala.vista.puesto(elegido), 1500);
    } else if (idea) {
      sala.correr(0, window.innerHeight < 720 ? 0.15 : 0.1);
      void sala.ir(sala.vista.pared, 1500);
    } else {
      sala.correr(0);
      void sala.ir(sala.vista.general, 1300);
    }
  }, [sala, abierto, elegido, idea, lista]);

  useEffect(() => {
    if (!motor) return;
    if (respuesta) motor.Pared.respuesta(respuesta.pared);
    else motor.Pared.hoy();
    motor.sala?.repintar();
    // Sin 3D, la misma pantalla va encima de la foto.
    const c = tele.current;
    if (motor.sala || !c) return;
    c.getContext("2d")?.drawImage(motor.pantallas[0], 0, 0, c.width, c.height);
    c.dataset.lista = "";
  }, [motor, respuesta, negocios, reloj]);
  useEffect(() => {
    const m = mundo.current;
    if (!m) return;
    const ubicar = new ResizeObserver(() => {
      const c = tele.current;
      if (c) c.style.transform = matrizHacia(c.width, c.height, esquinasDePared(m.clientWidth, m.clientHeight));
    });
    ubicar.observe(m);
    return () => ubicar.disconnect();
  }, []);

  // Jarvis puede crecer (un aviso, una respuesta): los negocios se corren para arriba y no quedan tapados.
  const jarvis = useRef<HTMLElement>(null);
  useEffect(() => {
    const j = jarvis.current;
    if (!j) return;
    const medir = new ResizeObserver(() => {
      if (j.offsetHeight) mundo.current?.style.setProperty("--jv", `${j.offsetHeight}px`);
    });
    medir.observe(j);
    return () => medir.disconnect();
  }, []);

  // Al recuperarse, el botón «Reintentar» desaparece: el foco pasa al primer negocio.
  const reintento = useRef(false);
  useEffect(() => {
    if (datosViejos || !reintento.current) return;
    reintento.current = false;
    if (document.activeElement === document.body) (lista ? cuadros.current[0] : chapas.current[0]?.querySelector("a"))?.focus({ preventScroll: true });
  }, [datosViejos, lista]);

  const resaltar = (i: number, si: boolean) => {
    if (!motor?.sala) return;
    motor.Puesto.dibujar(i, si);
    motor.sala.repintar();
  };
  const vista = (productivo: boolean) => {
    if (lista === productivo) return;
    guardarPreferencia("sala-lista", productivo ? "1" : "");
    setLista(productivo);
    if (!productivo) setVisitoSala(true);
    setVerDecisiones(null);
    if (decidiendo) cerrar();
  };
  const alternarSemana = () => {
    guardarPreferencia("sala-semana", semana ? "0" : "1");
    setSemana(!semana);
  };
  const alternarDecisiones = () => {
    if (decidiendo) return cerrar();
    if (lista || !matchMedia(CON_COLUMNA).matches) return abrir({ decisiones: true });
    setVerDecisiones((v) => !(v ?? !!columna.current?.getClientRects().length));
  };
  const cambiar3d = (si: boolean) => {
    guardarPreferencia(CLAVE_3D, si ? "si" : "");
    try {
      sessionStorage.removeItem(CLAVE_TRABA);
    } catch {}
    window.location.reload();
  };
  const entrada = (n: NegocioSala) => (destino ? destinoConPerfil(destino, n.slug) : `/panel/${n.slug}`);

  function pedir(e: FormEvent) {
    e.preventDefault();
    const t = campo.current?.value.trim() ?? "";
    if (!t) return campo.current?.focus();
    const directa = ideaDePregunta(t);
    if (directa) {
      if (campo.current) campo.current.value = "";
      return abrir({ idea: directa });
    }
    const largo = avisoTextoLargo(t, MAX_MENSAJE_JARVIS);
    if (largo) return setAvisoJarvis(largo);
    if (tieneClaves(t)) return setAvisoJarvis("Eso parece tener una clave. Sacala y volvé a pedirlo.");
    if (!dejarPedido(t)) return setAvisoJarvis("Este navegador no deja pasar el pedido. Escribilo en Jarvis completo.");
    router.push("/asistente");
  }

  const n = elegido === null ? null : negocios[elegido];
  const p = n ? (perfiles.find((x) => temaDe(x.slug) === n.slug) ?? null) : null;
  const logoDe = (x: NegocioSala) => marcas[x.slug]?.logo ?? `/logos/${x.slug}-panel.png`;
  const cifra = (v: number | null) => (v === null ? (leyendo ? "…" : "—") : v.toLocaleString("es-AR"));
  const campana = p ? (vivas?.[p.id] ?? primeras.cifras[p.id])?.ultimaBase : null;
  const enviando = campana?.tipo === "campana" && campana.campanaId && (campana.estado === "en_curso" || campana.estado === "pausada") ? campana : null;

  return (
    <main ref={mundo} id="perfiles" className="sv" data-estado={estado} data-vista={lista ? "lista" : "sala"} data-quieto={quieto || undefined} data-anclado={anclado || undefined} data-abierto={elegido !== null ? "negocio" : idea ? "jarvis" : undefined} data-foto={hora >= 7 && hora < 19 ? "dia" : "noche"} onClick={(e) => decidiendo && !(e.target as Element).closest("#sv-decisiones, .sv-cabeza, #sv-mas, dialog, [role=dialog]") && cerrar()}>
      <canvas ref={tele} width={1050} height={578} className="sv-tele" aria-hidden="true" />
      <div className="sv-velo" aria-hidden="true" />

      <header className="sv-cabeza">
        <p className="sv-marca"><Icono tipo="inicio" /><span>Inicio</span></p>
        <Link className="sv-oficina" href="/oficina?desde=inicio" prefetch={false} aria-label="Oficina"><Icono tipo="oficina" /><span>Oficina</span></Link>
        <div className="sv-modos" role="group" aria-label="Vista del inicio">
          <button type="button" aria-pressed={lista} onClick={() => vista(true)}><Icono tipo="panel" />Productivo</button>
          <button type="button" aria-pressed={!lista} onClick={() => vista(false)}><Icono tipo="sala" />Inmersivo</button>
        </div>
        <div className="sv-herramientas">
          <button type="button" className="sv-buscar" onClick={abrirBuscador} aria-keyshortcuts="Control+K Meta+K" aria-label="Buscar" title="Buscar (Ctrl + K)">
            <Icono tipo="buscar" /><span>Buscar</span><kbd>Ctrl K</kbd>
          </button>
          <button ref={botonDecisiones} type="button" className="sv-ver-decisiones" aria-label={urgente ? `Decisiones pendientes: ${urgente.cuantas}` : "Decisiones"} title="Decisiones" aria-expanded={decidiendo || (verDecisiones ?? undefined)} aria-controls="sv-decisiones" onClick={alternarDecisiones}>
            <Icono tipo="campana" />
            {urgente ? <b>{urgente.cuantas}</b> : null}
          </button>
          <button type="button" aria-label="Más opciones" title="Más opciones" popoverTarget="sv-mas" aria-expanded={masAbierto || undefined} onClick={() => !("popover" in HTMLElement.prototype) && setMasAbierto((v) => !v)}>
            <Icono tipo="menu" />
          </button>
        </div>
      </header>

      <div id="sv-mas" popover="auto" className="sv-madera sv-mas" data-abierto={masAbierto || undefined} onClick={() => setMasAbierto(false)}>
        <nav aria-label="Más pantallas">
          <ul>
            {ACCESOS.filter((a) => a.href !== "/oficina").map((a) => (
              <li key={a.href}>
                <Link href={a.href} prefetch={false}>
                  {a.texto}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <ul className="sv-ajustes">
          <li className="sv-solo-cel">
            <button type="button" popoverTarget="sv-mas" onClick={abrirBuscador}>
              Buscar
            </button>
          </li>
          <li>
            <button
              type="button"
              aria-pressed={quieto}
              onClick={() => {
                guardarPreferencia("sala-quieta", quieto ? "0" : "1");
                setQuieto(!quieto);
              }}
            >
              Quitar movimiento
            </button>
          </li>
          {menu3d.puede && (estado === "sin-3d" || menu3d.forzado) ? (
            <li>
              <button type="button" onClick={() => cambiar3d(estado === "sin-3d")}>
                {estado === "sin-3d" ? "Probar el 3D igual" : "Volver a la foto"}
              </button>
            </li>
          ) : null}
          <li>
            <button type="button" popoverTarget="sv-mas" onClick={verRecorrido}>
              Ver recorrido
            </button>
          </li>
          <li>
            <LogoutButton className="sv-salir" />
          </li>
        </ul>
      </div>

      {elegido === null && !idea && !lista ? (
        <section className="sv-saludo" aria-live="polite">
          <h1>
            <span>{destino ? "¿Con qué negocio seguís?" : dicho.titulo}</span>
          </h1>
          <p>{destino ? `Elegí uno para abrir ${destino.split("?")[0]}.` : dicho.texto}</p>
          {urgente && !destino ? (
            <button type="button" className="sv-boton sv-urgente" aria-controls="sv-decisiones" onClick={alternarDecisiones}>
              <span>
                {urgente.frena ? "Frena: " : "Para decidir: "}
                {urgente.titulo}
              </span>
            </button>
          ) : null}
        </section>
      ) : (elegido !== null || idea) ? <h1 className="sr-only">Inicio</h1> : null}

      <div className="sv-avisos">
        {aviso ? <p role={avisoError ? "alert" : "status"}>{aviso}</p> : null}
        {datosViejos ? (
          <p>
            {/* El texto cambia cada minuto: se anuncia una sola vez que las cifras no se actualizan. */}
            <span role="status" className="sr-only">
              Las cifras no se están actualizando.
            </span>
            <span>{datosViejos}</span>
            <button
              type="button"
              className="sv-boton"
              onClick={() => {
                reintento.current = true;
                reintentar();
              }}
            >
              Reintentar
            </button>
          </p>
        ) : null}
        {trabado && !lista ? <p role="status">Activamos la vista liviana para que puedas seguir trabajando.</p> : null}
        {marcasSinLeer ? <p role="status">No se pudieron leer los nombres y logos propios: se ven los de siempre.</p> : null}
      </div>

      <nav aria-label="Tus cuatro negocios" className="sv-puestos" hidden={lista || elegido !== null || !!idea} inert={decidiendo}>
        {negocios.map((x, i) => (
          <div
            key={x.slug}
            ref={(e) => {
              chapas.current[i] = e;
            }}
          >
            <Link
              href={entrada(x)}
              prefetch={false}
              className="sv-chapa"
              data-n={x.slug}
              style={{ ["--t" as string]: x.tinta }}
              aria-label={`${x.nombre}: ${pendientesDe(x, leyendo).join(", ").toLowerCase().replaceAll("—", "sin dato de")}`}
              onClick={(e) => {
                if (destino || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                e.preventDefault();
                abrioA.current = e.timeStamp;
                abrir({ negocio: i });
              }}
              onPointerEnter={() => resaltar(i, true)}
              onPointerLeave={() => resaltar(i, false)}
              onFocus={() => resaltar(i, true)}
              onBlur={() => resaltar(i, false)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={logoDe(x)} alt="" width={36} height={36} />
              <b>{x.corto}</b>
              {pendientesDe(x, leyendo).map((t) => (
                <span key={t}>{t}</span>
              ))}
            </Link>
          </div>
        ))}
      </nav>

      <div ref={columna} id="sv-decisiones" tabIndex={-1} className="sv-madera sv-decisiones" data-ver={decidiendo ? "si" : verDecisiones === null ? undefined : verDecisiones ? "si" : "no"} hidden={elegido !== null || !!idea} onClickCapture={() => !decidiendo && setVerDecisiones(true)}>
        {decisiones}
      </div>

      <section className="sv-lista" hidden={!lista || elegido !== null || !!idea} inert={decidiendo} aria-labelledby="sv-lista-t">
        <div className="sv-mesa">
          <div className="sv-contexto">
            <div>
              <p className="sv-reloj">{reloj}</p>
              <h1 id="sv-lista-t">{destino ? "¿Con qué negocio seguís?" : dicho.titulo}</h1>
              <p className="sv-indicacion">{destino ? `Elegí uno para abrir ${destino.split("?")[0]}.` : dicho.texto}</p>
            </div>
            {urgente && !destino ? (
              <button type="button" className="sv-pendiente" aria-controls="sv-decisiones" onClick={alternarDecisiones}>
                <span>{urgente.frena ? "Requiere atención" : "Para decidir"}</span>
                <strong>{urgente.titulo}</strong><Icono tipo="ir" />
              </button>
            ) : null}
          </div>
          <div className="sv-negocios">
            <h2>Mis negocios</h2>
            <Link href="/resumen" prefetch={false}><Icono tipo="semana" />Resumen</Link>
            <button type="button" aria-pressed={semana} onClick={alternarSemana} title="Mostrar u ocultar las cifras de la semana">
              <Icono tipo="detalle" />Semana
            </button>
          </div>
          <ul className="sv-tarjetas">
            {negocios.map((x, i) => (
              <li key={x.slug} data-n={x.slug} style={{ ["--t" as string]: x.tinta, ["--i" as string]: i }}>
                <Link className="sv-nombre" ref={(e) => { cuadros.current[i] = e; }} href={entrada(x)} prefetch={false} aria-label={`Abrir ${x.nombre}`}>
                  <Relieve perfil={x.slug} />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={logoDe(x)} alt="" width={44} height={44} />
                  <strong>{x.corto}</strong><Icono tipo="abrir" />
                  <span>{x.nombre}</span>
                </Link>
                {x.inactivo ? <p className="sv-inactivo">Inactivo</p> : (
                  <>
                    <div className="sv-metricas">
                      <Link href={listaDe(x, "esperan")} aria-label={`${x.corto}, esperan respuesta: ${cifra(x.esperan)}`} prefetch={false}>
                        <b>{cifra(x.esperan)}</b><span>{x.esperan === 1 ? "Espera" : "Esperan"}</span>
                      </Link>
                      <Link href={listaDe(x, "sin_derivar")} aria-label={`${x.corto}, captados sin derivar: ${cifra(x.captados)}`} prefetch={false}>
                        <b>{cifra(x.captados)}</b><span>Sin derivar</span>
                      </Link>
                    </div>
                    {semana && (
                      <div className="sv-semana">
                        <Link href={listaDe(x, "escribieron")} prefetch={false}><b>{cifra(x.semana.escribieron)}</b> escribieron</Link>
                        <Link href={listaDe(x, "captados")} prefetch={false}><b>{cifra(x.semana.captados)}</b> {x.semana.captados === 1 ? "captado" : "captados"}</Link>
                      </div>
                    )}
                    {avisoViejo([x]) ? <p className="sv-anterior">{avisoViejo([x])}</p> : null}
                  </>
                )}
                <div className="sv-pie">
                  <Link href={destino ? entrada(x) : `/conversaciones?perfil=${x.slug}`} prefetch={false} aria-label={`${destino ? "Continuar en" : "Chats de"} ${x.nombre}`}>
                    <Icono tipo={destino ? "ir" : "chat"} />{destino ? "Continuar" : "Chats"}
                  </Link>
                  <button type="button" aria-label={`Ver ficha de ${x.nombre}`} onClick={(e) => { abrioA.current = e.timeStamp; abrir({ negocio: i }); }}>
                    Ficha<Icono tipo="ir" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {n ? (
        <aside ref={caja} className="sv-madera sv-ficha" data-n={n.slug} style={{ ["--t" as string]: n.tinta }} aria-labelledby="sv-ficha-t" onClickCapture={(e) => e.timeStamp - abrioA.current < 400 && (e.preventDefault(), e.stopPropagation())}>
          <div className="sv-ficha-arriba">
            <button type="button" className="sv-boton" onClick={cerrar}>
              {lista ? "Volver al inicio" : "Volver a la sala"}
            </button>
            {p ? (
              <>
                <button type="button" className="sv-boton" onClick={() => setEditando(true)}>
                  Editar
                </button>
                <MenuAcciones p={p} onPausar={() => void pausar(p)} />
              </>
            ) : null}
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logoDe(n)} alt="" width={64} height={64} className="sv-ficha-logo" />
          <h2 id="sv-ficha-t">
            {n.nombre}
          </h2>
          <ul className="sv-cifras">
            {(
              [
                ["esperan", n.esperan, n.esperan === 1 ? "espera respuesta" : "esperan respuesta"],
                ["sin_derivar", n.captados, n.captados === 1 ? "captado sin derivar" : "captados sin derivar"],
                ["escribieron", n.semana.escribieron, n.semana.escribieron === 1 ? "escribió esta semana" : "escribieron esta semana"],
                ["captados", n.semana.captados, n.semana.captados === 1 ? "captado esta semana" : "captados esta semana"],
              ] as const
            ).map(([que, v, texto]) => (
              <li key={que}>
                <Link href={listaDe(n, que)} prefetch={false}>
                  <b>{cifra(v)}</b>
                  <span>
                    {texto}
                    {v === null ? <span className="sr-only">{leyendo ? ", leyendo" : ", sin dato"}</span> : null}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {avisoViejo([n]) ? <p className="sv-chico">{avisoViejo([n])}</p> : null}
          {enviando ? (
            <Link href={conVolver(enlaceDePerfil(n.slug, "campanas", enviando.campanaId!), "/perfiles")} prefetch={false} className="sv-campana">
              {enviando.estado === "en_curso" ? "Campaña enviando" : "Campaña pausada"}: <b>{enviando.nombre}</b>
            </Link>
          ) : null}
          <Link href={`/panel/${n.slug}`} prefetch={false} className="sv-boton sv-bronce sv-entrar" data-foco>
            Entrar a {n.corto}
          </Link>
          <nav aria-label={`Ir directo en ${n.nombre}`} className="sv-directo">
            <Link href={`/conversaciones?perfil=${n.slug}`} prefetch={false}>
              Chats
            </Link>
            <Link href={`/contactos?perfil=${n.slug}`} prefetch={false}>
              Contactos
            </Link>
            <Link href={enlaceDePerfil(n.slug, "campanas")} prefetch={false}>
              Campañas
            </Link>
            <Link href={enlaceDePerfil(n.slug, "estadisticas")} prefetch={false}>
              Resultados
            </Link>
          </nav>
        </aside>
      ) : null}

      <section ref={jarvis} className="sv-jarvis" aria-label="Jarvis" hidden={elegido !== null} inert={decidiendo}>
        {respuesta ? (
          <section ref={caja} className="sv-madera sv-dice" aria-label="Respuesta de Jarvis">
            <p role="status">{respuesta.dice}</p>
            <ul className="sv-pared" aria-label={respuesta.pared.titulo}>
              {respuesta.pared.filas.map((f) => (
                <li key={f.etiqueta}>
                  {f.etiqueta} <b>{cifra(f.valor)}</b>
                </li>
              ))}
            </ul>
            <div>
              {respuesta.abrir ? (
                <Link href={listaDe(negocios[respuesta.abrir.negocio], respuesta.abrir.que)} prefetch={false} className="sv-boton sv-bronce" data-foco>
                  {respuesta.abrir.texto}
                </Link>
              ) : null}
              <button type="button" className="sv-boton" onClick={cerrar} data-foco={respuesta.abrir ? undefined : ""}>
                {lista ? "Volver al inicio" : "Volver a la sala"}
              </button>
            </div>
          </section>
        ) : avisoJarvis ? null : (
          <div className="sv-ideas">
            {IDEAS.map((x) => (
              <button key={x.clave} type="button" className="sv-boton" aria-label={x.texto} onClick={() => abrir({ idea: x.clave })}>
                <span className="sv-largo">{x.texto}</span>
                <span className="sv-corto">{x.breve}</span>
              </button>
            ))}
          </div>
        )}
        {avisoJarvis ? (
          <p role="alert" className="sv-madera sv-aviso-jarvis">
            {avisoJarvis}{" "}
            <Link href="/asistente" prefetch={false}>
              Abrir Jarvis completo
            </Link>
          </p>
        ) : null}
        <form className="sv-pedido" onSubmit={pedir}>
          <svg viewBox="0 0 40 40" aria-hidden="true">
            <path d="M6 32V20a14 14 0 0 1 28 0v12M13 32V20a7 7 0 0 1 14 0v12M20 19v13" />
          </svg>
          <label className="sr-only" htmlFor="sv-campo">
            Pedile algo a Jarvis
          </label>
          <input id="sv-campo" ref={campo} placeholder="Pedile algo a Jarvis" autoComplete="off" onChange={() => avisoJarvis && setAvisoJarvis("")} />
          <button type="submit" className="sv-boton sv-bronce" aria-label="Pedir a Jarvis">
            <Icono tipo="ir" />
          </button>
        </form>
      </section>

      {editando && p && n ? (
        <EditarPerfil
          p={p}
          marca={marcas[n.slug] ?? { nombre: n.nombre, logo: null, acento: null }}
          onCerrar={() => setEditando(false)}
          onGuardado={(m, interno) => {
            setMarcas((v) => ({ ...v, [n.slug]: m }));
            setPerfiles((v) => v.map((x) => (x.id === p.id ? { ...x, name: interno || x.name } : x)));
            router.refresh();
          }}
        />
      ) : null}
    </main>
  );
}
