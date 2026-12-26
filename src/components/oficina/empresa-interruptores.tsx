"use client";

/**
 * Interruptores por rubro de la empresa (25/12): supervisión, propuestas, salidas comerciales y publicación. Cada uno
 * dice qué frena y qué no; el texto sale de la misma lista que usa el servidor. Tocar el botón abre la confirmación:
 * recién cambia algo cuando la persona escribe el código y confirma. Al cargar, esta pantalla solo lee.
 */
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import {
  DIAS_MAXIMOS_PERMISO,
  INTERRUPTORES,
  NOMBRE_INTERRUPTOR,
  puedeVencer,
  RIESGO_INTERRUPTOR,
  textoQueFrena,
  textoQueNoFrena,
  type EstadoInterruptores,
  type Interruptor,
  type Permiso,
  type RubroInterruptores,
} from "@/lib/oficina/empresa/interruptores";

const fecha = (iso: string) => new Date(iso).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export function textoPermiso(p: Permiso): string {
  if (p.vencido) return "Vencido: no actúa";
  const base = p.prendido ? "Prendido" : "Apagado";
  return p.prendido && p.venceAt ? `${base} hasta el ${fecha(p.venceAt)}` : base;
}

interface Elegido {
  rubro: RubroInterruptores;
  interruptor: Interruptor;
  estaba: boolean;
}

