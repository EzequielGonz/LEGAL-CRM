import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { resumenPresupuesto, resumenPresupuestoClaude } from "@/lib/presupuesto/servidor";
import { leerUsoOrganizacion } from "@/lib/claude/uso-servidor";
import { estadoEmpresa } from "@/lib/oficina/empresa/servidor";
import { armarCuentas } from "@/lib/claude/inicio";

export const dynamic = "force-dynamic";

/** Cada lectura de más tiene su tope: si tarda, esa cuenta sale «sin medir» y la barra no espera a la más lenta. */
const TOPE_LECTURA_MS = 3_000;
function conTope<T>(p: Promise<T>): Promise<T | null> {
  return Promise.race([p.catch(() => null), new Promise<null>((ok) => setTimeout(() => ok(null), TOPE_LECTURA_MS))]);
}

/**
 * Bloque «Uso» de /claude (ORDENES 20): gasto de API del panel contra el tope y,
 * si hay ANTHROPIC_ADMIN_KEY, el costo de la organización en el mes (memoria de
 * 5 minutos). 12/12: suma `cuentas`, el uso de cada modelo (Claude, Gemini y la Oficina) contra su tope
 * para la barra izquierda. Si algo falla lo dice en una línea; no rompe la pantalla.
 */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const [presupuesto, organizacion, gemini, empresa] = await Promise.all([resumenPresupuestoClaude(), leerUsoOrganizacion(), conTope(resumenPresupuesto()), conTope(estadoEmpresa())]);
  const cuentas = armarCuentas({
    claude: presupuesto ? { mesUsd: presupuesto.mesUsd, mensualUsd: presupuesto.mensualUsd, medido: presupuesto.medido } : null,
    gemini: gemini ? { mesUsd: gemini.mesUsd, mensualUsd: gemini.config.mensualUsd } : null,
    oficina: empresa && empresa.migracionAplicada ? { gemini: { mesUsd: empresa.gasto.gemini.mesUsd, mensualUsd: empresa.gasto.gemini.mensualUsd }, claude: { mesUsd: empresa.gasto.claude.mesUsd, mensualUsd: empresa.gasto.claude.mensualUsd } } : null,
  });
  return NextResponse.json({ presupuesto, organizacion, cuentas }, { headers: { "Cache-Control": "no-store" } });
}
