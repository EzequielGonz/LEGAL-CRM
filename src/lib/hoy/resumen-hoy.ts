/**
 * Lógica pura de la pantalla «Hoy» renovada (22/11): saludo según la hora argentina, las dos frases de
 * Jarvis, las filas de «Para decidir» y la franja de estado. Sin base, sin navegador y sin reloj propio:
 * quien llama pasa la hora y los conteos, así el resultado es idéntico en servidor y cliente y se prueba
 * sin red. Nunca lleva el nombre de una persona (el saludo es «Buen día», sin nombre inventado).
 */
import { estadoDeCampana } from "@/lib/definiciones/campanas";

/** Hora (0 a 23) en Buenos Aires para un instante dado. */
export function horaEnBuenosAires(ahora: Date): number {
  const h = Number(new Intl.DateTimeFormat("es-AR", { hour: "numeric", hourCycle: "h23", timeZone: "America/Argentina/Buenos_Aires" }).format(ahora));
  return Number.isFinite(h) ? h % 24 : 12;
}

/** Saludo según la hora de Buenos Aires, con las mismas reglas que el parte de Jarvis: de 5 a 11 «Buen día», de 12 a 19 «Buenas tardes», el resto «Buenas noches». */
export function saludoPorHora(hora: number): string {
  if (hora >= 5 && hora < 12) return "Buen día";
  if (hora >= 12 && hora < 20) return "Buenas tardes";
  return "Buenas noches";
}

const plural = (n: number, uno: string, varios: string) => `${n.toLocaleString("es-AR")} ${n === 1 ? uno : varios}`;

export interface ConteosHoy {
  /**
   * 05/12 · cifras únicas: «Esperan respuesta» (te escribieron o pidieron una persona, sin repetir a nadie).
   * Es la misma cifra de Resumen, Perfiles, Activos y Chats. null = no se pudo leer.
   */
  esperan: number | null;
  /** Captados que faltan derivar. null = no se pudo leer (06/12: antes se convertía en 0). */
  porDerivar: number | null;
  /** De esos captados, cuántos esperan el llamado hace más de 24 horas. */
  esperanDeMas: number;
  /** Posibles captaciones para revisar. */
  posibles: number;
  /** De los que esperan, cuántos pidieron hablar con una persona (ya están dentro de `esperan`). */
  pidenPersona?: number | null;
  /** Recordatorios que vencen hoy o ya vencieron. null = no se pudieron leer. */
  recordatorios?: number | null;
  /** Cifras que no se pudieron leer (06/12): con alguna, nunca se dice «Todo al día». */
  sinLeer?: number;
}

/**
 * Las dos frases cortas de Jarvis, sin jerga.
 * 05/12: «Todo al día» solo si de verdad no hay nada: antes lo decía con gente que había pedido una persona
 * (en Autos, «Todo al día» con una persona esperando) porque solo miraba la cola del bot.
 */
export function frasesDeHoy(c: ConteosHoy): [string, string?] {
  const a: string[] = [];
  // 06/12 (revisión): sin «mirá la lista de abajo»: esa lista (la cola «Atención humana») se archivó el 05/12.
  if (c.esperan === null) a.push("No pude contar quién espera una respuesta: abrí «Ver quiénes esperan» en «Para decidir».");
  else if (c.esperan > 0) a.push(c.esperan === 1 ? "Una persona te espera para que le respondas." : `${c.esperan.toLocaleString("es-AR")} personas te esperan para que les respondas.`);
  if (c.porDerivar === null) a.push("No pude contar los captados sin derivar.");
  else if (c.porDerivar > 0) a.push(c.porDerivar === 1 ? "Hay un captado para pasar a quien lo atiende." : `Hay ${c.porDerivar.toLocaleString("es-AR")} captados para pasar a quien los atiende.`);
  const rec = c.recordatorios ?? 0;
  if (c.recordatorios === null) a.push("No pude leer los recordatorios de hoy.");
  else if (rec > 0) a.push(rec === 1 ? "Tenés un recordatorio para hoy." : `Tenés ${rec.toLocaleString("es-AR")} recordatorios para hoy.`);
  if (c.posibles > 0) a.push(c.posibles === 1 ? "Hay una posible captación para revisar." : `Hay ${c.posibles.toLocaleString("es-AR")} posibles captaciones para revisar.`);
  if (a.length === 0 && (c.sinLeer ?? 0) > 0) return ["No pude leer todas las cifras de hoy.", "Las que faltan figuran como «—» y no son cero."];
  if (a.length === 0) return ["Todo al día: no hay nadie esperando una respuesta tuya.", "Cuando entre algo, lo vas a ver acá."];
  if (a.length === 1 && c.esperanDeMas > 0) a.push(c.esperanDeMas === 1 ? "Uno espera hace más de 24 horas." : `${c.esperanDeMas.toLocaleString("es-AR")} esperan hace más de 24 horas.`);
  return [a[0], a[1]];
}

