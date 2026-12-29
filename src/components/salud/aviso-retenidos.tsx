import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { avisoDeRetenidos, FILTRO_POSIBLE_CLIENTE, filtroRetenidosDelPerfil } from "@/lib/definiciones/retenidos";
import type { SlugPerfil } from "@/lib/marca";

/**
 * Aviso de mensajes retenidos del webhook sin revisar (11/12, QA B6). Se ve en Hoy y en Salud, junto al aviso de
 * Gemini sin crédito, con el enlace a Incidencias → Mensajes retenidos. Solo cuenta (sin nombres ni teléfonos) y
 * solo los del perfil (misma regla que Salud e Incidencias). No reprocesa nada. Si la lectura falla, no muestra nada
 * (nunca rompe la pantalla).
 */
async function contarRetenidos(slug: SlugPerfil): Promise<{ cantidad: number; porFalla: number }> {
  const s = createAdminClient();
  const f = filtroRetenidosDelPerfil(slug);
  const consulta = () => {
    const q = (s.from("webhook_quarantine") as any).select("id", { count: "exact", head: true }).is("reviewed_at", null).or(FILTRO_POSIBLE_CLIENTE);
    return f.tipo === "eq" ? q.eq("rubro_id", f.valor) : q.or(f.valor);
  };
  const [todos, falla] = await Promise.all([consulta(), consulta().eq("reason", "error_procesamiento")]);
  if (todos.error) throw todos.error;
  return { cantidad: todos.count ?? 0, porFalla: falla.error ? 0 : falla.count ?? 0 };
}

export async function AvisoRetenidos({ slug }: { slug: SlugPerfil }) {
  const conteo = await contarRetenidos(slug).catch(() => null);
  const aviso = conteo ? avisoDeRetenidos(slug, conteo) : null;
  if (!aviso) return null;
  return (
    <section role="status" aria-labelledby="aviso-retenidos" className="mb-4 rounded-xl border border-amber-200 bg-[var(--e-superficie)] p-4">
      <h2 id="aviso-retenidos" className="text-base font-semibold text-[var(--e-texto)]">
        {aviso.titulo}
      </h2>
      <p className="mt-1 text-sm text-[var(--e-texto-2)]">{aviso.detalle}</p>
      <p className="mt-2 text-sm">
        <Link prefetch={false} href={aviso.href} className="tactil inline-flex items-center font-medium text-[var(--e-texto)] underline underline-offset-2">
          Revisar los retenidos
        </Link>
      </p>
    </section>
  );
}
