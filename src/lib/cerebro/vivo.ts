/**
 * Alertas y recomendaciones en vivo del Cerebro (06/12). Antes eran texto
 * fijo del 21-22/11 («No toqué ninguna»); ahora salen de la base y de reglas
 * que se recalculan cada vez que se abre la página:
 *  - Salud (rojo y amarillo), con las líneas de Wasender y los seguimientos.
 *  - Gasto de Gemini contra el tope del mes (aviso desde el 80 %).
 *  - Tareas de la Oficina trabadas o sin tocar hace más de 48 horas.
 *  - Rubros activos que no enviaron nada en la semana.
 *  - Pendientes urgentes de los dueños.
 *
 * Cada alerta lleva su rubro (o ninguno si es de todo el panel): «Mandar a la
 * Oficina» usa ese alcance, así nada de un rubro termina en otro. Puras.
 */
import { hrefEnPerfil, type ItemSalud } from "@/lib/salud/reglas";
import type { Alcance } from "@/lib/alcance";
import type { RubroSlug } from "@/lib/rubros";
import { NOMBRE_RUBRO, alcanceDeItem, esRubroSlug, textoSinDatos } from "@/lib/cerebro/salud-cerebro";
import type { Gravedad } from "@/lib/cerebro/contenido";

export interface AlertaViva {
  clave: string;
  gravedad: Gravedad;
  titulo: string;
  detalle: string;
  perfil: RubroSlug | null;
  href: string | null;
}

export interface GastoParaAlertas {
  porcentajeMes: number;
  mesUsd: number;
  topeMesUsd: number;
}

export interface TareaParaAlertas {
  id: string;
  etapa: "entrada" | "trabajando" | "trabada" | "esperando_ok" | "aprobada" | "cerrada";
  /** ISO de la última actualización. */
  actualizada: string;
  perfil: RubroSlug | null;
}

export interface PerfilParaAlertas {
  slug: RubroSlug;
  enviados: number;
  activo: boolean;
}

export interface DatosVivos {
  salud: readonly ItemSalud[];
  gasto?: GastoParaAlertas | null;
  tareas?: readonly TareaParaAlertas[] | null;
  perfiles?: readonly PerfilParaAlertas[] | null;
  pendientesUrgentes?: number;
  ahora?: Date;
}

const HORAS_TRABADA = 48;
const ORDEN: Record<Gravedad, number> = { alta: 0, media: 1, info: 2 };

function horasDesde(iso: string, ahora: Date): number {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? (ahora.getTime() - t) / 3_600_000 : 0;
}

