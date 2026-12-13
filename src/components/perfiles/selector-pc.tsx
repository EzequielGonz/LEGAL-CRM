"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { PerfilStats } from "@/lib/perfiles-stats";
import type { ResumenCifras } from "@/lib/cartera-servidor";
import { marcaDe, temaDe, type SlugPerfil } from "@/lib/marca";
import { acentoTarjeta } from "@/lib/acento";
import { estiloTarjeta } from "@/lib/tarjeta-perfil";
import { enlaceDePerfil } from "@/lib/perfil-ruta";
import { LogoPerfil } from "@/components/ui/logo-perfil";
// 10/12 · retoque visual (plan C): la banda deja el «gradient mesh» (src/components/vivo/tarjeta-mesh.tsx
// queda sin enlace, archivado) y usa la paleta de la marca con letra que da AA.
import { Icono } from "@/components/ui/icono-seccion";
import { QueSignifica } from "@/components/ui/que-significa";
import { significaCifraHoy } from "@/lib/didactico";
import { enlaceEsperan } from "@/lib/cifras";
import { enlaceIndicador } from "@/lib/indicadores";
import { cantidad } from "@/lib/textos/pantalla";
import { Chip, ESTADO_CAMPANA, EditarPerfil, MenuAcciones, usePerfilesEnVivo, type MarcaTarjeta } from "@/components/perfiles/perfil-selector";

