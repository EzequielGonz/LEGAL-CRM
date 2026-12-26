import Link from "next/link";
import { notFound } from "next/navigation";
import { perfilActivo } from "@/lib/perfil-activo";
import { requirePageSession } from "@/lib/acceso/pagina";
import { MarcoPerfil } from "@/components/perfiles/marco-perfil";
import { esSlugPerfil, type SlugPerfil } from "@/lib/marca";
import { rubroIdDe } from "@/lib/indicadores";
import { Tarjeta } from "@/components/premium";
import { Pager } from "@/components/ui/pager";
import { cuandoCorto, enlaceConversacion, iniciales } from "@/lib/cartera";
import { responsableDeCierre } from "@/lib/inbox/atencion";
import { conVolver } from "@/lib/navegacion";
import { proximosRecordatoriosDeContactos, SIN_TABLA, type Recordatorio } from "@/lib/recordatorios/servidor";
import { rotuloDeLista } from "@/lib/recordatorios/reglas";
import { TAMANO_PAGINA_CAPTADOS, TOPE_REVISION, contarPestanas, listarCaptados, listarInteresados, listarRevision, type FilaCaptado } from "@/lib/captacion/lista";
import { VISTAS_CAPTADOS, VISTA_CAPTADOS_LABEL, cifraPestana, citaCorta, textoBase, textoMotivoInteres, vistaCaptados, type VistaCaptados } from "@/lib/captacion/lista-reglas";
import { AVISO_DERIVADO, BotonDeshacer, BotonesRevision, RegionAvisosRevision, TITULO_DECIDIDAS, TITULO_REVISAR } from "@/components/captados/botones-revision";
import "../contactos.css";
import "./captados.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Captados" };

const PASTILLA = { ok: "ok", atencion: "atencion", bloqueo: "error", info: "neutro" } as const;

const EXPLICA: Record<VistaCaptados, string> = {
  captados: "Personas que pidieron o aceptaron la llamada, lo más nuevo arriba: quién cerró la captación, la frase que lo prueba, cómo va la llamada y si ya se derivó.",
  revisar: "Captados de antes de la regla nueva, sin la frase guardada. Leé el chat y decidí vos, uno por uno: nada cambia solo y todo se puede deshacer.",
  interesados: "Mostraron interés pero no pidieron la llamada (en Marketing, por ejemplo, pidieron presupuesto). No cuentan como captados.",
};

function enlace(slug: string, vista: VistaCaptados, pagina?: number): string {
  const p = new URLSearchParams({ perfil: slug });
  if (vista !== "captados") p.set("vista", vista);
  if (pagina && pagina > 1) p.set("pagina", String(pagina));
  return `/contactos/captados?${p.toString()}`;
}

/**
 * Contactos → Captados (A6, plan del 27/11): una sola lista de captados por perfil, ordenada por fecha de
 * captación, con la prueba y el estado de la llamada; «Revisar captados viejos» para que el dueño decida
 * fila por fila (con Deshacer); e «Interesados», separado de los captados.
 */
