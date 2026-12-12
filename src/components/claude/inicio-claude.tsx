"use client";
/**
 * Inicio de /claude (12/12, cerebro/diseno-claude-inicio.md): fecha, saludo grande y estado arriba de la caja; atajos y
 * «Seguí donde lo dejaste» debajo. La caja es la de siempre (una sola): este archivo no la duplica. Los atajos
 * cargan un pedido en la caja y no envían nada solos.
 */
import { ATAJOS_INICIO, haceCuanto, type Disponibilidad, type ItemSeguir } from "@/lib/claude/inicio";

export function InicioArriba({ fecha, saludo, estado }: { fecha: string | null; saludo: string; estado: Disponibilidad }) {
  return (
    <div className="cl-inicio-arriba">
      <p className="cl-inicio-fecha">{fecha ?? "\u00a0"}</p>
      <p className="cl-inicio-saludo">{saludo}</p>
      <p className={`cl-inicio-estado cl-inicio-estado-${estado.nivel}`} role="status">
        <span className="cl-inicio-punto" aria-hidden="true" />
        {estado.texto}
      </p>
    </div>
  );
}

const ROTULO_TIPO: Record<ItemSeguir["tipo"], string> = { chat: "Chat", agente: "Agente", cerebro: "Cerebro" };

export interface InicioAbajoProps {
  /** Carga el pedido del atajo en la caja; `null` en «Nuevo chat». */
  alAtajo: (clave: string, texto: string | null) => void;
  seguir: ItemSeguir[];
  cargando: boolean;
  /** Aviso corto si la bitácora del Cerebro no se pudo leer. */
  aviso: string | null;
  ahora: Date | null;
  alAbrir: (item: ItemSeguir) => void;
}

export function InicioAbajo({ alAtajo, seguir, cargando, aviso, ahora, alAbrir }: InicioAbajoProps) {
  return (
    <div className="cl-inicio-abajo">
      <ul className="cl-atajos-inicio" aria-label="Atajos">
        {ATAJOS_INICIO.map((a) => (
          <li key={a.clave}>
            <button type="button" className="cl-atajo-inicio" onClick={() => alAtajo(a.clave, a.texto)}>
              {a.etiqueta}
            </button>
          </li>
        ))}
      </ul>

      <section className="cl-seguir" aria-labelledby="cl-seguir-titulo">
        <h2 id="cl-seguir-titulo" className="cl-seguir-titulo">
          Seguí donde lo dejaste
        </h2>
        {seguir.length > 0 ? (
          <ul className="cl-seguir-lista">
            {seguir.map((it) => (
              <li key={it.clave}>
                <button type="button" className="cl-seguir-item" onClick={() => alAbrir(it)} title={it.tipo === "cerebro" ? "Carga este pedido en la caja" : "Abrir donde quedó"}>
                  <span className="cl-seguir-marca" aria-hidden="true" />
                  <span className="cl-seguir-texto">
                    <span className="cl-seguir-cab">
                      <span className="cl-seguir-nombre">{it.titulo}</span>
                      <span className="cl-seguir-meta">
                        {ROTULO_TIPO[it.tipo]} · {it.perfil}
                      </span>
                    </span>
                    <span className="cl-seguir-resumen">{it.resumen}</span>
                  </span>
                  <span className="cl-seguir-hora">{ahora ? haceCuanto(it.cuando, ahora) : ""}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="cl-nota">{cargando ? "Buscando lo último…" : "Todavía no hay nada para retomar. Lo que hagas con Claude va a aparecer acá."}</p>
        )}
        {aviso ? <p className="cl-nota cl-aviso">{aviso}</p> : null}
      </section>
    </div>
  );
}
