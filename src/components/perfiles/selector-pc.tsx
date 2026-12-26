"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { devolverFoco, type FocoGuardado } from "@/components/perfiles/foco-esqueleto";
import type { PerfilStats } from "@/lib/perfiles-stats";
import type { ResumenCifras } from "@/lib/cartera-servidor";
import { marcaDe, temaDe, type SlugPerfil } from "@/lib/marca";
import { estiloTarjeta } from "@/lib/tarjeta-perfil";
import { enlaceDePerfil } from "@/lib/perfil-ruta";
import { hrefDeAviso, hrefDeCifra, listaCaptados, nombreAcceso, TEXTO_NO_SE_PUDO_CONTAR, type ClaveCifraSemana } from "@/lib/perfil-accesos";
import { LogoPerfil } from "@/components/ui/logo-perfil";
// 10/12 · retoque visual (plan C): la banda deja el «gradient mesh» (src/components/vivo/tarjeta-mesh.tsx
// queda sin enlace, archivado) y usa la paleta de la marca con letra que da AA.
import { Icono } from "@/components/ui/icono-seccion";
import { QueSignifica } from "@/components/ui/que-significa";
import { significaCifraHoy } from "@/lib/didactico";
import { cantidad } from "@/lib/textos/pantalla";
import { Boton, Cifra } from "@/components/premium";
import { K } from "@/components/perfiles/clases";
import { Chip, ESTADO_CAMPANA, EditarPerfil, MenuAcciones, AvisoDatosViejos, TEXTO_FALTAN_DATOS, TEXTO_SIN_DERIVAR_SIN_DATO, usePerfilesEnVivo, type MarcaTarjeta } from "@/components/perfiles/perfil-selector";
import { conVolver } from "@/lib/navegacion";
import { faltanDatos, horaDeAntes, textoDeAntes, type CifrasEnPantalla } from "@/lib/cifras/anterior";

/** Aviso accionable de la tarjeta: lleva a la lista donde se resuelve (44 px de alto, foco visible). */
const ENLACE_CHIP = "inline-flex min-h-11 items-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]";

function n(v: number | null | undefined) {
  return v === null || v === undefined ? "—" : v.toLocaleString("es-AR");
}

function porcentaje(parte: number, total: number) {
  return total > 0 ? Math.round((parte / total) * 100) : 0;
}

function fechaCorta(iso: string) {
  return new Date(iso).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", timeZone: "America/Argentina/Buenos_Aires" });
}

/** Accesos directos de cada perfil (las páginas comunes reciben ?perfil=). */
function accesos(slug: SlugPerfil) {
  return [
    { href: `/conversaciones?perfil=${slug}`, texto: "Chats", icono: "inbox" },
    { href: `/contactos?perfil=${slug}`, texto: "Contactos", icono: "cerrados" },
    // 10/12: Jurídico lleva ?perfil=juridico (su pantalla está en la raíz y si no, el perfil activo quedaba en otro).
    { href: enlaceDePerfil(slug, "campanas"), texto: "Campañas", icono: "campanas" },
    { href: enlaceDePerfil(slug, "estadisticas"), texto: "Estadísticas", icono: "estadisticas" },
  ];
}

/**
 * Elegir perfil en la computadora (18/10, pedido de la responsable): una
 * tarjeta completa por marca sobre la pantalla oscura, con lo pendiente,
 * las cifras de la semana, la última base cargada, los últimos captados y
 * accesos directos. Lápiz (nombre, nombre interno, logo y color) y tres
 * puntos (campañas y publicaciones). Lo pendiente se actualiza solo.
 */
