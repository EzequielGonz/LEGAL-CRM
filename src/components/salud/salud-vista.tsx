import { titulosDeSalud } from "@/lib/salud/titulos";
import type { Falla } from "@/lib/salud/fallas";
import Link from "next/link";
import { EnlaceAvanzado } from "@/components/nivel/nivel";
import type { SlugPerfil } from "@/lib/marca";
import { resumenSalud, type ItemSalud } from "@/lib/salud";
import { itemsDelPerfil } from "@/lib/salud/por-perfil";
import { lecturaSimple } from "@/lib/salud/reglas";
import { Bento, CabezaPantalla, Estadistica, Kicker, Luz, Tarjeta, Vacio } from "@/components/ui/diseno";
import { cantidad } from "@/lib/textos/pantalla";
import { AbrirAncla } from "@/components/salud/abrir-ancla";
import { Boton, Clasico, Medidor, Tarjeta as Tarjeta2, VerMas } from "@/components/premium";

const ESTILO: Record<ItemSalud["estado"], { caja: string; punto: string; texto: string; borde: string }> = {
  rojo: { caja: "border-[var(--e-error)] bg-[var(--e-superficie)]", punto: "bg-[var(--e-error)]", texto: "Frena la operación", borde: "border-l-[var(--e-error)]" },
  amarillo: { caja: "border-[var(--e-aviso)] bg-[var(--e-superficie)]", punto: "bg-[var(--e-aviso)]", texto: "Para revisar", borde: "border-l-[var(--e-aviso)]" },
  verde: { caja: "border-[var(--e-borde)] bg-[var(--e-superficie)]", punto: "bg-[var(--e-ok)]", texto: "En orden", borde: "border-l-[var(--e-ok)]" },
};

/** 17/11: los controles de Wasender van en su propio bloque, separados de Meta. */
function esDeWasender(i: ItemSalud): boolean {
  return i.clave.startsWith("wasender_");
}

