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
export default async function OficinaPage({ searchParams }: { searchParams: Promise<{ sector?: string | string[]; mesa?: string | string[]; desde?: string | string[] }> }) {
  const sesion = await requirePageSession();
  if (!sesion.ok) return sesion.fallback;
  const sp = await searchParams;
  const desdeInicio = sp.desde === "inicio";
  const volver = desdeInicio ? "Volver al inicio" : "Volver a Cerebro";
  const sector = esSector(sp.sector) ? sp.sector : null;
  // 11/12: la empresa de agentes (Director, pisos, cola, gasto y Bitácora) se lee en paralelo con la Oficina.
  const [oficina, empresa] = await Promise.all([leerOficina(), estadoEmpresa()]);
  return (
    <div className="cz of3-pagina" style={FUENTES_OFICINA}>
      <Clasico cerebro className="of3-marco">
        <header className="of3-navegador">
          <Link href={desdeInicio ? "/perfiles" : "/cerebro"} prefetch={false} aria-label={volver} title={volver}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7" /></svg>
            <span>{desdeInicio ? "Inicio" : "Cerebro"}</span>
          </Link>
          <h1>Oficina<span> de agentes</span></h1>
          <Link href="/bandeja" prefetch={false} aria-label="Bandeja de tareas" title="Bandeja de tareas">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 13 6 5h12l3 8v6H3zM3 13h5l2 3h4l2-3h5" /></svg>
            <span>Bandeja</span>
          </Link>
          <button type="button" className="of3-elegir" popoverTarget="of3-modelo" aria-label="Motor de IA" title="Motor de IA">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16M4 12h16M4 19h16M9 3v4m6 3v4m-6 3v4" /></svg>
            <span>Motor de IA</span>
          </button>
          <aside id="of3-modelo" popover="auto" aria-labelledby="of3-modelo-titulo">
            <header>
              <h2 id="of3-modelo-titulo">Motor de IA</h2>
              <button type="button" popoverTarget="of3-modelo" popoverTargetAction="hide" aria-label="Cerrar opciones de IA">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg>
              </button>
            </header>
            <InterruptorClaude ambito="oficina" compacto className="of3-claude" />
          </aside>
          <button type="button" popoverTarget="of3-guia" aria-label="Guía de la oficina" title="Guía de la oficina">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 4 2.8c-1 .4-1 1.2-1 1.7m0 3v.1"/></svg>
            <span>Guía</span>
          </button>
          <aside id="of3-guia" popover="auto" aria-labelledby="of3-guia-titulo">
            <header>
              <h2 id="of3-guia-titulo">Recorrer la oficina</h2>
              <button type="button" popoverTarget="of3-guia" popoverTargetAction="hide" aria-label="Cerrar guía">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6" /></svg>
              </button>
            </header>
            <p><strong>Torre.</strong> Encontrá los departamentos y las mesas de Captación. El ascensor te lleva a Dirección.</p>
            <p><strong>Oficina.</strong> Visitá al equipo de apoyo y la cochera. En la plaza podés pedir orientación.</p>
            <p><strong>Movimiento.</strong> Tocá el piso para caminar o usá las flechas. Arrastrá para mirar. Tocá a un agente para ver su trabajo o dejarle un pedido.</p>
            <p><strong>Puestos.</strong> Buscá por nombre o rol. También podés abrir el plano desde «Más».</p>
            <p><strong>Informe.</strong> Revisá las entregas pendientes de tu aprobación. En «Empresa y bitácora» podés consultar las decisiones del comité.</p>
          </aside>
        </header>
        <main>
          <section id="oficina" className="of3-seccion">
            <div className="of3-ancho">
              <PermisosCodigo />
              {oficina ? <Oficina inicial={oficina.tareas} arranqueInicial={oficina.arranque} sector={sector} buscar={busquedaDeMesa(sp.mesa)} disparoInicial={oficina.disparo} geminiInicial={oficina.gemini} empresa={empresa} /> : <p role="alert" className="cz-muted">No pude leer la oficina ahora. Probá recargar en un rato. <Link href={sector ? `/oficina?sector=${encodeURIComponent(sector)}` : "/oficina"} prefetch={false}>Reintentar</Link></p>}
            </div>
          </section>
        </main>
      </Clasico>
    </div>
  );
}