export function EmpresaInterruptores({ estado, alCambiar }: { estado: EstadoInterruptores | undefined; alCambiar: (e: EstadoInterruptores) => void }) {
  const id = useId();
  const [elegido, setElegido] = useState<Elegido | null>(null);
  const [pin, setPin] = useState("");
  const [dias, setDias] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  /** El botón que abrió la confirmación: al cerrarla, el foco vuelve ahí. */
  const abrio = useRef<HTMLButtonElement | null>(null);

  // Después de dibujar: mientras se guarda el botón está deshabilitado y no recibe el foco.
  useEffect(() => {
    if (elegido || guardando || !abrio.current) return;
    abrio.current.focus();
    abrio.current = null;
  }, [elegido, guardando]);

  function abrir(e: Elegido, boton: HTMLButtonElement) {
    abrio.current = boton;
    setElegido(e);
    setPin("");
    setDias("");
    setError(null);
    setAviso(null);
  }

  async function confirmar(ev: FormEvent) {
    ev.preventDefault();
    if (!elegido) return;
    setGuardando(true);
    setError(null);
    const prender = !elegido.estaba;
    try {
      const r = await fetch("/api/oficina/empresa/interruptores", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ rubro: elegido.rubro.rubro, interruptor: elegido.interruptor, prender, estaba: elegido.estaba, dias: prender && puedeVencer(elegido.interruptor) && dias ? Number(dias) : null, pin }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j?.error ?? "No se pudo guardar.");
      alCambiar(j as EstadoInterruptores);
      setAviso(`${NOMBRE_INTERRUPTOR[elegido.interruptor]} de ${elegido.rubro.nombre}: ${prender ? "prendido" : "apagado"}.`);
      setElegido(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPin("");
      setGuardando(false);
    }
  }

  return (
    <section aria-labelledby={`${id}-t`}>
      <h3 id={`${id}-t`} className="emp-h3">
        Qué puede hacer el Cerebro en cada rubro
      </h3>
      <p className="emp-sutil emp-chico">Mirar y actuar se permiten por separado. Cada cambio pide tu código.</p>
      <ul className="emp-lista">
        {INTERRUPTORES.map((i) => (
          <li key={i} className="emp-item">
            <div className="emp-item-cab">
              <b>{NOMBRE_INTERRUPTOR[i]}</b>
              <span className="emp-etiqueta">Riesgo {RIESGO_INTERRUPTOR[i]}</span>
            </div>
            <p className="emp-chico">Apagado: {textoQueFrena(i).charAt(0).toLowerCase() + textoQueFrena(i).slice(1)}</p>
            <p className="emp-sutil emp-chico">{textoQueNoFrena(i)}</p>
          </li>
        ))}
      </ul>

      {!estado ? (
        <p className="emp-aviso emp-aviso-error">No pude leer los interruptores ahora. No sé qué tiene permitido el Cerebro: si querés frenar todos los envíos, usá la pausa general.</p>
      ) : (
        <>
          {!estado.separados ? <p className="emp-aviso">Por ahora se ven, pero no se cambian por separado: falta aplicar la migración 0722 en la base.</p> : null}
          <ul className="emp-lista">
            {estado.rubros.map((r) => {
              const p = r.permisos;
              return (
                <li key={r.rubro} className="emp-item">
                  <b>{r.nombre}</b>
                  {p.estado === "desconocido" ? (
                    <p className="emp-chico" role="alert">
                      {p.motivo} Si el Cerebro tampoco puede leerlo, no manda ni publica nada acá. Podés seguir atendiendo a mano.
                    </p>
                  ) : (
                    <div role="group" className="emp-medidores" aria-label={`Interruptores de ${r.nombre}`}>
                      {INTERRUPTORES.map((i) => (
                        <div key={i}>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={p[i].prendido}
                            aria-label={`${NOMBRE_INTERRUPTOR[i]} de ${r.nombre}`}
                            className="emp-interruptor"
                            disabled={!estado.separados || guardando}
                            onClick={(e) => abrir({ rubro: r, interruptor: i, estaba: p[i].prendido }, e.currentTarget)}
                          >
                            <span className="emp-interruptor-riel" aria-hidden="true">
                              <span />
                            </span>
                            {NOMBRE_INTERRUPTOR[i]}
                          </button>
                          <p className="emp-sutil emp-chico">
                            {textoPermiso(p[i])}
                            {i !== "supervision" && !p.supervision.prendido && p[i].prendido ? ", pero no actúa: la supervisión está apagada" : ""}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                  {elegido?.rubro.rubro === r.rubro ? (
                    <div className="emp-topes">
                      <form
                        onSubmit={(e) => void confirmar(e)}
                        onKeyDown={(e) => {
                          if (e.key !== "Escape" || guardando) return;
                          e.stopPropagation();
                          setElegido(null);
                        }}
                        aria-label="Confirmar el cambio"
                      >
                        <p className="emp-chico">
                          <b>
                            {elegido.estaba ? "Apagar" : "Prender"} «{NOMBRE_INTERRUPTOR[elegido.interruptor]}» de {r.nombre}.
                          </b>{" "}
                          {elegido.estaba ? `${textoQueFrena(elegido.interruptor)} ${textoQueNoFrena(elegido.interruptor)}` : `Deja de frenar: ${textoQueFrena(elegido.interruptor).replace(/^Frena /, "")}`}
                        </p>
                        {!elegido.estaba && puedeVencer(elegido.interruptor) ? (
                          <label>
                            Por cuántos días (vacío: sin vencimiento)
                            <input type="number" inputMode="numeric" min={1} max={DIAS_MAXIMOS_PERMISO} step={1} value={dias} onChange={(e) => setDias(e.target.value)} />
                          </label>
                        ) : null}
                        <label>
                          Tu código
                          <input type="password" inputMode="numeric" autoComplete="off" autoFocus required minLength={6} maxLength={8} value={pin} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-e` : undefined} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 8))} />
                        </label>
                        <button type="submit" className="emp-boton" disabled={guardando || pin.length < 6}>
                          {guardando ? "Guardando…" : elegido.estaba ? "Apagar" : "Prender"}
                        </button>
                        <button type="button" className="emp-boton" disabled={guardando} onClick={() => setElegido(null)}>
                          Cancelar
                        </button>
                      </form>
                      {error ? (
                        <p id={`${id}-e`} role="alert" className="emp-aviso emp-aviso-error">
                          {error}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </>
      )}
      <p role="status" aria-live="polite" className="emp-chico">
        {aviso ?? ""}
      </p>
    </section>
  );
}