export interface FilaDecidir {
  clave: string;
  titulo: string;
  detalle: string;
  boton: string;
  /** Adónde lleva el botón: la lista con exactamente las personas que cuenta el título. */
  href: string;
  /** Para ordenar: lo urgente primero. */
  urgencia: number;
  /** Lista corta que se puede resolver ahí mismo, sin salir de Hoy (responder, tomar el chat, derivar). */
  enLugar?: "esperan" | "sinDerivar";
}

export interface EntradaDecidir extends ConteosHoy {
  /** Lista «Esperan respuesta» (la misma cifra que el título). */
  hrefResponder: string;
  /** Lista «Captados sin derivar». */
  hrefDerivar: string;
  hrefPosibles: string;
  campana?: { texto: string; href: string; tono: "rojo" | "amarillo" | "verde" | "gris" } | null;
  /** 11/12 (QA B1): de los que esperan, cuántos no recibieron ninguna respuesta (ni del bot). */
  sinRespuesta?: number;
  /** 12/12 (PO-07): sin ninguna línea que pueda enviar, «Responder» no sirve: la fila lleva a conectar una. */
  sinLinea?: { href: string } | null;
}

/**
 * Filas de «Para decidir»: una por tipo de pendiente, con verbo y botón; no lleva nombres ni teléfonos.
 * 05/12: cada botón abre la lista de esa cifra (antes «Responder» y «Derivar» solo recargaban Hoy con «Ver más»
 * abierto). «Pidieron una persona» ya no es una fila aparte: esas personas están dentro de «Responder a N».
 */
