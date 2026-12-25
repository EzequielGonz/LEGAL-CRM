import type { ReactNode } from "react";
import Link from "next/link";
import { Boton } from "@/components/premium/boton";
import { Cifra } from "@/components/premium/cifra";
import { Tarjeta } from "@/components/premium/tarjeta";
import { VerMas } from "@/components/premium/ver-mas";
import { ResolverAca } from "@/components/inicio/resolver-aca";
import { ReintentarHoy } from "@/components/inicio/reintentar-hoy";
import { RecordatoriosHoy, type RecordatorioDeHoy } from "@/components/recordatorios/recordatorios-hoy";
import { Icono } from "@/components/ui/icono-seccion";
import { QueSignifica } from "@/components/ui/que-significa";
import { significaCifraHoy } from "@/lib/didactico";
import type { SlugPerfil } from "@/lib/marca";
import type { FilaDecidir, Franja } from "@/lib/hoy/resumen-hoy";
import type { AvisoPidenPersona } from "@/lib/hoy/piden-persona";

/**
 * «Hoy» compacto (05/12, plan A7 + B2). Reemplaza al bento del 22/11 (archivado en src/archivo/inicio/).
 * Orden: lo grave (si hay), el saludo en dos frases, «Para decidir» con los recordatorios del día y botones
 * que llevan a la lista de cada cifra (o la resuelven ahí mismo), una fila con las cifras de la semana,
 * cada una con su enlace y una sola vez, y el aviso de estado en una línea. Lo demás, detrás de «Ver más».
 * Es puro: recibe los datos ya leídos.
 */
export interface CifraSemana {
  clave: string;
  nombre: string;
  /** null = no se pudo leer: se muestra «—», nunca cero. */
  valor: number | null;
  href: string;
}

export interface DatosHoyBento {
  slug: SlugPerfil;
  saludo: string;
  frases: [string, string?];
  /** 19/12 (auditoría, prioridad 5): aviso destacado «Piden hablar con alguien». null = nadie lo pidió. */
  pidenPersona?: AvisoPidenPersona | null;
  decidir: FilaDecidir[];
  recordatorios: RecordatorioDeHoy[] | null;
  /** 11/12: la tabla de recordatorios todavía no existe (falta aplicar la 0680). No es «faltan cifras». */
  recordatoriosSinMigracion?: boolean;
  semana: CifraSemana[];
  franja: Franja;
  /** «Ver solo un grupo» y la lista elegida (24/12): a la vista, debajo de «Para decidir». */
  grupos: ReactNode;
  /** Lo que no entra en la pantalla principal: líneas y campaña, descartes, lo que hace el bot. */
  detalle: ReactNode;
  verMasAbierto?: boolean;
  /** Lecturas de «Para decidir» que fallaron (06/12): con alguna, no dice «Nada para decidir». */
  cifrasSinLeer?: number;
}

/** Filas visibles de «Para decidir» antes de «Ver más». */
const FILAS_VISIBLES = 5;

const ICONO_SEMANA: Record<string, string> = {
  contactados: "prospectos",
  escribieron: "consultas",
  interesados: "objetivo",
  captados: "cerrados",
  derivados: "enviar",
};

