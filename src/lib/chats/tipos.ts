/**
 * Contrato de los cinco grupos de Chats (25/12, plano 04 · lote 4-0). Lo usan a la vez el servidor (4A) y la
 * pantalla (4B). Solo tipos y el orden: sirve en el navegador.
 *
 * `null` y clave ausente no son lo mismo:
 *  - una cifra (o un resumen de grupo) en `null` es «no se pudo leer»: se muestra «—», nunca cero;
 *  - una clave ausente en `ResumenDeGrupos` es «ese grupo no se pidió»;
 *  - en una fila, `null` es «este dato no corresponde a esta fila».
 */
import type { SlugPerfil } from "@/lib/marca";

export type GrupoChats = "captados" | "prioritarios" | "seguimiento" | "todas" | "incidencias";

/** El orden que fijó el dueño: igual en los cuatro negocios y sin personalizar. */
export const ORDEN_GRUPOS: readonly GrupoChats[] = Object.freeze(["captados", "prioritarios", "seguimiento", "todas", "incidencias"] as const);

/** Los grupos que tienen cifra. Todas no lleva: su total está al pie de la lista. */
export type GrupoConCifra = Exclude<GrupoChats, "todas">;

/**
 * Lo que devuelve `/api/chats/grupos`. «esperan» es la lista única completa, para el filtro de Todas; la lista
 * de Todas sale de `/api/inbox`.
 */
export type GrupoDeLista = GrupoConCifra | "esperan";

export interface FilaGrupo {
  /** Única en el grupo. */
  clave: string;
  contactId: string | null;
  /** `null`: sin chat; la fila abre la ficha. */
  conversationId: string | null;
  oportunidadId: string | null;
  nombre: string;
  /** Último mensaje, texto del compromiso o evidencia. */
  detalle: string | null;
  motivo: string;
  /** El motivo cambia lo que hay que hacer y se destaca: pidió la baja, no quiere la llamada. */
  alerta?: boolean;
  /** Título del tramo: «Por derivar», «Vencidos», «Mensajes retenidos»… */
  tramo: string | null;
  /** ISO: antigüedad. */
  desde: string | null;
  /** ISO: solo Seguimiento. */
  vence: string | null;
  responsable: "vos" | "profesional" | "asistente" | null;
  atiende: "vos" | "asistente" | null;
  penal: boolean;
  /** Asuntos juntados por causa. */
  cantidad: number | null;
  /** Segunda acción, si la hay. */
  accion: { texto: string; href: string } | null;
  recordatorioId: string | null;
}

/** Adónde lleva «Siguiente»: el chat o, si no tiene, la ficha. */
export interface ProximoPrioritario {
  clave: string;
  href: string;
}

/** Una clave ausente es «no se pidió»; `null`, «no se pudo leer». */
export interface ResumenDeGrupos {
  perfil: SlugPerfil;
  captados?: { total: number; sinDerivar: number; sinDerivarMas24h: number; sinDerivarDesde: string | null } | null;
  /** `proximos`: los 2 primeros. */
  prioritarios?: { total: number; desde: string | null; proximos: ProximoPrioritario[] } | null;
  seguimiento?: { total: number } | null;
  incidencias?: { total: number } | null;
}

/** `?perfil=&conteos=1`. Van los cuatro siempre: `null` es «no se pudo leer». */
export interface RespuestaConteos {
  perfil: SlugPerfil;
  conteos: Record<GrupoConCifra, number | null>;
  /** `null`: no se pudo leer Prioritarios. Lista vacía: no hay nadie. */
  proximos: ProximoPrioritario[] | null;
}

/**
 * `?perfil=&grupo=`. Si el grupo entero no se pudo leer, la ruta contesta un error y no esto: una lista vacía
 * siempre quiere decir «no hay nadie».
 */
export interface RespuestaGrupo {
  /** La pantalla descarta la respuesta que no sea del negocio abierto. */
  perfil: SlugPerfil;
  /** El que se muestra: con `grupo=auto`, el que eligió el servidor. */
  grupo: GrupoDeLista;
  /** `null`: faltó leer alguna fuente (ver `sinLeer`) y la cifra no se puede afirmar. */
  total: number | null;
  /** Desde 1. */
  pagina: number;
  /** Páginas de lo que sí se leyó; 1 como mínimo. */
  paginas: number;
  filas: FilaGrupo[];
  /** Fuentes que no se pudieron leer, en palabras para la pantalla. Vacía: se leyó todo. */
  sinLeer: string[];
  /** Solo Seguimiento: «El asistente tiene N programados». Va aparte y no suma. `null`: no se pudo leer. */
  programadosDelAsistente?: number | null;
}