function n(v: number | null | undefined) {
  return v === null || v === undefined ? "–" : v.toLocaleString("es-AR");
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
    { href: enlaceDePerfil(slug, "estadisticas"), texto: "Historial", icono: "estadisticas" },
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
  const { perfiles, setPerfiles, aviso, avisoError, pausar, cifras: cifrasVivas } = usePerfilesEnVivo(inicial, { cifras: cifrasIniciales });
  const cifras = cifrasVivas ?? cifrasIniciales;
  const [marcas, setMarcas] = useState(marcasIniciales);
  const [editando, setEditando] = useState<string | null>(null);

  return (
    <div>
      {aviso && (
        <p role={avisoError ? "alert" : "status"} className="mx-auto mb-5 max-w-xl rounded-xl bg-white px-4 py-3 text-center text-sm text-slate-800 shadow-sm">
          {aviso}
        </p>
      )}
      <ul className="grid gap-5 lg:grid-cols-2">
        {perfiles.map((p, i) => {
          const slug = temaDe(p.slug);
          const original = marcaDe(slug);
          const m = marcas[slug] ?? { nombre: original.nombre, logo: null, acento: null };
          const estilo = (acentoTarjeta(m.acento) ?? undefined) as React.CSSProperties | undefined;
          const banda = estiloTarjeta(slug, m.acento);
          const c = cifras[p.id] ?? null;
          const b = c?.ultimaBase ?? null;
          // 06/12: si «esperan respuesta» no se pudo leer, no se dice «Todo al día».
          const pendientes = p.accion.humano === null ? null : p.accion.sin_derivar + p.accion.humano + p.accion.revision;
          const ficha = (id: string) => (slug === "juridico" ? `/prospectos/${id}` : `/ficha/${id}`);
          return (
            <li key={p.id} data-tema={slug} data-inclinar style={{ ...estilo, animationDelay: `${i * 70}ms` }} className="perfil-pc tarjeta-perfil d-tarjeta--brillo relative isolate flex flex-col overflow-hidden rounded-3xl">
              {/* Vuelta 6: luz que sigue al mouse. 10/12: banda con los colores de la marca (antes, mesh animado). */}
              <span className="vv-luz" aria-hidden="true" />
              <div
                className="vv-perfil-banda perfil-banda"
                style={{ ["--banda-a" as string]: banda.fondo, ["--banda-b" as string]: banda.fondo2, ["--banda-linea" as string]: banda.linea, ["--banda-texto" as string]: banda.texto, ["--banda-placa" as string]: banda.placa } as React.CSSProperties}
              >
                <Link href={`/panel/${slug}`} className="vv-perfil-logo" aria-label={`Entrar a ${m.nombre}`}>
                  <LogoPerfil slug={slug} src={m.logo} alt="" tamano="lg" className="perfil-pc-placa" />
                </Link>
                <span className="min-w-0">
                  <Link href={`/panel/${slug}`} className="perfil-banda__marca block truncate hover:underline">
                    {m.nombre}
                  </Link>
                  <span className="perfil-banda__bajada block truncate">{p.name}</span>
                </span>
              </div>
              <nav aria-label={`Atender en ${m.nombre}`} className="central-colas">
                <Link prefetch={false} href={enlaceEsperan(slug, "/perfiles")}>
                  <span>Responder</span><strong>{n(p.accion.humano)}</strong>
                </Link>
                <Link prefetch={false} href={`/contactos/captados?perfil=${slug}`}>
                  <span>Captados</span><strong>{n(p.agendados)}</strong>
                </Link>
                <Link prefetch={false} href={enlaceIndicador(slug, "captado_sin_derivar", "/perfiles")}>
                  <span>Por derivar</span><strong>{n(p.accion.sin_derivar)}</strong>
                </Link>
              </nav>
              <div className="flex flex-1 flex-col p-5 pt-4">
                <div className="flex items-start gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap gap-1.5">
                      {p.accion.revision > 0 && <Link className="central-revisar" prefetch={false} href={enlaceIndicador(slug, "revision_pendiente", "/perfiles")}>{n(p.accion.revision)} para revisar →</Link>}
                      {(p.recibidos24h ?? 0) > 0 && <Chip tono="info">{p.recibidos24h === 1 ? "1 persona escribió" : `${cantidad(p.recibidos24h, "persona")} escribieron`} en 24 h</Chip>}
                      {p.campana && <Chip tono={p.campana.estado === "en_curso" ? "ok" : "info"}>Campaña {ESTADO_CAMPANA[p.campana.estado] ?? p.campana.estado}</Chip>}
                      {(p.programadas ?? 0) > 0 && <Chip tono="info">{p.programadas} publicaciones programadas</Chip>}
                      {pendientes === 0 && !(p.recibidos24h ?? 0) && <Chip tono="ok">Todo al día</Chip>}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center">
                    <button type="button" onClick={() => setEditando(p.id)} aria-label={`Editar ${m.nombre}`} className="tactil grid place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900">
                      <Icono nombre="lapiz" className="h-[18px] w-[18px]" />
                    </button>
                    <MenuAcciones p={p} onPausar={() => pausar(p)} modo="pc" />
                  </div>
                </div>

                <details className="central-detalle">
                  <summary>Semana, campañas y últimos captados</summary>
                {/* Esta semana */}
                <div className="mt-5">
                  <p className="d-kicker">Esta semana</p>
                  <dl className="mt-2 grid grid-cols-4 gap-2">
                    {[
                      { t: "Escribieron", clave: "escribieron", v: c?.semana.respuestas },
                      { t: "Captados", clave: "captados", v: c?.semana.captados },
                      { t: "Citas", clave: "citas", v: c?.semana.citas },
                      { t: "Derivados", clave: "derivados", v: c?.semana.derivados },
                    ].map((x) => (
                      // 15/11: el término va antes que la cifra (dl válida); se ve igual con flex-col-reverse.
                      // 11/12 tarde: anillo fino en vez de caja de color y un «?» con qué cuenta cada cifra.
                      <div key={x.t} className="perfil-pc-cifra flex flex-col-reverse rounded-2xl px-3 py-2.5">
                        <dt className="perfil-pc-cifra__nombre text-xs text-slate-500">
                          {x.t}
                          <QueSignifica tema={x.t} texto={significaCifraHoy(x.clave) ?? ""} className="perfil-pc-cifra__ayuda" />
                        </dt>
                        <dd className="cifra-premium text-2xl font-semibold tabular-nums text-slate-950">{n(x.v)}</dd>
                      </div>
                    ))}
                  </dl>
                </div>

                {/* Última base y captados */}
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <p className="d-kicker">
                      {b?.tipo === "campana" ? (b.estado === "en_curso" ? "Campaña enviando" : b.estado === "pausada" ? "Campaña pausada" : "Última campaña") : "Última base"}
                    </p>
                    {b ? (
                      <div className="mt-2">
                        <p className="truncate text-sm font-medium text-slate-900" title={b.nombre}>
                          {b.tipo === "campana" && b.campanaId ? (
                            <Link href={enlaceDePerfil(slug, "campanas", b.campanaId)} className="hover:underline">
                              {b.nombre}
                            </Link>
                          ) : (
                            b.nombre
                          )}{" "}
                          <span className="font-normal text-slate-500">· {fechaCorta(b.fecha)}</span>
                        </p>
                        {b.tipo === "campana" && b.base && <p className="truncate text-xs text-slate-500" title={b.base}>Base: {b.base}</p>}
                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                          <div className="h-full rounded-full bg-gold-600 [html[data-modo=oscuro]_&]:bg-gold-500" style={{ width: `${porcentaje(b.contactados, b.cargados)}%` }} />
                        </div>
                        <p className="mt-1.5 text-xs text-slate-600 tabular-nums">
                          {b.tipo === "campana"
                            ? `${n(b.cargados)} destinatarios · ${n(b.contactados)} con envío · ${n(b.respondieron)} respondieron · ${n(b.captados)} cierres`
                            : `${n(b.cargados)} cargados · ${n(b.contactados)} contactados · ${n(b.respondieron)} respondieron · ${n(b.captados)} captados`}
                        </p>
                      </div>
                    ) : (
                      <p className="mt-2 text-sm text-slate-500">Todavía no hay bases cargadas.</p>
                    )}
                  </div>
                  <div>
                    <p className="d-kicker">
                      Captados <span className="font-normal normal-case tracking-normal text-slate-600">({n(p.agendados)} en total)</span>
                    </p>
                    {p.casos.length > 0 ? (
                      <ul className="mt-2 space-y-0.5">
                        {p.casos.slice(0, 3).map((x) => (
                          <li key={x.id}>
                            <Link href={ficha(x.id)} className="block min-h-[24px] truncate py-0.5 text-sm text-slate-800 hover:text-slate-950 hover:underline">
                              {x.full_name || "Sin nombre"}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-2 text-sm text-slate-500">Sin captados todavía.</p>
                    )}
                  </div>
                </div>

                </details>
                {/* Accesos */}
                <div className="mt-auto flex flex-wrap items-center gap-2 pt-5">
                  <button type="button" onClick={() => router.push(`/panel/${slug}`)} className="pm-boton">
                    Hoy <Icono nombre="flecha" className="h-4 w-4" />
                  </button>
                  {accesos(slug).map((a) => (
                    <Link key={a.href} prefetch={false} href={a.href} className="pm-boton pm-boton--fantasma pm-boton--sm">
                      <Icono nombre={a.icono} className="h-4 w-4" />
                      {a.texto}
                    </Link>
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
