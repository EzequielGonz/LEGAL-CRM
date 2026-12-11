import Link from "next/link";
import "../cerebro/cerebro.css";
import "./oficina.css";
import "./empresa.css";
import "./edificio.css";
import { requirePageSession } from "@/lib/acceso/pagina";
import { Oficina } from "@/components/cerebro/oficina";
import { PermisosCodigo } from "@/components/oficina/permisos-codigo";
import { EmpresaTablero } from "@/components/oficina/empresa-tablero";
import { InterruptorClaude } from "@/components/ia/interruptor-claude";
import { Clasico } from "@/components/premium";
import { leerOficina } from "@/lib/oficina/servidor";
import { esSector } from "@/lib/oficina/sectores";
import { estadoEmpresa } from "@/lib/oficina/empresa/servidor";

export const metadata = { title: "Oficina de agentes" };
export const dynamic = "force-dynamic";

/** 10/12 · retoque visual (plan C): sin fuentes propias; usa las dos del panel (layout). */
const FUENTES_OFICINA = { ["--cz-f" as string]: "var(--font-sans)", ["--cz-mono" as string]: "var(--font-sans)" } as React.CSSProperties;

/**
 * Oficina de agentes (22/11): pantalla propia. Desde el 11/12 es un edificio de seis pisos
 * (`EdificioOficina`); la escena 3D se carga perezosa, después de pintar, y sin modelos GLB.
 * Lo único que escribe: dejar una tarea, «Arrancar ahora» y aprobar o descartar entregas.
 */
export default async function OficinaPage({ searchParams }: { searchParams: Promise<{ sector?: string | string[] }> }) {
  const sesion = await requirePageSession();
  if (!sesion.ok) return sesion.fallback;
  const sp = await searchParams;
  const sector = esSector(sp.sector) ? sp.sector : null;
  // 11/12: la empresa de agentes (Director, pisos, cola, gasto y Bitácora) se lee en paralelo con la Oficina.
  const [oficina, empresa] = await Promise.all([leerOficina(), estadoEmpresa()]);
  return (
    <div className="cz of3-pagina" style={FUENTES_OFICINA}>
      <Clasico cerebro>
        <nav className="cz-top" aria-label="Volver">
          <Link href="/cerebro" prefetch={false}>
            ← Cerebro
          </Link>
          <Link href="/bandeja" prefetch={false}>
            Bandeja para Claude
          </Link>
        </nav>
        <header className="cz-cab of3-cab">
          <div className="cz-in">
            <p className="of3-pildora">Oficina de agentes</p>
            <h1 className="of3-titulo">
              {["Tus", "agentes,"].map((w, i) => (
                <span key={w} className="pal" style={{ animationDelay: `${i * 0.08}s` }}>
                  {w}{" "}
                </span>
              ))}
              <em className="recuadro pal" style={{ animationDelay: "0.2s" }}>
                trabajando
              </em>
              <span className="pal" style={{ animationDelay: "0.3s" }}>
                {" "}en vivo.
              </span>
            </h1>
            <p className="cz-lead of3-lead">
              Un edificio con un piso por área y el Director arriba. Tocá un piso para entrar, mirá quién trabaja en qué y pedile algo a cada agente. Los que terminan llevan su carpeta a «Para tu OK», en Dirección, y nada se publica sin tu OK.
            </p>
          </div>
        </header>
        <main>
          <section id="oficina" className="of3-seccion">
            <div className="of3-ancho">
              <PermisosCodigo />
              {/* 11/12 (ORDENES 19): prendido, ordenar las tareas nuevas y «Que lo haga Gemini» los hace Claude. */}
              <div className="of3-claude">
                <InterruptorClaude ambito="oficina" ayuda="Con esto prendido, Claude ordena las tareas nuevas y corre la arena cuando tocás «Que lo haga Gemini» (con su tope de USD 100, aparte del de Gemini)." />
              </div>
              {oficina ? <Oficina inicial={oficina.tareas} arranqueInicial={oficina.arranque} sector={sector} disparoInicial={oficina.disparo} geminiInicial={oficina.gemini} empresa={empresa} /> : <p className="cz-muted">No pude leer la oficina ahora. Probá recargar en un rato.</p>}
            </div>
          </section>
          <section id="empresa" className="of3-seccion">
            <div className="of3-ancho">
              <EmpresaTablero inicial={empresa} />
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
