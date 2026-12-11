import clsx from "clsx";
import type { Area, ConversationStatus } from "@/lib/supabase/database.types";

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

export const STATUS_LABEL: Record<ConversationStatus, string> = {
  nuevo: "Nuevo",
  en_conversacion: "En conversación",
  esperando_respuesta_prospecto: "Esperando prospecto",
  calificando: "Calificando",
  calificado: "Calificado",
  no_califica: "No califica",
  agendado: "Agendado",
  cerrado_ganado: "Cerrado (ganado)",
  cerrado_perdido: "Cerrado (perdido)",
  requiere_atencion_humana: "Requiere atención humana",
};

const STATUS_COLOR: Record<ConversationStatus, string> = {
  nuevo: "bg-slate-100 text-slate-700",
  en_conversacion: "bg-blue-100 text-blue-700",
  esperando_respuesta_prospecto: "bg-amber-100 text-amber-700",
  calificando: "bg-indigo-100 text-indigo-700",
  calificado: "bg-teal-100 text-teal-700",
  no_califica: "bg-slate-200 text-slate-600",
  agendado: "bg-gold-100 text-gold-800 ring-1 ring-gold-500/30",
  cerrado_ganado: "bg-green-100 text-green-700",
  cerrado_perdido: "bg-red-100 text-red-700",
  requiere_atencion_humana: "bg-orange-100 text-orange-700",
};

export function StatusBadge({ status }: { status: ConversationStatus }) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ring-black/5",
        STATUS_COLOR[status]
      )}
    >
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
      {STATUS_LABEL[status]}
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
    <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
      {SOURCE_LABEL[source] ?? source}
    </span>
  );
}
