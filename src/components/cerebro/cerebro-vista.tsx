import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import type { TareaOficina } from "@/lib/oficina/reglas";
import { etapaDe } from "@/lib/oficina/reglas";
import { TableroPendientes, type TareaClaude } from "@/components/cerebro/tablero-pendientes";
import { AlertasVivas, BuscadorMapa, InformesCerebro, SaludCerebro, type InformeVista } from "@/components/cerebro/cerebro-funciona";
import { alertasVivas, conteoVivo, horaAr, recomendacionesVivas, type GastoParaAlertas } from "@/lib/cerebro/vivo";
import { reintentables as reintentablesDe, saludSeguimientos, type ConteoSeguimientos } from "@/lib/cerebro/salud-cerebro";
import { pendientesVisibles, type PendienteVivo } from "@/lib/cerebro/pendientes";
import { RUBRO_IDS, type RubroSlug } from "@/lib/rubros";
import { HablarConClaude } from "@/components/cerebro/hablar-con-claude";
import { ChatAsistenteGeneral, type AccesoAsistente } from "@/components/asistente/chat-asistente-general";
import { ConocimientoBot } from "@/components/perfiles/conocimiento-bot";
import { AccesosCerebro, BuscadorCerebro, EnsenarCerebro } from "@/components/cerebro/herramientas-cerebro";
import { AprendidoCerebro, DecisionesCerebro } from "@/components/cerebro/cerebro-vivo";
import type { Decision } from "@/lib/cerebro/decisiones";
import { ReglasVigentesCerebro } from "@/components/cerebro/reglas-vigentes";
import { UniversoCerebro } from "@/components/cerebro/universo-cerebro";
import { armarUniverso } from "@/lib/cerebro/universo";
import type { LecturaUniverso } from "@/lib/cerebro/universo-servidor";
import type { EntradaBitacora } from "@/lib/cerebro/nucleo/bitacora";
import { MandoCerebro } from "@/components/cerebro/mando-cerebro";
import { SeccionesCerebro, type SeccionCerebroVista } from "@/components/cerebro/secciones-cerebro";
import { armarTarjetas, cifrasOficina, type TarjetaCerebro } from "@/lib/cerebro/tarjetas";
import { JarvisPropuestas, MapaCodigo, OficinaAhora, RecomendacionesAccion, type PropuestaVista } from "@/components/cerebro/pantallas-cerebro";
import { Clasico } from "@/components/premium";
import { Medallon } from "@/components/ui/medallon";
import { QueSignifica } from "@/components/ui/que-significa";
import { PARA_QUE_PANTALLA } from "@/lib/didactico";
import { formatoNumero } from "@/lib/premium/anillo";
import { CIFRAS_SEMANA, totalSemana, variacion } from "@/lib/asistente/semana-reglas";
import type { leerSalud } from "@/lib/salud";
import { resumenSalud } from "@/lib/salud/reglas";
import { perfilDeRubroId, ETIQUETA_ESTADO, type TareaBandeja } from "@/lib/bandeja-claude";
import { PANTALLAS, recortar, type IdPantalla, type ResumenGrafo } from "@/lib/cerebro/anillo";
import {
  CORRECCIONES,
  ENTIENDO,
  ETIQUETA_RUBRO,
  MARCAS_CEREBRO,
  RESUMEN,
  fotoParaClaude,
  indiceBusqueda,
  lecturasDelPanel,
  type PerfilSemana,
} from "@/lib/cerebro/contenido";

/**
 * Presentación del Cerebro del negocio. 11/12 (pedido del dueño: «el cerebro está súper mal hecho»):
 * pantalla funcional y oscura, con el lenguaje del resto del panel. Arriba, la caja para hablarle
 * (Preguntale · Enseñale · Ordenale); debajo, cinco tarjetas con cifras reales y su enlace (Para
 * decidir, Oficina, Salud, Aprendido, Memoria y mapa, todas de `lib/cerebro/tarjetas`); después, todas
 * las funciones en una lista plegable (las mismas que abría el anillo) y, al final, la «Vista animada»
 * (el anillo 3D de la vuelta 6, 22/11), apagada por defecto y cargada solo al prenderla.
 * Separada de la lectura de datos para poder verla con datos de ejemplo.
 */
