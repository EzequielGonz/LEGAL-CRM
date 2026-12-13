/**
 * Datos del inicio de /claude (12/12): lo último de la bitácora del Cerebro y el uso de cada modelo
 * contra su tope. Solo lee lo que ya existe (bitácora 0709, gasto de Claude, de Gemini y de la
 * Oficina). Nunca lanza y nunca tarda más de unos segundos: lo que no llega, se muestra como «sin medir».
 */
import { leerBitacora } from "@/lib/cerebro/nucleo/bitacora-servidor";
import { cortar, ETIQUETA_PIEZA, etiquetaRubroDe, fechaCorta } from "@/lib/cerebro/nucleo/bitacora";
import { perfilDeRubro } from "@/lib/jarvis/alcance";
import { resumenPresupuesto, resumenPresupuestoClaude } from "@/lib/presupuesto/servidor";
import { leerUsoOficina } from "@/lib/oficina/empresa/servidor";
import { avisoOpenAI } from "./openai-servidor";
import type { EntradaInicio, UsoModelo } from "./inicio";

const TOPE_MS = 3500;

function conTope<T>(p: Promise<T>, defecto: T): Promise<T> {
  return Promise.race([p.catch(() => defecto), new Promise<T>((ok) => setTimeout(() => ok(defecto), TOPE_MS))]);
}

const usd = (n: number) => `USD ${n.toLocaleString("es-AR", { maximumFractionDigits: 2 })}`;

export interface InicioClaude {
  entradas: EntradaInicio[];
  /** false: falta la migración 0709 o no se pudo leer (se dice en una línea). */
  bitacoraDisponible: boolean;
  aviso: string | null;
  usos: UsoModelo[];
  avisoOpenAI: string | null;
}

export async function leerInicioClaude(): Promise<InicioClaude> {
  const [bitacora, claude, gemini, oficina] = await Promise.all([
    conTope(leerBitacora(40), { disponible: false, entradas: [], aviso: "La bitácora tardó demasiado en responder." }),
    conTope(resumenPresupuestoClaude(), null),
    conTope(resumenPresupuesto(), null),
    conTope(leerUsoOficina(), null),
  ]);

  const entradas: EntradaInicio[] = bitacora.entradas.map((e, i) => {
    const perfil = perfilDeRubro(e.rubro_id);
    return {
      id: e.id ?? `${e.created_at}-${i}`,
      pieza: e.pieza,
      quien: ETIQUETA_PIEZA[e.pieza] ?? e.pieza,
      perfil,
      perfilNombre: etiquetaRubroDe(e.rubro_id),
      queHizo: cortar(e.que_hizo, 160),
      pendiente: e.pendiente ? cortar(e.pendiente, 120) : null,
      referencia: e.referencia,
      hora: fechaCorta(e.created_at),
    };
  });

  const usos: UsoModelo[] = [
    { id: "claude", nombre: "Claude", mesUsd: claude?.medido ? claude.mesUsd : null, topeUsd: claude?.mensualUsd ?? 120, detalle: "API del panel" },
    { id: "gemini", nombre: "Gemini", mesUsd: gemini ? gemini.mesUsd : null, topeUsd: gemini?.config.mensualUsd ?? 30, detalle: "Bots y panel" },
    oficina
      ? {
          id: "oficina",
          nombre: "Oficina",
          mesUsd: oficina.geminiUsd + oficina.claudeUsd,
          topeUsd: oficina.topes.geminiMensualUsd + oficina.topes.claudeMensualUsd,
          detalle: `Gemini ${usd(oficina.geminiUsd)} de ${oficina.topes.geminiMensualUsd} · Claude ${usd(oficina.claudeUsd)} de ${oficina.topes.claudeMensualUsd}`,
        }
      : { id: "oficina", nombre: "Oficina", mesUsd: null, topeUsd: 35, detalle: "Gemini 5 + Claude 30" },
  ];

  return { entradas, avisoOpenAI: avisoOpenAI(), bitacoraDisponible: bitacora.disponible, aviso: bitacora.disponible ? null : (bitacora.aviso ?? null), usos };
}
