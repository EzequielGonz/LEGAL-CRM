import { cookieDeSesion } from "./cookie.mjs";
const APP = "http://127.0.0.1:3939", FALSO = "http://127.0.0.1:54399";
const R = { juridico: "11111111-1111-1111-1111-111111111111", agencia_0km: "22222222-2222-2222-2222-222222222222", coberturas_medicas: "33333333-3333-3333-3333-333333333333", marketing: "44444444-4444-4444-4444-444444444444" };
const ahora = Math.floor(Date.now() / 1000);
const cookie = await cookieDeSesion("secreto-de-sesion-inventado-solo-para-la-prueba", { v: 1, iat: ahora, ini: ahora, sid: "prueba-simulada" });
const H = { Cookie: `crm_sesion=${cookie}`, "Content-Type": "application/json" };
const estado = async () => (await (await fetch(`${FALSO}/__estado`)).json()).brand_briefs;
const fila = async (slug) => (await estado()).find((f) => f.rubro_id === R[slug]) ?? null;
const claves = (o) => (o ? Object.keys(o).sort() : o);
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const lineas = (v) => v.split("\n").map((x) => x.trim()).filter(Boolean);
// Copia de lo que hace BriefMarca (contenido-etapa3.tsx): GET, arma el estado y manda el PUT.
async function cargarFormulario(perfil) {
  const r = await fetch(`${APP}/api/contenido/brief?perfil=${perfil}`, { headers: H });
  const d = await r.json();
  return { status: r.status, b: { ...d.brief, servicios_txt: (d.brief.servicios ?? []).join("\n"), afirm_txt: (d.brief.afirmaciones_autorizadas ?? []).join("\n"), prohib_txt: (d.brief.prohibido ?? []).join("\n") } };
}
const cuerpoDelFormulario = (perfil, b) => ({
  perfil, nombre_publico: b.nombre_publico, logo_ref: b.logo_ref, logo_panel: b.logo_panel ?? "",
  colores: { principal: b.colores?.principal, secundario: b.colores?.secundario, texto: b.colores?.texto },
  servicios: lineas(b.servicios_txt ?? ""), publico: b.publico, zonas: b.zonas, tono: b.tono,
  contacto: { whatsapp: b.contacto?.whatsapp, web: b.contacto?.web, direccion: b.contacto?.direccion },
  web: b.web, objetivos: b.objetivos, afirmaciones_autorizadas: lineas(b.afirm_txt ?? ""), prohibido: lineas(b.prohib_txt ?? ""),
});
async function put(cuerpo, headers = H) {
  const r = await fetch(`${APP}/api/contenido/brief`, { method: "PUT", headers, body: typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo) });
  return { status: r.status, json: await r.json().catch(() => null) };
}
const res = [];
const anotar = (caso, esperado, obtenido, pasa) => { res.push({ caso, esperado, obtenido, pasa }); console.log(`\n[${pasa ? "PASA" : "NO PASA"}] ${caso}\n  esperado: ${esperado}\n  obtenido: ${obtenido}`); };

await fetch(`${FALSO}/__reiniciar`);
const SEIS = ["email", "facebook", "horario", "instagram", "telefono", "whatsapp"];
const otros0 = { cob: await fila("coberturas_medicas") };

