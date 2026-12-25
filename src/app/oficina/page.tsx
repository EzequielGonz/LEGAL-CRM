import Link from "next/link";
import "../cerebro/cerebro.css";
import "./oficina.css";
import "./empresa.css";
import "./edificio.css";
import "./torre.css";
import { requirePageSession } from "@/lib/acceso/pagina";
import { Oficina } from "@/components/cerebro/oficina";
import { PermisosCodigo } from "@/components/oficina/permisos-codigo";
import { InterruptorClaude } from "@/components/ia/interruptor-claude";
import { Clasico } from "@/components/premium";
import { leerOficina } from "@/lib/oficina/servidor";
import { esSector } from "@/lib/oficina/sectores";
import { busquedaDeMesa } from "@/lib/oficina/torre";
import { estadoEmpresa } from "@/lib/oficina/empresa/servidor";

export const metadata = { title: "Oficina de agentes" };
export const dynamic = "force-dynamic";

/** 10/12 · retoque visual (plan C): sin fuentes propias; usa las dos del panel (layout). */
const FUENTES_OFICINA = { ["--cz-f" as string]: "var(--font-sans)", ["--cz-mono" as string]: "var(--font-sans)" } as React.CSSProperties;

/**
 * Oficina de agentes (22/11): pantalla propia. Desde el 12/12 es un edificio que se recorre
 * (`TorreOficina`): recepción, Captación y un piso por departamento; la escena 3D se carga perezosa.
 * El tablero de la empresa (con la bitácora del Director) vive en el cajón lateral del edificio.
 * Lo único que escribe: dejar una tarea, «Arrancar ahora» y aprobar o descartar entregas.
 */
export default async function OficinaPage({ searchParams }: { searchParams: Promise<{ sector?: string | string[]; mesa?: string | string[] }> }) {
  const sesion = await requirePageSession();
  if (!sesion.ok) return sesion.fallback;
  const sp = await searchParams;
  const sector = esSector(sp.sector) ? sp.sector : null;
  // 11/12: la empresa de agentes (Director, pisos, cola, gasto y Bitácora) se lee en paralelo con la Oficina.
  const [oficina, empresa] = await Promise.all([leerOficina(), estadoEmpresa()]);
  return (
    <div className="cz of3-pagina" style={FUENTES_OFICINA}>
      <Clasico cerebro>
        <header className="of3-cab">
          <div className="of3-navegacion">
            <Link href="/cerebro" prefetch={false} aria-label="Volver a Cerebro" title="Volver a Cerebro">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7" /></svg>
              <span>Cerebro</span>
            </Link>
            <h1 className="of3-titulo">Oficina de agentes</h1>
            <Link href="/bandeja" prefetch={false} aria-label="Bandeja para Claude" title="Bandeja para Claude">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 13 6 5h12l3 8v6H3zM3 13h5l2 3h4l2-3h5" /></svg>
              <span>Bandeja para Claude</span>
            </Link>
          </div>
          <details className="of3-guia">
            <summary>
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.5"/></svg>
              Guía y ajustes
            </summary>
            <div className="of3-detalle">
              <p className="cz-lead of3-lead">
                Llegás de noche por la costanera: elegís la Torre (la estructura central, un piso por departamento, Captación con una mesa por rubro y el Director arriba) o la Oficina de apoyo, con su cochera. Acercate a cualquier agente para ver qué hace y pedirle algo. Lo que hace la empresa lo aprueba su comité de auditoría y te llega en el «Informe para el dueño», donde podés deshacerlo. Solo lo que de verdad necesita tu decisión te pide el OK.
              </p>
            </div>
          </details>
        </header>
        <main>
          <section id="oficina" className="of3-seccion">
            <div className="of3-ancho">
              <PermisosCodigo />
              {/* 11/12 (ORDENES 19): el interruptor queda a la vista, no escondido en la guía (plan rector 3.1). */}
              <div className="of3-claude">
                <InterruptorClaude ambito="oficina" ayuda="Con esto prendido, Claude ordena las tareas nuevas y corre la arena cuando tocás «Que lo haga Gemini» (con su tope de USD 120, aparte del de Gemini)." />
              </div>
              {oficina ? <Oficina inicial={oficina.tareas} arranqueInicial={oficina.arranque} sector={sector} buscar={busquedaDeMesa(sp.mesa)} disparoInicial={oficina.disparo} geminiInicial={oficina.gemini} empresa={empresa} /> : <p role="alert" className="cz-muted">No pude leer la oficina ahora. Probá recargar en un rato. <Link href={sector ? `/oficina?sector=${encodeURIComponent(sector)}` : "/oficina"} prefetch={false}>Reintentar</Link></p>}
            </div>
          </section>
        </main>
        <footer className="cz-foot">
          <div className="cz-in">
            <p>Los agentes dejan borradores: nada se publica ni se aplica sin tu aprobación.</p>
          </div>
        </footer>
      </Clasico>
    </div>
  );
}
