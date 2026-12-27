/**
 * Portada como sala (26/12, orden 59: «este sí» del dueño a la muestra «Inicio vivo del panel»). Reglas puras: qué
 * dice cada escritorio, el saludo y la pared de Jarvis. Las cifras son las mismas de las tarjetas y abren su misma
 * lista. null = no se pudo leer: se muestra «—», nunca cero ni un total que parezca completo.
 */
import type { PerfilStats } from "@/lib/perfiles-stats";
import { desdeCuando, masVieja, momento, type CifrasEnPantalla } from "@/lib/cifras/anterior";
import { temaDe, type SlugPerfil } from "@/lib/marca";

export interface NegocioSala {
  slug: SlugPerfil;
  nombre: string;
  corto: string;
  rubro: string;
  tinta: string;
  captados: number | null;
  esperan: number | null;
  semana: { escribieron: number | null; captados: number | null };
  /** Cuándo se leyó lo pendiente y la semana, si no es de ahora (ISO). Con un dato viejo nunca se afirma «al día». */
  deAntes: string | null;
  semanaDeAntes: string | null;
  /** «de las 09:04» o «25/12 11:55», para carteles y dibujos; null si lo pendiente es de ahora. */
  viejo: string | null;
  /** Desactivado en la base: no es una falla de lectura. */
  inactivo: boolean;
}
export interface RespuestaPared {
  titulo: string;
  filas: { negocio: number; etiqueta: string; valor: number | null }[];
  nota?: string;
}
export interface RespuestaJarvis {
  pared: RespuestaPared;
  dice: string;
  /** Negocio y lista a la que lleva el botón; sin nada que resolver, no hay botón. */
  abrir: { negocio: number; que: "esperan" | "sin_derivar" | "escribieron"; texto: string } | null;
}

/** Orden 1 del dueño: VITA, Marketing, Compara, Automotores. Fijo acá; cada lugar tiene su escritorio en la sala. */
export const ESCRITORIOS: readonly Pick<NegocioSala, "slug" | "nombre" | "corto" | "rubro" | "tinta">[] = [
  { slug: "juridico", nombre: "VITA Abogados", corto: "VITA", rubro: "Jurídico", tinta: "#e2bd78" },
  { slug: "marketing", nombre: "Kocos Marketing", corto: "Marketing", rubro: "Marketing", tinta: "#ff8a4c" },
  { slug: "coberturas_medicas", nombre: "Compara Tu Obra Social", corto: "Compara", rubro: "Coberturas", tinta: "#83dcae" },
  { slug: "agencia_0km", nombre: "Automotores Kocos", corto: "Automotores", rubro: "0 km", tinta: "#c9d6e2" },
];

export function negociosDeSala(
  perfiles: PerfilStats[],
  cifras: Record<string, CifrasEnPantalla | null> = {},
  nombres: Partial<Record<SlugPerfil, { nombre: string }>> = {},
  /** Cuándo llegó lo que se muestra, si la última actualización falló entera (ISO). */
  leidoAntes?: string
): NegocioSala[] {
  return ESCRITORIOS.map((e) => {
    const p = perfiles.find((x) => temaDe(x.slug) === e.slug);
    const c = p ? cifras[p.id] : null;
    const semana = c?.semana;
    const deAntes = p ? masVieja(p.deAntes, leidoAntes) : undefined;
    return {
      ...e,
      nombre: nombres[e.slug]?.nombre || e.nombre,
      captados: p?.accion.sin_derivar ?? null,
      esperan: p?.accion.humano ?? null,
      semana: { escribieron: semana?.respuestas ?? null, captados: semana?.captados ?? null },
      deAntes: deAntes ?? null,
      semanaDeAntes: (c && masVieja(c.deAntes, leidoAntes)) ?? null,
      viejo: deAntes ? desdeCuando(deAntes).replace(/^del (\S+) a las /, "$1 ") : null,
      inactivo: perfiles.length > 0 && !p,
    };
  });
}

