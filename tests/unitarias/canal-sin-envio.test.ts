import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// 4/12 · auditoría (K034): responder a mano en una conversación de formulario decía «enviado» y no mandaba nada.
// messaging.ts carga el cliente de la base al importarse, así que la regla se comprueba sobre el código.

const mensajeria = readFileSync(join(process.cwd(), "src/lib/messaging.ts"), "utf8");
const ruta = readFileSync(join(process.cwd(), "src/app/api/conversations/[id]/messages/route.ts"), "utf8");

test("canal sin envío: solo WhatsApp, Instagram y Facebook pueden mandar", () => {
  const cuerpo = /export function puedeEnviarElCanal\([^)]*\): boolean \{\s*return ([^;]+);/.exec(mensajeria)?.[1] ?? "";
  for (const canal of ["whatsapp", "instagram", "facebook"]) assert.ok(cuerpo.includes(`"${canal}"`), `falta ${canal}`);
  assert.ok(!cuerpo.includes("landing") && !cuerpo.includes("database_import"));
});

test("canal sin envío: lo escrito a mano se rechaza antes de tomar el chat y de guardar el mensaje", () => {
  const rechazo = mensajeria.indexOf("if (!puedeEnviarElCanal(channelType)) throw new CanalSinEnvioError()");
  assert.ok(rechazo > 0, "falta el rechazo");
  assert.ok(rechazo < mensajeria.indexOf('rpc("claim_manual_send"'), "tiene que ir antes de pausar el bot del chat");
  // 19/12: el guardado ahora reintenta una vez (plan de errores, tanda 1); se busca la primera llamada.
  const guardado = mensajeria.indexOf("let guardado = await insertMessageRow");
  assert.ok(guardado > 0, "falta el guardado del mensaje");
  assert.ok(rechazo < guardado, "tiene que ir antes de guardar el mensaje");
});

test("canal sin envío: la ruta responde con un aviso claro y no con «ok»", () => {
  assert.match(ruta, /err instanceof CanalSinEnvioError\) return NextResponse\.json\(\{ error: err\.message, code: "canal_sin_envio" \}, \{ status: 409 \}\)/);
});