export function filasParaDecidir(e: EntradaDecidir): FilaDecidir[] {
  const f: FilaDecidir[] = [];
  // 06/12 (revisión): una cifra que no se pudo leer no desaparece: queda su fila con el botón a la lista.
  // Antes no se agregaba nada y, sin otras filas, «Para decidir» decía «Todo al día» con gente que quizá esperaba.
  if (e.esperan === null)
    f.push({ clave: "responder", titulo: "No se pudo contar quién espera respuesta", detalle: "Abrí la lista para ver quiénes esperan", boton: "Ver quiénes esperan", href: e.hrefResponder, urgencia: 1 });
  if (e.porDerivar === null)
    f.push({ clave: "derivar", titulo: "No se pudo contar los captados sin derivar", detalle: "Abrí la lista para ver quiénes faltan", boton: "Ver captados", href: e.hrefDerivar, urgencia: 1 });
  if ((e.esperan ?? 0) > 0) {
    const n = e.esperan as number;
    const piden = Math.min(e.pidenPersona ?? 0, n);
    const sinNada = Math.min(e.sinRespuesta ?? 0, n);
    const base =
      piden === 0 ? "Te escribieron y nadie les contestó" : piden === n ? (n === 1 ? "Pidió hablar con una persona" : "Pidieron hablar con una persona") : `${piden.toLocaleString("es-AR")} de ${plural(n, "persona", "personas")} pidieron hablar con alguien`;
    // 11/12 (QA B1): se dice primero cuántos no recibieron ninguna respuesta (van arriba en la lista).
    const detalle = sinNada > 0 ? `${sinNada.toLocaleString("es-AR")} sin ninguna respuesta · ${base}` : base;
    if (e.sinLinea)
      f.push({ clave: "responder", titulo: `${plural(n, "persona espera", "personas esperan")} y no hay línea para responder`, detalle: "Conectá una línea de WhatsApp: hasta entonces no sale ninguna respuesta", boton: "Conectar una línea", href: e.sinLinea.href, urgencia: 1 });
    else f.push({ clave: "responder", titulo: `Responder a ${plural(n, "persona", "personas")}`, detalle, boton: "Responder", href: e.hrefResponder, urgencia: 1, enLugar: "esperan" });
  }
  if (e.porDerivar !== null && e.porDerivar > 0)
    f.push({
      clave: "derivar",
      titulo: `Derivar a ${plural(e.porDerivar, "captado", "captados")}`,
      detalle: e.esperanDeMas > 0 ? `${e.esperanDeMas === 1 ? "Uno espera" : `${e.esperanDeMas.toLocaleString("es-AR")} esperan`} hace más de 24 horas` : "Pidieron o aceptaron la llamada",
      boton: "Derivar",
      href: e.hrefDerivar,
      urgencia: e.esperanDeMas > 0 ? 1 : 2,
      enLugar: "sinDerivar",
    });
  if (e.campana && (e.campana.tono === "rojo" || e.campana.tono === "amarillo")) f.push({ clave: "campana", titulo: "Revisar la campaña", detalle: e.campana.texto, boton: "Ver", href: e.campana.href, urgencia: e.campana.tono === "rojo" ? 2 : 3 });
  if (e.posibles > 0) f.push({ clave: "posibles", titulo: `Revisar ${plural(e.posibles, "posible captación", "posibles captaciones")}`, detalle: "Mostraron interés y falta confirmarlo", boton: "Revisar", href: e.hrefPosibles, urgencia: 3 });
  return f.sort((a, b) => a.urgencia - b.urgencia);
}

type TonoHoy = "rojo" | "amarillo" | "verde" | "gris";

export interface ChipHoy {
  tono: TonoHoy;
  texto: string;
}

/**
 * Chip de la línea (24/12). «Sin línea» solo si la lista de líneas se leyó y está vacía; sin respuesta de Meta
 * (`informe` null), la línea queda «sin comprobar».
 */
export function chipDeLineaHoy(e: { leidas: boolean; linea: { label: string } | null; informe: { ok: boolean; calidad?: string | null; etiqueta?: string | null } | null }): ChipHoy {
  if (!e.leidas) return { tono: "gris", texto: "Línea de WhatsApp · sin comprobar" };
  if (!e.linea) return { tono: "rojo", texto: "Sin línea de WhatsApp" };
  const nombre = `Línea ${e.linea.label}`;
  if (!e.informe) return { tono: "gris", texto: `${nombre} · sin comprobar` };
  if (!e.informe.ok) return { tono: "rojo", texto: `${nombre} · ${(e.informe.etiqueta ?? "con problema").toLowerCase()}` };
  const { calidad } = e.informe;
  return { tono: calidad === "baja" ? "rojo" : calidad === "media" ? "amarillo" : "verde", texto: `${nombre} · calidad ${calidad ?? "sin calificar"}` };
}

/**
 * Chip de la campaña (24/12). «Ninguna campaña activa» solo si la lista se leyó y está vacía; si faltan sus cifras
 * (`comprobada` false), no se muestra «0 de 0».
 */
export function chipDeCampanaHoy(e: { leidas: boolean; nombre: string | null; estado: ChipHoy | null; comprobada: boolean }): ChipHoy {
  if (!e.leidas) return { tono: "gris", texto: "Campañas · sin comprobar" };
  if (!e.estado) return { tono: "gris", texto: "Ninguna campaña activa" };
  return e.comprobada ? e.estado : { tono: "gris", texto: `Campaña «${e.nombre}» · sin comprobar` };
}

