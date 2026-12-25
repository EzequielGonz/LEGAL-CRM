// Arreglos del 25/12, tanda 3. Base de pruebas y red simulada: nada sale afuera. Datos inventados.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { RedSimulada, SIN_PAUSA, crearContacto, crearConversacion, db, esperarApi, fijarPausa, pedido, prepararSesionDePrueba, sql } from "./soporte/entorno";
import { crearCitaIa, ejecutarCitaTareasVencidas } from "@/lib/citas";
import { leerFallas } from "@/lib/salud/fallas";
import { ensureOpportunity } from "@/lib/opportunities";
import { GET as inbox } from "@/app/api/inbox/route";
import { POST as subida } from "@/app/api/conversations/[id]/subida/route";
import { POST as reprocesar } from "@/app/api/admin/reprocesar-retenidos/route";
import { POST as publicar } from "@/app/api/agentes/publicar/route";

const JURIDICO = "11111111-1111-1111-1111-111111111111";
const PIN = process.env.ACCESS_PIN && /^[0-9]{6}$/.test(process.env.ACCESS_PIN) ? process.env.ACCESS_PIN : "482915";
let red: RedSimulada;
const json = (body: unknown) => pedido("http://local/api", { method: "POST", body: JSON.stringify(body) });
const s = () => db() as any;

before(async () => {
  red = new RedSimulada();
  await esperarApi();
  await prepararSesionDePrueba();
  await fijarPausa(SIN_PAUSA);
});
after(() => red.restaurar());

async function chat() {
  const c = await crearContacto({ area: "civil", rubroId: JURIDICO });
  const conv = await crearConversacion(c.id, { area: "civil", aiEnabled: true });
  const opp = await ensureOpportunity({ contactId: c.id, conversationId: conv });
  return { contactId: c.id, phone: c.phone, conv, opp: opp.id };
}

test("bandeja: un teléfono se encuentra como se escribe, con «+», espacios y guiones", async () => {
  const a = await chat();
  const d = a.phone.replace(/^549/, "");
  const q = `+54 9 ${d.slice(0, 2)} ${d.slice(2, 6)}-${d.slice(6)}`;
  const r = (await (await inbox(pedido(`http://local/api/inbox?perfil=juridico&q=${encodeURIComponent(q)}`))).json()) as any;
  assert.deepEqual(r.items.map((i: any) => i.id), [a.conv]);
});

test("adjuntar: la línea oficial avisa antes de subir un WEBP o un MOV; por QR sigue igual", async () => {
  const a = await chat();
  const pedir = async (nombre: string) => (await subida(json({ nombre }), { params: Promise.resolve({ id: a.conv }) })) as Response;
  const r = await pedir("foto.webp");
  assert.equal(r.status, 400);
  assert.match(((await r.json()) as any).error, /JPG o PNG/);
  sql(`insert into public.messages (conversation_id, sender_type, direction, body, metadata) values ('${a.conv}', 'prospecto', 'entrante', 'hola', '{"proveedor":"wasender","wasender_line_id":"${randomUUID()}"}')`);
  const qr = (await (await pedir("foto.webp")).json()) as any;
  assert.doesNotMatch(qr.error ?? "", /JPG o PNG/);
});

test("citas: un envío cortado pasa a una persona, no se reenvía, y se ve en Salud y en la agenda", async () => {
  const a = await chat();
  const antes = (await leerFallas("juridico")).find((f) => f.clave === "mensajes_cita")?.cantidad ?? 0;
  const cita = await crearCitaIa({ contactId: a.contactId, conversationId: a.conv, area: "civil", opportunityId: a.opp });
  const poner = (minutos: number) => sql(`update public.cita_tareas set status = 'enviando', claim_token = gen_random_uuid(), claimed_at = now() - interval '${minutos} minutes' where appointment_id = '${cita.id}'`);
  const estado = () => sql(`select status from public.cita_tareas where appointment_id = '${cita.id}'`);
  poner(3);
  await ejecutarCitaTareasVencidas();
  assert.equal(estado(), "enviando", "una ejecución en curso no se toca");
  poner(15);
  const r = await ejecutarCitaTareasVencidas();
  assert.ok(r.some((x) => x.detail === "envio_cortado"));
  assert.equal(estado(), "a_revisar");
  assert.equal(red.enviosA(a.phone).length, 0);
  assert.equal((await leerFallas("juridico")).find((f) => f.clave === "mensajes_cita")?.cantidad, antes + 1);
  assert.equal((await leerFallas("marketing")).find((f) => f.clave === "mensajes_cita"), undefined, "cada rubro ve los suyos");
  // La misma lectura que hace la agenda.
  const { data, error } = await s().from("appointments").select("*, contacts(full_name, phone), cita_tareas(kind, status, status_reason)").eq("id", cita.id).single();
  assert.equal(error, null);
  assert.equal(data.cita_tareas[0].status, "a_revisar");
  sql(`update public.appointments set status = 'realizada' where id = '${cita.id}'`);
  assert.equal((await leerFallas("juridico")).find((f) => f.clave === "mensajes_cita")?.cantidad ?? 0, antes, "al cerrar la cita deja de contar");
});

test("retenidos en lote: pide confirmación, PIN y perfil; los recortados no se marcan como revisados", async () => {
  const poner = (payload: string, rubro: string) =>
    sql(`insert into public.webhook_quarantine (source, reason, payload, rubro_id) values ('whatsapp', 'firma_invalida', '${payload}', '${rubro}') returning id`).split("\n")[0];
  const otro = sql(`select id from public.rubros where id <> '${JURIDICO}' limit 1`);
  const entero = poner('{"entry":[]}', JURIDICO);
  const recortado = poner('{"__recortado":true}', JURIDICO);
  const ajeno = poner('{"entry":[]}', otro);
  const revisado = (id: string) => sql(`select reviewed_at is not null from public.webhook_quarantine where id = '${id}'`);
  assert.equal((await reprocesar(json({ perfil: "juridico" }))).status, 409, "sin confirmar");
  assert.equal((await reprocesar(json({ perfil: "juridico", confirmacion: "SIN FIRMA" }))).status >= 400, true, "sin PIN");
  assert.equal(revisado(entero), "f");
  const r = await reprocesar(json({ perfil: "juridico", confirmacion: "SIN FIRMA", pin: PIN }));
  assert.equal(r.status, 200);
  assert.ok(((await r.json()) as any).salteados >= 1);
  assert.deepEqual([revisado(entero), revisado(recortado), revisado(ajeno)], ["t", "f", "f"]);
  assert.equal(sql(`select count(*) from public.ops_change_log where target = 'webhook_quarantine:${entero}'`), "1");
});

test("publicar un bot: una evaluación simulada, aunque dé bien, no habilita", async () => {
  const clave = `prueba_${Date.now()}`;
  sql(`insert into public.agent_library (clave, rol, hereda_de, rubro_id, nombre, version, ultima_evaluacion) values ('${clave}', 'derivado', 'principal', '${JURIDICO}', 'Prueba', 1, jsonb_build_object('fecha', now(), 'version', 1, 'proveedor', 'simulado', 'fallos_criticos', 0, 'comercial_min', 16, 'casos', 99))`);
  const pedir = async () => await publicar(json({ perfil: "juridico", clave, version: 1, publicacion: "publicado", pin: PIN }));
  const r = await pedir();
  assert.equal(r.status, 409);
  assert.match(((await r.json()) as any).error, /simulada/);
  sql(`update public.agent_library set ultima_evaluacion = ultima_evaluacion || '{"proveedor":"gemini_api"}' where clave = '${clave}'`);
  assert.equal((await pedir()).status, 200);
});
