import clsx from "clsx";
import type { Area, ConversationStatus } from "@/lib/supabase/database.types";
import { clasesInsignia, tonoDeEstadoConversacion } from "@/lib/diseno/insignias";

// "area" ahora tiene 5 valores posibles (civil/penal de Jurídico, más un
// valor 1:1 por cada rubro nuevo) — antes este badge asumía que solo
// existían esas dos, así que cualquier otro valor caía mal etiquetado como
// "Penal". Se arma un mapa con las 5 opciones para que cada una se vea
// bien, tanto acá como en cualquier otro lugar que use AreaBadge.
const AREA_LABEL: Record<Area, string> = {
  civil: "Civil",
  penal: "Penal",
  agencia_0km: "Agencia 0KM",
  coberturas_medicas: "Coberturas Médicas",
  marketing: "Marketing",
};

const AREA_COLOR: Record<Area, string> = {
  civil: "bg-civil-light text-civil",
  penal: "bg-penal-light text-penal",
  agencia_0km: "bg-blue-100 text-blue-700",
  coberturas_medicas: "bg-teal-100 text-teal-700",
  marketing: "bg-purple-100 text-purple-700",
};

export function AreaBadge({ area }: { area: Area }) {
  // 11/12 · `chip-area` + `data-area`: en oscuro, retoque.css lo pinta con el color del área al 14 % y texto claro
  // (antes quedaba la pastilla pastel clara sobre el fondo negro).
  return (
    <span
      data-area={area}
      className={clsx(
        "chip-area inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ring-black/5",
        AREA_COLOR[area] ?? "bg-slate-100 text-slate-600"
      )}
    >
      {AREA_LABEL[area] ?? area}
    </span>
  );
}

/**
 * Etiqueta chica «Penal» / «Penal · urgente» para la consulta penal que entra por la línea de Civil (orden 18).
 * Mismo estilo que `AreaBadge`; la urgente va en rojo suave como el resto de los avisos.
 */
export function PenalBadge({ etiqueta }: { etiqueta: { texto: string; urgente: boolean } | null | undefined }) {
  if (!etiqueta) return null;
  return (
    <span
      title="Consulta penal que entró por la línea de Civil: derivar al abogado penal"
      data-area={etiqueta.urgente ? "penal-urgente" : "penal"}
      className={clsx(
        "chip-area inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ring-black/5",
        etiqueta.urgente ? "bg-red-100 text-red-700" : "bg-penal-light text-penal"
      )}
    >
      {etiqueta.texto}
    </span>
  );
}

/** Área del caso en la ficha (24/12): Civil o Penal, con la marca penal si entró por Civil. Solo en Jurídico. */
export function AreaDelCaso({ perfil, area, etiqueta }: { perfil: string | null | undefined; area: string | null | undefined; etiqueta: { texto: string; urgente: boolean } | null }) {
  if (perfil !== "juridico" || (area !== "civil" && area !== "penal")) return null;
  return (
    <p className="mt-1 flex flex-wrap gap-2">
      <AreaBadge area={area} />
      <PenalBadge etiqueta={etiqueta} />
    </p>
  );
}

export const STATUS_LABEL: Record<ConversationStatus, string> = {
  nuevo: "Nuevo",
  en_conversacion: "En conversación",
  esperando_respuesta_prospecto: "Esperando prospecto",
  calificando: "Calificando",
  calificado: "Calificado",
  no_califica: "No califica",
  agendado: "Agendado",
  cerrado_ganado: "Captado",
  cerrado_perdido: "Cerrado (perdido)",
  requiere_atencion_humana: "Requiere atención humana",
};

// Ola 3 (21/12): sin pasteles. Pastilla de superficie, borde fino y un punto del color del estado
// (`.d-insignia` en la sección 12 de panel-base.css); el tono sale de `src/lib/diseno/insignias.ts`.
export function StatusBadge({ status }: { status: ConversationStatus }) {
  return (
    <span {...clasesInsignia(tonoDeEstadoConversacion(status))}>
      <span aria-hidden="true" className="d-insignia__punto" />
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}

const SOURCE_LABEL: Record<string, string> = {
  organico_instagram: "Instagram",
  organico_facebook: "Facebook",
  organico_whatsapp: "WhatsApp",
  anuncio_instagram: "Anuncio Instagram",
  anuncio_facebook: "Anuncio Facebook",
  landing: "Landing",
  base_de_datos: "Base de datos",
  google_maps: "Google Maps",
};

export function SourceBadge({ source }: { source: string }) {
  return (
    <span {...clasesInsignia("neutro")}>
      {SOURCE_LABEL[source] ?? source}
    </span>
  );
}