/** Lo que el tablero leyó de una campaña. `cifras` en null (o alguna de sus partes) = no se pudo leer, no es cero. */
export interface LecturaCampana {
  id: string;
  nombre: string;
  status: string;
  pauseReason?: string | null;
  /** En curso, pero su línea de Wasender no puede enviar. */
  frenada: boolean;
  /** false: no se pudo leer el estado de su línea. */
  lineaLeida: boolean;
  cifras: { metricas: { prospectos: number; enviados: number; fallidos: number } | null; fallidos: number | null } | null;
}

export interface CampanaHoy extends ChipHoy {
  id: string;
  nombre: string;
  enCurso: boolean;
  frenada: boolean;
  comprobada: boolean;
  /** Enviados sobre el total, solo en curso y con las cifras leídas. */
  avance: { enviados: number; total: number } | null;
}

/** Cómo está una campaña para Hoy. Pausada o frenada se sabe sin las cifras; «enviando» o «con fallas», no. */
export function campanaHoy(c: LecturaCampana): CampanaHoy {
  const enCurso = c.status === "en_curso";
  const metricas = c.cifras?.metricas ?? null;
  const fallidos = c.cifras?.fallidos ?? null;
  const comprobada = !enCurso || c.frenada || (metricas !== null && fallidos !== null && c.lineaLeida);
  const estado = estadoDeCampana({
    status: c.status,
    pauseReason: c.pauseReason,
    nombre: c.nombre,
    frenadaPorLinea: c.frenada,
    prospectos: metricas?.prospectos ?? 0,
    enviados: metricas?.enviados ?? 0,
    fallidos: metricas?.fallidos ?? 0,
    fallidos24h: fallidos ?? 0,
  });
  return {
    ...chipDeCampanaHoy({ leidas: true, nombre: c.nombre, estado, comprobada }),
    id: c.id,
    nombre: c.nombre,
    enCurso,
    frenada: c.frenada,
    comprobada,
    avance: enCurso && metricas ? { enviados: metricas.enviados, total: metricas.prospectos } : null,
  };
}

/** Campañas en curso con problemas, para la franja. Las pausadas no van: ya vienen en los motivos de paro. */
export function campanasEnProblemas(campanas: CampanaHoy[]): CampanaHoy[] {
  return campanas.filter((c) => c.enCurso && (c.tono === "rojo" || c.tono === "amarillo"));
}

/** La campaña que muestra el chip: en curso antes que pausada y, entre las que están en curso, la que está peor. */
export function campanaPrincipal(campanas: CampanaHoy[]): CampanaHoy | null {
  const problemas = campanasEnProblemas(campanas);
  return problemas.find((c) => c.tono === "rojo") ?? problemas[0] ?? campanas.find((c) => c.enCurso) ?? campanas[0] ?? null;
}

/** Lo que Hoy no pudo leer, en palabras (24/12): con algo acá, la franja no dice «Todo en orden». */
export function loSinComprobar(leido: { salud: boolean; lineas: boolean; campanas: boolean; bot: boolean; pausa: boolean }): string[] {
  const nombres = { salud: "la salud del sistema", lineas: "la línea de WhatsApp", campanas: "las campañas", bot: "el bot", pausa: "la pausa general" };
  return (Object.keys(nombres) as (keyof typeof nombres)[]).filter((k) => !leido[k]).map((k) => nombres[k]);
}

export type EstadoFranja = "ok" | "aviso" | "mal";

export interface EntradaFranja {
  /** Problemas que frenan la operación (rojos de Salud). */
  rojos: number;
  /** Puntos para revisar (amarillos de Salud). */
  amarillos: number;
  /** Texto del primer problema, ya en palabras simples. */
  primero?: string | null;
  hrefSalud: string;
  /** Líneas de WhatsApp que la pantalla vio caídas (rojo) o dudosas (amarillo), con su enlace. */
  lineas: { tono: "rojo" | "amarillo" | "verde" | "gris"; texto: string; href?: string }[];
  /** 4/12: motivos por los que el perfil está frenado (pausa, campaña pausada o con problemas, bot apagado). No son líneas y no se cuentan como tales. */
  paros?: { tono: "rojo" | "amarillo" | "verde" | "gris"; texto: string; href?: string }[];
  /** Cifras que no se pudieron leer. */
  cifrasSinLeer?: number;
  /** Lo que no se pudo comprobar (`loSinComprobar`). */
  sinComprobar?: string[];
}

