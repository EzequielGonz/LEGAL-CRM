"use client";

/**
 * Tablero «Empresa» de la Oficina (11/12): el Director, los pisos y qué hace cada agente ahora, la
 * cola, el gasto del día y del mes contra el tope, los informes para el dueño (con Deshacer) y la Bitácora del
 * Director. Con el interruptor «Empresa encendida/apagada» (arranca apagada; solo maneja el trabajo de
 * los agentes, no los envíos del motor automático), los interruptores por rubro (25/12), el botón «Correr un turno ahora» y los topes. La
 * escena 3D del edificio lee el mismo estado (`EstadoEmpresa`).
 */
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ESTADOS_SIN_DATO, EXPLICACION_ESTADO_TAREA, TEXTO_ESTADO_TAREA, type AgenteEmpresa, type EstadoEmpresa } from "@/lib/oficina/empresa/tipos";
import type { PreviaLatido } from "@/lib/cerebro/manos/reserva";
import { EmpresaInterruptores } from "@/components/oficina/empresa-interruptores";
import type { CupoEvaluado } from "@/lib/oficina/empresa/presupuesto";
import { InformeEmpresa } from "@/components/oficina/informe-empresa";
import { pedirConfirmacion, type OpcionesConfirmacion } from "@/components/ui/dialogo-confirmar";

const ZONA = "America/Argentina/Buenos_Aires";
const REFRESCO_MS = 20_000;

function usd(v: number): string {
  const d = v > 0 && v < 0.01 ? 4 : 2;
  return `USD ${new Intl.NumberFormat("es-AR", { minimumFractionDigits: d, maximumFractionDigits: d }).format(v)}`;
}

function hora(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("es-AR", { timeZone: ZONA, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

/** Aviso al prender o apagar. El interruptor no toca los envíos del motor automático. */
export function textoInterruptor(encendida: boolean, horario: string): string {
  return encendida
    ? `Empresa encendida: los agentes trabajan solos ${horario.charAt(0).toLowerCase()}${horario.slice(1)}.`
    : "Empresa apagada: los agentes no trabajan solos. Esto no frena las campañas ni los recontactos automáticos.";
}

/** El botón corre la rutina completa, con envíos reales (`latidoDelCerebro`), no solo el turno de los agentes. */
export const CONFIRMAR_TURNO: OpcionesConfirmacion = {
  titulo: "¿Correr un turno ahora?",
  texto:
    "Corre la rutina completa. En los rubros con permiso puede mandar campañas y recontactos a personas reales y publicar en redes. Para el bot solo deja propuestas: no lo cambia. Si hay algo para mandar o publicar, antes te muestro a cuántas personas y por qué línea.\n\nLas campañas y los recontactos se lanzan de lunes a sábado, de 9 a 20. Una vez lanzados, los mensajes salen de a poco, de 8 a 21, y pueden seguir otro día. Con «Envíos automáticos» en pausa no sale ninguno.",
  confirmar: "Correr el turno",
  peligro: true,
};

/** Sin el OK de la persona no se llama a nada. */
export async function correrConPermiso(correr: () => Promise<void>, confirmar: (o: OpcionesConfirmacion) => Promise<boolean> = pedirConfirmacion): Promise<void> {
  if (await confirmar(CONFIRMAR_TURNO)) await correr();
}

/** Segunda confirmación: destino, línea, cantidad y costo de lo que saldría. Si algo cambia, el servidor la vuelve a pedir. */
export function confirmarSalidas(previa: PreviaLatido): OpcionesConfirmacion {
  const filas = previa.salidas.map((s) => `${s.titulo}. ${s.linea ? `Línea «${s.linea}», hasta ${s.cantidad} ${s.cantidad === 1 ? "persona" : "personas"}. ` : ""}${s.nota}`);
  return { titulo: "Esto es lo que saldría ahora", texto: `${filas.join("\n\n")}\n\nLa confirmación vale 10 minutos y solo para estas cifras.`, confirmar: "Sí, que salga", peligro: true };
}

/**
 * Pide el turno. Si el servidor contesta que hay salidas para confirmar, las muestra y vuelve a pedir con esa
 * confirmación. null = la persona canceló y no salió nada.
 */
export async function pedirTurno(confirmar: (o: OpcionesConfirmacion) => Promise<boolean> = pedirConfirmacion, buscar: typeof fetch = fetch): Promise<any | null> {
  let confirmacion: { huella: string; venceAt: string } | null = null;
  for (let vuelta = 0; vuelta < 4; vuelta++) {
    const r: Response = await buscar("/api/oficina/empresa/latido", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ confirmacion }) });
    const j: any = await r.json().catch(() => ({}));
    if (r.status === 409 && j?.necesitaConfirmacion && j.previa) {
      if (!(await confirmar(confirmarSalidas(j.previa as PreviaLatido)))) return null;
      confirmacion = { huella: j.previa.huella, venceAt: j.previa.venceAt };
      continue;
    }
    if (!r.ok) throw new Error(j?.error ?? "No se pudo correr el turno.");
    return j;
  }
  throw new Error("Las cifras cambiaron varias veces mientras confirmabas: no salió nada. Probá en un rato.");
}

