"use client";
/**
 * Inicio de la pantalla Claude (12/12, `cerebro/diseno-claude-inicio.md`): arriba la fecha, el
 * saludo y si Claude está disponible; abajo los atajos y «Seguí donde lo dejaste» con lo último de
 * la bitácora común del Cerebro. La caja va entre las dos partes y la pone quien las usa (el chat o
 * el agente), así hay una sola caja en pantalla.
 */
import { destinoDeEntrada, type EntradaInicio } from "@/lib/claude/inicio";

export type EstadoDisponible = { tipo: "ok" | "aviso" | "error"; texto: string };

export function InicioArriba({ fecha, saludo, disponible }: { fecha: string; saludo: string; disponible: EstadoDisponible | null }) {
  return (
    <header className="cl-inicio-cab">
      <p className="cl-inicio-fecha">{fecha || " "}</p>
      <h2 className="cl-inicio-saludo">{saludo}</h2>
      {disponible ? (
        <p className={`cl-inicio-estado cl-inicio-estado-${disponible.tipo}`} role={disponible.tipo === "ok" ? undefined : "status"}>
          <span className="cl-punto" aria-hidden="true" />
          {disponible.texto}
        </p>
      ) : null}
    </header>
  );
}

export type Atajo = "quePasoHoy" | "queFalta" | "retomar" | "nuevo";
const ATAJOS: { id: Atajo; texto: string; ayuda: string }[] = [
  { id: "quePasoHoy", texto: "Qué pasó hoy", ayuda: "Resumen del día por perfil, en el chat (solo lectura)" },
  { id: "queFalta", texto: "Qué falta", ayuda: "Pendientes ordenados por prioridad, en el chat (solo lectura)" },
  { id: "retomar", texto: "Seguí la última tarea", ayuda: "Abre lo último de la bitácora donde quedó" },
  { id: "nuevo", texto: "Nuevo chat", ayuda: "Conversación en blanco (Ctrl + Mayús + O)" },
];

export function InicioAbajo({
  entradas,
  disponible,
  aviso,
  perfilNombre,
  ocupado,
  alAtajo,
  alEntrada,
}: {
  entradas: EntradaInicio[];
  disponible: boolean;
  aviso: string | null;
  /** Perfil elegido en la barra (null: General del panel). */
  perfilNombre: string | null;
  ocupado: boolean;
  alAtajo: (a: Atajo) => void;
  alEntrada: (e: EntradaInicio) => void;
}) {
  const lista = entradas.slice(0, 6);
  return (
    <div className="cl-inicio-abajo">
      <ul className="cl-atajos-inicio" aria-label="Atajos">
        {ATAJOS.map((a) => (
          <li key={a.id}>
            <button type="button" className="cl-atajo" disabled={ocupado && a.id !== "nuevo"} title={a.ayuda} onClick={() => alAtajo(a.id)}>
              {a.texto}
            </button>
          </li>
        ))}
      </ul>

      <section className="cl-seguir" aria-labelledby="cl-seguir-t">
        <h2 id="cl-seguir-t" className="cl-seccion-titulo">
          Seguí donde lo dejaste{perfilNombre ? ` · ${perfilNombre}` : ""}
        </h2>
        {!disponible ? (
          <p className="cl-nota">{aviso ?? "La bitácora del Cerebro no respondió."} Lo demás funciona igual.</p>
        ) : lista.length === 0 ? (
          <p className="cl-nota">
            {perfilNombre ? `Todavía no hay nada de ${perfilNombre} en la bitácora.` : "Todavía no hay nada en la bitácora."} Lo que hagan Claude, Gemini, Jarvis, la Oficina o el agente aparece acá.
          </p>
        ) : (
          <ul className="cl-seguir-lista">
            {lista.map((e) => {
              const d = destinoDeEntrada(e);
              const contenido = (
                <>
                  <span className="cl-seguir-meta">
                    <span className="cl-seguir-quien">{e.quien}</span>
                    {e.perfilNombre ? <span>{e.perfilNombre}</span> : <span>General</span>}
                    <time>{e.hora}</time>
                  </span>
                  <span className="cl-seguir-que">{e.queHizo}</span>
                  {e.pendiente ? <span className="cl-seguir-pendiente">Pendiente: {e.pendiente}</span> : null}
                </>
              );
              const accion = d.tipo === "chat" ? "Abrir el chat" : d.tipo === "sesion" ? "Abrir la sesión del agente" : d.tipo === "ruta" ? "Ir a la pantalla" : "Poner en la caja para retomarlo";
              return (
                <li key={e.id}>
                  {d.tipo === "ruta" ? (
                    <a className="cl-seguir-fila" href={d.href} title={accion}>
                      {contenido}
                    </a>
                  ) : (
                    <button type="button" className="cl-seguir-fila" title={accion} disabled={ocupado} onClick={() => alEntrada(e)}>
                      {contenido}
                      <span className="sr-only">. {accion}</span>
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