export function HoyBento({ d }: { d: DatosHoyBento }) {
  const visibles = d.decidir.slice(0, FILAS_VISIBLES);
  const resto = d.decidir.slice(FILAS_VISIBLES);
  const hayRecordatorios = (d.recordatorios?.length ?? 0) > 0;
  const sinRecordatorios = d.recordatorios === null && !d.recordatoriosSinMigracion;
  const sinFilas = d.decidir.length === 0 && !hayRecordatorios;
  // 11/12 (revisión de Dirección): si solo fallaron los recordatorios, el resto sí se comprobó.
  const sinComprobar = sinFilas && (d.cifrasSinLeer ?? 0) > 0;
  const franja = (
    <section className="hy-franja" data-estado={d.franja.estado} role={d.franja.estado === "mal" ? "alert" : "status"} aria-label="Estado del sistema">
      <span className="hy-franja__luz" aria-hidden="true" />
      <p className="hy-franja__texto">
        <strong>{d.franja.titulo}.</strong> {d.franja.detalle ?? ""}
      </p>
      {d.franja.accion && d.franja.href ? (
        <Boton href={d.franja.href} variante={d.franja.estado === "mal" ? "primario" : "secundario"}>
          {d.franja.accion}
        </Boton>
      ) : null}
    </section>
  );
  // 11/12: si la franja solo repite lo de Salud, no va: ya lo dice el aviso único de arriba de la pantalla.
  const conFranja = !d.franja.deSalud;
  const graveArriba = conFranja && d.franja.estado === "mal";
  return (
    <div className="hy-pagina">
      {graveArriba ? franja : null}

      {/* 11/12 (pedido del dueño): saludo chico, en un renglón, y sin el botón grande «Hablar con Jarvis»:
          Jarvis queda en un solo lugar, la burbuja de abajo a la derecha (y Ctrl+K). */}
      <header className="hy-encabezado hy-encabezado--chico">
        <p className="hy-saludo">
          <strong className="hy-saludo__hola">{d.saludo}.</strong> <span>{d.frases[0]}</span>
          {d.frases[1] ? <span> {d.frases[1]}</span> : null}
        </p>
      </header>

      {d.pidenPersona ? <AvisoPiden aviso={d.pidenPersona} /> : null}

      <section id="hoy-decidir" aria-labelledby="hoy-decidir-t" className="grid scroll-mt-24">
        <Tarjeta titulo={<span id="hoy-decidir-t">Para decidir</span>} nivelTitulo={2}>
          {hayRecordatorios ? (
            <div className="hy-bloque">
              <h3 className="hy-bloque__titulo">Recordatorios de hoy</h3>
              <RecordatoriosHoy perfil={d.slug} items={d.recordatorios ?? []} />
            </div>
          ) : null}
          {d.recordatoriosSinMigracion ? (
            <p className="hy-vacio" role="status">
              Los recordatorios no se pueden mostrar ahora. Avisá al equipo técnico; lo que ya cargaste no se perdió.
            </p>
          ) : null}
          {/* 21/12 (ola 3): un error con aviso y salida (guía §6), no una línea suelta.
              24/12: uno solo, que nombra todo lo que faltó leer. */}
          {sinRecordatorios || sinComprobar ? (
            <AvisoError
              texto={[sinRecordatorios ? "No se pudieron leer los recordatorios de hoy." : "", sinComprobar ? "No pude comprobar si hay algo para decidir." : ""].filter(Boolean).join(" ")}
              que={sinComprobar ? "los datos de hoy" : "los recordatorios de hoy"}
            />
          ) : null}
          {sinFilas ? (
            // 21/12 (ola 3): el vacío dice qué se comprobó y adónde seguir.
            sinComprobar ? null : (
              <div className="hy-vacio flex items-start gap-3 text-sm">
                <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[var(--e-superficie-2)] text-[var(--e-ok)] [box-shadow:inset_0_0_0_1px_var(--e-borde)]" aria-hidden="true">
                  <Icono nombre="check" className="h-4 w-4" />
                </span>
                <p className="m-0 min-w-0">
                  <strong className="font-semibold text-[var(--e-texto)]">
                    {d.recordatorios === null || d.recordatoriosSinMigracion ? "Fuera de los recordatorios, no hay nada para decidir." : "Nada para decidir ahora."}
                  </strong>{" "}
                  Nadie espera respuesta y no falta derivar a nadie. Lo que lleva el bot está en «Ver más».
                </p>
              </div>
            )
          ) : (
            <>
              <FilasDecidir filas={visibles} slug={d.slug} destacar={!graveArriba || !d.franja.href || !d.franja.accion} />
              {resto.length > 0 ? (
                <VerMas cerrado={`Ver ${resto.length === 1 ? "una más" : `${resto.length} más`}`}>
                  <FilasDecidir filas={resto} slug={d.slug} />
                </VerMas>
              ) : null}
            </>
          )}
        </Tarjeta>
      </section>

      {d.grupos}

      <section aria-labelledby="hoy-semana-t" className="hy-semana-fila">
        <h2 id="hoy-semana-t" className="hy-semana-fila__titulo">
          Esta semana
        </h2>
        <ul className="hy-cifras">
          {d.semana.map((c) => {
            // 11/12 tarde (modo didáctico): el «?» va al lado del enlace, no adentro (nada interactivo dentro de un enlace).
            const ayuda = significaCifraHoy(c.clave);
            return (
              <li key={c.clave} className="hy-cifra-caja">
                <Link prefetch={false} href={c.href} className="hy-cifra">
                  <span className="hy-cifra__nombre">
                    <Icono nombre={ICONO_SEMANA[c.clave] ?? "estadisticas"} className="h-4 w-4 shrink-0" />
                    {c.nombre}
                  </span>
                  <span className="hy-cifra__valor">{c.valor === null ? "—" : <Cifra valor={c.valor} tamano="l" duracionMs={300} />}</span>
                  <span className="hy-cifra__ver" aria-hidden="true">
                    Ver la lista <Icono nombre="flecha" className="h-4 w-4 shrink-0" />
                  </span>
                  <span className="sr-only">{c.valor === null ? " (no se pudo leer)" : ""}: ver la lista</span>
                </Link>
                {ayuda ? <QueSignifica tema={c.nombre} texto={ayuda} className="hy-cifra__ayuda" /> : null}
              </li>
            );
          })}
        </ul>
      </section>

      {conFranja && !graveArriba ? franja : null}

      <section aria-label="Más detalle de hoy">
        <VerMas cerrado="Ver más: líneas, campañas y lo que hace el bot" abierto="Ver menos" abiertoAlInicio={d.verMasAbierto}>
          <div className="hy-detalle">{d.detalle}</div>
        </VerMas>
      </section>
    </div>
  );
}

