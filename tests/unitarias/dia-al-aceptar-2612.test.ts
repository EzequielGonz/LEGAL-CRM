import test from "node:test";
import assert from "node:assert/strict";
import { diaAcordado, nombraDiaYHora, preferenciaAlAceptar, repiteLaLlamada, soloAcusaRecibo } from "@/lib/citas/llamada-reglas";

// Sábado 26/12/2026, 11:00 de Argentina.
const SAB = new Date("2026-12-26T14:00:00Z");
// Jueves 24/12/2026, 18:00 de Argentina.
const JUE = new Date("2026-12-24T21:00:00Z");
const ver = (p: { dia: number | null; franja: string | null }) => `${p.dia ?? "-"} ${p.franja ?? "-"}`;
const d = (t: string | null, now = SAB) => ver(preferenciaAlAceptar(t, now));

test("al aceptar: toma el día y la franja que la persona ya dijo", () => {
  const casos: [string, string][] = [
    ["Sí, que me llame el abogado el miércoles a la tarde", "3 tarde"],
    ["Dale, que me llame un asesor el jueves a la tarde", "4 tarde"],
    ["si, el martes a la mañana", "2 manana"],
    ["¡Claro! Llamame el lunes", "1 -"],
    ["Acepto, prefiero el viernes a la tarde por favor", "5 tarde"],
    ["Bueno, que me llamen a la tarde", "- tarde"],
    ["Sí, quiero que me llamen el lunes", "1 -"],
    ["Ok. Que se contacten el martes", "2 -"],
    ["Que me llame alguien del equipo el lunes", "- -"],
    ["Que me llame el equipo el lunes", "1 -"],
  ];
  for (const [texto, esperado] of casos) assert.equal(d(texto), esperado, texto);
});

test("al aceptar: ante la duda no elige y se le pregunta, como hasta ahora", () => {
  for (const t of [
    null, "", "Sí", "Dale, llamame", "Sí, que me llame el abogado", "3", "Sí 2", "Tengo 2 hijos",
    "Sí, el lunes me despidieron", "Que me llame, el martes tengo audiencia", "Sí, lunes o martes",
    "El lunes no puedo", "Sí, menos el jueves", "Sí, el jueves a las 17hs", "Sí, mañana", "Hoy a la tarde",
    "El miércoles pasado hablé con un abogado", "Sí, a la tarde trabajo",
    // Revisión del 26/12: palabras que cambian el sentido.
    "Claro, el martes estudio", "Sí, el lunes estudio", "Dale, llamen, a la tarde estudio", "Llamé el lunes", "Sí, el lunes llamé",
    "El lunes llame y nadie atendió", "Sí, que me llamen el lunes. Ah no, ese día trabajo", "Sí, que me llamen el lunes... a la mañana no puedo",
    "El lunes empiezo a trabajar", "El martes a la tarde me operan", "¿El lunes me llaman?  ¿o el martes?", "El viernes cobro, llamame",
    "Sí, el jueves 4", "Si, el lunes 1", "Sí, el viernes 5",
    "Sí, me echaron el martes y quiero que me llame un abogado para ver qué puedo reclamar porque me deben dos meses y el aguinaldo, además",
  ]) assert.match(d(t), /^- /, String(t));
});

test("al aceptar: «el jueves» dicho un jueves a la noche no queda para dentro de una semana", () => {
  assert.equal(d("Sí, el jueves", JUE), "- -");
  assert.equal(d("Sí, el viernes a la tarde", JUE), "5 tarde");
});

const charla = (...textos: string[]) =>
  textos.map((t, i) => ({ id: `m${i}`, direction: t.startsWith("BOT ") ? "saliente" : "entrante", body: t.replace(/^BOT /, ""), created_at: new Date(SAB.getTime() - (textos.length - i) * 60_000).toISOString() }));
const a = (...textos: string[]) => ver(diaAcordado(charla(...textos), "m0", SAB));

test("la charla: lo que escribe después de aceptar cambia o retira el día", () => {
  assert.equal(a("Sí, que me llamen el lunes"), "1 -");
  assert.equal(a("Sí, que me llamen el lunes", "gracias!"), "1 -");
  assert.equal(a("Sí, que me llamen el lunes", "Ah no, ese día trabajo"), "- -");
  assert.equal(a("Sí, que me llamen el lunes", "a la mañana no puedo"), "- -");
  assert.equal(a("Sí, que me llamen el lunes", "mejor el jueves"), "- -", "nadie le preguntó: se confirma con la persona");
  assert.equal(a("Sí, que me llamen el lunes", "BOT ¿Te queda bien que te llamen a la mañana o a la tarde?", "mejor el jueves a la tarde"), "4 tarde");
});

