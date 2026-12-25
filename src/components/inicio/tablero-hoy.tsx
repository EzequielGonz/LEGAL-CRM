import { enlaceBotIa } from "@/lib/agentes/rubro";
import Link from "next/link";
import { enlaceIndicador } from "@/lib/indicadores";
import { createAdminClient } from "@/lib/supabase/admin";
import { GRUPOS_PERSONAS, motivoLegible, resumenPersonas, type GrupoPersonas, type ResumenPersonas } from "@/lib/estadisticas-personas";
import { consultarEstadosLineas } from "@/lib/whatsapp/estado-linea";
import { cuandoCorto, enlaceConversacion, iniciales, VISTAS_CARTERA } from "@/lib/cartera";
import { contarGrupo } from "@/lib/cartera-servidor";
import { conVolver } from "@/lib/navegacion";
import type { SlugPerfil } from "@/lib/marca";
import { ESPERA_CAPTADO_HORAS } from "@/lib/hoy/colas";
import { CerrarDescartes } from "@/components/inicio/cerrar-descartes";
import { estadoDeCampana } from "@/lib/definiciones/campanas";
import { getCampaignMetrics } from "@/lib/campaign-metrics";
import { getCampaignFunnelCounts } from "@/lib/campaigns";
import { contarFallidos24hDeCampana } from "@/lib/salud/fallas";
import { motivosDeParo } from "@/lib/definiciones/parado";
import { getAutomationPause } from "@/lib/automation-pause";
import { ChipEstado, Luz, Vacio, estadoDeTono } from "@/components/ui/diseno";
import { HoyBento, type CifraSemana } from "@/components/inicio/hoy-bento";
import { cifrasDeLaSemana } from "@/lib/hoy/periodos";
import { chipDeCampanaHoy, chipDeLineaHoy, filasParaDecidir, franjaDeEstado, frasesDeHoy, loSinComprobar } from "@/lib/hoy/resumen-hoy";
import { saludResumida } from "@/components/salud/barra-salud";
import { resumenSalud } from "@/lib/salud";
import { lecturaSimple } from "@/lib/salud/reglas";
import { itemsDelPerfil } from "@/lib/salud/por-perfil";
import { leerQuienesEsperan } from "@/lib/cifras/servidor";
import { cifrasDeEspera, enlaceEsperan } from "@/lib/cifras";
import { avisoPidenPersona } from "@/lib/hoy/piden-persona";
import { conTope } from "@/lib/cifras/memoria";
import { contarIndicadorCompartido } from "@/lib/cifras/conteos";
import { recordatoriosDeHoyDelPerfil, SIN_TABLA } from "@/lib/recordatorios/servidor";
import { cuandoEnPalabras, estaVencido } from "@/lib/recordatorios/reglas";
import { accesosGruposHoy, esGrupoFiltrableHoy } from "@/lib/hoy/grupos-hoy";

/**
 * Tablero de «Hoy» (05/12, plan A7 + B2: «Hoy compacto»). Lee todo en una sola tanda de consultas en paralelo
 * (antes eran seis esperas una detrás de otra: la consulta a Meta, la campaña, la pausa, los agentes y la cifra
 * de los que esperan, cada una después de la anterior) y arma la pantalla con `HoyBento`. Solo lectura.
 *
 * Cifras únicas: «Responder a N» cuenta la misma lista que Resumen, Perfiles, Activos y Chats
 * (`leerQuienesEsperan`) y su botón abre exactamente esas N personas.
 */

/** Algo que el bot lleva adelante solo: «7 en charla con el bot», «127 de 192 enviados de …». */
export interface DatoDelBot {
  texto: string;
  n: number | null | undefined;
  de?: number | null;
  href: string;
}