export default async function Pagina(props: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await props.searchParams;
  const sesion = await requirePageSession();
  if (!sesion.ok) return sesion.fallback;
  const perfil = await perfilActivo(typeof sp.perfil === "string" ? sp.perfil : undefined);
  const rubroId = rubroIdDe(perfil);
  if (!rubroId || !esSlugPerfil(perfil)) notFound();
  const slug: SlugPerfil = perfil;
  const vista = vistaCaptados(sp.vista);
  const pagina = Math.max(1, Number.parseInt(typeof sp.pagina === "string" ? sp.pagina : "1", 10) || 1);
  const aqui = enlace(slug, vista, pagina);
  const cifras = await contarPestanas(rubroId);

  return (
    <MarcoPerfil slug={slug}>
      <div className="ct mx-auto max-w-6xl">
        <header className="ct-encabezado">
          <h1 className="ct-titulo">Captados</h1>
          <p className="ct-bajada">Captado es quien pidió o aceptó la llamada (o que lo contacte una persona del equipo). Acá están todos los del perfil, en una sola lista.</p>
        </header>
        <nav aria-label="Vistas de captados">
          <ul className="cp-pestanas">
            {VISTAS_CAPTADOS.map((v) => (
              <li key={v}>
                <Link prefetch={false} href={enlace(slug, v)} className="cp-pestana" aria-current={v === vista ? "page" : undefined}>
                  {VISTA_CAPTADOS_LABEL[v]}
                  {cifraPestana(cifras[v], v === "revisar" ? TOPE_REVISION : undefined) ? (
                    <>
                      {" "}
                      <span className="cp-pestana__n">{cifraPestana(cifras[v], v === "revisar" ? TOPE_REVISION : undefined)}</span>
                    </>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <p className="cp-explica">{EXPLICA[vista]}</p>
        {vista === "captados" ? <VistaCaptadosLista slug={slug} rubroId={rubroId} pagina={pagina} aqui={aqui} /> : null}
        {vista === "revisar" ? <VistaRevisar slug={slug} rubroId={rubroId} aqui={aqui} /> : null}
        {vista === "interesados" ? <VistaInteresados slug={slug} rubroId={rubroId} pagina={pagina} aqui={aqui} /> : null}
      </div>
    </MarcoPerfil>
  );
}

function SinMigracion() {
  return (
    <div role="status" className="ct-vacio">
      <p className="ct-vacio__t">Falta aplicar una actualización de la base</p>
      <p>Avisá a quien mantiene el sistema: falta aplicar la migración 0670. Mientras tanto la lista muestra lo que hay, pero no se puede revisar ni ver Interesados. Nada se perdió.</p>
    </div>
  );
}

function ErrorLectura({ error, aqui }: { error: string; aqui: string }) {
  return (
    <div role="alert" className="ct-vacio">
      <p className="ct-vacio__t">No se pudo leer la lista.</p>
      <p>No es «cero»: volvé a intentar.</p>
      <Link prefetch={false} href={aqui} className="pm-boton pm-boton--primario">Reintentar</Link>
      <details className="ct-detalle">
        <summary>Ver el detalle para quien lo arregla</summary>
        <p>{error}</p>
      </details>
    </div>
  );
}

function Persona({ f }: { f: { nombre: string; area: string | null } }) {
  return (
    <div className="ct-persona">
      <span aria-hidden="true" className="ct-avatar">{iniciales(f.nombre)}</span>
      <div className="ct-persona__datos">
        <p className="ct-nombre">{f.nombre}</p>
      </div>
    </div>
  );
}

function Prueba({ f }: { f: FilaCaptado }) {
  const frase = f.cita ?? f.evidencia;
  return (
    <p className="cp-cita">
      {frase ? <q>{citaCorta(frase)}</q> : <span className="ct-tenue">Sin frase guardada</span>}
      <span className="cp-cita__base">{textoBase(f.basis)}</span>
    </p>
  );
}

/** Próximo recordatorio del captado (ola 2, 2.9): vencido en ámbar; sin recordatorio, un enlace a la ficha para anotarlo. */
function Seguimiento({ rec, ahora, ficha, nombre }: { rec: Recordatorio | null; ahora: Date; ficha: string | null; nombre: string }) {
  if (rec) {
    const r = rotuloDeLista(rec, ahora);
    return (
      <p className="ct-etapa">
        <span className={`pm-pastilla pm-pastilla--${r.vencido ? "atencion" : "neutro"}`}>
          <span className="pm-pastilla__punto" aria-hidden="true" />
          Recordatorio: {r.texto}
        </span>
      </p>
    );
  }
  if (!ficha) return null;
  return (
    <p className="ct-tenue ct-etapa">
      <Link prefetch={false} href={ficha} className="inline-flex min-h-11 items-center underline underline-offset-2">
        Anotar recordatorio<span className="ct-solo-lector"> para {nombre}</span>
      </Link>
    </p>
  );
}

function Llamada({ f }: { f: FilaCaptado }) {
  return (
    <div>
      <span className={`pm-pastilla pm-pastilla--${PASTILLA[f.llamada.tono]}`}>
        <span className="pm-pastilla__punto" aria-hidden="true" />
        {f.llamada.texto}
      </span>
      {f.llamada.cuando ? <p className="ct-tenue ct-etapa">{cuandoCorto(f.llamada.cuando)}</p> : null}
    </div>
  );
}

function Abrir({ slug, f, aqui }: { slug: SlugPerfil; f: { nombre: string; contactId: string | null; conversationId: string | null }; aqui: string }) {
  const chat = f.conversationId ? conVolver(enlaceConversacion(slug, f.conversationId), aqui) : null;
  const ficha = f.contactId ? conVolver(`/ficha/${f.contactId}`, aqui) : null;
  return (
    <>
      {chat ? (
        <Link prefetch={false} href={chat} className="pm-boton pm-boton--secundario ct-boton">
          Ver el chat<span className="ct-solo-lector"> de {f.nombre}</span>
        </Link>
      ) : null}
      {ficha ? (
        <Link prefetch={false} href={ficha} className="pm-boton pm-boton--secundario ct-boton">
          Ficha<span className="ct-solo-lector"> de {f.nombre}</span>
        </Link>
      ) : null}
    </>
  );
}

async function VistaCaptadosLista({ slug, rubroId, pagina, aqui }: { slug: SlugPerfil; rubroId: string; pagina: number; aqui: string }) {
  const { filas, total, error } = await listarCaptados(rubroId, pagina);
  if (error) return <ErrorLectura error={error} aqui={aqui} />;
  // Ola 2 (2.9): el próximo recordatorio de cada captado. Si no se puede leer, la lista sigue como estaba.
  const recs = await proximosRecordatoriosDeContactos(rubroId, filas.map((f) => f.contactId ?? "")).catch(() => null);
  const proximos = recs && recs !== SIN_TABLA ? (recs as Map<string, Recordatorio>) : null;
  const ahora = new Date();
  return (
    <section aria-labelledby="cp-resultado" className="ct-resultado">
      <h2 id="cp-resultado" className="ct-sub">{`${total.toLocaleString("es-AR")} ${total === 1 ? "captado" : "captados"}, lo más nuevo arriba`}</h2>
      {filas.length === 0 ? (
        <div className="ct-vacio">
          <p className="ct-vacio__t">Todavía no hay captados en este perfil</p>
          <p>Cuando alguien pida o acepte la llamada, aparece acá.</p>
        </div>
      ) : (
        <>
          <Tarjeta rubro={slug} como="div" className="cp-lista">
            <div className="ct-lista" role="table" aria-label="Captados">
              <div className="ct-cabeza" role="row">
                <span role="columnheader">Persona y cierre</span>
                <span role="columnheader">Qué dijo (la prueba)</span>
                <span role="columnheader">Llamada</span>
                <span role="columnheader" className="ct-der">Abrir</span>
              </div>
              {filas.map((f, i) => (
                <div key={f.id} role="row" className="ct-fila" style={{ ["--ct-orden" as string]: Math.min(i, 12) }}>
                  <div role="cell">
                    <Persona f={f} />
                    <p className="ct-tenue ct-etapa">
                      Captado {f.capturadoEn ? cuandoCorto(f.capturadoEn) : "sin fecha"} · Cerró: {responsableDeCierre(f.actor)}
                    </p>
                    <p className="ct-tenue ct-etapa">{f.derivado ? "Ya derivado" : "Por derivar"}</p>
                    <Seguimiento rec={f.contactId ? proximos?.get(f.contactId) ?? null : null} ahora={ahora} ficha={f.contactId ? conVolver(`/ficha/${f.contactId}`, aqui) : null} nombre={f.nombre} />
                  </div>
                  <div role="cell"><Prueba f={f} /></div>
                  <div role="cell"><Llamada f={f} /></div>
                  <div role="cell" className="ct-acciones-fila"><Abrir slug={slug} f={f} aqui={aqui} /></div>
                </div>
              ))}
            </div>
          </Tarjeta>
          <Pager basePath="/contactos/captados" params={{ perfil: slug }} page={pagina} pageSize={TAMANO_PAGINA_CAPTADOS} total={total} unit="captados" />
        </>
      )}
    </section>
  );
}

async function VistaRevisar({ slug, rubroId, aqui }: { slug: SlugPerfil; rubroId: string; aqui: string }) {
  const { pendientes, revisadas, migrada, error } = await listarRevision(rubroId);
  if (!migrada) return <SinMigracion />;
  if (error) return <ErrorLectura error={error} aqui={aqui} />;
  return (
    <RegionAvisosRevision>
      <section aria-labelledby={TITULO_REVISAR} className="ct-resultado">
        <h2 id={TITULO_REVISAR} tabIndex={-1} className="ct-sub cp-titulo">
          {pendientes.length === 0 ? "No quedan captados viejos por revisar" : `${pendientes.length.toLocaleString("es-AR")} por revisar`}
        </h2>
        {pendientes.length === 0 ? (
          <div className="ct-vacio">
            <p className="ct-vacio__t">Listo: todos los captados tienen su prueba o tu decisión</p>
          </div>
        ) : (
          <Tarjeta rubro={slug} como="div" className="cp-lista">
            <div className="ct-lista" role="table" aria-label="Captados viejos por revisar">
              <div className="ct-cabeza" role="row">
                <span role="columnheader">Persona y fecha</span>
                <span role="columnheader">Qué quedó anotado</span>
                <span role="columnheader">Abrir</span>
                <span role="columnheader" className="ct-der">Tu decisión</span>
              </div>
              {pendientes.map((f, i) => (
                <div key={f.id} role="row" className="ct-fila" style={{ ["--ct-orden" as string]: Math.min(i, 12) }}>
                  <div role="cell">
                    <Persona f={f} />
                    <p className="ct-tenue ct-etapa">Captado {f.capturadoEn ? cuandoCorto(f.capturadoEn) : "sin fecha"}</p>
                    {f.derivado ? (
                      <p className="cp-derivado">
                        <span className="pm-pastilla pm-pastilla--atencion">
                          <span className="pm-pastilla__punto" aria-hidden="true" />
                          Ya derivado
                        </span>
                        <span className="ct-solo-lector">. {AVISO_DERIVADO}</span>
                      </p>
                    ) : null}
                  </div>
                  <div role="cell"><Prueba f={f} /></div>
                  <div role="cell" className="ct-acciones-fila"><Abrir slug={slug} f={f} aqui={aqui} /></div>
                  <div role="cell"><BotonesRevision perfil={slug} opportunityId={f.id} nombre={f.nombre} derivado={f.derivado} /></div>
                </div>
              ))}
            </div>
          </Tarjeta>
        )}
      </section>
      {revisadas.length > 0 ? (
        <section aria-labelledby={TITULO_DECIDIDAS} className="ct-resultado cp-decididas">
          <h2 id={TITULO_DECIDIDAS} tabIndex={-1} className="ct-sub cp-titulo">Lo que ya decidiste ({revisadas.length.toLocaleString("es-AR")})</h2>
          <Tarjeta rubro={slug} como="div" className="cp-lista">
            <div className="ct-lista" role="table" aria-label="Decisiones tomadas">
              <div className="ct-cabeza" role="row">
                <span role="columnheader">Persona</span>
                <span role="columnheader">Decisión</span>
                <span role="columnheader">Cuándo</span>
                <span role="columnheader" className="ct-der">Volver atrás</span>
              </div>
              {revisadas.map((r) => (
                <div key={r.revisionId} role="row" className="ct-fila">
                  <div role="cell"><Persona f={{ nombre: r.nombre, area: null }} /></div>
                  <div role="cell">
                    <span className={`pm-pastilla pm-pastilla--${r.decision === "confirmado" ? "ok" : "neutro"}`}>
                      <span className="pm-pastilla__punto" aria-hidden="true" />
                      {r.decision === "confirmado" ? "Confirmado captado" : "Pasó a Interesado"}
                    </span>
                  </div>
                  <div role="cell" className="ct-tenue">{cuandoCorto(r.decididoEn)}</div>
                  <div role="cell" className="ct-acciones-fila"><BotonDeshacer perfil={slug} revisionId={r.revisionId} nombre={r.nombre} /></div>
                </div>
              ))}
            </div>
          </Tarjeta>
        </section>
      ) : null}
    </RegionAvisosRevision>
  );
}

async function VistaInteresados({ slug, rubroId, pagina, aqui }: { slug: SlugPerfil; rubroId: string; pagina: number; aqui: string }) {
  const { filas, total, migrada, error } = await listarInteresados(rubroId, pagina);
  if (!migrada) return <SinMigracion />;
  if (error) return <ErrorLectura error={error} aqui={aqui} />;
  return (
    <section aria-labelledby="cp-interesados" className="ct-resultado">
      <h2 id="cp-interesados" className="ct-sub">{`${total.toLocaleString("es-AR")} ${total === 1 ? "interesado" : "interesados"}`}</h2>
      {filas.length === 0 ? (
        <div className="ct-vacio">
          <p className="ct-vacio__t">No hay interesados en este perfil</p>
          <p>{slug === "marketing" ? "Cuando alguien pida presupuesto sin pedir la llamada, aparece acá." : "Aparecen los que pases desde «Revisar captados viejos»."}</p>
        </div>
      ) : (
        <>
          <Tarjeta rubro={slug} como="div" className="cp-lista">
            <div className="ct-lista" role="table" aria-label="Interesados">
              <div className="ct-cabeza" role="row">
                <span role="columnheader">Persona</span>
                <span role="columnheader">Por qué está acá</span>
                <span role="columnheader">Desde</span>
                <span role="columnheader" className="ct-der">Abrir</span>
              </div>
              {filas.map((f, i) => (
                <div key={f.id} role="row" className="ct-fila" style={{ ["--ct-orden" as string]: Math.min(i, 12) }}>
                  <div role="cell"><Persona f={f} /></div>
                  <div role="cell">
                    <span className="pm-pastilla pm-pastilla--atencion">
                      <span className="pm-pastilla__punto" aria-hidden="true" />
                      {textoMotivoInteres(f.motivo)}
                    </span>
                  </div>
                  <div role="cell" className="ct-tenue">{f.desde ? cuandoCorto(f.desde) : "—"}</div>
                  <div role="cell" className="ct-acciones-fila"><Abrir slug={slug} f={f} aqui={aqui} /></div>
                </div>
              ))}
            </div>
          </Tarjeta>
          <Pager basePath="/contactos/captados" params={{ perfil: slug, vista: "interesados" }} page={pagina} pageSize={TAMANO_PAGINA_CAPTADOS} total={total} unit="personas" />
        </>
      )}
    </section>
  );
}