/** La presentación de Salud, separada de la lectura de datos (así se puede ver con datos de ejemplo). */
export function SaludVista({ slug, base, wasender, fallas, errores }: { slug: SlugPerfil; base: ItemSalud[]; wasender: ItemSalud[]; fallas: Falla[]; errores?: { fallas?: boolean; wasender?: boolean } }) {
  // 20/12: una lectura que falló no es «sin datos»: se avisa y se ofrece reintentar (recargar la pantalla).
  const falloFallas = !!errores?.fallas;
  const falloWasender = !!errores?.wasender;
  const sinLectura = falloFallas || falloWasender;
  const AvisoLectura = ({ texto }: { texto: string }) => (
    <div role="alert" className="pc-falla" data-estado="aviso">
      <p className="pc-falla__que">{texto}</p>
      <div className="pc-falla__fila">
        <Boton href={`/salud?perfil=${slug}`} prefetch={false}>Reintentar</Boton>
      </div>
    </div>
  );
  // 13/11 · cada rubro separado: en cada perfil, lo de todo el sistema y lo propio. Lo de otro perfil se ve en ese perfil.
  const items = itemsDelPerfil([...base, ...wasender], slug);
  const r = resumenSalud(items);
  const rojos = items.filter((i) => i.estado === "rojo");
  const amarillos = items.filter((i) => i.estado === "amarillo");
  const total = items.length;
  const enOrden = total === 0 ? 100 : Math.round((r.verde / total) * 100);
  const aRevisar = amarillos.slice(0, 3);
  // 4/12: las fallas de 24 h cuentan para los títulos y se ven en «Para revisar», no solo en «Ver más».
  const titulos = titulosDeSalud({ rojos: rojos.length, amarillos: amarillos.length, fallas: fallas.length, total, sinLectura });
  const Problema = ({ i }: { i: ItemSalud }) => {
    const l = lecturaSimple(i);
    return (
      <li className="pc-falla" data-estado={i.estado === "rojo" ? "mal" : "aviso"}>
        <p className="flex flex-wrap items-center gap-2 text-xs font-medium text-[var(--e-texto-2)]">
          <Luz estado={i.estado === "rojo" ? "mal" : "aviso"} late={i.estado === "rojo"} />
          {ESTILO[i.estado].texto} · {esDeWasender(i) ? "WhatsApp por QR (Wasender)" : "Sistema y WhatsApp oficial (Meta)"}
        </p>
        <p className="pc-falla__que">{l.que}</p>
        <div className="pc-falla__fila">
          {l.accion && l.href ? (
            <Boton href={l.href} variante={i.estado === "rojo" ? "primario" : undefined}>
              {l.accion}
            </Boton>
          ) : null}
          {l.quien === "tecnico" ? <span className="pc-nota">Lo resuelve quien administra el sistema.</span> : null}
          <EnlaceAvanzado href={`#salud-${i.clave}`} className="tactil inline-flex items-center rounded-lg px-1 text-sm font-medium text-[var(--e-oro-texto)] underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]">
            Ver detalle técnico
          </EnlaceAvanzado>
        </div>
      </li>
    );
  };
  return (
      <Clasico className="mx-auto max-w-5xl space-y-6">
        <AbrirAncla />
        <CabezaPantalla kicker="Salud del sistema" titulo={titulos.pantalla} bajada="Se actualiza cada vez que entrás." />

        {/* 22/11: lo grave va arriba y siempre a la vista (en los dos niveles), nunca detrás de «Ver más». */}
        {rojos.length > 0 ? (
          <div id="salud-simple" tabIndex={-1} className="scroll-mt-24">
          <Tarjeta2 rubro={slug} aparecer={0} className="pc-grave" titulo={rojos.length === 1 ? "Un problema frena el trabajo" : `${cantidad(rojos.length, "problema")} frenan el trabajo`} nivelTitulo={2} como="section">
            <ul className="pc-lista">
              {rojos.map((i) => (
                <Problema key={i.clave} i={i} />
              ))}
            </ul>
          </Tarjeta2>
          </div>
        ) : null}

        <div className="pc-salud">
          <Tarjeta2 rubro={slug} relieve aparecer={1} como="section">
            <div className="pc-medidor-celda">
              {total === 0 ? (
                <span role="img" aria-label="Servicios en orden: sin dato" className="grid min-h-[120px] place-items-center text-lg text-[var(--e-texto-3)]">
                  —
                </span>
              ) : (
                <Medidor valor={enOrden} sufijo="%" rubro={slug} nombre="Servicios en orden" unidad="por ciento" etiqueta="servicios en orden" />
              )}
              <p className="pc-nota">{total === 0 ? "No hay controles para este perfil." : `${r.verde} de ${total} funcionan bien`}</p>
            </div>
          </Tarjeta2>
          <Tarjeta2 rubro={slug} aparecer={2} como="section" titulo={titulos.tarjeta} nivelTitulo={2}>
            {aRevisar.length > 0 ? (
              <ul className="pc-lista">
                {aRevisar.map((i) => (
                  <Problema key={i.clave} i={i} />
                ))}
              </ul>
            ) : fallas.length === 0 ? (
              <p className="pc-nota">{titulos.vacio}</p>
            ) : null}
            {falloFallas ? <AvisoLectura texto="No pudimos leer las fallas de las últimas 24 horas. Reintentá; si sigue igual, avisá a quien administra el sistema." /> : null}
            {falloWasender ? <AvisoLectura texto="No pudimos leer las líneas de WhatsApp por QR (Wasender), así que no sabemos si alguna está caída. Reintentá." /> : null}
            {fallas.length > 0 ? (
              <ul className="pc-lista" aria-label="Fallas de las últimas 24 horas">
                {fallas.slice(0, 3).map((f) => (
                  <li key={f.clave} className="pc-falla" data-estado="aviso">
                    <p className="flex flex-wrap items-center gap-2 text-xs font-medium text-[var(--e-texto-2)]">
                      <Luz estado="aviso" />
                      Falló en las últimas 24 h · {f.alcance === "sistema" ? "de todo el sistema" : "de este perfil"}
                    </p>
                    <p className="pc-falla__que">{f.titulo}</p>
                    <div className="pc-falla__fila">
                      <Boton href={f.href}>
                        {f.accion}
                      </Boton>
                    </div>
                  </li>
                ))}
              </ul>
            ) : null}
            {fallas.length > 3 ? <p className="pc-nota mt-3">Y {cantidad(fallas.length - 3, "falla")} más en «Ver más».</p> : null}
            {amarillos.length > aRevisar.length ? <p className="pc-nota mt-3">Y {cantidad(amarillos.length - aRevisar.length, "punto")} más para revisar en «Ver más».</p> : null}
          </Tarjeta2>
        </div>

        <VerMas cerrado={`Ver más${fallas.length ? ` · ${cantidad(fallas.length, "falla")} en 24 h` : ""}`} abierto="Ver menos">
          <div className="space-y-6">
            {amarillos.length > aRevisar.length ? (
              <ul className="pc-lista">
                {amarillos.slice(aRevisar.length).map((i) => (
                  <Problema key={i.clave} i={i} />
                ))}
              </ul>
            ) : null}
            {/* Las tres cifras del tablero en una tira bento, con su luz. */}
            <Bento etiqueta="Resumen de la salud del sistema">
              <Tarjeta ancho="3" estado={r.rojo ? "mal" : "apagado"} href={r.rojo ? "#salud-simple" : undefined} etiquetaEnlace={r.rojo ? `${r.rojo} frenan la operación: ver cuáles` : undefined}>
                <div className="flex items-center gap-2"><Luz estado={r.rojo ? "mal" : "apagado"} late={r.rojo > 0} /><Kicker>Frenan</Kicker></div>
                <Estadistica etiqueta="Frenan la operación" valor={r.rojo} />
              </Tarjeta>
              <Tarjeta ancho="3" estado={r.amarillo ? "aviso" : "apagado"} href={r.amarillo ? "#salud-simple" : undefined} etiquetaEnlace={r.amarillo ? `${r.amarillo} para revisar: ver cuáles` : undefined}>
                <div className="flex items-center gap-2"><Luz estado={r.amarillo ? "aviso" : "apagado"} /><Kicker>Revisar</Kicker></div>
                <Estadistica etiqueta="Para revisar" valor={r.amarillo} />
              </Tarjeta>
              <Tarjeta ancho="3" estado="ok" href={r.verde ? "#salud-en-orden" : undefined} etiquetaEnlace={r.verde ? `${cantidad(r.verde, "control")} en orden: ver el tablero completo` : undefined}>
                <div className="flex items-center gap-2"><Luz estado="ok" /><Kicker>En orden</Kicker></div>
                <Estadistica etiqueta="Controles en orden" valor={r.verde} />
              </Tarjeta>
              <Tarjeta ancho="3" estado={fallas.length ? "mal" : "ok"} href="#fallas" etiquetaEnlace={`${cantidad(fallas.length, "falla")} del sistema en 24 horas: ver detalle`}>
                <div className="flex items-center gap-2"><Luz estado={fallas.length ? "mal" : "ok"} /><Kicker>Últimas 24 h</Kicker></div>
                <Estadistica etiqueta="Fallas del sistema" valor={fallas.length} />
              </Tarjeta>
            </Bento>

            {/* 13/11 · fallas del sistema: problemas nuestros, aparte de las incidencias de personas. */}
            <section id="fallas" aria-labelledby="salud-fallas" tabIndex={-1} className="d-tarjeta scroll-mt-24">
              <h2 id="salud-fallas" className="text-lg font-semibold text-[var(--e-texto)]">
                Fallas del sistema
              </h2>
              <p className="mt-1 text-sm text-[var(--e-texto-2)]">Cosas que fallaron de nuestro lado: mensajes que no salieron, seguimientos trabados o el bot que no pudo contestar. No son reclamos de personas.</p>
              {falloFallas ? (
                <AvisoLectura texto="No pudimos leer las fallas ahora. Reintentá; no significa que no haya." />
              ) : fallas.length === 0 ? (
                <Vacio titulo="Sin fallas en las últimas 24 horas" texto="Todos los mensajes, seguimientos y respuestas del bot salieron bien." />
              ) : (
                <ul className="mt-4 divide-y divide-[var(--e-borde)]">
                  {fallas.map((f) => (
                    <li key={f.clave} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--e-texto)] [overflow-wrap:anywhere]">{f.titulo}</p>
                        <p className="text-sm text-[var(--e-texto-2)]">{f.alcance === "sistema" ? "De todo el sistema" : "De este perfil"}</p>
                        {f.detalle?.map((d, i) => (
                          <p key={i} className="mt-1 text-sm text-[var(--e-texto-2)] [overflow-wrap:anywhere]">{d}</p>
                        ))}
                      </div>
                      <Boton href={f.href}>{f.accion}</Boton>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            {r.verde > 0 ? (
              <section id="salud-en-orden" aria-labelledby="salud-en-orden-tit" tabIndex={-1} className="d-tarjeta scroll-mt-24 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]">
                <h2 id="salud-en-orden-tit" className="text-lg font-semibold text-[var(--e-texto)]">
                  {r.verde === 1 ? "Un control en orden" : `${cantidad(r.verde, "control")} en orden`}
                </h2>
                <ul className="mt-3 space-y-1 text-sm text-[var(--e-texto-2)]">
                  {items.filter((i) => i.estado === "verde").map((i) => (
                    <li key={i.clave} className="[overflow-wrap:anywhere]">{i.titulo}</li>
                  ))}
                </ul>
                <p className="pc-nota mt-3">El detalle completo está en «Más opciones», al pie.</p>
              </section>
            ) : null}
          </div>
        </VerMas>

        {/* Avanzado: el tablero completo. 17/11: Meta y Wasender en bloques separados. */}
        {([
          ["Sistema y WhatsApp oficial (Meta)", items.filter((x) => !esDeWasender(x))],
          ["WhatsApp por QR (Wasender)", items.filter(esDeWasender)],
        ] as const).map(([tituloBloque, lista]) =>
          lista.length === 0 ? null : (
          <section key={tituloBloque} aria-label={tituloBloque} className="solo-avanzado space-y-3">
            <h2 className="text-lg font-semibold text-[var(--e-texto)]">{tituloBloque}</h2>
            <ul className="d-revelar grid gap-3 md:grid-cols-2">
              {lista.map((i) => (
            <li key={i.clave} id={`salud-${i.clave}`} tabIndex={-1} className={`rounded-xl border p-4 [box-shadow:var(--e-sombra)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)] ${ESTILO[i.estado].caja}`}>
              <p className="flex items-center gap-2 text-xs font-medium text-[var(--e-texto-2)]">
                <Luz estado={i.estado === "rojo" ? "mal" : i.estado === "amarillo" ? "aviso" : "ok"} /> {ESTILO[i.estado].texto}
              </p>
              <p className="mt-1 text-base font-semibold text-[var(--e-texto)]">{i.titulo}</p>
              <p className="mt-1 text-sm text-[var(--e-texto-2)] [overflow-wrap:anywhere]">{i.detalle}</p>
              {i.accion &&
                (i.href ? (
                  <Link prefetch={false} href={i.href} className="tactil mt-3 inline-flex items-center rounded-lg border border-[var(--e-control)] bg-[var(--e-superficie)] px-4 text-sm font-semibold text-[var(--e-texto)] transition-transform duration-150 ease-out hover:-translate-y-px motion-reduce:transition-none motion-reduce:transform-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]">
                    {i.accion}
                  </Link>
                ) : (
                  <p className="mt-3 text-sm font-semibold text-[var(--e-texto)] [overflow-wrap:anywhere]">Qué hacer: {i.accion}</p>
                ))}
            </li>
          ))}
            </ul>
          </section>
          )
        )}
      </Clasico>
  );
}