/** Con punto de miles, igual que en las fichas. */
const num = (n: number) => n.toLocaleString("es-AR");
const plural = (n: number, uno: string, varios: string) => (n === 1 ? uno : varios);
const sumar = (ns: NegocioSala[], de: (n: NegocioSala) => number | null) => {
  const activos = ns.filter((n) => !n.inactivo);
  const leidos = activos.map(de).filter((v): v is number => v !== null);
  return { total: leidos.reduce((s, v) => s + v, 0), completo: leidos.length === activos.length, alguno: leidos.length > 0 };
};
const juntar = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`);
const unir = (...partes: string[]) => partes.filter(Boolean).join(" ");
/** «No pude leer Marketing.» o nada. */
const sinLeer = (ns: NegocioSala[], de: (n: NegocioSala) => number | null) => {
  const faltan = ns.filter((n) => !n.inactivo && de(n) === null).map((n) => n.corto);
  return faltan.length ? `No pude leer ${juntar(faltan)}.` : "";
};
/** El que más tiene; con empate, el primero en el orden de los negocios. */
const elQueMas = (ns: NegocioSala[], de: (n: NegocioSala) => number | null) =>
  ns.reduce((mejor, n, i) => ((de(n) ?? 0) > (mejor < 0 ? 0 : (de(ns[mejor]) ?? 0)) ? i : mejor), -1);

export function hola(hora: number): string {
  return hora < 6 || hora >= 20 ? "Buenas noches" : hora < 13 ? "Buen día" : "Buenas tardes";
}

/**
 * Los renglones de cada negocio: quién espera y qué falta derivar. «Al día» solo con las dos cifras leídas ahora y en
 * cero; lo que no se leyó va con «—» y lo viejo, con su hora.
 */
export function pendientesDe(n: NegocioSala, leyendo = false): string[] {
  if (n.inactivo) return ["Inactivo"];
  const { esperan: e, captados: c } = n;
  if (e === null && c === null) return [leyendo ? "Leyendo" : "Sin dato"];
  const renglones = [e === null ? "— esperan" : e > 0 ? `${num(e)} ${plural(e, "espera", "esperan")}` : "", c === null ? "— sin derivar" : c > 0 ? `${num(c)} sin derivar` : ""].filter(Boolean);
  if (e === 0 && c === null) renglones.unshift("Nadie espera");
  if (!renglones.length && !n.viejo) return ["Al día"];
  if (!renglones.length) renglones.push("Sin pendientes");
  return n.viejo ? [...renglones, n.viejo] : renglones;
}
/** «Los datos de VITA son de las 09:04: todavía no se pudieron actualizar.» o nada. */
export function avisoViejo(ns: NegocioSala[], de: (n: NegocioSala) => string | null = (n) => masVieja(n.deAntes ?? undefined, n.semanaDeAntes ?? undefined) ?? null): string {
  const viejos = ns.filter(de);
  if (!viejos.length) return "";
  const cuando = desdeCuando(masVieja(...viejos.map((n) => de(n)!))!);
  const quienes = juntar(viejos.map((n) => n.corto));
  if (viejos.some((n) => desdeCuando(de(n)!) !== cuando)) return `Hay datos sin actualizar de ${quienes}; lo más viejo es ${cuando}.`;
  return `Los datos de ${quienes} son ${cuando}: todavía no se pudieron actualizar.`;
}

export function saludo(ns: NegocioSala[], hora: number, leyendo = false): { titulo: string; texto: string } {
  const h = hola(hora);
  const esperan = (n: NegocioSala) => n.esperan;
  const { total, completo, alguno } = sumar(ns, esperan);
  if (leyendo) return { titulo: h, texto: "Estoy leyendo los cuatro negocios. Ya podés entrar a cualquiera." };
  if (!alguno) return { titulo: h, texto: "No pude leer quién espera respuesta. Se vuelve a intentar sola en un minuto." };
  const falta = sinLeer(ns, esperan);
  const viejos = ns.filter((n) => n.deAntes);
  // Corto: la hora de cada uno está en su cartel.
  const viejo = viejos.length === 1 ? `El dato de ${viejos[0].corto} es ${desdeCuando(viejos[0].deAntes!)}.` : viejos.length ? "Hay datos de antes: mirá la hora en cada negocio." : "";
  if (total === 0) {
    const desde = masVieja(...ns.map((n) => n.deAntes ?? undefined));
    const titulo = desde ? `Nadie esperaba ${momento(desde).startsWith("las") ? "a " : ""}${momento(desde)}` : "Nadie espera tu respuesta";
    if (!completo) return { titulo: "Falta leer una parte", texto: unir("En lo que pude ver no espera nadie.", falta, viejo) };
    const d = sumar(ns, (n) => n.captados);
    const quien = elQueMas(ns, (n) => n.captados);
    const faltan = sinLeer(ns, (n) => n.captados);
    const quedan = d.total > 0 ? `${plural(d.total, "Queda 1 captado", `Quedan ${num(d.total)} captados`)} sin derivar; empezá por ${ns[quien].corto}.` : "";
    return { titulo, texto: unir(`${h}.`, quedan, faltan, viejo) + (quedan || faltan || viejo ? "" : " Quedaste al día.") };
  }
  const primero = ns[elQueMas(ns, esperan)];
  return {
    titulo: `${num(total)} ${plural(total, "persona espera", "personas esperan")} tu respuesta`,
    texto: unir(`${h}. Empezá por ${primero.corto}: ahí ${plural(primero.esperan!, "espera", "esperan")} ${num(primero.esperan!)}.`, falta, viejo),
  };
}

/** Las tres consultas que se contestan al toque con lo que ya está leído, sin gastar IA. */
export const IDEAS = [
  { clave: "esperan", texto: "¿Quién espera respuesta?", breve: "¿Quién espera?" },
  { clave: "semana", texto: "¿Cómo viene la semana?", breve: "¿Y la semana?" },
  { clave: "derivar", texto: "¿Qué falta derivar?", breve: "¿Qué derivo?" },
] as const;
export type ClaveIdea = (typeof IDEAS)[number]["clave"];

const filasDe = (ns: NegocioSala[], de: (n: NegocioSala) => number | null) =>
  ns.map((n, negocio) => ({ negocio, etiqueta: n.corto, valor: de(n) })).filter((f) => !ns[f.negocio].inactivo).sort((a, b) => (b.valor ?? -1) - (a.valor ?? -1));

const TITULOS: Record<ClaveIdea, string> = { esperan: "Esperan respuesta", semana: "Escribieron esta semana", derivar: "Captados sin derivar" };

export function respuestaDeIdea(clave: ClaveIdea, ns: NegocioSala[], leyendo = false): RespuestaJarvis {
  if (leyendo) return { pared: { titulo: TITULOS[clave], filas: filasDe(ns, () => null) }, dice: "Estoy leyendo los cuatro negocios.", abrir: null };
  if (clave === "semana") {
    const e = sumar(ns, (n) => n.semana.escribieron);
    const c = sumar(ns, (n) => n.semana.captados);
    const falta = sinLeer(ns, (n) => (n.semana.escribieron === null || n.semana.captados === null ? null : 0));
    const i = elQueMas(ns, (n) => n.semana.escribieron);
    return {
      pared: { titulo: TITULOS.semana, filas: filasDe(ns, (n) => n.semana.escribieron), nota: c.alguno && c.completo ? `${num(c.total)} ${plural(c.total, "captado", "captados")} desde el lunes` : undefined },
      dice: unir(
        e.alguno ? `Desde el lunes ${plural(e.total, "escribió 1 persona", `escribieron ${num(e.total)} personas`)}.` : "",
        c.alguno ? `${plural(c.total, "Quedó 1 captado", `Quedaron ${num(c.total)} captados`)}.` : "",
        falta,
        avisoViejo(ns, (n) => n.semanaDeAntes)
      ),
      abrir: i < 0 ? null : { negocio: i, que: "escribieron", texto: `Ver los de ${ns[i].corto}` },
    };
  }
  const de = clave === "esperan" ? (n: NegocioSala) => n.esperan : (n: NegocioSala) => n.captados;
  const { total, completo, alguno } = sumar(ns, de);
  const i = elQueMas(ns, de);
  const falta = sinLeer(ns, de);
  const filas = filasDe(ns, de);
  const viejo = avisoViejo(ns, (n) => n.deAntes);
  if (clave === "esperan") {
    return {
      pared: { titulo: TITULOS.esperan, filas, nota: i < 0 ? undefined : `Primero ${ns[i].corto}` },
      dice: unir(
        total > 0 ? `${plural(total, "Hay 1 persona", `Hay ${num(total)} personas`)} esperando y ${num(ns[i].esperan!)} ${plural(ns[i].esperan!, "es", "son")} de ${ns[i].corto}.` : alguno && completo ? (viejo ? "No esperaba nadie." : "No espera nadie. Está todo contestado.") : "",
        falta,
        viejo
      ),
      abrir: i < 0 ? null : { negocio: i, que: "esperan", texto: `Responder en ${ns[i].corto}` },
    };
  }
  return {
    pared: { titulo: TITULOS.derivar, filas, nota: total > 0 ? "Derivás vos, desde su lista" : undefined },
    dice: unir(total > 0 ? `${plural(total, "Hay 1 captado", `Hay ${num(total)} captados`)} sin derivar. Abrí la lista y los pasás vos.` : alguno && completo ? `No ${viejo ? "quedaba" : "queda"} ningún captado sin derivar.` : "", falta, viejo),
    abrir: i < 0 ? null : { negocio: i, que: "sin_derivar", texto: `Derivar los de ${ns[i].corto}` },
  };
}

const sinTildes = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const EXACTAS: Record<ClaveIdea, RegExp> = {
  esperan: /^(quien|quienes|cuantos|cuantas personas)? ?(me )?(espera|esperan)( (una |mi |tu )?respuesta)?$|^a quien (le )?(respondo|contesto)( primero)?$/,
  semana: /^como (viene|va|vamos)( en)?( con)?( la| esta)? semana$|^resumen de (la|esta) semana$/,
  derivar: /^(que|quien|quienes|cuantos)( captados)? (falta|faltan) derivar$|^captados sin derivar$|^que derivo$/,
};
/** Solo la pregunta tal cual: cualquier otra cosa va al Jarvis completo, para no contestar con una cifra que no pidió. */
export function ideaDePregunta(texto: string): ClaveIdea | null {
  const t = sinTildes(texto).replace(/[¿?¡!.,]/g, " ").replace(/\s+/g, " ").trim();
  return (Object.keys(EXACTAS) as ClaveIdea[]).find((k) => EXACTAS[k].test(t)) ?? null;
}
