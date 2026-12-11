import { medidaAnillo } from "@/lib/didactico";

/**
 * Medallón del estilo del 22/11, reversionado (11/12 tarde): la cifra adentro de un anillo fino
 * dorado. Con `parte` (0 a 1) el arco dorado marca esa proporción; sin parte queda el anillo entero
 * como marco. Sirve en el servidor (sin estado). El arco crece al aparecer, salvo con «menos
 * movimiento». Lo que dice el arco va en `etiquetaParte` para el lector de pantalla.
 */
export function Medallon({ valor, parte = null, etiquetaParte, tam = 88, grosor = 5 }: { valor: string; parte?: number | null; etiquetaParte?: string; tam?: number; grosor?: number }) {
  const m = medidaAnillo(parte, tam, grosor);
  const c = tam / 2;
  return (
    <span className="md-medallon" style={{ width: tam, height: tam }}>
      <svg width={tam} height={tam} viewBox={`0 0 ${tam} ${tam}`} aria-hidden="true" focusable="false">
        <circle className="md-medallon__pista" cx={c} cy={c} r={m.r} fill="none" strokeWidth={grosor} />
        {m.porcentaje != null && m.porcentaje > 0 ? (
          <circle
            className="md-medallon__arco"
            cx={c}
            cy={c}
            r={m.r}
            fill="none"
            strokeWidth={grosor}
            strokeLinecap="round"
            strokeDasharray={`${m.largo} ${m.largo}`}
            strokeDashoffset={m.resto}
            style={{ ["--md-largo" as string]: `${m.largo}` }}
            transform={`rotate(-90 ${c} ${c})`}
          />
        ) : null}
      </svg>
      <b className="md-medallon__valor">{valor}</b>
      {m.porcentaje != null && etiquetaParte ? <span className="sr-only">{`${etiquetaParte}: ${m.porcentaje} %`}</span> : null}
    </span>
  );
}
