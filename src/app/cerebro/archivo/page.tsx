import Link from "next/link";
import { readFile } from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import { requirePageSession } from "@/lib/acceso/pagina";
import { esRutaMemoriaValida } from "@/lib/cerebro/memoria";

export const metadata = { title: "Memoria del Cerebro" };
export const dynamic = "force-dynamic";

/**
 * Visor de un archivo de la memoria (06/12). Adonde lleva «Preguntale» cuando
 * cita un archivo y el buscador del Mapa cuando el resultado es de la memoria.
 * Solo lee `.md` dentro de `cerebro/` (viajan con el despliegue); cada línea
 * tiene su ancla (#L12) para caer justo en el título citado. Los números de
 * línea quedan fuera del orden de tabulación (con cientos de líneas había que
 * pasar cientos de Tab para salir) y en slate-400 para el contraste AA sobre
 * el fondo #0d0b12 (revisión de Ingeniería del 06/12).
 */
export default async function ArchivoMemoriaPage(props: { searchParams: Promise<{ ruta?: string }> }) {
  const sesion = await requirePageSession();
  if (!sesion.ok) return sesion.fallback;
  const { ruta = "" } = await props.searchParams;
  const raiz = resolve(join(process.cwd(), "cerebro"));
  let lineas: string[] | null = null;
  if (esRutaMemoriaValida(ruta)) {
    const destino = resolve(raiz, ruta);
    if (destino.startsWith(raiz + sep)) {
      try {
        lineas = (await readFile(destino, "utf8")).split("\n");
      } catch {
        lineas = null;
      }
    }
  }

  return (
    <main className="min-h-screen bg-[#0d0b12] px-4 py-6 text-slate-100 sm:px-8">
      <nav aria-label="Volver" className="mb-5 flex flex-wrap items-center gap-3 text-sm">
        <Link href="/cerebro#mapa" prefetch={false} className="rounded-md border border-white/15 px-3 py-1.5 text-slate-200 hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300">
          <span aria-hidden="true">←</span> Volver al Cerebro
        </Link>
        <span className="text-slate-400">Memoria del Cerebro</span>
      </nav>
      <h1 className="mb-1 break-all font-mono text-lg font-semibold text-white">cerebro/{ruta || "…"}</h1>
      {lineas ? (
        <>
          <p className="mb-4 text-sm text-slate-400">Solo lectura. Para cambiar algo, enseñáselo al Cerebro o pedíselo a la Oficina.</p>
          <ol className="overflow-x-auto rounded-xl border border-white/10 bg-black/40 py-3 font-mono text-[13px] leading-6">
            {lineas.map((l, i) => (
              <li key={i} id={`L${i + 1}`} className="grid grid-cols-[3.5rem_1fr] gap-3 px-3 target:bg-amber-300/15">
                <a href={`#L${i + 1}`} tabIndex={-1} className="select-none text-right text-slate-400 hover:text-slate-200" aria-label={`Línea ${i + 1}`}>
                  {i + 1}
                </a>
                <span className={`whitespace-pre-wrap break-words ${/^#{1,3}\s/.test(l) ? "font-semibold text-amber-200" : "text-slate-200"}`}>{l || " "}</span>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <p role="alert" className="mt-4 rounded-lg border border-rose-400/40 bg-rose-950/40 p-4 text-rose-100">
          No encontré ese archivo de la memoria. Puede que se haya movido: buscalo en el Mapa del Cerebro.
        </p>
      )}
    </main>
  );
}
