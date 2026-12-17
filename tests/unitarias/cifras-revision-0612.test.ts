import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { siguenEsperando, sinChat } from "../../src/lib/cifras/esperan";
import { crearMemoriaCorta, olvidarCifras } from "../../src/lib/cifras/memoria";
import { filasParaDecidir, frasesDeHoy } from "../../src/lib/hoy/resumen-hoy";

// 06/12 · revisión de Ingeniería del paquete «cifras». Datos inventados, sin personas reales.
const leer = (p: string) => readFileSync(p, "utf8");
const pidio = (id: string, desde: string | null, chat: string | null = `v${id}`) => ({ conversationId: chat, desde, id });

test("esperan: a quien ya le contestó una persona del equipo deja de contarse", () => {
  const pidieron = [pidio("1", "2026-12-05T10:00:00Z"), pidio("2", "2026-12-05T10:00:00Z"), pidio("3", "2026-12-05T10:00:00Z"), pidio("4", "2026-12-05T10:00:00Z")];
  const ultimos = [
    { conversation_id: "v1", direction: "saliente", created_at: "2026-12-05T11:00:00Z" }, // le contestó alguien del equipo
    { conversation_id: "v2", direction: "entrante", created_at: "2026-12-05T10:00:00Z" }, // lo último es de la persona
    { conversation_id: "v3", direction: "saliente", created_at: "2026-12-05T10:01:00Z" }, // solo el aviso del bot
  ];
  const humanas = [{ conversation_id: "v1", created_at: "2026-12-05T11:00:00Z" }];
  const quedan = siguenEsperando(pidieron, ultimos, humanas).map((p) => p.id);
  assert.deepEqual(quedan, ["2", "3", "4"], "1 sale (respondió una persona); 3 sigue (solo habló el bot); 4 sigue (chat sin mensajes)");
});

test("esperan: una respuesta del equipo anterior a su último mensaje no cuenta como respuesta", () => {
  const quedan = siguenEsperando([pidio("1", "2026-12-05T12:00:00Z")], [{ conversation_id: "v1", direction: "saliente", created_at: "2026-12-05T12:05:00Z" }], [{ conversation_id: "v1", created_at: "2026-12-05T09:00:00Z" }]);
  assert.equal(quedan.length, 1);
});