export type PropuestaJarvisCerebro = PropuestaVista;
/** Cifra de cada función (la usa el resumen de la lista «Todas las funciones»). */
type DatoPantalla = { id: IdPantalla; numero: number | null; unidad: string; contexto: string; parte: number | null };
const ACCESOS: AccesoAsistente[] = [
  { titulo: "¿Cómo vienen los 4 perfiles?", descripcion: "Un resumen corto de cada perfil.", accion: "enviar", texto: "¿Cómo vienen los cuatro perfiles? Resumilo corto, perfil por perfil." },
  { titulo: "Captados sin derivar", descripcion: "Quién dejó sus datos y falta pasar.", accion: "enviar", texto: "¿Qué captados falta derivar en los cuatro perfiles?" },
  { titulo: "Chats que piden una persona", descripcion: "Los que esperan a alguien del equipo.", accion: "enviar", texto: "Mostrame los chats que piden una persona en los cuatro perfiles." },
  { titulo: "Mejorar un bot", descripcion: "Contame qué cambiar y armo una versión para probar.", accion: "enviar", texto: "Quiero mejorar el bot de un perfil. Preguntame cuál y qué querés cambiar." },
];

type Vista = {
  /** Clase y estilo de las tipografías (las carga la página con next/font). */
  fuentes: { clase: string; estilo: CSSProperties };
  semana: { desde: string; perfiles: PerfilSemana[] } | null;
  contactos: number | null;
  salud: Awaited<ReturnType<typeof leerSalud>> | null;
  pedidos: TareaBandeja[] | null;
  rubros: { slug: string; name: string }[];
  /** Tareas de la Oficina: el edificio de agentes conectado al cerebro. */
  oficina?: TareaOficina[] | null;
  /** Decisiones y órdenes del dueño por fecha (salen de cerebro/02-ordenes-vigentes.md). */
  decisiones?: Decision[];
  /** Cuántas cosas aprendió el cerebro (null: el cuaderno no está activado o no se pudo leer). */
  aprendidos?: number | null;
  /** 11/12: lo aprendido vigente (título y fecha), lo más nuevo primero, para la tarjeta «Aprendido». */
  ultimosAprendidos?: { titulo: string; created_at: string }[] | null;
  /** Propuestas de Jarvis esperando el OK, de los cuatro perfiles. */
  propuestas?: PropuestaJarvisCerebro[] | null;
  /** Resumen del mapa del código (Graphify). */
  grafo?: ResumenGrafo | null;
  /** 06/12: pendientes en la base (0690). */
  pendientes?: { disponible: boolean; items: PendienteVivo[] };
  /** 06/12: lo que Claude y la Oficina tienen abierto de verdad. */
  claude?: TareaClaude[] | null;
  /** 06/12: seguimientos que no salieron, por rubro. */
  seguimientos?: ConteoSeguimientos[] | null;
  /** 06/12: gasto de Gemini del mes contra el tope. */
  gasto?: GastoParaAlertas | null;
  /** 06/12: informes semanales que el Cerebro guardó solo (null = falta la 0690). */
  informes?: InformeVista[] | null;
  /** Momento de la lectura (ISO), para «en vivo · hh:mm». */
  ahora?: string;
  /** 11/12 (orden 22): bloque «Lo que hizo cada uno» (bitácora común), ya armado por la página. */
  bitacora?: ReactNode;
  /** 12/12: lo que decidió el Cerebro, los interruptores y las acciones del arnés (null = sin dato). */
  universo?: LecturaUniverso;
  /** 12/12: las filas de la bitácora común, para el órgano «Bitácora» del universo. */
  bitacoraFilas?: readonly EntradaBitacora[] | null;
  /** Comienzo del día argentino (ISO), para contar las órdenes de hoy. */
  inicioDia?: string;
};