/** Tope para la consulta a Meta del estado de las líneas: si tarda más, la línea figura «sin comprobar». */
const TOPE_META_MS = 2_500;
/** Tope de lo secundario (11/12): cifras de la semana, salud, recordatorios, campañas y conteos. Si la base tarda más,
 * esa cifra figura «—» o se omite y el tablero sale igual; la lista de quiénes esperan no tiene tope. */
const TOPE_SECUNDARIO_MS = 2_500;

export async function TableroHoy({ slug, rubroId, areas, grupo, verTodo = false, saludo }: { slug: SlugPerfil; rubroId: string; areas: string[]; grupo?: string; verTodo?: boolean; saludo: string }) {
  const s = createAdminClient();
  const ahora = new Date();
  const aqui = `/hoy?perfil=${slug}`;
  const baseCampanas = slug === "juridico" ? "/campanas" : `/panel/${slug}/campanas`;
  const hace24 = new Date(ahora.getTime() - ESPERA_CAPTADO_HORAS * 3_600_000).toISOString();
  const grupoHablando = VISTAS_CARTERA.conversaciones.grupos.find((g) => g.clave === "hablando")!;
  // 21/12 (ola 3): una sola regla para qué grupos se pueden abrir con ?grupo= (la misma que arma los enlaces).
  const conGrupo = esGrupoFiltrableHoy(grupo);
  const sinPersonas: ResumenPersonas = { conteos: { por_cerrar: null, pide_persona: null, bot_trabado: null, se_enfrio: null, no_interesado: null }, listas: {} };

  // Una sola tanda: lo que depende de otra lectura (Meta de las líneas, cifras de la campaña, citas de los
  // captados viejos) se encadena adentro de su propia promesa, sin frenar a las demás.
  // 24/12: un error de lectura es null, nunca una lista vacía («Sin línea» y «Ninguna campaña» se dicen solo si se leyó).
  const lineasP = Promise.resolve(s.from("profile_lines").select("label, credential_key, active").eq("rubro_id", rubroId).eq("active", true)).then((r) => (r.error ? null : ((r.data ?? []) as any[]).filter((l) => l.credential_key)));
  const campsP = Promise.resolve(
    s
      .from("campaigns")
      .select("id, name, status, pause_reason, proveedor, wasender_line_id" as any)
      .in("area", areas)
      .is("archived_at", null)
      .in("status", ["en_curso", "pausada"])
      .order("created_at", { ascending: false })
      .limit(5)
  ).then((r) => (r.error ? null : ((r.data ?? []) as any[])));
  const [quienes, posibles, { data: lineasWa, error: errorWasender }, personas, lineasLeidas, estados, campsLeidas, cifrasCamp, embudos, semana, saludItems, pausaGeneral, { data: agentesDelPerfil, error: errorAgentes }, recordatorios, captadosViejos, hablando, dejaron] = await Promise.all([
    leerQuienesEsperan(rubroId, areas),
    // 11/12 (velocidad): los conteos se guardan 30 s y se comparten entre instancias; lo secundario tiene tope.
    conTope(contarIndicadorCompartido(rubroId, "posible_captacion"), TOPE_SECUNDARIO_MS, null),
    (s.from("wasender_lineas" as any) as any).select("id, nombre, estado, habilitada").eq("rubro_id", rubroId).is("archivada_at", null),
    // 27/11: solo se usa con ?grupo= (el grupo elegido); sin eso no se consulta.
    // 21/12 (ola 3): si la lectura del grupo falla, la pantalla sale igual y la lista avisa (antes caía todo Hoy).
    conGrupo ? resumenPersonas(rubroId, areas).catch(() => sinPersonas) : Promise.resolve(sinPersonas),
    lineasP,
    // 05/12: con tope de 2,5 s (antes hasta 7 s por línea) y la memoria de dos minutos de siempre.
    lineasP.then((l) => (l?.length ? conTope(consultarEstadosLineas(l.map((x) => x.credential_key), { memoria: true }), TOPE_META_MS, {} as Record<string, any>) : ({} as Record<string, any>))),
    campsP,
    // 05/12: el cartel de la campaña cuenta solo las fallas de esa campaña.
    conTope(
      campsP.then(async (lista) => {
        const camp = lista?.find((c) => c.status === "en_curso") ?? lista?.[0] ?? null;
        if (!camp) return null;
        const [metricas, fallidos] = await Promise.all([getCampaignMetrics(camp.id).catch(() => null), contarFallidos24hDeCampana(camp.id).catch(() => null)]);
        return { metricas, fallidos };
      }),
      TOPE_SECUNDARIO_MS,
      null
    ),
    conTope(campsP.then((lista) => Promise.all((lista ?? []).filter((c) => c.status === "en_curso").slice(0, 3).map((c) => getCampaignFunnelCounts(s, c.id).then((e) => ({ id: c.id as string, nombre: c.name as string, e })).catch(() => null)))), TOPE_SECUNDARIO_MS, []),
    conTope(cifrasDeLaSemana(rubroId, areas, ahora), TOPE_SECUNDARIO_MS, null),
    // 22/11: la franja de estado resume lo que hoy dicen las barras de salud (cacheado un minuto).
    conTope(saludResumida().then((x) => itemsDelPerfil(x, slug)), TOPE_SECUNDARIO_MS, null),
    getAutomationPause(),
    s.from("ai_agents").select("area, active").in("area", areas),
    conTope(recordatoriosDeHoyDelPerfil(rubroId, ahora), TOPE_SECUNDARIO_MS, null),
    // 15/11: captados que esperan el llamado hace más de 24 horas y no tienen cita.
    conTope(
      Promise.resolve(s.from("opportunities").select("contact_id").eq("rubro_id", rubroId).eq("capture_state", "captado").eq("derivation_state", "no_derivado").lt("captured_at", hace24).limit(500)).then(async (r) => {
        const ids = ((r.data ?? []) as any[]).map((o) => o.contact_id).filter(Boolean) as string[];
        if (!ids.length) return 0;
        const { data } = await s.from("appointments").select("contact_id, status").in("contact_id", ids).in("area", areas).gte("starts_at", ahora.toISOString());
        const conCita = new Set(((data ?? []) as any[]).filter((c) => !/cancel/.test(String(c.status ?? ""))).map((c) => c.contact_id));
        return ids.filter((id) => !conCita.has(id)).length;
      }),
      TOPE_SECUNDARIO_MS,
      0
    ),
    conTope(contarGrupo(rubroId, areas, grupoHablando), TOPE_SECUNDARIO_MS, null),
    conTope(contarIndicadorCompartido(rubroId, "dejaron_de_responder"), TOPE_SECUNDARIO_MS, null),
  ]);

  const lineasActivas = lineasLeidas ?? [];
  const camps = campsLeidas ?? [];
  const lineasSinLeer = lineasLeidas === null || !!errorWasender;
  // 24/12: sin respuesta de Meta (o con «no se pudo comprobar»), la línea no está ni bien ni mal.
  const informeDe = (l: any) => {
    const inf = (estados as any)[l.credential_key];
    return inf && inf.estado !== "no_comprobado" ? inf : null;
  };
  const linea = lineasActivas[0] ?? null;
  const chipLinea = chipDeLineaHoy({ leidas: !!linea || !lineasSinLeer, linea, informe: linea ? informeDe(linea) : null });

  const camp = camps.find((c) => c.status === "en_curso") ?? camps[0] ?? null;
  // 12/11: una campaña «en curso» por una línea de Wasender que no puede enviar no está enviando.
  const lineasWasender = (lineasWa ?? []) as { id: string; nombre: string; estado: string | null; habilitada: boolean }[];
  const lineaDeCamp = camp?.proveedor === "wasender" ? lineasWasender.find((l) => l.id === camp.wasender_line_id) ?? null : null;
  const campFrenada = !errorWasender && camp?.status === "en_curso" && camp?.proveedor === "wasender" && (!lineaDeCamp || lineaDeCamp.estado !== "connected" || !lineaDeCamp.habilitada);
  const estadoCamp = camp
    ? estadoDeCampana({
        status: camp.status,
        pauseReason: camp.pause_reason,
        nombre: camp.name,
        frenadaPorLinea: campFrenada,
        prospectos: cifrasCamp?.metricas?.prospectos ?? 0,
        enviados: cifrasCamp?.metricas?.enviados ?? 0,
        fallidos: cifrasCamp?.metricas?.fallidos ?? 0,
        fallidos24h: cifrasCamp?.fallidos ?? 0,
      })
    : null;
  // Pausada o frenada se sabe sin las cifras; «enviando» o «con fallas», no.
  const campComprobada =
    campsLeidas !== null &&
    (camp?.status !== "en_curso" || campFrenada || (!!cifrasCamp?.metricas && cifrasCamp.fallidos !== null && !(camp.proveedor === "wasender" && errorWasender)));
  const chipCampana = {
    ...chipDeCampanaHoy({ leidas: campsLeidas !== null, nombre: camp?.name ?? null, estado: estadoCamp, comprobada: campComprobada }),
    href: camp ? `${baseCampanas}/${camp.id}` : baseCampanas,
  };

  // 22/11: por qué está parado el perfil (pausa, líneas, calidad, campañas pausadas, agente), con palabras y no con nombres internos.
  // 24/12: lo que no se pudo leer no cuenta como motivo (la pausa figura activa cuando falla su lectura).
  const pausaLeida = !pausaGeneral.readError;
  const sinLineas = lineasActivas.length === 0 && lineasWasender.length === 0;
  const motivosParo = motivosDeParo({
    pausaGeneral: { ia: pausaLeida && pausaGeneral.aiRepliesPaused, envios: pausaLeida && pausaGeneral.outboundPaused },
    lineasMeta: lineasActivas.map((l) => {
      const inf = informeDe(l);
      return { nombre: l.label, estado: inf?.estado ?? null, ok: inf ? !!inf.ok : true, etiqueta: inf?.etiqueta ?? null, calidad: inf?.calidad ?? null };
    }),
    lineasWasender: lineasWasender.map((l) => ({ nombre: l.nombre, estado: l.estado, habilitada: l.habilitada })),
    campanas: camps.map((c) => ({ id: c.id, nombre: c.name, status: c.status, pauseReason: c.pause_reason })),
    agenteActivo: !!errorAgentes || ((agentesDelPerfil ?? []) as any[]).some((a) => a.active),
  }).filter((m) => !(m.destino === "linea" && sinLineas && lineasSinLeer));

  const baseWasender = `/wasender?perfil=${slug}`;
  // 12/12: cada chip de estado lleva a donde se arregla (antes la línea y los motivos de paro no hacían nada).
  const hrefLineas = `/meta/lineas?perfil=${slug}`;
  const hrefBot = enlaceBotIa(slug, "configuracion");
  const hrefParo = (m: { destino: string; campanaId?: string }) =>
    m.destino === "pausa" ? "/configuracion#pausa" : m.destino === "linea" ? hrefLineas : m.destino === "wasender" ? baseWasender : m.destino === "agente" ? hrefBot : m.campanaId ? `${baseCampanas}/${m.campanaId}` : baseCampanas;
  const chipsWasender = lineasWasender.map((l) => ({
    tono: l.estado === "connected" ? (l.habilitada ? "verde" : "amarillo") : "rojo",
    texto: `Wasender ${l.nombre} · ${l.estado === "connected" ? (l.habilitada ? "conectada" : "conectada, envíos apagados") : "desconectada: hay que escanear el QR"}`,
    href: baseWasender,
  }));

  const elegido: GrupoPersonas | null = esGrupoFiltrableHoy(grupo) ? grupo : null;
  const accesosGrupos = accesosGruposHoy(slug, elegido);
  const filas = elegido ? personas.listas[elegido] ?? [] : [];
  const infoGrupo = elegido ? GRUPOS_PERSONAS.find((g) => g.clave === elegido)! : null;

  const descartes = quienes.descartes;
  const porMotivo = new Map<string, number>();
  for (const d of descartes) porMotivo.set(d.descarte.etiqueta, (porMotivo.get(d.descarte.etiqueta) ?? 0) + 1);
  const resumenDescartes = [...porMotivo.entries()].map(([t, n]) => `${n} ${t.toLowerCase()}`).join(", ");
  // Lo que el bot lleva adelante solo: una línea, cada dato abre su lista.
  const datosBot: DatoDelBot[] = [
    { texto: "en charla con el bot", n: hablando, href: `/conversaciones?perfil=${slug}&grupo=hablando` },
    { texto: "en seguimiento", n: dejaron, href: enlaceIndicador(slug, "dejaron_de_responder", aqui) },
    ...embudos.filter(Boolean).map((x) => ({ texto: `enviados de «${x!.nombre}»`, n: x!.e?.enviados ?? null, de: x!.e?.total ?? null, href: `${baseCampanas}/${x!.id}` })),
  ];
  const bot = datosBot.filter((d) => d.n !== null && d.n !== undefined && (d.n > 0 || d.de != null));

  // 24/12: a la vista, debajo de «Para decidir» (antes quedaba cerrado dentro de «Ver más»).
  const grupos = (
    <div className="tablero-hoy space-y-4">
      {/* 21/12 (ola 3): «Hoy» aceptaba ?grupo= pero ninguna pantalla armaba ese enlace. Cada grupo tiene ahora su
          «Ver solo este grupo»; el enlace lleva el perfil, así que solo se ven personas de este rubro. */}
      <nav aria-labelledby="hoy-grupos-t" className="d-tarjeta">
        <p id="hoy-grupos-t" className="text-sm font-semibold text-[var(--e-texto)]">
          Ver solo un grupo
        </p>
        <p className="text-sm text-[var(--e-texto-3)]">La lista se abre acá abajo, sin salir de Hoy.</p>
        <ul className="mt-3 flex flex-wrap gap-2">
          {accesosGrupos.map((g) => (
            <li key={g.clave} className="max-w-full">
              <Link
                prefetch={false}
                href={g.href}
                aria-current={g.actual ? "true" : undefined}
                title={`${g.titulo}: ${g.detalle}`}
                className={`tactil inline-flex min-h-[44px] max-w-full items-center gap-2 rounded-full border px-4 text-sm transition-transform duration-150 ease-out hover:-translate-y-0.5 active:translate-y-0 motion-reduce:transition-none motion-reduce:transform-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)] ${
                  g.actual ? "border-[var(--e-aro)] bg-[var(--e-oro-suave)] font-semibold text-[var(--e-texto)]" : "border-[var(--e-borde)] bg-[var(--e-superficie-2)] font-medium text-[var(--e-texto-2)] hover:text-[var(--e-texto)]"
                }`}
              >
                <span title={g.titulo} className="truncate">{g.titulo}</span>
                <span title={g.detalle} className="hidden truncate font-normal text-[var(--e-texto-3)] sm:inline">· {g.detalle}</span>
                <span className="sr-only">{g.actual ? " (abierto ahora)" : ": ver solo este grupo"}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {elegido && (
        <section id="hoy-lista" aria-labelledby="hoy-lista-t" className="d-tarjeta d-tarjeta--sin-relleno scroll-mt-24">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--e-borde)] px-4 py-3">
            <p id="hoy-lista-t" className="text-sm font-semibold text-[var(--e-texto)]">
              {infoGrupo!.titulo} <span className="ml-1 tabular-nums text-[var(--e-texto-3)]">{personas.conteos[elegido] ?? "—"}</span>
            </p>
            <Link prefetch={false} href={aqui} className="tactil inline-flex items-center rounded-lg text-sm font-medium text-[var(--e-texto-2)] underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]">
              Cerrar la lista
            </Link>
          </div>
          {personas.conteos[elegido] === null && filas.length === 0 ? (
            // 21/12 (ola 3): si la lectura falló, se dice; antes figuraba «Nada en este grupo» con la cifra en «—».
            <div role="alert" className="px-4 py-3 text-sm text-[var(--e-texto-2)]">
              No se pudo leer este grupo ahora. Volvé a abrirlo en un rato; nadie salió de la lista por esto.
            </div>
          ) : null}
          {filas.length === 0 && personas.conteos[elegido] === null ? null : filas.length === 0 ? (
            <Vacio titulo="Nada en este grupo por ahora" texto={`${infoGrupo!.titulo}: ${infoGrupo!.detalle}. Cuando alguien entre en este grupo, aparece acá.`} />
          ) : (
            <ul className="divide-y divide-[var(--e-borde)]">
              {filas.map((f, i) => (
                <li key={`${f.conversationId ?? f.contactId ?? i}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                  <span aria-hidden="true" className="avatar-ficha grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-semibold">
                    {iniciales(f.nombre)}
                  </span>
                  <div className="min-w-0 flex-1 basis-40">
                    <p title={f.nombre ?? "Sin nombre"} className="break-words text-sm font-semibold text-[var(--e-texto)]">{f.nombre ?? "Sin nombre"}</p>
                    <p title={`${motivoLegible(f.motivo)}${f.at ? ` · ${cuandoCorto(f.at)}` : ""}`} className="break-words text-sm text-[var(--e-texto-3)]">
                      {motivoLegible(f.motivo)}
                      {f.at ? ` · ${cuandoCorto(f.at)}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {f.conversationId && (
                      <Link prefetch={false} href={conVolver(enlaceConversacion(slug, f.conversationId), aqui)} className="pm-boton pm-boton--secundario tactil">
                        Abrir chat
                      </Link>
                    )}
                    {f.contactId && (
                      <Link prefetch={false} href={conVolver(`/ficha/${f.contactId}`, aqui)} className="tactil inline-flex items-center text-[var(--e-oro-texto)] underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]">
                        Ficha
                      </Link>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );

  const detalle = (
    <div className="tablero-hoy space-y-4">
      <h2 id="hoy-tablero" className="sr-only">
        Detalle de hoy
      </h2>
      <ul className="d-revelar flex flex-wrap gap-2" aria-label="Estado de la línea y la campaña">
        <Chip tono={chipLinea.tono} texto={chipLinea.texto} href={hrefLineas} />
        {/* 22/11: la luz late solo mientras la campaña está enviando de verdad. */}
        <Chip tono={chipCampana.tono} texto={chipCampana.texto} href={chipCampana.href} late={camp?.status === "en_curso" && campComprobada && !campFrenada} />
        {chipsWasender.map((c) => (
          <Chip key={c.texto} tono={c.tono} texto={c.texto} href={c.href} />
        ))}
      </ul>
      {motivosParo.length > 0 ? (
        <ul className="flex flex-col gap-2" aria-label="Por qué este perfil no está enviando o contestando">
          {motivosParo.map((m) => (
            <Chip key={m.texto} tono={m.tono} texto={m.texto} href={hrefParo(m)} />
          ))}
        </ul>
      ) : null}

      {/* 05/12: las colas «Atención humana» y «Captados para derivar» se archivaron (src/archivo/inicio/colas-hoy-2211.tsx):
          repetían las filas de «Para decidir», que ahora abren su lista o la resuelven en el lugar. */}

      {/* Descartes: se reconocen y no se mezclan con el trabajo. */}
      {descartes.length > 0 && (
        <div className="d-tarjeta flex-row flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 text-sm text-[var(--e-texto-2)]">
            <span className="font-semibold text-[var(--e-texto)]">
              {descartes.length} {descartes.length === 1 ? "respondió" : "respondieron"} que no {descartes.length === 1 ? "sigue" : "siguen"}
            </span>{" "}
            ({resumenDescartes}). No {descartes.length === 1 ? "cuenta" : "cuentan"} entre los que esperan respuesta.
          </p>
          <CerrarDescartes perfil={slug} cantidad={descartes.length} />
          {/* 20/12: antes de cerrar se puede ver quiénes son (cada nombre abre su chat). */}
          <details className="w-full text-sm text-[var(--e-texto-2)]">
            <summary className="tactil inline-flex cursor-pointer items-center rounded-lg underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]">
              Ver quiénes
            </summary>
            <ul className="mt-2 space-y-1">
              {descartes.map((d, i) => (
                <li key={`${d.conversationId ?? d.contactId ?? i}`}>
                  {d.conversationId ? (
                    <Link prefetch={false} href={conVolver(enlaceConversacion(slug, d.conversationId), aqui)} className="tactil inline-flex items-center underline underline-offset-2">
                      {d.nombre ?? "Sin nombre"}
                    </Link>
                  ) : (
                    d.nombre ?? "Sin nombre"
                  )}{" "}
                  · {d.descarte.etiqueta.toLowerCase()}
                </li>
              ))}
            </ul>
          </details>
        </div>
      )}

      {bot.length > 0 && (
        <div className="d-tarjeta">
          <p className="flex items-center gap-2 text-sm font-semibold text-[var(--e-texto)]">
            {/* 21/12 (ola 3): la luz queda quieta (guía §5: nada que lata mientras se lee). */}
            <Luz estado="ok" />
            Qué está haciendo el bot
          </p>
          <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-2 text-sm text-[var(--e-texto-2)]">
            {bot.map((d) => (
              <li key={d.texto} className="min-w-0">
                <Link prefetch={false} href={d.href} className="tactil inline-flex max-w-full items-baseline gap-1.5 rounded-lg underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]">
                  <span className="font-semibold tabular-nums text-[var(--e-texto)]">
                    {(d.n ?? 0).toLocaleString("es-AR")}
                    {d.de != null ? ` de ${d.de.toLocaleString("es-AR")}` : ""}
                  </span>
                  <span title={d.texto} className="truncate">{d.texto}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );

  // ---- Pantalla principal: cada cifra una vez, con su lista.
  const espera = cifrasDeEspera(quienes.lista);
  // 06/12 (revisión): «no se pudo leer» no se convierte en 0.
  const porDerivar = quienes.captadosSinDerivar;
  // 11/12: si falta la migración 0680, «Hoy» lo dice tal cual (no «no se pudo leer» ni «faltan cifras»).
  const recordatoriosSinMigracion = recordatorios === SIN_TABLA;
  const recordatoriosHoy = recordatoriosSinMigracion
    ? []
    : recordatorios
    ? recordatorios.map((r) => ({
        id: r.id,
        texto: r.texto,
        cuando: cuandoEnPalabras(new Date(r.vence_at), ahora),
        vencido: estaVencido(r, ahora),
        nombre: r.nombre ?? "Sin nombre",
        fichaHref: conVolver(`/ficha/${r.contact_id}`, aqui),
        chatHref: r.conversation_id ? conVolver(enlaceConversacion(slug, r.conversation_id), aqui) : null,
      }))
    : null;
  const sinLeer = [quienes.lista === null, quienes.captadosSinDerivar === null, posibles === null].filter(Boolean).length;
  const conteos = { esperan: espera.esperanRespuesta, porDerivar, esperanDeMas: captadosViejos, posibles: posibles ?? 0, pidenPersona: espera.pidieronPersona, recordatorios: recordatoriosHoy?.length ?? null, sinLeer };
  const salud = saludItems ? resumenSalud(saludItems) : null;
  const primero = saludItems && salud && salud.rojo > 0 ? lecturaSimple(saludItems.filter((i) => i.estado === "rojo")[0]).que : saludItems && salud && salud.amarillo > 0 ? lecturaSimple(saludItems.filter((i) => i.estado === "amarillo")[0]).que : null;
  const resultados = (ver: string) => `/resultados?perfil=${slug}&ver=${ver}&periodo=semana`;
  const cifrasSemana: CifraSemana[] = [
    { clave: "contactados", nombre: "Contactados", valor: semana?.contactados ?? null, href: resultados("contactados") },
    { clave: "escribieron", nombre: "Escribieron", valor: semana?.respondieron ?? null, href: resultados("respondieron") },
    { clave: "interesados", nombre: "Interesados", valor: semana?.oportunidades ?? null, href: resultados("oportunidades") },
    { clave: "captados", nombre: "Captados", valor: semana?.captados ?? null, href: resultados("captados") },
    { clave: "derivados", nombre: "Derivados", valor: semana?.derivados ?? null, href: resultados("derivados") },
  ];
  const franja = franjaDeEstado({
    rojos: salud?.rojo ?? 0,
    amarillos: salud?.amarillo ?? 0,
    primero,
    hrefSalud: `/salud?perfil=${encodeURIComponent(slug)}`,
    lineas: [{ tono: chipLinea.tono as any, texto: chipLinea.texto, href: hrefLineas }, ...chipsWasender.map((c) => ({ tono: c.tono as any, texto: c.texto, href: c.href }))],
    // 4/12 · auditoría: los motivos de paro iban dentro de «líneas» y la franja decía «3 líneas con problema» con una sola línea.
    paros: motivosParo.map((m) => ({ tono: m.tono as any, texto: m.texto, href: hrefParo(m) })),
    cifrasSinLeer: sinLeer + cifrasSemana.filter((c) => c.valor === null).length,
    sinComprobar: loSinComprobar({ salud: salud !== null, lineas: !lineasSinLeer && lineasActivas.every((l) => informeDe(l)), campanas: campComprobada, bot: !errorAgentes, pausa: pausaLeida }),
  });
  const decidir = filasParaDecidir({
    ...conteos,
    hrefResponder: enlaceEsperan(slug, aqui),
    sinRespuesta: quienes.lista?.filter((p) => p.sinRespuesta).length ?? 0,
    hrefDerivar: enlaceIndicador(slug, "captado_sin_derivar", aqui),
    hrefPosibles: enlaceIndicador(slug, "posible_captacion", aqui),
    campana: camp ? { texto: chipCampana.texto, href: chipCampana.href ?? baseCampanas, tono: chipCampana.tono as any } : null,
    sinLinea: !lineasSinLeer && lineasActivas.length === 0 && !lineasWasender.some((l) => l.estado === "connected" && l.habilitada) ? { href: hrefLineas } : null,
  });
  return (
    <HoyBento
      d={{
        slug,
        saludo,
        frases: frasesDeHoy(conteos),
        // 19/12 (auditoría, prioridad 5): quienes pidieron hablar con alguien, destacados. Misma lectura del rubro
        // que «Responder a N» (sin consultas nuevas); el botón abre Chats en esas mismas personas.
        pidenPersona: avisoPidenPersona({ pidieron: espera.pidieronPersona, slug }),
        decidir,
        recordatorios: recordatoriosHoy,
        recordatoriosSinMigracion,
        semana: cifrasSemana,
        franja,
        grupos,
        detalle,
        verMasAbierto: verTodo,
        cifrasSinLeer: sinLeer + (campComprobada ? 0 : 1),
      }}
    />
  );
}

function Chip({ tono, texto, href, late = false }: { tono: string; texto: string; href?: string; late?: boolean }) {
  return (
    <li className="max-w-full">
      <ChipEstado estado={estadoDeTono(tono)} texto={texto} href={href} late={late} />
    </li>
  );
}