test("esperan: sin chat se cuenta, y Chats avisa cuántos no tiene (no los puede mostrar)", () => {
  const quedan = siguenEsperando([pidio("1", null, null)], [], []);
  assert.equal(quedan.length, 1);
  assert.equal(sinChat([{ conversationId: null }, { conversationId: "v2" }]), 1);
  assert.equal(sinChat(null), null);
  const ruta = leer("src/app/api/inbox/route.ts");
  assert.match(ruta, /esperanSinChat/);
  const lista = leer("src/components/inbox/conversation-list.tsx");
  assert.match(lista, /no tienen chat/);
  assert.match(lista, /enlaceEsperan\(/);
});

test("esperan: la lectura del servidor filtra a los que ya recibieron respuesta y no vuelve a otra cuenta", () => {
  const s = leer("src/lib/cifras/servidor.ts");
  assert.match(s, /siguenEsperando\(/);
  assert.match(s, /sender_type", "admin"/);
  assert.match(s, /ultimosMensajesDe\(/);
  const perfiles = leer("src/lib/perfiles-stats.ts");
  assert.doesNotMatch(perfiles, /piden \?\? metrics\?\.atencion\.requiere_humano/, "si falla, «—»; nunca `requiere_humano` bajo el rótulo «esperan respuesta»");
  assert.match(perfiles, /humano: number \| null/);
});

test("memoria: olvidarCifras vacía todas las memorias de cifras juntas, y no las demás", async () => {
  let lecturas = 0;
  const deCifras = crearMemoriaCorta<number>(60_000, Date.now, { deCifras: true });
  const otra = crearMemoriaCorta<number>(60_000);
  await deCifras.leer("a", async () => ++lecturas);
  await otra.leer("a", async () => ++lecturas);
  olvidarCifras();
  assert.equal(deCifras.tamano, 0);
  assert.equal(otra.tamano, 1);
  await deCifras.leer("a", async () => ++lecturas);
  assert.equal(lecturas, 3, "después de olvidar, la próxima lectura vuelve a la base");
});

test("memoria: las rutas que responden, derivan, toman el chat o cierran descartes olvidan las cifras", () => {
  for (const r of ["src/app/api/conversations/[id]/messages/route.ts", "src/app/api/conversations/[id]/plantilla/route.ts", "src/app/api/conversations/[id]/toggle-ai/route.ts", "src/app/api/hoy/descartar/route.ts", "src/app/api/oportunidades/[id]/route.ts"]) {
    assert.match(leer(r), /return conOlvido\(postSinOlvido\)\(/, r);
  }
  assert.match(leer("src/lib/perfiles-stats.ts"), /deCifras: true/, "la memoria de Perfiles también se vacía");
  // El Resumen toma «Esperan respuesta» de la misma lectura que la lista (no de Perfiles, con otra memoria encima).
  assert.match(leer("src/lib/resumen/servidor.ts"), /leerQuienesEsperan\(/);
  assert.doesNotMatch(leer("src/lib/resumen/servidor.ts"), /esperan: p \? p\.accion\.humano/);
});

test("Hoy: si «esperan» o los captados no se pudieron leer, hay fila con botón y nunca «Todo al día»", () => {
  const base = { esperanDeMas: 0, posibles: 0, hrefResponder: "/hoy/responder?perfil=agencia_0km", hrefDerivar: "/d", hrefPosibles: "/p" };
  const sinEsperan = filasParaDecidir({ ...base, esperan: null, porDerivar: 0 });
  assert.equal(sinEsperan.length, 1);
  assert.equal(sinEsperan[0].titulo, "No se pudo contar quién espera respuesta");
  assert.equal(sinEsperan[0].href, "/hoy/responder?perfil=agencia_0km");
  const sinCaptados = filasParaDecidir({ ...base, esperan: 0, porDerivar: null });
  assert.equal(sinCaptados[0].titulo, "No se pudo contar los captados sin derivar");
  assert.doesNotMatch(frasesDeHoy({ esperan: null, porDerivar: 0, esperanDeMas: 0, posibles: 0 })[0], /lista de abajo/, "esa lista se archivó el 05/12");
  assert.doesNotMatch(frasesDeHoy({ esperan: 0, porDerivar: null, esperanDeMas: 0, posibles: 0 })[0], /Todo al día/);
  assert.doesNotMatch(frasesDeHoy({ esperan: 0, porDerivar: 0, esperanDeMas: 0, posibles: 0, sinLeer: 1 })[0], /Todo al día/);
  const bento = leer("src/components/inicio/hoy-bento.tsx");
  assert.match(bento, /cifrasSinLeer \?\? 0\) > 0/);
  assert.doesNotMatch(leer("src/components/inicio/tablero-hoy.tsx"), /captadosSinDerivar \?\? 0/, "«no se pudo leer» no se convierte en 0");
});

test("velocidad: la cola de Hoy hace dos idas a la base en serie (antes cuatro)", () => {
  const colas = leer("src/lib/hoy/colas.ts");
  assert.match(colas, /contacts\(full_name\)/, "los nombres vienen con la primera lectura");
  // 11/12 (QA B1): la lectura de los chats suma el estado (status) para no cerrar solos los derivados.
  assert.match(colas, /s\.from\("conversations"\)\.select\("id, ai_enabled(, status)?"\)[\s\S]{0,40}ultimosMensajesDe\(ids\)/, "el bot de cada chat y el último mensaje se piden juntos");
  assert.match(colas, /leerTodasLasPaginas<any>\(/, "si falla la lectura principal, el error sube: «—» y no 0");
  assert.match(colas, /if \(!lectura\.completa\) throw/, "si no se pudo leer completa, «—» y no una cifra recortada");
  assert.doesNotMatch(colas, /\.limit\(150\)/, "sin el tope de 150 candidatos");
});

test("migraciones: el índice sobre messages va aparte y con concurrently", () => {
  const m0681 = leer("supabase/migrations/0681_indices_velocidad_hoy.sql");
  const m0682 = leer("supabase/migrations/0682_indice_fallidos_campana.sql");
  assert.doesNotMatch(m0681.replace(/^--.*$/gm, ""), /on public\.messages/);
  assert.match(m0682, /create index concurrently if not exists messages_campaign_fallidos_idx/);
  assert.doesNotMatch(m0682.replace(/^--.*$/gm, ""), /\bbegin\b|\bdrop\b|\bdelete\b/i);
});

test("accesibilidad: la ayuda del recordatorio no se anuncia en cada tecla y aria-controls solo con el panel abierto", () => {
  const anotar = leer("src/components/recordatorios/anotar-recordatorio.tsx");
  assert.doesNotMatch(anotar, /id=\{idAyuda\}[^>]*aria-live/);
  assert.match(anotar, /onBlur=/);
  const acciones = leer("src/components/recordatorios/acciones-recordatorio.tsx");
  assert.match(acciones, /aria-controls=\{abierto === "posponer" \? idMenu : undefined\}/);
  assert.match(acciones, /enviar\("archivar"\)/, "hay botón «Archivar» con motivo");
  assert.match(leer("src/components/inicio/resolver-aca.tsx"), /aria-controls=\{abierto \? id : undefined\}/);
});