test("la charla: solo un acuse conserva el día; cualquier otra cosa lo anula y se pregunta", () => {
  for (const t of ["ok", "Dale, gracias!", "👍", "🙏🏼", "Perfecto, muchas gracias.", "si si"]) assert.equal(a("Sí, el lunes a la mañana", t), "1 manana", t);
  for (const t of [
    "mejor dejalo", "me equivoqué", "olvidate", "cancelalo", "me arrepenti", "mejor la semana que viene", "mejor en enero", "despues de reyes mejor", "uh justo trabajo",
    "esa fecha estoy afuera", "esperá que veo", "te confirmo despues", "mentira", "perdon era para otro chat", "👎", "[Reacción 👎]", "[Audio]", "trabajo", "ahora que pienso, el 28 me opero", "?",
  ]) assert.equal(a("Sí, el lunes a la mañana", t), "- -", t);
  assert.equal(soloAcusaRecibo(""), false);
});

test("la charla: la pregunta del bot tiene que ser por el llamado, y una sola", () => {
  for (const [bot, r] of [
    ["¿Qué días tenés disponibilidad para ir a la concesionaria?", "el jueves"], ["¿Qué días te conviene publicar?", "lunes"], ["¿Qué día te queda libre del trabajo?", "el miercoles"],
    ["¿Te sirve la cobertura desde el 1? ¿Que dia vence la actual?", "el viernes"], ["¿Cuándo te viene bien que te llamen? Y contame, ¿qué día cobrás?", "el viernes"],
    ["¿En qué horario te queda cómodo que te llamen y qué día fue el accidente?", "el lunes a la tarde"],
  ]) assert.equal(a("Si", `BOT ${bot}`, r), "- -", bot);
});

test("confirmar el mismo día y hora de la llamada no la cambia", () => {
  const lunes10 = new Date("2026-12-28T13:00:00Z");
  const lunes16 = new Date("2026-12-28T19:00:00Z");
  assert.equal(repiteLaLlamada("ok, el lunes a las 10", lunes10), true);
  assert.equal(repiteLaLlamada("dale, lunes 10hs", lunes10), true);
  assert.equal(repiteLaLlamada("el lunes a las 4 de la tarde", lunes16), true);
  for (const t of ["el lunes a las 11", "el martes a las 10", "el lunes a las 10:30", "lunes a las 17hs"]) assert.equal(repiteLaLlamada(t, lunes10), false, t);
});

test("la charla: un día suelto vale solo si el bot preguntó cuándo le queda bien", () => {
  assert.equal(a("Sí, dale", "BOT ¿Qué día te queda mejor para el llamado?", "El miércoles a la tarde"), "3 tarde");
  assert.equal(a("Sí, dale", "BOT ¿Cuándo te queda cómodo que te contacten?", "el martes"), "2 -");
  assert.equal(a("Sí, dale", "BOT ¿Qué día te queda mejor para que te llamen? ¿A la mañana o a la tarde?", "el martes a la tarde"), "2 tarde");
  assert.equal(a("Sí, dale", "BOT ¿Cuándo fue el accidente?", "El martes"), "- -");
  assert.equal(a("Sí, dale", "BOT ¿Qué día te despidieron?", "El martes a la tarde"), "- -");
  assert.equal(a("Sí, dale", "El martes"), "- -");
});

test("la charla: sin el mensaje de la aceptación, o si es viejo, no adivina", () => {
  const m = charla("Sí, que me llamen el lunes");
  assert.equal(ver(diaAcordado(m, null, SAB)), "- -");
  assert.equal(ver(diaAcordado(m, "otro", SAB)), "- -");
  assert.equal(ver(diaAcordado([{ ...m[0], created_at: new Date(SAB.getTime() - 30 * 3600_000).toISOString() }], "m0", SAB)), "- -");
  assert.equal(ver(diaAcordado([{ ...m[0], direction: "saliente" }], "m0", SAB)), "- -");
  // «Mañana» es desde el día en que lo escribió: dicho el domingo a la noche, es el lunes.
  const domingo = { id: "m0", direction: "entrante", body: "Sí, mañana a la tarde", created_at: "2026-12-28T00:30:00Z" };
  assert.equal(ver(diaAcordado([domingo], "m0", new Date("2026-12-28T11:00:00Z"))), "1 tarde");
});

test("día y hora: lo reconoce para que lo coordine una persona, sin confundir un relato", () => {
  for (const t of ["Jueves a las 17hs", "el martes a las 9", "lunes 10:30 hs", "Miércoles tipo las 4", "viernes después de las 18", "jueves 17:30", "mañana a las 10"]) assert.equal(nombraDiaYHora(t), true, t);
  for (const t of ["Jueves a la tarde", "el lunes me despidieron", "a las 17", "el martes 3", "trabajo 8 horas", "El lunes entro a las 9", "el lunes me operan a las 8", "el lunes a las 9 no puedo"]) assert.equal(nombraDiaYHora(t), false, t);
});
