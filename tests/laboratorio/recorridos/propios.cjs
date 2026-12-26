/**
 * Contactos propios de los recorridos (Jurídico, datos inventados). Siempre los mismos identificadores: cada corrida
 * los devuelve al mismo punto de partida y al final los archiva (perdidos y contestados). No se borra nada.
 */
const { sql } = require("./lib.cjs");

const id = (grupo, n) => `0ec0c000-0000-4000-8000-${String(grupo * 100 + n).padStart(12, "0")}`;
const PROPIOS = Object.fromEntries(
  ["uno", "dos", "tres"].map((clave, i) => [clave, {
    nombre: `Recorrido ${clave[0].toUpperCase()}${clave.slice(1)}`,
    telefono: `549110000900${i + 1}`,
    contacto: id(i + 1, 1), chat: id(i + 1, 2), entrante: id(i + 1, 3), respuesta: id(i + 1, 4), adjunto: id(i + 1, 5),
  }]),
);

const RUBRO = "(select rubro_id from profile_lines where area = 'civil' and active limit 1)";

function contacto(p) {
  return `
  insert into contacts (id, area, full_name, phone, source, rubro_id)
    values ('${p.contacto}', 'civil', '${p.nombre}', '${p.telefono}', 'organico_whatsapp', ${RUBRO})
    on conflict (id) do nothing;
  update contacts set full_name = '${p.nombre}', status = 'en_conversacion', notes = null where id = '${p.contacto}';
  insert into conversations (id, contact_id, channel_id, area, line_id)
    values ('${p.chat}', '${p.contacto}', (select id from channels where area = 'civil' and type = 'whatsapp' limit 1), 'civil',
            (select id from profile_lines where area = 'civil' and active limit 1))
    on conflict (id) do nothing;
  insert into messages (id, conversation_id, sender_type, direction, body)
    values ('${p.entrante}', '${p.chat}', 'prospecto', 'entrante', 'Hola, es un mensaje inventado del recorrido') on conflict (id) do nothing;`;
}

/**
 * Deja al contacto como recién llegado: escribió hace 5 minutos y nadie le contestó.
 * `pidePersona` lo suma a «Esperan respuesta»; `captado` lo deja listo para derivar.
 */
function preparar(clave, { pidePersona = false, captado = false } = {}) {
  const p = PROPIOS[clave];
  sql(`${contacto(p)}
  update messages set created_at = now() - interval '5 minutes' where id = '${p.entrante}';
  update messages set created_at = now() - interval '1 day' where id = '${p.respuesta}';
  update conversations set status = 'en_conversacion', ai_enabled = true, human_takeover_at = null, ai_ack_token = null,
    last_message_at = now() - interval '5 minutes' where id = '${p.chat}';
  update opportunities set conversation_id = '${p.chat}', capture_state = '${captado ? "captado" : "en_conversacion"}',
    captured_at = ${captado ? "now()" : "null"}, derivation_state = 'no_derivado', derived_at = null, derived_by = null,
    derivation_recipient = null, derivation_notes = null, capture_reason = null,
    attention_state = '${pidePersona ? "requiere_humano" : "ia"}', attention_category = null,
    interest_reason = 'Dato inventado del recorrido', last_inbound_at = now() - interval '5 minutes'
    where contact_id = '${p.contacto}';`);
  return p;
}

/** Lo saca de las listas de trabajo: perdido y con respuesta del equipo posterior a su último mensaje. */
function archivar(...claves) {
  for (const clave of claves.length ? claves : Object.keys(PROPIOS)) {
    const p = PROPIOS[clave];
    if (sql(`select count(*) from contacts where id = '${p.contacto}'`) === "0") continue;
    sql(`
  insert into messages (id, conversation_id, sender_type, direction, body)
    values ('${p.respuesta}', '${p.chat}', 'admin', 'saliente', 'Respuesta inventada: recorrido archivado') on conflict (id) do nothing;
  update messages set created_at = now() where id = '${p.respuesta}';
  update conversations set status = 'cerrado_perdido', ai_enabled = false where id = '${p.chat}';
  update contacts set status = 'cerrado_perdido' where id = '${p.contacto}';
  update opportunities set capture_state = 'perdido', attention_state = 'ia', derivation_state = 'no_derivado', derived_at = null,
    capture_reason = 'Archivado por los recorridos del laboratorio' where contact_id = '${p.contacto}';`);
  }
}

module.exports = { PROPIOS, preparar, archivar };
