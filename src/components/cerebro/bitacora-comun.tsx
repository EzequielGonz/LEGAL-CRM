/**
 * «Lo que hizo cada uno» (orden 22, 11/12): la bitácora común del Cerebro en la pantalla del
 * Cerebro. Las últimas 10 anotaciones de Jarvis, el chat, el agente, Claude Code, la Oficina, la
 * empresa y las decisiones del dueño: quién, qué hizo, qué aprendió y qué quedó. Solo lectura.
 * Componente de servidor (sin estado); el estilo está en `src/app/cerebro/bitacora.css`.
 */
import { ETIQUETA_PIEZA, etiquetaRubroDe, fechaCorta, type EntradaBitacora } from "@/lib/cerebro/nucleo/bitacora";

export function BitacoraComun({ entradas, aviso }: { entradas: readonly EntradaBitacora[] | null; aviso?: string | null }) {
  return (
    <section aria-labelledby="czf-bitacora-tit" className="czf-bloque-pag">
      <div className="czf-tit-bloque">
        <h2 id="czf-bitacora-tit" className="czf-h2">
          Lo que hizo cada uno
        </h2>
        <p className="czf-ayuda">Lo último que hicieron Jarvis, el chat, el agente, Claude Code, la Oficina y la empresa, y lo que decidiste vos. Todos lo leen antes de trabajar.</p>
      </div>
      {entradas === null ? (
        <p className="czf-bit czf-bit--vacio" role="status">
          {aviso ?? "No pude leer la bitácora ahora."}
        </p>
      ) : entradas.length === 0 ? (
        <p className="czf-bit czf-bit--vacio">Todavía nadie anotó nada. Aparece acá cuando una pieza termina algo.</p>
      ) : (
        <ol className="czf-bit" aria-label="Últimas anotaciones, la más nueva primero">
          {entradas.map((e, i) => {
            const rubro = etiquetaRubroDe(e.rubro_id);
            return (
              <li key={e.id ?? `${e.created_at}-${i}`} className="czf-bit__fila">
                <div className="czf-bit__cab">
                  <span className="czf-bit__pieza">{ETIQUETA_PIEZA[e.pieza] ?? e.pieza}</span>
                  {e.rol ? <span className="czf-bit__rol">{e.rol}</span> : null}
                  {rubro ? <span className="czf-bit__rubro">{rubro}</span> : null}
                  <time className="czf-bit__hora" dateTime={e.created_at}>
                    {fechaCorta(e.created_at)}
                  </time>
                </div>
                <p className="czf-bit__hizo">{e.que_hizo}</p>
                {e.que_aprendio ? (
                  <p className="czf-bit__nota">
                    <b>Aprendió:</b> {e.que_aprendio}
                  </p>
                ) : null}
                {e.pendiente ? (
                  <p className="czf-bit__nota">
                    <b>Queda:</b> {e.pendiente}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
