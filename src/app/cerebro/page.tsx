import { cache } from "react";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import "./cerebro.css";
import "./funcional.css";
import "./bitacora.css";
import "./universo.css";
import { requirePageSession } from "@/lib/acceso/pagina";
import { conTope } from "@/lib/cifras/memoria";
import { CerebroVista } from "@/components/cerebro/cerebro-vista";
import { resumenSemanaEnMemoria } from "@/lib/asistente/semana-cache";
import { leerRubrosActivos } from "@/lib/perfiles-stats";
import { leerSaludCompleta } from "@/lib/salud/completa";
import { createAdminClient } from "@/lib/supabase/admin";
import { filaATarea, perfilDeRubroId, type TareaBandeja } from "@/lib/bandeja-claude";
import { leerDecisiones } from "@/lib/cerebro/decisiones-servidor";
import type { PerfilSemana } from "@/lib/cerebro/contenido";
import { leerOficina } from "@/lib/oficina/servidor";
import { leerAprendido } from "@/lib/cerebro/conocimiento-servidor";
import { resumenGrafo, type ResumenGrafo } from "@/lib/cerebro/anillo";
import { sinVedadas } from "@/lib/jarvis/seguridad";
import type { PropuestaJarvisCerebro } from "@/components/cerebro/cerebro-vista";
import { contarSeguimientos, leerInformes, leerPendientes, leerTareasAbiertas } from "@/lib/cerebro/vivo-servidor";
import { resumenPresupuesto } from "@/lib/presupuesto/servidor";
import { etapaDe, ETIQUETA_ETAPA } from "@/lib/oficina/reglas";
import { leerBitacora } from "@/lib/cerebro/nucleo/bitacora-servidor";
import { BitacoraComun } from "@/components/cerebro/bitacora-comun";
import { leerEstadoUniverso, taparTextoCerebro } from "@/lib/cerebro/universo-servidor";

export const metadata = { title: "Cerebro del negocio" };
export const dynamic = "force-dynamic";

/**
 * 11/12 noche (auditoría C de rendimiento): el Cerebro espera todas sus lecturas antes de mandar algo. Las que
 * dependen de tablas grandes o de servicios de afuera (salud, Oficina, lo aprendido, presupuesto) tienen un tope:
 * si tardan más, el bloque sale vacío (como cuando fallan) y la página no queda esperando a la más lenta. La
 * Oficina se vuelve a leer sola desde la pantalla.
 */
const TOPE_CEREBRO_MS = 3_500;

/**
 * 10/12 · retoque visual (plan C): el Cerebro ya no carga fuentes propias (eran archivos repetidos de
 * Inter Tight, JetBrains Mono e Instrument Serif). Usa la sans del panel para texto, rótulos y palabras
 * recuadradas (20/12, pasada 1.0l: Playfair queda solo para el logotipo de cada marca). La animación no cambia.
 */
const FUENTES_CEREBRO = {
  clase: "",
  estilo: { ["--cz-f" as string]: "var(--font-sans)", ["--cz-mono" as string]: "var(--font-sans)", ["--cz-serif" as string]: "var(--font-sans)" },
};

/**
 * Cerebro del negocio (21/11, pedido de los dueños; vuelta 6 del 22/11: centro de mando).
 * Arriba, la barra para hablarle (Preguntale · Enseñale · Ordenale); debajo, el anillo de
 * pantallas con cada función viva (pendientes, Oficina, Jarvis, recomendaciones, lo aprendido,
 * decisiones, la semana, salud, laboratorio, mapa del código y pedidos a Claude). Lee el panel en
 * vivo; todo lo que escribe (enseñar, archivar, ordenar a la Oficina, arrancar agentes, mandar a
 * Claude, proponer cambios) pide confirmación antes.
 * 06/12: pendientes, alertas y recomendaciones salen de la base y de reglas vivas (ya no del texto
 * del 21/11); la Salud suma los seguimientos que no salieron y trae botones de arreglo; el Mapa
 * busca; el Cerebro guarda un informe semanal propio.
 */

/** Una sola lectura de la semana por pedido, compartida por los bloques. */
const leerSemana = cache(async (): Promise<{ desde: string; perfiles: PerfilSemana[] } | null> => resumenSemanaEnMemoria().catch(() => null));

async function contarContactos(): Promise<number | null> {
  try {
    const { count, error } = await createAdminClient().from("contacts").select("id", { count: "exact", head: true });
    if (error) throw error;
    return count ?? null;
  } catch {
    return null;
  }
}