export interface Franja {
  estado: EstadoFranja;
  titulo: string;
  detalle: string | null;
  accion: string | null;
  href: string | null;
  /**
   * 11/12: la franja solo repite lo de Salud. El aviso único del sistema (arriba de todas las pantallas) ya lo
   * dice, así que Hoy no la muestra otra vez.
   */
  deSalud?: boolean;
}

/** Una sola franja de estado: «Todo en orden» o lo más grave, con su enlace. Lo grave nunca queda detrás de «Ver más». */
export function franjaDeEstado(e: EntradaFranja): Franja {
  const lineasRojas = e.lineas.filter((l) => l.tono === "rojo");
  const lineasAmarillas = e.lineas.filter((l) => l.tono === "amarillo");
  if (e.rojos > 0)
    return { estado: "mal", titulo: e.rojos === 1 ? "Un problema frena la operación" : `${e.rojos} problemas frenan la operación`, detalle: e.primero ?? null, accion: "Ver qué hacer", href: e.hrefSalud, deSalud: true };
  if (lineasRojas.length > 0)
    return { estado: "mal", titulo: lineasRojas.length === 1 ? "Una línea con problema" : `${lineasRojas.length} líneas con problema`, detalle: lineasRojas[0].texto, accion: "Ver", href: lineasRojas[0].href ?? e.hrefSalud };
  const parosRojos = (e.paros ?? []).filter((p) => p.tono === "rojo");
  const parosAmarillos = (e.paros ?? []).filter((p) => p.tono === "amarillo");
  if (parosRojos.length > 0)
    return { estado: "mal", titulo: parosRojos.length === 1 ? "Algo frena este perfil" : `${parosRojos.length} cosas frenan este perfil`, detalle: parosRojos[0].texto, accion: "Ver", href: parosRojos[0].href ?? e.hrefSalud };
  const puntos = e.amarillos + lineasAmarillas.length + parosAmarillos.length;
  if (puntos > 0) return { estado: "aviso", titulo: puntos === 1 ? "Un punto para revisar" : `${puntos} puntos para revisar`, detalle: e.primero ?? lineasAmarillas[0]?.texto ?? parosAmarillos[0]?.texto ?? null, accion: "Ver", href: e.amarillos > 0 ? e.hrefSalud : lineasAmarillas[0]?.href ?? parosAmarillos[0]?.href ?? e.hrefSalud, ...(lineasAmarillas.length + parosAmarillos.length === 0 ? { deSalud: true } : {}) };
  const faltan = [...(e.sinComprobar ?? [])];
  if (faltan.length > 0) {
    if ((e.cifrasSinLeer ?? 0) > 0) faltan.push("algunas cifras");
    const lista = faltan.length === 1 ? faltan[0] : `${faltan.slice(0, -1).join(", ")} y ${faltan[faltan.length - 1]}`;
    return { estado: "aviso", titulo: "No pude comprobar todo", detalle: `Falta comprobar ${lista}.`, accion: null, href: null };
  }
  if ((e.cifrasSinLeer ?? 0) > 0)
    return { estado: "aviso", titulo: "Faltan algunas cifras", detalle: "No se pudieron leer; figuran como «—» y no son cero.", accion: null, href: null };
  return { estado: "ok", titulo: "Todo en orden", detalle: "La línea y las campañas andan bien.", accion: null, href: null };
}

/** Fracción para el anillo grande: captados que esperan sobre (esperan + ya derivados esta semana). Nunca divide por cero. */
export function metaDelAnillo(porDerivar: number, derivadosSemana: number | null): number {
  return Math.max(1, porDerivar + Math.max(0, derivadosSemana ?? 0));
}