/** 21/12 (ola 3): error de «Hoy» con un solo formato: ícono, una línea y «Reintentar» (guía §3 y §6). */
function AvisoError({ texto, que }: { texto: string; que: string }) {
  return (
    <div className="mt-3 flex min-h-[44px] flex-wrap items-center gap-3 rounded-lg border border-[var(--e-borde)] bg-[var(--e-superficie-2)] px-3 py-2 text-sm text-[var(--e-texto-2)]" role="alert">
      <span className="shrink-0 text-[var(--e-error)]" aria-hidden="true">
        <Icono nombre="alerta" className="h-4 w-4" />
      </span>
      <p className="m-0 min-w-0 flex-1 basis-48 break-words">{texto}</p>
      <ReintentarHoy que={que} />
    </div>
  );
}

/**
 * 19/12 (auditoría, prioridad 5): cuántas personas pidieron hablar con alguien del equipo, arriba de «Para decidir».
 * Formato único de avisos (guía §3): marca + una línea + una acción. La cifra es lo que se ve primero. Ya están
 * dentro de «Responder a N»: el aviso las destaca, no las suma.
 */
function AvisoPiden({ aviso }: { aviso: AvisoPidenPersona }) {
  return (
    <section className="hy-piden" role="status" aria-labelledby="hoy-piden-t">
      <span className="hy-piden__cifra" aria-hidden="true">
        {aviso.cifra.toLocaleString("es-AR")}
      </span>
      <p className="hy-piden__texto">
        <strong id="hoy-piden-t">{aviso.titulo}</strong>
        <span>{aviso.detalle}</span>
      </p>
      <Boton href={aviso.href} variante="secundario">
        {aviso.boton}
        <span className="sr-only"> · {aviso.titulo}</span>
      </Boton>
    </section>
  );
}

function FilasDecidir({ filas, slug, destacar = false }: { filas: FilaDecidir[]; slug: SlugPerfil; destacar?: boolean }) {
  return (
    <ul className="hy-decidir">
      {filas.map((f, i) => (
        <li key={f.clave}>
          <span className="hy-quien">
            <strong>{f.titulo}</strong>
            <span>{f.detalle}</span>
          </span>
          {/* 11/12: una sola acción por fila. Si se puede resolver acá, el botón abre la lista debajo (con el
              enlace a la pantalla completa adentro); si no, lleva a la lista. Antes había dos casi iguales. */}
          <div className="hy-acciones">
            {f.enLugar ? (
              <ResolverAca slug={slug} clave={f.enLugar} titulo={f.titulo} hrefLista={f.href} etiqueta={f.boton} primario={destacar && i === 0} />
            ) : (
              <Boton href={f.href} variante={destacar && i === 0 ? "primario" : "secundario"}>
                {f.boton}
                <span className="sr-only"> · {f.titulo}</span>
              </Boton>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Estado de carga: el saludo y el marco se pintan enseguida; los datos llegan apenas están. */
export function EsqueletoHoyBento({ saludo }: { saludo: string }) {
  return (
    <div className="hy-pagina" role="status" aria-label="Cargando el resumen de hoy">
      <header className="hy-encabezado hy-encabezado--chico">
        <p className="hy-saludo">
          <strong className="hy-saludo__hola">{saludo}.</strong> <span>Estoy armando tu resumen de hoy.</span>
        </p>
      </header>
      <div className="d-esqueleto min-h-[220px] rounded-xl" aria-hidden="true" />
      <div className="d-esqueleto min-h-[72px] rounded-xl" aria-hidden="true" />
    </div>
  );
}