const TEXTO_AGENTE: Record<AgenteEmpresa["estado"], string> = { trabajando: "Trabajando", listo: "Entregó", en_cola: "Le toca", libre: "Libre" };
const TIPO_BITACORA: Record<string, string> = {
  decision: "Decisión",
  asignacion: "Asignó",
  produccion: "Produjo",
  revision: "Revisión",
  entrega: "Entrega",
  aviso: "Aviso",
  corte: "Corte",
  pausa: "Pausa",
  turno: "Turno",
  config: "Cambio",
  error: "Problema",
  archivo: "Archivó",
};

function Medidor({ c, nombre, total }: { c: CupoEvaluado; nombre: string; total: number }) {
  const dia = Math.min(100, Math.round(c.fraccionDia * 100));
  const mes = Math.min(100, Math.round(c.fraccionMes * 100));
  return (
    <div className="emp-medidor" data-estado={c.estado}>
      <div className="emp-medidor-cab">
        <b>{nombre}</b>
        <span>
          tope {usd(c.mensualUsd)} por mes de los {usd(total)}
        </span>
      </div>
      <p className="emp-medidor-linea">
        Hoy {usd(c.diaUsd)} de {usd(c.cupoDiaUsd)}
      </p>
      <div className="emp-barra" role="progressbar" aria-label={`${nombre}: gasto de hoy contra el cupo del día`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={dia} aria-valuetext={`${dia} %`}>
        <i style={{ width: `${dia}%` }} />
      </div>
      <p className="emp-medidor-linea">
        Mes {usd(c.mesUsd)} de {usd(c.mensualUsd)}
      </p>
      <div className="emp-barra" role="progressbar" aria-label={`${nombre}: gasto del mes contra el tope`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={mes} aria-valuetext={`${mes} %`}>
        <i style={{ width: `${mes}%` }} />
      </div>
      {c.motivo ? <p className="emp-medidor-aviso">{c.motivo}</p> : null}
    </div>
  );
}

export function EmpresaTablero({ inicial }: { inicial: EstadoEmpresa }) {
  const [estado, setEstado] = useState<EstadoEmpresa>(inicial);
  const [ocupado, setOcupado] = useState<null | "interruptor" | "turno" | "topes">(null);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [topes, setTopes] = useState(() => ({ ...inicial.topes }));
  const vivo = useRef(true);

  const refrescar = useCallback(async () => {
    try {
      const r = await fetch("/api/oficina/empresa", { cache: "no-store" });
      if (!r.ok) return;
      const nuevo = (await r.json()) as EstadoEmpresa;
      if (vivo.current) setEstado(nuevo);
    } catch {
      /* sin red: queda lo último que se vio */
    }
  }, []);

  useEffect(() => {
    vivo.current = true;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") void refrescar();
    }, REFRESCO_MS);
    return () => {
      vivo.current = false;
      window.clearInterval(id);
    };
  }, [refrescar]);

  async function cambiar(cuerpo: Record<string, unknown>, que: "interruptor" | "topes") {
    setOcupado(que);
    setError(null);
    setMensaje(null);
    try {
      const r = await fetch("/api/oficina/empresa", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpo) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j?.error ?? "No se pudo guardar.");
      const nuevo = j as EstadoEmpresa;
      setEstado(nuevo);
      setTopes({ ...nuevo.topes });
      setMensaje(que === "topes" ? "Topes guardados." : textoInterruptor(nuevo.encendida, nuevo.horario.texto));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(null);
    }
  }

  async function correrTurno() {
    setOcupado("turno");
    setError(null);
    setMensaje("Corriendo un turno… puede tardar hasta 4 minutos. Podés seguir usando el panel.");
    try {
      const j = await pedirTurno();
      if (!j) {
        setMensaje("Cancelado: no salió nada.");
        return;
      }
      const cerebro = typeof j.cerebro?.resumen === "string" ? ` Cerebro: ${j.cerebro.resumen}` : "";
      setMensaje(`${j.corrio ? `Turno terminado: ${j.asignadas} asignadas y ${j.entregadas} entregadas al comité de auditoría (${usd((j.gastoUsd?.gemini ?? 0) + (j.gastoUsd?.claude ?? 0))}).${j.motivo ? ` ${j.motivo}` : ""}` : `No corrió: ${j.motivo}`}${cerebro}`);
      await refrescar();
    } catch (e) {
      setMensaje(null);
      setError((e as Error).message);
    } finally {
      setOcupado(null);
    }
  }

  const sinBase = !estado.migracionAplicada;
  const bots = estado.gasto.pausaBots;
  const frenos = sinBase ? [] : estado.frenos;

  return (
    <section className="emp" aria-labelledby="emp-titulo">
      <header className="emp-cab">
        <div>
          <p className="emp-pildora">La empresa</p>
          <h2 id="emp-titulo" className="emp-titulo">
            Un edificio de agentes que mejora el panel <em>por turnos</em>
          </h2>
          <p className="emp-bajada">
            El Director elige qué hacer en cada turno, con presupuesto antes de arrancar. Cada trabajo lo revisa otro agente y lo vota el comité de auditoría (calidad, riesgo y marca; dos de tres). Lo aprobado lo ejecuta su mano dentro del arnés; a vos te llega el informe y lo podés deshacer.
          </p>
        </div>
        <div className="emp-controles">
          <button
            type="button"
            role="switch"
            aria-checked={estado.encendida}
            className="emp-interruptor"
            disabled={sinBase || ocupado !== null}
            onClick={() => void cambiar({ encendida: !estado.encendida }, "interruptor")}
          >
            <span className="emp-interruptor-riel" aria-hidden="true">
              <span />
            </span>
            {estado.sinLeer ? "Empresa: sin dato" : estado.encendida ? "Empresa encendida" : "Empresa apagada"}
          </button>
          <button type="button" className="emp-boton" disabled={sinBase || ocupado !== null} onClick={() => void correrConPermiso(correrTurno)}>
            {ocupado === "turno" ? "Corriendo un turno…" : "Correr un turno ahora"}
          </button>
          <p className="emp-horario">
            {estado.horario.texto}.{" "}
            {estado.sinLeer ? "No pude leer si está encendida." : estado.encendida && estado.horario.proximo ? `Próximo turno: ${hora(estado.horario.proximo)}.` : "Apagada: los agentes solo trabajan con el botón."}
          </p>
        </div>
      </header>

      <div className="emp-avisos">
        <p className="emp-aviso">
          Apagar la Empresa no frena los envíos. Prendida o apagada, el motor automático lanza campañas y recontactos de lunes a sábado, desde las 9, en los rubros con permiso. Lo que frena los envíos es pausar «Envíos automáticos» en la{" "}
          <Link href="/configuracion#pausa" prefetch={false} className="emp-enlace">
            pausa general
          </Link>
          .
        </p>
        <p className="emp-aviso">
          El reloj de campañas despierta al Cerebro cada media hora, antes del turno de la Oficina. Por eso puede lanzar campañas, recontactos y publicaciones aunque la Empresa esté apagada, en los rubros que lo tengan permitido más abajo.
        </p>
        {frenos === undefined ? <p className="emp-aviso emp-aviso-error">No pude leer por qué está frenada la Oficina, si es que lo está.</p> : null}
        {frenos?.length ? (
          <div className="emp-aviso">
            <b>Qué frena o limita a los agentes ahora</b>
            <ul>
              {frenos.map((f) => (
                <li key={f.motivo}>
                  {f.motivo} Se libera: {f.seLibera.charAt(0).toLowerCase() + f.seLibera.slice(1)}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      <EmpresaInterruptores estado={estado.interruptores} alCambiar={(interruptores) => setEstado((e) => ({ ...e, interruptores }))} />

      <div aria-live="polite" className="emp-avisos">
        {estado.sinLeer ? <p className="emp-aviso emp-aviso-error">No pude leer la Empresa ahora: lo de abajo puede faltar. Recargá en un rato.</p> : null}
        {sinBase && !estado.sinLeer ? <p className="emp-aviso">Falta aplicar la migración 0705 en la base (la aplican los dueños). Hasta entonces la empresa no trabaja.</p> : null}
        {error ? <p className="emp-aviso emp-aviso-error">{error}</p> : null}
        {mensaje ? <p className="emp-aviso emp-aviso-ok">{mensaje}</p> : null}
        {estado.avisos.map((a) => (
          <p key={a} className="emp-aviso">
            {a}
          </p>
        ))}
      </div>

      <div className="emp-director">
        <span className="emp-punto" data-estado={estado.director.ahora.startsWith("Eligiendo") ? "trabajando" : "libre"} aria-hidden="true" />
        <div>
          <b>Director</b> — {estado.director.ahora}.
          {estado.director.ultimoTurno ? (
            <span className="emp-sutil">
              {" "}
              Último turno: {hora(estado.director.ultimoTurno.at)}, {estado.director.ultimoTurno.entregadas} entregadas{estado.director.ultimoTurno.motivo ? ` · ${estado.director.ultimoTurno.motivo}` : ""}.
            </span>
          ) : (
            <span className="emp-sutil"> Todavía no corrió ningún turno.</span>
          )}
        </div>
      </div>

      <div className="emp-grilla">
        <div className="emp-col">
          <h3 className="emp-h3">Los pisos y qué hace cada uno ahora</h3>
          <ol className="emp-pisos">
            {estado.pisos.map((p) => (
              <li key={p.id} className="emp-piso">
                <div className="emp-piso-cab">
                  <span className="emp-piso-num" aria-label={`Piso ${p.numero}`}>
                    {p.numero}
                  </span>
                  <div>
                    <b>{p.nombre}</b>
                    <span className="emp-sutil"> · {p.trabajando} trabajando{p.enCola ? ` · ${p.enCola} en la cola` : ""}</span>
                    <p className="emp-piso-bajada">{p.bajada}</p>
                  </div>
                </div>
                <ul className="emp-agentes">
                  {p.agentes.map((a) => (
                    <li key={a.id} className="emp-agente" data-estado={a.estado}>
                      <span className="emp-punto" data-estado={a.estado} aria-hidden="true" />
                      <span className="emp-agente-nombre">
                        {a.oficio}
                        {a.jefe ? <span className="emp-jefe">jefe</span> : null}
                      </span>
                      <span className="emp-agente-ahora">
                        <span className="emp-oculto">{TEXTO_AGENTE[a.estado]}: </span>
                        {a.ahora}
                      </span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </div>

        <div className="emp-col">
          <h3 className="emp-h3">Gasto contra el tope</h3>
          <p className="emp-sutil emp-chico">Los bots de WhatsApp van primero: la empresa usa solo su parte y se corta sola al llegar al cupo del día (mensual ÷ 30).</p>
          <div className="emp-medidores">
            <Medidor c={estado.gasto.gemini} nombre="Gemini" total={30} />
            <Medidor c={estado.gasto.claude} nombre="Claude" total={100} />
          </div>
          <p className={`emp-bots${bots.pausada ? " emp-bots-pausa" : ""}`}>
            {bots.fraccion === null ? "No pude medir el gasto de los bots: la empresa no trabaja por las dudas." : `Los bots usaron el ${Math.round(bots.fraccion * 100)} % de Gemini del mes. Si llegan al 70 %, la empresa se pausa sola.`}
          </p>

          <details className="emp-topes">
            <summary>Cambiar los topes</summary>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void cambiar({ topes }, "topes");
              }}
            >
              <label>
                Gemini por mes (USD, máximo 30)
                <input type="number" inputMode="decimal" min={0} max={30} step={0.5} value={topes.geminiMensualUsd} onChange={(e) => setTopes({ ...topes, geminiMensualUsd: Number(e.target.value) })} />
              </label>
              <label>
                Claude por mes (USD, máximo 100)
                <input type="number" inputMode="decimal" min={0} max={100} step={1} value={topes.claudeMensualUsd} onChange={(e) => setTopes({ ...topes, claudeMensualUsd: Number(e.target.value) })} />
              </label>
              <label>
                Tope por tarea (USD)
                <input type="number" inputMode="decimal" min={0.01} max={2} step={0.05} value={topes.topeTareaUsd} onChange={(e) => setTopes({ ...topes, topeTareaUsd: Number(e.target.value) })} />
              </label>
              <label>
                Tareas por turno
                <input type="number" inputMode="numeric" min={1} max={5} step={1} value={topes.tareasPorTurno} onChange={(e) => setTopes({ ...topes, tareasPorTurno: Number(e.target.value) })} />
              </label>
              <button type="submit" className="emp-boton" disabled={sinBase || ocupado !== null}>
                {ocupado === "topes" ? "Guardando…" : "Guardar topes"}
              </button>
            </form>
          </details>

          <h3 className="emp-h3">Cola ({estado.cola.length})</h3>
          {estado.cola.length === 0 ? (
            <p className="emp-sutil">La cola está vacía. En el próximo turno el Director busca trabajo en las auditorías, la Salud, la Oficina, los pendientes, las métricas y los errores.</p>
          ) : (
            <ul className="emp-lista">
              {estado.cola.map((t) => (
                <li key={t.id} className="emp-item">
                  <div className="emp-item-cab">
                    <b>{t.titulo}</b>
                    <span className="emp-etiqueta" data-estado={t.estado}>
                      {t.estadoTexto}
                    </span>
                  </div>
                  <p className="emp-sutil emp-chico">
                    {t.pisoNombre} · {t.rubroNombre} · {t.tipoNombre} · hace {t.productor}, revisa {t.revisor} · presupuesto {usd(t.presupuestoUsd)}
                  </p>
                  {t.motivo ? <p className="emp-chico">{t.motivo}</p> : t.estado === "trabada" ? <p className="emp-chico">No quedó anotado por qué se trabó.</p> : null}
                </li>
              ))}
            </ul>
          )}

          <details className="emp-topes">
            <summary>Qué quiere decir cada estado</summary>
            <ul className="emp-chico">
              {(Object.keys(EXPLICACION_ESTADO_TAREA) as (keyof typeof EXPLICACION_ESTADO_TAREA)[]).map((e) => (
                <li key={e}>
                  <b>{TEXTO_ESTADO_TAREA[e]}:</b> {EXPLICACION_ESTADO_TAREA[e]}.
                </li>
              ))}
            </ul>
            <p className="emp-sutil emp-chico">{ESTADOS_SIN_DATO}</p>
          </details>

          <h3 className="emp-h3">Informe para el dueño ({estado.entregas.length})</h3>
          {estado.entregas.length === 0 ? (
            <p className="emp-sutil">No hay informes nuevos.</p>
          ) : (
            <ul className="emp-lista">
              {estado.entregas.map((e) => (
                <li key={e.bandejaId} className="emp-item">
                  <div className="emp-item-cab">
                    <b>{e.titulo}</b>
                    <span className="emp-sutil emp-chico">{usd(e.costoUsd)}</span>
                  </div>
                  <p className="emp-sutil emp-chico">
                    Hizo {e.productor} · revisó {e.revisor} · {hora(e.at)}
                  </p>
                </li>
              ))}
            </ul>
          )}
          <p className="emp-chico">
            <Link href="/bandeja" prefetch={false} className="emp-enlace">
              Ver en la Bandeja
            </Link>
          </p>
          <InformeEmpresa />
        <div className="emp-bitacora">
          <h3 className="emp-h3">Bitácora del Director</h3>
          {estado.bitacora.length === 0 ? (
            <p className="emp-sutil">Todavía no hay nada anotado.</p>
          ) : (
            <ol className="emp-lista">
              {estado.bitacora.map((b) => (
                <li key={b.id} className="emp-bit">
                  <time dateTime={b.at}>{hora(b.at)}</time>
                  <span className="emp-etiqueta" data-tipo={b.tipo}>
                    {TIPO_BITACORA[b.tipo] ?? b.tipo}
                  </span>
                  <span className="emp-bit-texto">
                    {b.texto}
                    {b.costoUsd > 0 ? <span className="emp-sutil"> ({usd(b.costoUsd)})</span> : null}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
        </div>
      </div>
    </section>
  );
}
