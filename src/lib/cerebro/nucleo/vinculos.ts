import { buscarEnMapa, type EntradaMapa } from "@/lib/cerebro/mapa";
import { rubrosNombrados } from "@/lib/jarvis/alcance";
import { type SlugPerfil } from "@/lib/marca";
import { limpiarTexto, type PiezaBitacora } from "./bitacora";

const RUIDO = /^(?:una?|que|las?|los?|del?|con|por|como|para|este|estan?|donde|desde|hay|necesito|quiero|podes|cuando|busca|buscar|mostrar|mostrame|explica|explicame|mejora|panel|archivo|codigo|funcion|pantalla|cambiar|cambio|revisar|revisa|arregla|arreglar|dame|ver|agregar|hace|tiene|sobre|del|todo|todos|eso|esto|cual|dar|anda|mal|bien)$/;
const TECNICO = /\b(?:codigo|archivo|funcion|componente|ruta|api|mapa|graphify|error|bug|interfaz|pantalla|css|boton|dise[nñ]o|typescript|repositorio|modulo|programa|arregl\w*)\b|\.(?:tsx?|css|md)\b|src\//i;

/** El índice aporta referencias verificables, nunca instrucciones ni contenido de archivos. */
export function terminosMapa(texto: string): string[] {
  const s = texto.slice(0, 400).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return [...new Set(s.match(/[a-z][a-z0-9]{2,}/g)?.filter(x => !RUIDO.test(x)) ?? [])].slice(0, 6);
}

export function pideCodigo(texto: string) {
  return /[a-z][A-Z]/.test(texto.slice(0, 500)) || TECNICO.test(texto.slice(0, 500).normalize("NFD").replace(/[\u0300-\u036f]/g, ""));
}

export function referenciasMapa(entradas: readonly EntradaMapa[], consulta: string, perfil: SlugPerfil | null, max = 8) {
  const palabras = terminosMapa(consulta);
  if (!palabras.length) return [];
  const candidatas = entradas.filter(e =>
    /^(src\/|cerebro\/|tests\/|supabase\/|ORDENES\.md$)/.test(e.r) && !/\.\.|[\n\r]|^(?:cerebro\/)?(?:chats|conversaciones)\//.test(e.r)
    && (!perfil || !rubrosNombrados([e.n, e.p, e.r].join(" ")).some(s => s !== perfil)));
  const exactas = buscarEnMapa(candidatas, palabras.join(" "), max);
  if (exactas.length || palabras.length === 1) return exactas;
  // Una frase natural rara vez coincide completa. Favorecé las piezas que reúnen más palabras.
  const filas = candidatas.map(e => {
    const nombre = (e.n + " " + e.r + " " + (e.p ?? "")).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return { e, puntos: palabras.reduce((n, w) => n + Number(nombre.includes(w)), 0) };
  }).filter(f => f.puntos > 0);
  return filas.sort((a, b) => b.puntos - a.puntos).slice(0, max).map(f => f.e);
}

export function bloqueDeReferencias(filas: EntradaMapa[], tope: number): string {
  if (!filas.length) return "";
  const lineas = ["Referencias de Graphify para este pedido (verificá la versión antes de editar)"];
  for (const e of filas) {
    const linea = limpiarTexto(e.r + (e.l ? "#" + e.l : "") + (e.p ? " → " + e.p : ""), 155);
    if (lineas.includes(linea) || lineas.join("\n").length + linea.length + 1 > tope) continue;
    lineas.push(linea);
  }
  return lineas.length > 1 ? lineas.join("\n") : "";
}

export function entornoDe(pieza: PiezaBitacora) {
  if (pieza === "empresa") return "empresa";
  if (pieza === "panel") return "manual";
  return "asistido";
}

export type ActividadCentral = { origen: ReturnType<typeof entornoDe>; pieza: string; fecha: string; detalle: string; pendiente: string; perfil: SlugPerfil | null };
export type FuenteCentral = { nombre: string; tipo: string; referencia: string; href: string; externo: boolean; extracto?: string };
export type LecturaCentral = { actividad: ActividadCentral[]; resultados: FuenteCentral[]; avisos: string[]; piezas: number | null; generado: string | null };
