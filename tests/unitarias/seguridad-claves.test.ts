/**
 * Claves fuera de los textos guardados (12/12, ORDENES 12 y 20): taparClaves
 * cambia las credenciales por «[clave tapada]» y no toca el texto normal.
 * Todas las claves de esta prueba son falsas y están armadas por partes.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { CLAVE_TAPADA, taparClaves, taparClavesProfundo, tieneClaves } from "@/lib/seguridad/claves";
import { taparTexto } from "@/lib/claude/agente/reglas";

const rep = (s: string, n: number) => s.repeat(n);
const FALSAS: Record<string, string> = {
  github_pat: "github_pat_" + rep("11ABCDEF0", 4) + "_" + rep("xYz9", 10),
  ghp: "ghp_" + rep("a1B2", 9),
  gho: "gho_" + rep("Q7w8", 9),
  ghu: "ghu_" + rep("Zz11", 9),
  ghs: "ghs_" + rep("k9L0", 9),
  anthropic: "sk-ant-api03-" + rep("AbC-12_", 12),
  openai: "sk-proj-" + rep("Ab12", 10),
  google: "AIza" + "Sy" + rep("A1b2C3d4", 4) + "x",
  meta: "EAA" + "G" + rep("ZB0aZCx9", 12),
  slack: "xoxb-" + "1234567890-" + rep("aBc", 8),
  jwt: "eyJ" + "hbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9" + "." + "eyJ" + "yb2xlIjoic2VydmljZV9yb2xlIn0" + "." + rep("s1G", 10),
  supabase: "sb_secret_" + rep("Q1w2E3r4", 3),
  stripe: "sk_" + "live_" + rep("Ab12Cd34", 3),
  aws: "AKIA" + "IOSFODNN7EXAMPLE",
  npm: "npm_" + rep("a1B2c3", 6),
  resend: "re_" + rep("a1B2c3", 6),
};

test("claves: cada formato conocido se tapa y no queda ni un pedazo", () => {
  for (const [nombre, clave] of Object.entries(FALSAS)) {
    const t = taparClaves(`Te paso la clave ${clave} para que la uses.`);
    assert.ok(!t.includes(clave), nombre);
    assert.ok(t.includes(CLAVE_TAPADA), nombre);
    assert.ok(t.startsWith("Te paso la clave "), `${nombre}: el resto del texto queda`);
    assert.ok(t.endsWith(" para que la uses."), `${nombre}: el resto del texto queda`);
    assert.equal(tieneClaves(clave), true, nombre);
  }
});

test("claves: el token de GitHub pegado en el chat (el caso del 11/12) queda tapado", () => {
  const msg = `hola, usá este token: ${FALSAS.github_pat} y subí los cambios`;
  assert.equal(taparClaves(msg), `hola, usá este token: ${CLAVE_TAPADA} y subí los cambios`);
});

test("claves: encabezados, asignaciones, URL con contraseña y claves privadas", () => {
  const bearer = "Authorization: Bearer " + rep("abcDEF123.", 4);
  assert.equal(taparClaves(bearer), `Authorization: Bearer ${CLAVE_TAPADA}`);
  assert.equal(taparClaves("Authorization: Basic " + "dXNlcjpwYXNzd29yZDEyMw=="), `Authorization: Basic ${CLAVE_TAPADA}`);
  assert.equal(taparClaves("WASENDER_PAT=" + rep("f3a9", 10)), `WASENDER_PAT=${CLAVE_TAPADA}`);
  assert.equal(taparClaves('"api_key": "' + rep("9f8e7d", 5) + '"'), `"api_key": "${CLAVE_TAPADA}"`);
  assert.equal(taparClaves("password: correcthorse"), `password: ${CLAVE_TAPADA}`);
  assert.equal(taparClaves("contraseña: superSecreta123"), `contraseña: ${CLAVE_TAPADA}`);
  assert.equal(taparClaves("SUPABASE_SERVICE_ROLE_KEY=abc123456789xyz"), `SUPABASE_SERVICE_ROLE_KEY=${CLAVE_TAPADA}`);
  assert.equal(taparClaves("postgres://postgres:Secr3tito@db.ejemplo.supabase.co:5432/postgres"), `postgres://postgres:${CLAVE_TAPADA}@db.ejemplo.supabase.co:5432/postgres`);
  const pem = "-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASC\n-----END PRIVATE KEY-----";
  assert.equal(taparClaves(`clave:\n${pem}\nlisto`), `clave:\n${CLAVE_TAPADA}\nlisto`);
  assert.ok(!taparClaves("bot 123456789:AA" + rep("Hk3_", 9)).includes("AAHk3_"));
});

test("claves: el texto normal no se toca (falsos positivos)", () => {
  const normales = [
    "Hola, ¿cómo estás? Mañana reviso las campañas de Coberturas médicas.",
    "La clave: entender qué pide la persona antes de ofrecer.",
    "El token se guarda en las variables de Vercel, nunca en el chat.",
    "token: actualizado",
    "Commit e4613e7f0a1b2c3d4e5f60718293a4b5c6d7e8f9 en la rama p8/agente.",
    "Sesión 3f2b9c1e-8a7d-4e6f-9b0a-1c2d3e4f5a6b archivada.",
    "Usá max_tokens: 4096 y tokens_entrada: 120000 en el informe.",
    "Llegaron 1155550000 mensajes? No, 1.234.567 en total.",
    "https://legal-crm-nine.vercel.app/hoy?perfil=juridico&vista=lista",
    "https://example.com:8080/ruta/a/la/pagina",
    "EAA es una sigla, y AIza también aparece en textos cortos.",
    "sk-ant y ghp_ son prefijos: sin el resto no son claves.",
    "Bearer de buenas noticias",
    "Precio: USD 1500, plan anual.",
    "xoxo para todos",
    "",
  ];
  for (const t of normales) assert.equal(taparClaves(t), t, t);
  for (const t of normales) assert.equal(tieneClaves(t), false, t);
});

test("claves: repetible y sin romper lo que no es texto", () => {
  const una = taparClaves(`token=${FALSAS.ghp} y ${FALSAS.jwt}`);
  assert.equal(taparClaves(una), una);
  assert.equal(taparClaves(null as unknown as string), null);
  assert.equal(taparClaves(42 as unknown as string), 42);
  const o = taparClavesProfundo({ texto: `clave ${FALSAS.google}`, lista: [FALSAS.meta, 3], n: 7, nada: null });
  assert.ok(!JSON.stringify(o).includes(FALSAS.google));
  assert.ok(!JSON.stringify(o).includes(FALSAS.meta));
  assert.equal(o.n, 7);
  assert.equal(o.nada, null);
  assert.equal(o.lista[1], 3);
});

test("claves: el tapado del agente usa la misma regla (claves y datos personales)", () => {
  const t = taparTexto(`Llamá al 1155550000 y usá ${FALSAS.anthropic}`);
  assert.ok(!t.includes(FALSAS.anthropic));
  assert.ok(t.includes(CLAVE_TAPADA));
  assert.ok(!t.includes("1155550000"));
});
