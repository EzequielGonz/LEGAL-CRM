/**
 * «Detener» (26/12, plano 02 · 3.5). Es un pedido aparte, no el corte de la conexión: cerrar la pestaña no detiene nada
 * y el turno se guarda igual. Si el que está contestando es este servidor, se corta en el acto; si es otro, lo ve en la
 * ficha del pedido (0721) en su próxima mirada. Sin esa tabla vale solo lo primero.
 */
import { esTablaFaltante } from "@/lib/base/falta-tabla";
import { createAdminClient } from "@/lib/supabase/admin";

const MIRAR_CADA_MS = 1_500;

const vivos = new Map<string, { corte: AbortController; rubroId: string | null }>();
const tabla = () => createAdminClient().from("jarvis_pedidos" as any) as any;
const delRubro = (q: any, rubroId: string | null) => (rubroId === null ? q.is("rubro_id", null) : q.eq("rubro_id", rubroId));

/** Mientras corre el turno. `enBase` dice si su ficha quedó guardada y vale la pena mirarla. */
export function seguirTurno(id: string, rubroId: string | null, enBase: Promise<boolean>, cadaMs = MIRAR_CADA_MS): { senal: AbortSignal; soltar: () => void } {
  const corte = new AbortController();
  vivos.set(id, { corte, rubroId });
  let reloj: ReturnType<typeof setTimeout> | undefined;
  let suelto = false;
  const mirar = async () => {
    const { data } = await delRubro(tabla().select("estado").eq("id", id), rubroId).maybeSingle();
    if (data && data.estado !== "en_curso") corte.abort();
  };
  const programar = () => {
    if (suelto || corte.signal.aborted) return;
    reloj = setTimeout(() => void mirar().catch(() => {}).then(programar), cadaMs);
    reloj.unref?.();
  };
  void enBase.then((si) => si && programar(), () => {});
  return {
    senal: corte.signal,
    soltar: () => {
      suelto = true;
      clearTimeout(reloj);
      if (vivos.get(id)?.corte === corte) vivos.delete(id);
    },
  };
}

/** Lanza si no se pudo avisar. `false`: ese turno ya había terminado o no es de este negocio. */
export async function detenerTurno(id: string, rubroId: string | null): Promise<boolean> {
  const aca = vivos.get(id);
  const era = !!aca && aca.rubroId === rubroId;
  if (era) aca.corte.abort();
  const { data, error } = await delRubro(tabla().update({ estado: "pendiente", ultimo_paso: "Lo detuvo el dueño.", updated_at: new Date().toISOString() }).eq("id", id).eq("estado", "en_curso"), rubroId).select("id");
  if (error && !era && !esTablaFaltante(error)) throw new Error(error.message);
  return era || (data ?? []).length > 0;
}