export function SelectorPerfilesPC({
  perfiles: inicial,
  marcas: marcasIniciales,
  cifras: cifrasIniciales,
}: {
  perfiles: PerfilStats[];
  marcas: Partial<Record<SlugPerfil, MarcaTarjeta>>;
  cifras: Record<string, ResumenCifras | null>;
}) {
  const router = useRouter();
  const { perfiles, setPerfiles, aviso, avisoError, pausar, cifras: cifrasVivas, datosViejos, reintentar, refTarjetas } = usePerfilesEnVivo(inicial, { cifras: cifrasIniciales });
  const cifras = cifrasVivas ?? cifrasIniciales;
  const [marcas, setMarcas] = useState(marcasIniciales);
  const [editando, setEditando] = useState<string | null>(null);
  // 25/12: quien navega con teclado y ya estaba en un enlace del esqueleto no pierde su lugar.
  useEffect(() => {
    const w = window as { __focoPerfil?: FocoGuardado | null };
    if (refTarjetas.current) devolverFoco(refTarjetas.current, document.activeElement, document.body, w.__focoPerfil);
    w.__focoPerfil = null;
  }, [refTarjetas]);

  return (
    <div>
      {aviso && (
        <p role={avisoError ? "alert" : "status"} className="mx-auto mb-4 flex min-h-11 max-w-xl items-center justify-center rounded-xl border border-[var(--e-borde)] bg-[var(--e-superficie)] px-4 py-3 text-center text-sm text-[var(--e-texto)] [box-shadow:var(--e-sombra)]">
          {aviso}
        </p>
      )}
      <AvisoDatosViejos texto={datosViejos} onReintentar={reintentar} />
      <ul ref={refTarjetas} className="grid gap-4 lg:grid-cols-2">
        {perfiles.map((p) => {
          const slug = temaDe(p.slug);
          const original = marcaDe(slug);
          const m = marcas[slug] ?? { nombre: original.nombre, logo: null, acento: null };
          const banda = estiloTarjeta(slug, m.acento);
          const c: CifrasEnPantalla | null = cifras[p.id] ?? null;
          const b = c?.ultimaBase ?? null;
          const desde = horaDeAntes(p, c);
          const ficha = (id: string) => (slug === "juridico" ? `/prospectos/${id}` : `/ficha/${id}`);
          return (
            <li key={p.id} data-tema={slug} className="perfil-pc tarjeta-perfil relative isolate flex flex-col overflow-hidden rounded-xl">
              <div
                className="vv-perfil-banda perfil-banda"
                style={{ ["--banda-a" as string]: banda.fondo, ["--banda-b" as string]: banda.fondo2, ["--banda-linea" as string]: banda.linea, ["--banda-texto" as string]: banda.texto, ["--banda-placa" as string]: banda.placa } as React.CSSProperties}
              >
                {/* Toda la banda abre el panel del perfil: logo, nombre y flecha son un solo enlace. */}
                <Link
                  href={`/panel/${slug}`}
                  aria-label={`Entrar a ${m.nombre}`}
                  className="group/banda -m-2 flex min-h-11 min-w-0 flex-1 items-center gap-4 rounded-lg p-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]"
                >
                  <span className="vv-perfil-logo">
                    <LogoPerfil slug={slug} src={m.logo} alt="" tamano="lg" className="perfil-pc-placa" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span title={m.nombre} className="perfil-banda__marca block break-words">{m.nombre}</span>
                    <span title={p.name} className="perfil-banda__bajada block break-words">{p.name}</span>
                  </span>
                  <Icono nombre="flecha" className="h-5 w-5 shrink-0 perfil-banda__flecha" />
                </Link>
              </div>
              <div className="flex flex-1 flex-col p-4 sm:p-6">
                {/* Marca */}
                <div className="flex items-start gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {p.accion.sin_derivar === null ? (
                        <Chip tono="info">{TEXTO_SIN_DERIVAR_SIN_DATO}</Chip>
                      ) : p.accion.sin_derivar > 0 ? (
                        <Link href={hrefDeAviso(slug, "sin_derivar")} className={ENLACE_CHIP}>
                          <Chip tono="urgente">{p.accion.sin_derivar === 1 ? "1 captado sin derivar" : `${p.accion.sin_derivar} captados sin derivar`}</Chip>
                        </Link>
                      ) : null}
                      {p.accion.humano === null ? (
                        <Chip tono="info">{TEXTO_NO_SE_PUDO_CONTAR}</Chip>
                      ) : p.accion.humano > 0 ? (
                        <Link href={hrefDeAviso(slug, "esperan")} className={ENLACE_CHIP}>
                          <Chip tono="urgente">{p.accion.humano === 1 ? "1 espera respuesta" : `${p.accion.humano} esperan respuesta`}</Chip>
                        </Link>
                      ) : null}
                      {(p.recibidos24h ?? 0) > 0 && <Chip tono="info">{p.recibidos24h === 1 ? "1 persona escribió" : `${cantidad(p.recibidos24h, "persona")} escribieron`} en 24 h</Chip>}
                      {p.campana && <Chip tono={p.campana.estado === "en_curso" ? "ok" : "info"}>Campaña {ESTADO_CAMPANA[p.campana.estado] ?? p.campana.estado}</Chip>}
                      {(p.programadas ?? 0) > 0 && <Chip tono="info">{p.programadas === 1 ? "1 publicación programada" : `${p.programadas} publicaciones programadas`}</Chip>}
                      {faltanDatos(p) && <Chip tono="info">{TEXTO_FALTAN_DATOS}</Chip>}
                      {p.alDia && <Chip tono="ok">Todo al día</Chip>}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center">
                    <button type="button" onClick={() => setEditando(p.id)} aria-label={`Editar ${m.nombre}`} className={`tactil grid place-items-center rounded-lg ${K.texto3} ${K.alPasar} ${K.foco}`}>
                      <Icono nombre="lapiz" className="h-5 w-5" />
                    </button>
                    <MenuAcciones p={p} onPausar={() => pausar(p)} modo="pc" />
                  </div>
                </div>

                {desde && <p className="mt-2 text-xs text-[var(--e-texto-2)]">{textoDeAntes(desde)}</p>}

                {/* Esta semana */}
                <div className="mt-6">
                  <p className="d-kicker">Esta semana</p>
                  {c === null && <p className="mt-1 text-xs text-[var(--e-texto-2)]">No se pudieron leer las cifras. Se vuelven a pedir solas en un minuto.</p>}
                  <dl className="perfil-pc-cifras mt-2 grid grid-cols-2 gap-2">
                    {[
                      { t: "Escribieron", clave: "escribieron" as ClaveCifraSemana, v: c?.semana.respuestas },
                      { t: "Captados", clave: "captados" as ClaveCifraSemana, v: c?.semana.captados },
                      { t: "Citas", clave: "citas" as ClaveCifraSemana, v: c?.semana.citas },
                      { t: "Derivados", clave: "derivados" as ClaveCifraSemana, v: c?.semana.derivados },
                    ].map((x) => (
                      // 15/11: el término va antes que la cifra (dl válida); se ve igual con flex-col-reverse.
                      // 11/12 tarde: anillo fino en vez de caja de color y un «?» con qué cuenta cada cifra.
                      <div key={x.t} className="perfil-pc-cifra flex min-w-0 flex-col-reverse rounded-lg px-3 py-2">
                        <dt className="perfil-pc-cifra__nombre text-xs text-[var(--e-texto-2)]">
                          {x.t}
                          <QueSignifica tema={x.t} texto={significaCifraHoy(x.clave) ?? ""} className="perfil-pc-cifra__ayuda" />
                        </dt>
                        {/* --pm-texto: la cifra toma el texto del modo (sin esto quedaba casi blanca sobre la tarjeta clara). */}
                        <dd className="font-semibold tabular-nums text-[var(--e-texto)] [--pm-texto:var(--e-texto)]">
                          {/* 20/12 (ola 2): la cifra lleva a la lista donde se resuelve (44 px, foco visible, nombre con el perfil). */}
                          <Link href={hrefDeCifra(slug, x.clave)} className="-mx-1 inline-flex min-h-11 items-center rounded-md px-1 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]">
                            {typeof x.v === "number" ? (
                              <Cifra valor={x.v} tamano="l" duracionMs={300} />
                            ) : (
                              <span className="pm-cifra pm-cifra--l">
                                <span className="pm-cifra__valor" aria-hidden="true">—</span>
                                <span className="sr-only">Sin dato</span>
                              </span>
                            )}
                            <span className="sr-only">{`, ${x.t} de ${m.nombre}: ver la lista`}</span>
                          </Link>
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>

                {/* Última base y captados */}
                <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <p className="d-kicker">
                      {b?.tipo === "campana" ? (b.estado === "en_curso" ? "Campaña enviando" : b.estado === "pausada" ? "Campaña pausada" : "Última campaña") : "Última base"}
                    </p>
                    {b ? (
                      <div className="mt-2">
                        <p className="truncate text-sm font-medium text-[var(--e-texto)]" title={b.nombre}>
                          {b.tipo === "campana" && b.campanaId ? (
                            <Link href={conVolver(enlaceDePerfil(slug, "campanas", b.campanaId), "/perfiles")} className="inline-flex min-h-11 items-center hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]">
                              {b.nombre}
                            </Link>
                          ) : (
                            <Link href={enlaceDePerfil(slug, "bases")} className="inline-flex min-h-11 items-center hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]">
                              {b.nombre}
                            </Link>
                          )}{" "}
                          <span className="font-normal text-[var(--e-texto-2)]">· {fechaCorta(b.fecha)}</span>
                        </p>
                        {b.tipo === "campana" && b.base && <p className="truncate text-xs text-[var(--e-texto-2)]" title={b.base}>Base: {b.base}</p>}
                        {b.contactados !== null && b.cargados !== null && (
                          <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--e-superficie-3)]" aria-hidden="true">
                            <div className="h-full rounded-full bg-[var(--e-oro)]" style={{ width: `${porcentaje(b.contactados, b.cargados)}%` }} />
                          </div>
                        )}
                        <p className="mt-2 text-xs text-[var(--e-texto-2)] tabular-nums">
                          {b.tipo === "campana"
                            ? `${n(b.cargados)} destinatarios · ${n(b.contactados)} con envío · ${n(b.respondieron)} respondieron · ${n(b.captados)} cierres`
                            : `${n(b.cargados)} cargados · ${n(b.contactados)} contactados · ${n(b.respondieron)} respondieron · ${n(b.captados)} captados`}
                        </p>
                      </div>
                    ) : c === null || c.ultimaBaseSinLeer ? (
                      <p className="mt-2 text-sm text-[var(--e-texto-2)]">No se pudo leer la última base. Se vuelve a pedir sola en un minuto.</p>
                    ) : (
                      <p className="mt-2 text-sm text-[var(--e-texto-2)]">
                        Todavía no hay bases cargadas.{" "}
                        <Link href={enlaceDePerfil(slug, "campanas")} className="inline-flex min-h-11 items-center font-medium text-[var(--e-oro-texto)] underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]">
                          Cargar una campaña
                        </Link>
                      </p>
                    )}
                  </div>
                  <div>
                    <p className="d-kicker">
                      Captados{" "}
                      <Link href={listaCaptados(slug)} className="-my-3 inline-flex min-h-11 items-center font-normal normal-case tracking-normal text-[var(--e-texto-2)] underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]">
                        ({n(p.agendados)} en total)
                        <span className="sr-only"> de {m.nombre}: ver la lista</span>
                      </Link>
                    </p>
                    {p.casos === null ? (
                      <p className="mt-2 text-sm text-[var(--e-texto-2)]">No se pudieron leer los últimos captados. Se vuelven a pedir solos en un minuto.</p>
                    ) : p.casos.length > 0 ? (
                      <ul className="mt-2">
                        {p.casos.slice(0, 3).map((x) => (
                          <li key={x.id}>
                            <Link href={ficha(x.id)} className="flex min-h-11 items-center text-sm text-[var(--e-texto)] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]">
                              <span title={x.full_name || "Sin nombre"} className="min-w-0 truncate">{x.full_name || "Sin nombre"}</span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-2 text-sm text-[var(--e-texto-2)]">Sin captados todavía: aparecen cuando alguien cierra una cita.</p>
                    )}
                  </div>
                </div>

                {/* Accesos */}
                <div className="mt-auto flex flex-wrap items-center gap-2 pt-6">
                  <Boton href={`/panel/${slug}`} variante="primario" etiqueta={nombreAcceso("Entrar al panel", m.nombre)} icono={<Icono nombre="flecha" className="h-4 w-4" />}>
                    Entrar al panel
                  </Boton>
                  {accesos(slug).map((a) => (
                    <Boton key={a.href} href={a.href} etiqueta={nombreAcceso(a.texto, m.nombre)} icono={<Icono nombre={a.icono} className="h-4 w-4" />}>
                      {a.texto}
                    </Boton>
                  ))}
                </div>
              </div>
              {editando === p.id && (
                <EditarPerfil
                  p={p}
                  marca={m}
                  onCerrar={() => setEditando(null)}
                  onGuardado={(nueva, interno) => {
                    setMarcas((x) => ({ ...x, [slug]: nueva }));
                    setPerfiles((ps) => ps.map((y) => (y.id === p.id ? { ...y, name: interno || y.name } : y)));
                    router.refresh();
                  }}
                />
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