/** Las alertas del momento, de más grave a menos. */
export function alertasVivas(d: DatosVivos): AlertaViva[] {
  const ahora = d.ahora ?? new Date();
  const out: AlertaViva[] = [];

  for (const i of d.salud) {
    if (i.estado === "verde") continue;
    const perfil = esRubroSlug(i.perfil) ? i.perfil : null;
    const href = i.href && i.href.startsWith("/") ? i.href : "/salud";
    out.push({
      clave: `salud:${i.clave}`,
      gravedad: i.estado === "rojo" ? "alta" : "media",
      titulo: i.titulo,
      detalle: i.detalle,
      perfil,
      // 25/12: el Cerebro no tiene un perfil abierto. Lo de los cuatro que se resuelve en los chats pide elegir negocio.
      href: perfil ? hrefEnPerfil(href, perfil) : href === "/inbox" ? "/perfiles" : href,
    });
  }

  if (d.gasto && d.gasto.topeMesUsd > 0 && d.gasto.porcentajeMes >= 80) {
    const lleno = d.gasto.porcentajeMes >= 100;
    out.push({
      clave: "gasto:gemini",
      gravedad: lleno ? "alta" : "media",
      titulo: lleno ? "Gemini llegó al tope del mes" : `Gemini va por el ${Math.round(d.gasto.porcentajeMes)} % del tope del mes`,
      detalle: `Lleva USD ${d.gasto.mesUsd.toFixed(2)} de USD ${d.gasto.topeMesUsd.toFixed(0)}.${lleno ? " Los bots y la Oficina dejan de usar la IA hasta el mes que viene o hasta que suban el tope." : ""}`,
      perfil: null,
      href: "/salud",
    });
  }

  const tareas = d.tareas ?? [];
  const trabadas = tareas.filter((t) => t.etapa === "trabada" || ((t.etapa === "entrada" || t.etapa === "trabajando") && horasDesde(t.actualizada, ahora) > HORAS_TRABADA));
  if (trabadas.length > 0) {
    const perfiles = new Set(trabadas.map((t) => t.perfil));
    const perfil = perfiles.size === 1 ? [...perfiles][0] : null;
    out.push({
      clave: "oficina:trabadas",
      gravedad: "media",
      titulo: `${trabadas.length === 1 ? "Una tarea de la Oficina está trabada" : `${trabadas.length} tareas de la Oficina están trabadas`}`,
      detalle: `Trabadas o sin moverse hace más de ${HORAS_TRABADA} horas. Abrí la Oficina y arrancalas o archivalas.`,
      perfil,
      href: "/oficina",
    });
  }

  for (const p of d.perfiles ?? []) {
    if (!p.activo || p.enviados > 0) continue;
    out.push({
      clave: `semana:${p.slug}`,
      gravedad: "media",
      titulo: `${NOMBRE_RUBRO[p.slug]} no envió campañas esta semana`,
      detalle: "Ninguna campaña envió mensajes en 7 días. Revisá las líneas y las campañas de ese perfil.",
      perfil: p.slug,
      href: p.slug === "juridico" ? "/campanas" : `/panel/${p.slug}/campanas`,
    });
  }

  if ((d.pendientesUrgentes ?? 0) > 0) {
    const n = d.pendientesUrgentes ?? 0;
    out.push({
      clave: "pendientes:urgentes",
      gravedad: "info",
      titulo: n === 1 ? "Tienen un pendiente urgente" : `Tienen ${n} pendientes urgentes`,
      detalle: "Están en la pantalla Pendientes del Cerebro: marcalos hechos, respondelos o delegalos.",
      perfil: null,
      href: null,
    });
  }

  return out.sort((a, b) => ORDEN[a.gravedad] - ORDEN[b.gravedad]);
}

export interface RecomendacionViva {
  clave: string;
  titulo: string;
  porque: string;
  perfil: RubroSlug | null;
  alcance: Alcance;
  pedido: string;
  href: string | null;
}

/** Problemas que dependen de los dueños (QR, Meta, accesos): la Oficina no los arregla, se recomiendan igual pero con su pantalla. */
const ES_DE_LOS_DUENOS = /\bqr\b|vincular|conectar con qr|github|privado/i;

/** Hasta `max` recomendaciones accionables, armadas con las alertas (primero las graves). */
export function recomendacionesVivas(alertas: readonly AlertaViva[], max = 3): RecomendacionViva[] {
  return alertas
    .filter((a) => a.gravedad !== "info")
    .slice(0, max)
    .map((a) => {
      const alcance: Alcance = a.perfil ? alcanceDeItem({ perfil: a.perfil }) : { tipo: "panel" };
      const deDuenos = ES_DE_LOS_DUENOS.test(`${a.titulo} ${a.detalle}`);
      return {
        clave: a.clave,
        titulo: a.titulo,
        porque: a.detalle,
        perfil: a.perfil,
        alcance,
        pedido: textoSinDatos(
          `Recomendación del Cerebro: ${a.titulo}. ${a.detalle} ${deDuenos ? "Esto lo tienen que hacer los dueños: prepará los pasos exactos para que lo hagan en 2 minutos." : "Buscá la causa y dejá el arreglo propuesto para el OK de los dueños."} No envíes mensajes a nadie.`,
        ).slice(0, 1400),
        href: a.href,
      };
    });
}

/** Conteo por gravedad (para el número de la pantalla Salud y la frase del Cerebro). */
export function conteoVivo(alertas: readonly AlertaViva[]): Record<Gravedad, number> {
  const c: Record<Gravedad, number> = { alta: 0, media: 0, info: 0 };
  for (const a of alertas) c[a.gravedad]++;
  return c;
}

/** Hora del cálculo, para «en vivo · 14:05». */
export function horaAr(ahora: Date): string {
  const d = new Date(ahora.getTime() - 3 * 3_600_000);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}
