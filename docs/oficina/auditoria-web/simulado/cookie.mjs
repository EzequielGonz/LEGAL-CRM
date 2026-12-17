// Fabrica la cookie crm_sesion igual que signSession() de src/lib/acceso/session.ts.
const enc = new TextEncoder();
const b64u = (b) => Buffer.from(b).toString("base64url");
export async function cookieDeSesion(secreto, payload) {
  const base = await crypto.subtle.importKey("raw", enc.encode(secreto), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const derivada = new Uint8Array(await crypto.subtle.sign("HMAC", base, enc.encode("legal-crm:sesion:v1")));
  const clave = await crypto.subtle.importKey("raw", derivada, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const cuerpo = b64u(enc.encode(JSON.stringify(payload)));
  const firma = new Uint8Array(await crypto.subtle.sign("HMAC", clave, enc.encode(`sesion:${cuerpo}`)));
  return `${cuerpo}.${b64u(firma)}`;
}
