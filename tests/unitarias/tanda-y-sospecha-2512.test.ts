import { test } from "node:test";
import assert from "node:assert/strict";
import { noCambiaLaEspera, rescatable, tandaDeLaPersona, type MensajeDelChat } from "@/lib/ai-agent/espera";
import { suenaARechazo } from "@/lib/hoy/baja";
import { cierreDelUltimoMensajeDeLaPersona, cierreDeTanda, ultimoDicho } from "@/lib/hoy/descartes";
import { TEXTO_PEDIDO_TEXTO } from "@/lib/fuente";

// 25/12 · Quien escribe en varios mensajes dice una sola cosa. Frases inventadas.

const base = Date.parse("2026-12-25T15:00:00Z");
const m = (min: number, direction: "entrante" | "saliente", body: string, mas: Partial<MensajeDelChat> = {}): MensajeDelChat => ({ direction, body, created_at: new Date(base + min * 60_000).toISOString(), ...mas });
const textos = (l: MensajeDelChat[]) => tandaDeLaPersona(l).map((x) => x.body);

test("la tanda junta los mensajes seguidos, sin stickers y sin lo que ya se contestó", () => {
  assert.deepEqual(textos([m(0, "entrante", "Hola"), m(1, "saliente", "¿En qué te ayudo?"), m(2, "entrante", "No me escriban más"), m(3, "entrante", "[Sticker]", { message_type: "sticker" }), m(4, "entrante", "gracias")]), ["No me escriban más", "gracias"]);
  assert.deepEqual(textos([m(0, "entrante", "No me escriban más"), m(1, "saliente", TEXTO_PEDIDO_TEXTO), m(2, "entrante", "gracias")]), ["No me escriban más", "gracias"], "el pedido automático no corta");
  assert.deepEqual(textos([m(0, "entrante", "No me escriban más"), m(300, "entrante", "Hola, ¿cómo andan?")]), ["Hola, ¿cómo andan?"], "cinco horas después es otra cosa");
  assert.deepEqual(textos([m(0, "entrante", "No me interesa"), m(1, "entrante", "[Foto]", { message_type: "image" })]), ["No me interesa", "[Foto]"], "una foto puede decir algo");
  assert.deepEqual(textos([m(0, "saliente", "Hola")]), []);
});

test("baja o cierre partido en varios mensajes", () => {
  assert.equal(cierreDeTanda(["No me escriban más", "gracias"])?.tipo, "baja");
  assert.equal(cierreDeTanda(["No me escriban más", "ya se los dije"])?.tipo, "baja");
  assert.equal(cierreDeTanda(["No me escriban más", "[Foto]"])?.tipo, "baja");
  for (const x of ["en serio", "Desde ya gracias", "si siguen los denuncio"]) assert.equal(cierreDeTanda(["No me escriban más", x])?.tipo, "baja", x);
  assert.equal(cierreDeTanda(["No me interesa", "saludos"])?.tipo, "cierre");
  assert.equal(cierreDeTanda(["Gracias", "ya lo resolví"])?.tipo, "cierre");
  assert.equal(ultimoDicho(["No me interesa", "gracias"]), "No me interesa\ngracias");
});

test("si después dice otra cosa, sigue abierta", () => {
  for (const tanda of [
    ["No me escriban más", "perdón, era para otro chat"],
    ["No me escriban más", "Hola, perdón. Ayer me chocaron el auto y estoy lastimado"],
    ["Mi ex me vive escribiendo", "no me molesten más"],
    ["Me chocaron y el seguro no responde", "no me interesa"],
    ["No me escriban más", "llámenme"],
    ["No me interesa", "¿cuánto sale el otro?"],
    ["No me interesa", "[Foto]"],
    ["Ya lo resolví", "ahora tengo otro tema"],
    ["Me chocaron el sábado", "no"],
    ["Necesito un abogado", "gracias"],
    [],
    [null],
  ]) assert.equal(cierreDeTanda(tanda), null, JSON.stringify(tanda));
});

test("un sticker después de un cierre no lo reabre; una foto sí", () => {
  const cierre = m(0, "entrante", "Ya lo resolví, muchas gracias");
  assert.equal(cierreDelUltimoMensajeDeLaPersona([cierre, m(1, "entrante", "[Sticker]", { message_type: "sticker" })] as any)?.desde, cierre.created_at);
  assert.equal(cierreDelUltimoMensajeDeLaPersona([cierre, m(1, "entrante", "[Foto]", { message_type: "image" })] as any), null);
});

test("una foto con texto es algo que la persona escribió: espera respuesta", () => {
  assert.equal(rescatable({ message_type: "image", epigrafe: "¿Me sirve este recibo?" }), true);
  assert.equal(rescatable({ message_type: "document", metadata: { epigrafe: "Mi recibo de sueldo" } }), true);
  assert.equal(rescatable({ message_type: "image", epigrafe: "  " }), false);
  assert.equal(noCambiaLaEspera(m(0, "entrante", "[Foto] ¿Me sirve?", { message_type: "image", epigrafe: "¿Me sirve?" })), false);
});

test("lo que puede ser un rechazo no recibe el aviso; una consulta sí", () => {
  for (const t of ["No me escriban más, prefiero no recibir nada", "déjense de joder", "corten con los mensajes", "al final no", "nop", "paso, gracias", "ya fue", "ok gracias", "yo no pedí información", "este número es nuevo, no soy quien buscan", "no me rompan más", "me podés sacar de la lista?", "ya no estoy interesado", "los voy a denunciar"]) assert.equal(suenaARechazo(t), true, t);
  for (const t of ["Hola", "Hola, buenas tardes", "Necesito un abogado, gracias", "Me despidieron y quiero denunciar a mi jefe", "Tuve un choque el sábado", "¿Cuánto sale el plan?", "Quiero cotizar un 0 km", "Sufro acoso laboral, ¿qué hago?", "Me interesa, llamame mañana"]) assert.equal(suenaARechazo(t), false, t);
});