// a. sin cambios, como el formulario
{
  const antes = await fila("juridico");
  const f = await cargarFormulario("juridico");
  const cuerpo = cuerpoDelFormulario("juridico", f.b);
  console.log("cuerpo.contacto que manda el formulario (a):", JSON.stringify(cuerpo.contacto));
  const r = await put(cuerpo);
  const despues = await fila("juridico");
  anotar("a. Guardar sin cambios (cuerpo del formulario)", "200 y contacto idéntico, 6 claves", `HTTP ${r.status} ${JSON.stringify(r.json)} · contacto=${JSON.stringify(despues.contacto)}`, r.status === 200 && igual(despues.contacto, antes.contacto) && igual(claves(despues.contacto), SEIS));
  const resto = ["nombre_publico", "servicios", "publico", "zonas", "tono", "colores", "logo_ref", "logo_panel", "web", "objetivos"];
  const dif = resto.filter((k) => !igual(antes[k], despues[k]));
  anotar("a2. Sin cambios: el resto de la fila tampoco cambia", "ningún campo distinto (salvo updated_at/completo)", dif.length ? `cambiaron: ${dif.map((k) => `${k}: ${JSON.stringify(antes[k])} → ${JSON.stringify(despues[k])}`).join("; ")}` : "ninguno", dif.length === 0);
}
// b. cambiar whatsapp
{
  const antes = await fila("juridico");
  const f = await cargarFormulario("juridico");
  f.b.contacto = { ...f.b.contacto, whatsapp: "5491199999999" };
  const r = await put(cuerpoDelFormulario("juridico", f.b));
  const d = await fila("juridico");
  const restoIgual = SEIS.filter((k) => k !== "whatsapp").every((k) => d.contacto[k] === antes.contacto[k]);
  anotar("b. Cambiar el WhatsApp", "200, whatsapp=5491199999999, las otras 5 iguales", `HTTP ${r.status} · contacto=${JSON.stringify(d.contacto)}`, r.status === 200 && d.contacto.whatsapp === "5491199999999" && restoIgual && igual(claves(d.contacto), SEIS));
}
// c. whatsapp vacío
{
  const antes = await fila("juridico");
  const f = await cargarFormulario("juridico");
  f.b.contacto = { ...f.b.contacto, whatsapp: "" };
  const r = await put(cuerpoDelFormulario("juridico", f.b));
  const d = await fila("juridico");
  const cinco = SEIS.filter((k) => k !== "whatsapp");
  anotar("c. WhatsApp vacío", "200, se quita solo whatsapp, quedan las otras 5", `HTTP ${r.status} · contacto=${JSON.stringify(d.contacto)}`, r.status === 200 && igual(claves(d.contacto), cinco) && cinco.every((k) => d.contacto[k] === antes.contacto[k]));
}
// d1. fila con contacto null
{
  const f = await cargarFormulario("agencia_0km");
  const r1 = await put(cuerpoDelFormulario("agencia_0km", f.b));
  const d1 = await fila("agencia_0km");
  anotar("d1. Fila con contacto null, guardar sin cambios", "200 y contacto {} (no rompe)", `GET ${f.status} · PUT HTTP ${r1.status} ${JSON.stringify(r1.json)} · contacto=${JSON.stringify(d1.contacto)}`, f.status === 200 && r1.status === 200 && igual(d1.contacto, {}));
  f.b.contacto = { whatsapp: "5491122222222" };
  const r2 = await put(cuerpoDelFormulario("agencia_0km", f.b));
  const d2 = await fila("agencia_0km");
  anotar("d1b. Fila con contacto null, cargar un WhatsApp", "200 y contacto {whatsapp}", `HTTP ${r2.status} · contacto=${JSON.stringify(d2.contacto)}`, r2.status === 200 && igual(d2.contacto, { whatsapp: "5491122222222" }));
}
// d2. fila inexistente
{
  const habia = await fila("marketing");
  const f = await cargarFormulario("marketing");
  f.b.contacto = { ...f.b.contacto, whatsapp: "5491133333333", web: "https://marketing.example" };
  const r = await put(cuerpoDelFormulario("marketing", f.b));
  const d = await fila("marketing");
  anotar("d2. Fila inexistente", "GET 200, PUT 200, se crea la fila con contacto {whatsapp, web}", `había fila=${habia !== null} · GET ${f.status} · PUT HTTP ${r.status} ${JSON.stringify(r.json)} · contacto=${JSON.stringify(d?.contacto)}`, habia === null && f.status === 200 && r.status === 200 && igual(d?.contacto, { whatsapp: "5491133333333", web: "https://marketing.example" }));
}
// e. otro rubro intacto
{
  const cob = await fila("coberturas_medicas");
  anotar("e. Los guardados de Jurídico, 0 km y Marketing no tocan Coberturas", "fila de Coberturas idéntica byte a byte a la inicial", igual(cob, otros0.cob) ? "idéntica" : `cambió: ${JSON.stringify(cob)}`, igual(cob, otros0.cob));
  const jurAntes = await fila("juridico");
  const f = await cargarFormulario("coberturas_medicas");
  f.b.contacto = { ...f.b.contacto, whatsapp: "5491144444444" };
  const r = await put(cuerpoDelFormulario("coberturas_medicas", f.b));
  const jurDespues = await fila("juridico"), cob2 = await fila("coberturas_medicas");
  anotar("e2. Guardar Coberturas no toca Jurídico", "200, Jurídico idéntico; Coberturas con 6 claves y WhatsApp nuevo", `HTTP ${r.status} · Jurídico ${igual(jurAntes, jurDespues) ? "idéntico" : "CAMBIÓ"} · contacto Coberturas=${JSON.stringify(cob2.contacto)}`, r.status === 200 && igual(jurAntes, jurDespues) && igual(claves(cob2.contacto), SEIS) && cob2.contacto.whatsapp === "5491144444444");
  const filas = await estado();
  anotar("e3. Cantidad de filas", "4 (una por rubro, sin duplicados)", String(filas.length), filas.length === 4);
}
// Extras
{
  const r = await put({ perfil: "juridico" }, { "Content-Type": "application/json" });
  anotar("x1. Sin cookie", "401", `HTTP ${r.status} ${JSON.stringify(r.json)}`, r.status === 401);
  const mala = cookie.slice(0, -3) + "AAA";
  const r2 = await put({ perfil: "juridico" }, { ...H, Cookie: `crm_sesion=${mala}` });
  anotar("x2. Cookie con firma alterada", "401", `HTTP ${r2.status} ${JSON.stringify(r2.json)}`, r2.status === 401);
  const antes = await estado();
  const r3 = await put({ perfil: "no-existe", contacto: { whatsapp: "1" } });
  anotar("x3. Perfil inválido", "400 y nada cambia", `HTTP ${r3.status} ${JSON.stringify(r3.json)}`, r3.status === 400 && igual(antes, await estado()));
}
// Observaciones (no son del arreglo: se informan, no se califican como falla del arreglo)
console.log("\n--- OBSERVACIONES ---");
{
  await fetch(`${FALSO}/__reiniciar`);
  // o1: PUT sin la clave contacto (otro cliente que no sea el formulario)
  const a = await fila("juridico");
  const r = await put({ perfil: "juridico", nombre_publico: "Estudio Inventado" });
  const d = await fila("juridico");
  console.log(`o1. PUT sin 'contacto' en el cuerpo → HTTP ${r.status}; contacto antes=${JSON.stringify(claves(a.contacto))} después=${JSON.stringify(claves(d.contacto))}; servicios después=${JSON.stringify(d.servicios)} publico=${JSON.stringify(d.publico)}`);
  // o2: contacto previo con valores que no son texto
  await fetch(`${FALSO}/__reiniciar`);
  const st = await (await fetch(`${FALSO}/__estado`)).json();
  st.brand_briefs[0].contacto = { ...st.brand_briefs[0].contacto, telefono: 1155550000, redes: { instagram: "@x", facebook: "y" }, horario: "H".repeat(260) };
  await fetch(`${FALSO}/__poner`, { method: "POST", body: JSON.stringify({ tabla: "brand_briefs", filas: st.brand_briefs }) });
  const f = await cargarFormulario("juridico");
  const r2 = await put(cuerpoDelFormulario("juridico", f.b));
  const d2 = await fila("juridico");
  console.log(`o2. Contacto previo con número, objeto anidado y texto de 260 → HTTP ${r2.status}; claves después=${JSON.stringify(claves(d2.contacto))}; telefono=${JSON.stringify(d2.contacto.telefono)}; redes=${JSON.stringify(d2.contacto.redes)}; largo horario=${d2.contacto.horario?.length}`);
  // o3: cuerpo que no es JSON
  await fetch(`${FALSO}/__reiniciar`);
  const r3 = await put("esto no es json");
  console.log(`o3. Cuerpo no JSON → HTTP ${r3.status} ${JSON.stringify(r3.json)}`);
  // o4: contacto como arreglo o texto
  const r4 = await put({ ...cuerpoDelFormulario("juridico", (await cargarFormulario("juridico")).b), contacto: ["x"] });
  console.log(`o4. contacto=[\"x\"] → HTTP ${r4.status}; claves después=${JSON.stringify(claves((await fila("juridico")).contacto))}`);
  // o5: clave extra enviada (email) no se acepta desde el cuerpo
  await fetch(`${FALSO}/__reiniciar`);
  const b5 = cuerpoDelFormulario("juridico", (await cargarFormulario("juridico")).b);
  b5.contacto.email = "otro@ejemplo.invalid";
  await put(b5);
  console.log(`o5. Mandar contacto.email distinto → email guardado=${(await fila("juridico")).contacto.email}`);
}
const bit = await (await fetch(`${FALSO}/__bitacora`)).json();
const noConocidos = bit.filter((x) => !x.conocido);
console.log(`\nPedidos que llegaron al PostgREST falso: ${bit.length}; a tablas/rutas no simuladas: ${noConocidos.length}`);
for (const x of noConocidos) console.log("  NO SIMULADO:", x.metodo, x.ruta);
const formas = [...new Set(bit.map((x) => `${x.metodo} ${x.ruta.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, "<rubro>")} | prefer=${x.prefer} | accept=${x.accept}`))];
console.log("Formas de pedido vistas:"); for (const f of formas) console.log("  ", f);
console.log("\n=== TABLA ===");
for (const r of res) console.log(`${r.pasa ? "PASA   " : "NO PASA"} | ${r.caso}`);
process.exit(res.every((r) => r.pasa) ? 0 : 1);
