/**
 * El dato anterior, con su hora (25/12, etapa 1C). Cuando una actualización llega con huecos (un rubro lento o una
 * lectura que falló), la pantalla conserva lo último que sí se leyó y dice de cuándo es. Nunca un cero inventado, y
 * con datos viejos nunca se afirma «Todo al día». Funciones puras: las usa el navegador.
 */
import type { CampoTarjeta, PerfilStats } from "@/lib/perfiles-stats";
import type { ResumenCifras } from "@/lib/cartera-servidor";

/** Las cifras de «Esta semana», con la hora de lo que se conservó de antes. */
export type CifrasEnPantalla = ResumenCifras & { deAntes?: string };

/** La más vieja de las horas (ISO) que haya. */
export function masVieja(...horas: (string | undefined)[]): string | undefined {
  return horas.filter((h): h is string => !!h).sort((a, b) => Date.parse(a) - Date.parse(b))[0];
}

function copiar(de: PerfilStats, a: PerfilStats, campo: CampoTarjeta): void {
  if (campo === "captados") {
    a.agendados = de.agendados;
    a.cerrados = de.cerrados;
    a.accion = { ...a.accion, sin_derivar: de.accion.sin_derivar, revision: de.accion.revision };
  } else if (campo === "esperan") a.accion = { ...a.accion, humano: de.accion.humano };
  else if (campo === "casos") a.casos = de.casos;
  else if (campo === "recibidos") a.recibidos24h = de.recibidos24h;
  else if (campo === "campana") a.campana = de.campana;
  else a.programadas = de.programadas;
}

/** `leidoAntes`: cuándo llegó la respuesta anterior (la que se está mostrando). */
export function conservarPerfiles(antes: PerfilStats[], nuevos: PerfilStats[], leidoAntes: string): PerfilStats[] {
  return nuevos.map((nuevo) => {
    const faltan = nuevo.sinLeer ?? [];
    const viejo = antes.find((p) => p.id === nuevo.id);
    if (!faltan.length || !viejo) return nuevo;
    const sinDato = new Set(viejo.sinLeer ?? []);
    const conservados = faltan.filter((c) => !sinDato.has(c));
    if (!conservados.length) return nuevo;
    const p: PerfilStats = { ...nuevo, sinLeer: faltan.filter((c) => sinDato.has(c)), alDia: null };
    for (const campo of conservados) copiar(viejo, p, campo);
    p.deAntes = masVieja(viejo.deAntes ?? leidoAntes, nuevo.deAntes);
    return p;
  });
}

/** Recién pausada: la tarjeta lo dice ya, aunque la lectura siguiente falle y se conserve lo anterior. */
export function marcarPausada(perfiles: PerfilStats[], campanaId: string): PerfilStats[] {
  return perfiles.map((p) => (p.campana?.id === campanaId ? { ...p, campana: { ...p.campana, estado: "pausada" } } : p));
}

/** Lo mismo en «Campaña enviando» de la última base. */
export function marcarPausadaEnCifras(cifras: Record<string, CifrasEnPantalla | null>, campanaId: string): Record<string, CifrasEnPantalla | null> {
  return Object.fromEntries(
    Object.entries(cifras).map(([rubro, c]) => [rubro, c?.ultimaBase?.campanaId === campanaId ? { ...c, ultimaBase: { ...c.ultimaBase, estado: "pausada" } } : c])
  );
}

const DE_LA_SEMANA = ["respuestas", "captados", "citas", "derivados"] as const;

/** ¿A las cifras les falta algo? (para anotarlo en el registro y para pedirlas pronto otra vez). */
export function cifrasIncompletas(c: ResumenCifras): boolean {
  return c.ultimaBaseSinLeer || DE_LA_SEMANA.some((k) => c.semana[k] === null);
}

function conservarUna(viejo: CifrasEnPantalla, nuevo: CifrasEnPantalla, leidoAntes: string): CifrasEnPantalla {
  const c: CifrasEnPantalla = { ...nuevo, semana: { ...nuevo.semana } };
  let conservo = false;
  // Cambió la semana: lo de la anterior no se arrastra.
  if (viejo.semana.desde === nuevo.semana.desde) {
    for (const k of DE_LA_SEMANA) {
      if (c.semana[k] === null && viejo.semana[k] !== null) {
        c.semana[k] = viejo.semana[k];
        conservo = true;
      }
    }
  }
  if (nuevo.ultimaBaseSinLeer && !viejo.ultimaBaseSinLeer) {
    c.ultimaBase = viejo.ultimaBase;
    c.ultimaBaseSinLeer = false;
    conservo = true;
  }
  if (conservo) c.deAntes = masVieja(viejo.deAntes ?? leidoAntes, nuevo.deAntes);
  return c;
}

export function conservarCifras(antes: Record<string, CifrasEnPantalla | null>, nuevas: Record<string, CifrasEnPantalla | null>, leidoAntes: string): Record<string, CifrasEnPantalla | null> {
  return Object.fromEntries(
    Object.entries(nuevas).map(([rubro, nuevo]) => {
      const viejo = antes[rubro];
      if (!viejo) return [rubro, nuevo];
      return [rubro, nuevo ? conservarUna(viejo, nuevo, leidoAntes) : { ...viejo, deAntes: viejo.deAntes ?? leidoAntes }];
    })
  );
}

/** «las 14:32», o «el 25/12 a las 14:32» si no es de hoy. Hora de Argentina. */
export function momento(desde: string, ahora: Date = new Date()): string {
  const zona = "America/Argentina/Buenos_Aires";
  const fecha = new Date(desde);
  const dia = (d: Date) => d.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", timeZone: zona });
  const hora = fecha.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: zona });
  return dia(fecha) === dia(ahora) ? `las ${hora}` : `el ${dia(fecha)} a las ${hora}`;
}
/** «de las 14:32» o «del 25/12 a las 14:32». */
export const desdeCuando = (desde: string, ahora?: Date) => `de ${momento(desde, ahora)}`.replace(/^de el /, "del ");

/** «Algunos datos son de las 14:32…», con el día si no es de hoy. */
export function textoDeAntes(desde: string, ahora: Date = new Date()): string {
  return `Algunos datos son ${desdeCuando(desde, ahora)}: todavía no se pudieron actualizar.`;
}

/** La hora más vieja entre lo conservado de la tarjeta y de sus cifras. */
export function horaDeAntes(p: PerfilStats, c: CifrasEnPantalla | null): string | undefined {
  return masVieja(p.deAntes, c?.deAntes);
}

/**
 * ¿Hay que avisar «Faltan datos»? Solo cuando no se puede afirmar «Todo al día» y queda algo sin ningún dato, sin que
 * lo diga ya otro aviso de la tarjeta (sin derivar y esperan tienen el suyo).
 */
export function faltanDatos(p: PerfilStats): boolean {
  if (p.alDia !== null || p.accion.sin_derivar === null || p.accion.humano === null) return false;
  return p.deAntes ? (p.sinLeer?.length ?? 0) > 0 : true;
}