export default async function CerebroPage() {
  const sesion = await requirePageSession();
  if (!sesion.ok) return sesion.fallback;
  const ahora = new Date();
  const tareasOficina = conTope(leerOficina().catch(() => null), TOPE_CEREBRO_MS, null);
  const anotaciones = leerBitacora(10, null, null, true);
  const [semana, contactos, salud, pedidos, rubros, oficina, aprendido, propuestas, grafo, pendientes, abiertas, seguimientos, presupuesto, informes, bitacora, universo] = await Promise.all([
    leerSemana(),
    contarContactos(),
    // 4/12: con las líneas de Wasender, igual que /salud y la barra.
    conTope(leerSaludCompleta().catch(() => null), TOPE_CEREBRO_MS, null),
    leerPedidos(),
    leerRubrosActivos().catch(() => []),
    tareasOficina,
    conTope(leerAprendido(200, { rubroId: null }).catch(() => null), TOPE_CEREBRO_MS, null),
    leerPropuestasJarvis(),
    leerGrafo(),
    leerPendientes().catch(() => ({ disponible: false, items: [] })),
    leerTareasAbiertas().catch(() => null),
    contarSeguimientos().catch(() => null),
    conTope(resumenPresupuesto().catch(() => null), TOPE_CEREBRO_MS, null),
    leerInformes(6).catch(() => ({ disponible: false, items: [] })),
    // 11/12 (orden 22): «Lo que hizo cada uno», la bitácora común (null si falta la 0709).
    anotaciones,
    // 12/12 (pedido del dueño: «la pantalla del cerebro tiene que ser wow, como un universo»): lo que
    // decidió el Cerebro (0711), el interruptor de cada rubro y las acciones del arnés (0710).
    leerEstadoUniverso(ahora, tareasOficina, anotaciones),
  ]);
  return (
    <CerebroVista
      fuentes={FUENTES_CEREBRO}
      semana={semana}
      contactos={contactos}
      salud={salud}
      pedidos={pedidos}
      rubros={rubros}
      decisiones={leerDecisiones()}
      oficina={oficina?.tareas ?? null}
      aprendidos={aprendido?.disponible ? aprendido.items.length : null}
      ultimosAprendidos={aprendido?.disponible ? aprendido.items.map((i) => ({ titulo: i.titulo, created_at: i.created_at })) : null}
      propuestas={propuestas}
      grafo={grafo}
      pendientes={pendientes}
      claude={abiertas ? abiertas.map((t) => ({ id: t.id, titulo: t.titulo, rubro_id: t.rubro_id, etapa: ETIQUETA_ETAPA[etapaDe(t)] })) : null}
      seguimientos={seguimientos}
      gasto={presupuesto ? { porcentajeMes: presupuesto.porcentajeMes, mesUsd: presupuesto.mesUsd, topeMesUsd: presupuesto.config.mensualUsd } : null}
      informes={informes.disponible ? informes.items.map((i) => ({ id: i.id, semana: i.semana, version: i.version, titulo: i.titulo, texto: i.texto, origen: i.origen })) : null}
      ahora={ahora.toISOString()}
      universo={universo}
      bitacora={<BitacoraComun entradas={bitacora.disponible ? bitacora.entradas.map((e) => ({
        ...e,
        referencia: null,
        rol: e.rol ? taparTextoCerebro(e.rol) : null,
        que_hizo: taparTextoCerebro(e.que_hizo),
        que_aprendio: e.que_aprendio ? taparTextoCerebro(e.que_aprendio) : null,
        pendiente: e.pendiente ? taparTextoCerebro(e.pendiente) : null,
      })) : null} />}
    />
  );
}

/** Lo último que se le pidió a Claude. */
async function leerPedidos(): Promise<TareaBandeja[] | null> {
  try {
    const { data, error } = await createAdminClient()
      .from("bandeja_claude" as any)
      .select("id, rubro_id, pedido, enlaces, estado, motivo_espera, resultado, resultado_enlaces, motivo_descarte, created_at, updated_at, tomada_at, cerrada_at")
      .order("created_at", { ascending: false })
      .limit(5);
    if (error) throw error;
    return (data ?? []).map(filaATarea).filter((x): x is TareaBandeja => x !== null);
  } catch {
    return null;
  }
}

/**
 * Propuestas de Jarvis que esperan el OK (últimos 7 días), de los cuatro perfiles, cada una con su
 * perfil para abrirla en el Jarvis de ese perfil. Sin lo que Jarvis no hace (mismo filtro que Jarvis).
 */
async function leerPropuestasJarvis(): Promise<PropuestaJarvisCerebro[] | null> {
  try {
    const desde = new Date(Date.now() - 7 * 86_400_000).toISOString();
    const { data, error } = await createAdminClient()
      .from("asistente_acciones" as any)
      .select("id, rubro_id, tipo, titulo, resumen, estado")
      .eq("estado", "propuesta")
      .gte("created_at", desde)
      .order("created_at", { ascending: false })
      .limit(40);
    if (error) throw error;
    const filas = ((data ?? []) as any[]).map((r) => ({ id: String(r.id), tipo: String(r.tipo ?? ""), titulo: String(r.titulo ?? "Propuesta"), resumen: r.resumen ? String(r.resumen) : "", estado: String(r.estado), rubro_id: r.rubro_id }));
    return sinVedadas(filas).visibles.map((r) => ({ id: r.id, titulo: taparTextoCerebro(r.titulo), resumen: taparTextoCerebro(r.resumen), perfil: perfilDeRubroId(r.rubro_id) }));
  } catch {
    return null;
  }
}

/** Resumen del mapa del código que arma Graphify (viaja con el despliegue junto con el resto del cerebro). */
async function leerGrafo(): Promise<ResumenGrafo | null> {
  try {
    return resumenGrafo(await readFile(join(process.cwd(), "cerebro", "mapa-codigo", "GRAPH_REPORT.md"), "utf8"));
  } catch {
    return null;
  }
}
