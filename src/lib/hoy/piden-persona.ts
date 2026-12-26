/**
 * Aviso «Piden hablar con alguien» en Hoy (19/12, prioridad 5 de la auditoría del 16/12: «que resalte el
 * contador de personas que pidieron hablar con un asesor para gestionar la derivación ágilmente»). Pura.
 *
 * Quién cuenta: la definición única de siempre, sin inventar otra. Es la parte de «Esperan respuesta» que pidió
 * una persona (`ESPERAN_A_UNA_PERSONA`: `attention_state` = requiere_humano, sin perdidos ni detenciones) y que
 * nadie del equipo contestó todavía (`siguenEsperando`). La cifra sale de `cifrasDeEspera(lista).pidieronPersona`,
 * la misma lectura por rubro que ya hace Hoy (`leerQuienesEsperan`), así que no suma consultas ni puede dar
 * distinto que «Responder a N». El enlace abre Chats en la vista `piden_persona`, que la API arma con la misma
 * lista: el botón muestra exactamente a esas personas (las que no tienen chat se avisan arriba de la lista).
 *
 * No es una fila más de «Para decidir»: esas personas ya están dentro de «Responder a N» (decisión del 05/12 de no
 * contarlas dos veces). Es un aviso destacado encima, con la cifra y un solo botón.
 */
import type { SlugPerfil } from "@/lib/marca";

/** Valor de `atencion` en Chats para ver solo a quienes pidieron una persona. */
export const ATENCION_PIDEN_PERSONA = "piden_persona";

/** Lista de chats del perfil (Jurídico tiene la suya en /inbox; cada rubro, la propia). */
export function listaDeChats(slug: SlugPerfil): string {
  return slug === "juridico" ? "/inbox" : `/panel/${slug}/chats`;
}

/** Chats del perfil filtrados en quienes pidieron hablar con alguien. */
export function enlaceChatsPidenPersona(slug: SlugPerfil): string {
  return `${listaDeChats(slug)}?atencion=${ATENCION_PIDEN_PERSONA}`;
}

export interface AvisoPidenPersona {
  titulo: string;
  /** La cifra, siempre mayor que cero. */
  cifra: number;
  detalle: string;
  boton: string;
  href: string;
}

/**
 * El aviso, o null si no hay que mostrarlo:
 *  - 0: nadie pidió una persona; no se destaca nada.
 *  - null (no se pudo leer): tampoco. La lista única falló y «Para decidir» ya muestra «No se pudo contar quién
 *    espera respuesta» con su botón; repetirlo acá serían dos avisos del mismo problema.
 */
export function avisoPidenPersona(e: { pidieron: number | null; slug: SlugPerfil }): AvisoPidenPersona | null {
  const n = e.pidieron;
  if (n === null || !Number.isFinite(n) || n <= 0) return null;
  const cifra = Math.floor(n);
  return {
    titulo: "Piden hablar con alguien",
    cifra,
    detalle:
      cifra === 1
        ? "Una persona pidió hablar con alguien del equipo y nadie le contestó todavía."
        : `${cifra.toLocaleString("es-AR")} personas pidieron hablar con alguien del equipo y nadie les contestó todavía.`,
    boton: "Ver en Chats",
    href: enlaceChatsPidenPersona(e.slug),
  };
}