export function CerebroVista({
  fuentes,
  semana,
  contactos,
  salud: saludBase,
  pedidos,
  rubros,
  oficina = null,
  decisiones = [],
  aprendidos = null,
  ultimosAprendidos = null,
  propuestas = null,
  grafo = null,
  pendientes = { disponible: false, items: [] },
  claude = null,
  seguimientos = null,
  gasto = null,
  informes = null,
  ahora,
  bitacora,
  universo: lecturaUniverso = { ordenes: null, votos: null, arnesRubro: null, acciones: null },
  bitacoraFilas = null,
  inicioDia,
}: Vista) {
  const momento = ahora ? new Date(ahora) : new Date();
  // Salud del Cerebro: los controles del panel (con Wasender) más los seguimientos que no salieron.
  const salud = saludBase ? [...saludBase, ...(seguimientos ? saludSeguimientos(seguimientos) : [])] : null;
  const reintentables: Record<string, number> = Object.fromEntries((seguimientos ?? []).map((c) => [c.slug, reintentablesDe(c)]));
  const activos = rubros.map((r) => r.slug).filter((s): s is RubroSlug => s in RUBRO_IDS);
  const abiertosPend = pendientesVisibles(pendientes.items, null);
  const preguntasAbiertas = abiertosPend.filter((p) => p.columna === "pregunta").length;
  const pendientesTotal = abiertosPend.length;
  const pendientesUrgentes = abiertosPend.filter((p) => p.urgente).length;
  const alertas = alertasVivas({
    salud: salud ?? [],
    gasto,
    tareas: oficina ? oficina.map((t) => ({ id: t.id, etapa: etapaDe(t), actualizada: t.updated_at, perfil: perfilDeRubroId(t.rubro_id) })) : null,
    perfiles: semana ? semana.perfiles.map((p) => ({ slug: p.perfil as RubroSlug, enviados: p.cifras.enviados.actual ?? 1, activo: activos.includes(p.perfil as RubroSlug) })) : null,
    pendientesUrgentes,
    ahora: momento,
  });
  const conteo = conteoVivo(alertas);
  const lecturas = semana ? lecturasDelPanel(semana.perfiles) : null;
  const total = semana ? totalSemana(semana.perfiles.map((p) => p.cifras)) : null;
  const nombres = Object.fromEntries(rubros.map((r) => [r.slug, r.name]));
  const recos = recomendacionesVivas(alertas, 3);

  // 11/12: una cifra, una fuente. Las tarjetas y la vista animada leen lo mismo (lib/cerebro/tarjetas).
  const tarjetas = armarTarjetas({
    pendientes,
    propuestasJarvis: propuestas ? propuestas.length : null,
    oficina,
    salud: saludBase,
    aprendido: ultimosAprendidos,
    decisiones: decisiones.length,
    grafo,
  });
  const t = Object.fromEntries(tarjetas.map((x) => [x.id, x])) as Record<TarjetaCerebro["id"], TarjetaCerebro>;
  const ofi = oficina ? cifrasOficina(oficina) : null;
  const pedidosAbiertos = pedidos ? pedidos.filter((p) => p.estado === "pendiente" || p.estado === "en_curso" || p.estado === "en_espera").length : null;
  const enviados = total?.enviados.actual ?? null;
  const vEnviados = total ? variacion(total.enviados.actual, total.enviados.anterior) : null;
  const deTarjeta = (id: IdPantalla, x: TarjetaCerebro, parte: number | null = null): DatoPantalla => ({ id, numero: x.numero, unidad: x.unidad, contexto: x.detalle, parte });

  const datos: DatoPantalla[] = [
    deTarjeta("pendientes", t.decidir, pendientesTotal ? pendientesUrgentes / pendientesTotal : null),
    deTarjeta("oficina", t.oficina, ofi && ofi.abiertas ? ofi.esperanOk / ofi.abiertas : null),
    { id: "jarvis", numero: propuestas ? propuestas.length : null, unidad: propuestas?.length === 1 ? "propuesta esperando" : "propuestas esperando", contexto: "Las abrís y confirmás en Jarvis", parte: null },
    { id: "recomienda", numero: recos.length, unidad: "para hoy", contexto: recos[0] ? recortar(recos[0].titulo, 64) : "Nada urgente hoy", parte: null },
    deTarjeta("aprendido", t.aprendido),
    { id: "decisiones", numero: decisiones.length, unidad: "decisiones y órdenes", contexto: decisiones[0] ? recortar(decisiones[0].titulo, 64) : "Órdenes vigentes", parte: null },
    { id: "semana", numero: enviados, unidad: "mensajes esta semana", contexto: vEnviados && vEnviados.flecha !== "sin_dato" ? `${vEnviados.texto} contra la anterior` : "En los 4 perfiles", parte: null },
    deTarjeta("salud", t.salud, saludBase && saludBase.length ? resumenSalud(saludBase).verde / saludBase.length : null),
    { id: "laboratorio", numero: rubros.length || null, unidad: rubros.length === 1 ? "bot en el laboratorio" : "bots en el laboratorio", contexto: "Versiones, rendimiento y pruebas", parte: null },
    deTarjeta("mapa", t.memoria),
    { id: "claude", numero: pedidosAbiertos, unidad: pedidosAbiertos === 1 ? "pedido abierto" : "pedidos abiertos", contexto: "Bandeja para Claude", parte: null },
  ];
  const resumenDe = Object.fromEntries(datos.map((d) => [d.id, `${d.numero == null ? "—" : formatoNumero(d.numero)} ${d.unidad} · ${d.contexto}`])) as Record<IdPantalla, string>;

  const funciones: Partial<Record<IdPantalla, ReactNode>> = {
    pendientes: (
      <div className="czf-grilla-det">
        <Bloque titulo="Tablero de pendientes" ancho>
          <p className="cz-muted">«Hecho», «Responder», «Delegar» y «Archivar» quedan guardados. Delegar manda la tarea a la Oficina con el rubro del pendiente.</p>
          <TableroPendientes disponible={pendientes.disponible} items={pendientes.items} claude={claude} />
        </Bloque>
        <Bloque titulo="Preguntas para ustedes">
          <p className="cz-muted">Lo que no puedo saber mirando el panel. Respondelas en el tablero: quedan como regla.</p>
          <ol className="czf-lista-num">
            {abiertosPend
              .filter((p) => p.columna === "pregunta")
              .slice(0, 6)
              .map((q) => (
                <li key={q.id}>{q.texto}</li>
              ))}
            {preguntasAbiertas === 0 && <li>No hay preguntas abiertas.</li>}
          </ol>
        </Bloque>
      </div>
    ),
    oficina: (
      <div className="czf-grilla-det">
        <Bloque titulo="La Oficina ahora" ancho>
          <p className="cz-muted">Gemini ordena, los agentes de Claude trabajan y todo vuelve como borrador para tu OK.</p>
          <OficinaAhora tareas={oficina} />
          <Link href="/oficina" prefetch={false} className="czf-enlace">
            Abrir la Oficina <span aria-hidden="true">→</span>
          </Link>
        </Bloque>
      </div>
    ),
    jarvis: (
      <div className="czf-grilla-det">
        <Bloque titulo="Propuestas esperando tu OK">
          <JarvisPropuestas propuestas={propuestas} />
        </Bloque>
        <Bloque titulo="Jarvis · los cuatro perfiles" ancho>
          <p className="cz-muted">Preguntale lo que quieras de los cuatro perfiles o de cualquier tema. Lo que proponga queda para confirmar.</p>
          <ChatAsistenteGeneral interruptorClaude="cerebro" accesos={ACCESOS} alto="h-[min(52vh,30rem)]" />
        </Bloque>
      </div>
    ),
    recomienda: (
      <div className="czf-grilla-det">
        <Bloque titulo="Lo que el cerebro recomienda hoy" ancho>
          <RecomendacionesAccion items={recos} />
          <p className="cz-muted">
            Salen de las alertas de ahora ({conteo.alta} altas, {conteo.media} medias): Salud con las líneas de Wasender y los seguimientos, el gasto de Gemini, las tareas trabadas de la Oficina y los rubros
            que no enviaron en la semana. Cada una va a la Oficina solo con su rubro.
          </p>
        </Bloque>
      </div>
    ),
    aprendido: (
      <div className="czf-grilla-det">
        <Bloque titulo="Lo que sabe y lo que le enseñás" ancho>
          <p className="cz-muted">Guardá una nota o una regla; archivá lo que ya no sirve (no se borra). Antes de guardar o archivar te pregunta.</p>
          <AprendidoCerebro />
        </Bloque>
        <Bloque titulo="Buscar y saltar">
          <BuscadorCerebro indice={indiceBusqueda()} />
          <AccesosCerebro />
        </Bloque>
        <Bloque titulo="Entrenar con propuesta">
          <p className="cz-muted">Una regla que cambia bots queda como propuesta en la Bandeja. No se aplica sin tu confirmación.</p>
          <EnsenarCerebro />
        </Bloque>
        <Bloque titulo="Lo que aprendí solo, cada semana" ancho>
          <p className="cz-muted">Los lunes guardo un informe del panel: velocidad, bots y captados por rubro, solo cifras. Se suma a la memoria sin pisar nada y «Preguntale» lo usa.</p>
          <InformesCerebro informes={informes} />
        </Bloque>
      </div>
    ),
    decisiones: (
      <div className="czf-grilla-det">
        <Bloque titulo="Decisiones y órdenes" ancho>
          <p className="cz-muted">Lo que decidiste, de lo más nuevo a lo más viejo.</p>
          <DecisionesCerebro decisiones={decisiones} />
        </Bloque>
        <Bloque titulo="Reglas vigentes">
          <p className="cz-muted">Un cambio queda como propuesta y necesita tu confirmación.</p>
          <ReglasVigentesCerebro />
        </Bloque>
        <Bloque titulo="Lo que tenía mal y corregí">
          <div className="cz-corr">
            {CORRECCIONES.map((c) => (
              <div key={c.decia}>
                <s>{c.decia}</s>
                <p>{c.real}</p>
              </div>
            ))}
          </div>
        </Bloque>
      </div>
    ),
    semana: (
      <div className="czf-grilla-det">
        <Bloque titulo="La semana en cifras" ancho>
          {total ? (
            <dl className="czf-cifras">
              {CIFRAS_SEMANA.map((c) => {
                const v = variacion(total[c.clave].actual, total[c.clave].anterior);
                return (
                  <div key={c.clave}>
                    <dt>{c.titulo}</dt>
                    <dd>
                      <b>{total[c.clave].actual == null ? "—" : formatoNumero(total[c.clave].actual as number)}</b>
                      {v.flecha !== "sin_dato" ? (
                        <span aria-label={v.largo} data-flecha={v.flecha}>
                          {v.flecha === "sube" ? "▲" : v.flecha === "baja" ? "▼" : "="} {v.texto}
                        </span>
                      ) : null}
                    </dd>
                  </div>
                );
              })}
            </dl>
          ) : (
            <p className="cz-muted">No pude leer las cifras de la semana ahora.</p>
          )}
        </Bloque>
        <Bloque titulo="Lo que leo en las cifras">
          <p className="cz-muted">{RESUMEN}</p>
          {lecturas ? (
            <ul className="czf-lista">
              {lecturas.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          ) : null}
        </Bloque>
        <Bloque titulo="Lo que entiendo del negocio">
          <div className="cz-entiendo">
            {ENTIENDO.map((e) => (
              <p key={e}>{e}</p>
            ))}
          </div>
        </Bloque>
        <Bloque titulo="Las cuatro marcas" ancho>
          <ul className="czf-marcas">
            {MARCAS_CEREBRO.map((m) => (
              <li key={m.rubro}>
                <b>{m.nombre}</b>
                <span>
                  Prioridad {m.prioridad} · {m.semanal} por semana · deriva a {m.derivaA}.
                </span>
                <span>{m.queVale}</span>
              </li>
            ))}
          </ul>
        </Bloque>
      </div>
    ),
    salud: (
      <div className="czf-grilla-det">
        <Bloque titulo="Salud del sistema" ancho>
          <p className="cz-muted">Con las líneas de Wasender y, acá abajo, también los seguimientos que no salieron. Cada problema trae su arreglo.</p>
          <SaludCerebro items={salud} reintentables={reintentables} />
          <Link href="/salud" prefetch={false} className="czf-enlace">
            Ver la salud completa <span aria-hidden="true">→</span>
          </Link>
        </Bloque>
        <Bloque titulo="Alertas para ustedes" ancho>
          <p className="cz-muted">
            En vivo · {conteo.alta} alta{conteo.alta === 1 ? "" : "s"} · {conteo.media} media{conteo.media === 1 ? "" : "s"} · {conteo.info} para tener en cuenta.
          </p>
          <AlertasVivas alertas={alertas} />
        </Bloque>
      </div>
    ),
    laboratorio: (
      <div className="czf-grilla-det">
        <Bloque titulo="Conocimiento y laboratorio de bots" ancho>
          <p className="cz-muted">Qué versión rige en cada perfil, cómo rinde contra la anterior y el laboratorio para probar cambios. Ningún botón envía mensajes.</p>
          <ConocimientoBot nombres={nombres} />
          <Link href="/laboratorio" prefetch={false} className="czf-enlace">
            Abrir el laboratorio completo <span aria-hidden="true">→</span>
          </Link>
        </Bloque>
      </div>
    ),
    mapa: (
      <div className="czf-grilla-det">
        <Bloque titulo="Buscar en la memoria y el mapa" ancho>
          <BuscadorMapa />
        </Bloque>
        <Bloque titulo="Mapa del código" ancho>
          <MapaCodigo grafo={grafo} />
        </Bloque>
      </div>
    ),
    claude: (
      <div className="czf-grilla-det">
        <Bloque titulo="Hablale a Claude">
          <p className="cz-muted">Va a la Bandeja para Claude con el contexto del cerebro y, si querés, la foto de la semana. Lo toma cuando abran un chat del proyecto y digan «ok».</p>
          <HablarConClaude foto={semana ? fotoParaClaude(semana.perfiles, semana.desde) : null} />
        </Bloque>
        <Bloque titulo="Últimos pedidos">
          {!pedidos ? (
            <p className="cz-muted">No pude leer la bandeja ahora.</p>
          ) : pedidos.length === 0 ? (
            <p className="cz-muted">Todavía no hay pedidos.</p>
          ) : (
            <ul className="czf-lista">
              {pedidos.map((x) => (
                <li key={x.id}>
                  {x.pedido.replace(/^Desde el cerebro:\s*/, "").split("\n")[0].slice(0, 140)}
                  <small>
                    {ETIQUETA_ESTADO[x.estado]} · {ETIQUETA_RUBRO[perfilDeRubroId(x.rubro_id) ?? "todos"]}
                  </small>
                </li>
              ))}
            </ul>
          )}
          <Link href="/bandeja" prefetch={false} className="czf-enlace">
            Abrir la bandeja <span aria-hidden="true">→</span>
          </Link>
        </Bloque>
      </div>
    ),
  };

  // 11/12 tarde (modo didáctico): cada función arranca con una línea de «Para qué sirve», igual en el anillo y en la lista.
  const conAyuda = Object.fromEntries(
    PANTALLAS.map((p) => [
      p.id,
      funciones[p.id] ? (
        <div className="czf-con-ayuda">
          <p className="czf-paraque">
            <span className="czf-paraque__rot">Para qué sirve</span> {PARA_QUE_PANTALLA[p.id]}
          </p>
          {funciones[p.id]}
        </div>
      ) : null,
    ])
  ) as Partial<Record<IdPantalla, ReactNode>>;
  const secciones: SeccionCerebroVista[] = PANTALLAS.map((p) => ({ id: p.id, titulo: p.titulo, resumen: resumenDe[p.id], contenido: conAyuda[p.id] }));
  const hora = horaAr(momento);
  // 12/12: el universo (núcleo, órganos y planetas) con las mismas cifras de las tarjetas.
  const dia = inicioDia ?? new Date(Date.parse(momento.toISOString().slice(0, 10) + "T03:00:00.000Z")).toISOString();
  const universo = armarUniverso({
    ...lecturaUniverso,
    bitacora: bitacoraFilas ? [...bitacoraFilas] : null,
    inicioDia: dia,
    aprendidos: ultimosAprendidos ? ultimosAprendidos.length : aprendidos,
    nodosMapa: grafo?.nodos ?? null,
    propuestasJarvis: propuestas ? propuestas.length : null,
    pedidosClaude: pedidosAbiertos,
    oficinaAbiertas: ofi ? ofi.abiertas : null,
  });

  return (
    <div className={`cz cz--v6 czf ${fuentes.clase}`} style={fuentes.estilo}>
      <Clasico>
        <div className="czf-ancho">
          <nav className="czf-nav" aria-label="Volver y accesos">
            <Link href="/perfiles" prefetch={false} className="czf-nav__a">
              <span aria-hidden="true">←</span> Perfiles
            </Link>
            <span className="czf-nav__der">
              <Link href="/oficina" prefetch={false} className="czf-nav__a">
                Oficina
              </Link>
              <Link href="/asistente" prefetch={false} className="czf-nav__a">
                Jarvis
              </Link>
              <Link href="/bandeja" prefetch={false} className="czf-nav__a">
                Bandeja
              </Link>
            </span>
          </nav>

          <header className="czf-cab">
            <h1 className="czf-h1">
              <span className="czf-h1__aro" aria-hidden="true" />
              Cerebro del negocio
            </h1>
            <p className="czf-bajada">
              Lo que sabe del negocio, lo que espera tu decisión y lo que hace la Oficina, en un solo lugar.{" "}
              <span className="czf-vivo">
                <span className="czf-vivo__luz" aria-hidden="true" />
                En vivo · {hora}
              </span>
            </p>
          </header>

          <section aria-labelledby="czf-mando-tit" className="czf-bloque-pag">
            <h2 id="czf-mando-tit" className="sr-only">
              Hablale al Cerebro
            </h2>
            <MandoCerebro />
            <ul className="czf-modos" aria-label="Qué hace cada modo">
              <li>
                <b>Preguntale</b> responde con lo que sabe del panel.
              </li>
              <li>
                <b>Enseñale</b> guarda una nota o una regla (te pregunta antes).
              </li>
              <li>
                <b>Ordenale</b> manda una tarea a la Oficina.
              </li>
            </ul>
          </section>

          <UniversoCerebro inicial={universo} inicioDia={dia} ahora={momento.toISOString()} />

          <section aria-labelledby="czf-tarjetas-tit" className="czf-bloque-pag">
            <div className="czf-tit-bloque">
              <h2 id="czf-tarjetas-tit" className="czf-h2">
                Lo que necesita tu atención
              </h2>
              <p className="czf-ayuda">Cada tarjeta: la cifra, qué significa y el botón para resolverlo.</p>
            </div>
            <ul className="czf-tarjetas">
              {tarjetas.map((x) => (
                <li key={x.id}>
                  <TarjetaCifra t={x} />
                </li>
              ))}
            </ul>
          </section>

          {bitacora}

          <section aria-labelledby="czf-funciones-tit" className="czf-bloque-pag">
            <div className="czf-tit-bloque">
              <h2 id="czf-funciones-tit" className="czf-h2">
                Todas las funciones
              </h2>
              <p className="czf-ayuda">Las mismas del anillo, en lista. Abrí la que necesites: cada una dice para qué sirve.</p>
            </div>
            <SeccionesCerebro secciones={secciones} />
          </section>

          <footer className="czf-pie">
            <p>Memoria de Claude, sin claves, sin el código del panel y sin datos de prospectos. Las cifras se leen en vivo; todo lo que escribe pide confirmación.</p>
          </footer>
        </div>
      </Clasico>
    </div>
  );
}

/** Bloque oscuro de una función (11/12): título y contenido, sin colores de juego. */
function Bloque({ titulo, ancho = false, children }: { titulo: string; ancho?: boolean; children: ReactNode }) {
  return (
    <div className={`czf-det${ancho ? " czf-det--ancho" : ""}`}>
      <h3 className="czf-h3">{titulo}</h3>
      {children}
    </div>
  );
}

const TEXTO_ESTADO: Record<TarjetaCerebro["estado"], string> = { grave: "Urgente", atencion: "Para mirar", ok: "Al día", sin_dato: "Sin dato" };
/** Qué mide el arco dorado de cada tarjeta (para el lector de pantalla). */
const QUE_MIDE: Partial<Record<TarjetaCerebro["id"], string>> = { decidir: "Urgentes sobre lo abierto", oficina: "Listo para tu OK sobre lo abierto", salud: "Controles en verde" };

/**
 * Tarjeta del Cerebro (11/12 tarde, estilo del 22/11 reversionado): anillo fino dorado, sombra suave,
 * medallón con la cifra, chips con el desglose, una línea de «Para qué sirve», el «?» de «Qué
 * significa» y un solo botón de acción. La tarjeta ya no es un enlace entero: adentro hay dos controles.
 */
function TarjetaCifra({ t }: { t: TarjetaCerebro }) {
  const valor = t.numero == null ? "—" : formatoNumero(t.numero);
  const esAncla = t.href.startsWith("#");
  const accion = (
    <>
      {t.accion}
      <span className="sr-only"> · {t.titulo}</span> <span aria-hidden="true">→</span>
    </>
  );
  return (
    <article className="czf-tarjeta" data-estado={t.estado} aria-labelledby={`czf-t-${t.id}`}>
      <header className="czf-tarjeta__cab">
        <h3 id={`czf-t-${t.id}`} className="czf-tarjeta__tit">
          {t.titulo}
        </h3>
        <span className="czf-estado" data-estado={t.estado}>
          {TEXTO_ESTADO[t.estado]}
        </span>
      </header>
      <div className="czf-tarjeta__cifra">
        <Medallon valor={valor} parte={t.parte} etiquetaParte={QUE_MIDE[t.id]} />
        <span className="czf-tarjeta__uni">
          <span>{t.numero == null ? "sin dato" : t.unidad}</span>
          <QueSignifica tema={t.titulo} texto={t.significa} />
        </span>
      </div>
      {t.chips.length ? (
        <ul className="czf-chips" aria-label={`Desglose de ${t.titulo}`}>
          {t.chips.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      ) : (
        <p className="czf-tarjeta__det">{t.detalle}</p>
      )}
      {t.foco ? <p className="czf-tarjeta__foco">{t.foco}</p> : null}
      <p className="czf-tarjeta__paraque">{t.paraQue}</p>
      {esAncla ? (
        <a href={t.href} className="czf-tarjeta__accion">
          {accion}
        </a>
      ) : (
        <Link href={t.href} prefetch={false} className="czf-tarjeta__accion">
          {accion}
        </Link>
      )}
    </article>
  );
}
