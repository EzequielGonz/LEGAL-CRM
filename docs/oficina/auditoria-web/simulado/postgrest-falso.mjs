// PostgREST de mentira, en memoria. Solo lo que usan la ruta del brief y la sesión.
import http from "node:http";
const PUERTO = Number(process.env.PUERTO_FALSO || 54399);
const R = { juridico: "11111111-1111-1111-1111-111111111111", agencia_0km: "22222222-2222-2222-2222-222222222222", coberturas_medicas: "33333333-3333-3333-3333-333333333333", marketing: "44444444-4444-4444-4444-444444444444" };
const contacto6 = (p) => ({ email: `${p}@ejemplo.invalid`, facebook: `https://facebook.example/${p}`, horario: "Lunes a viernes de 9 a 18", instagram: `@${p}_inventado`, telefono: "011 5555-0000", whatsapp: "5491100000000" });
function semilla() {
  return {
    access_pin: [{ id: true, session_version: 1 }],
    brand_briefs: [
      { rubro_id: R.juridico, nombre_publico: "Estudio Inventado", logo_ref: null, logo_panel: null, colores: { principal: "#112233" }, servicios: ["Servicio A"], publico: "Público inventado", zonas: "Zona inventada", tono: "Cercano", contacto: contacto6("juridico"), web: null, objetivos: null, afirmaciones_autorizadas: [], prohibido: [], completo: false, updated_at: "2026-01-01T00:00:00.000Z" },
      { rubro_id: R.coberturas_medicas, nombre_publico: "Coberturas Inventadas", logo_ref: null, logo_panel: null, colores: {}, servicios: [], publico: null, zonas: null, tono: null, contacto: contacto6("coberturas"), web: null, objetivos: null, afirmaciones_autorizadas: [], prohibido: [], completo: false, updated_at: "2026-01-01T00:00:00.000Z" },
      // 0 km: fila con contacto nulo. Marketing: sin fila.
      { rubro_id: R.agencia_0km, nombre_publico: "Autos Inventados", logo_ref: null, logo_panel: null, colores: {}, servicios: [], publico: null, zonas: null, tono: null, contacto: null, web: null, objetivos: null, afirmaciones_autorizadas: [], prohibido: [], completo: false, updated_at: "2026-01-01T00:00:00.000Z" },
    ],
  };
}
let tablas = semilla();
const bitacora = [];
const RESERVADOS = new Set(["select", "on_conflict", "columns", "order", "limit", "offset"]);
const filtrar = (filas, params) => filas.filter((f) => [...params].every(([k, v]) => {
  if (RESERVADOS.has(k)) return true;
  const m = /^(eq|neq|is)\.(.*)$/.exec(v);
  if (!m) return true;
  const [, op, val] = m;
  const actual = f[k] === null || f[k] === undefined ? "null" : String(f[k]);
  return op === "neq" ? actual !== val : actual === val;
}));
const proyectar = (f, sel) => (!sel || sel === "*" ? f : Object.fromEntries(sel.split(",").map((c) => [c.trim(), f[c.trim()] ?? null])));
const leer = (req) => new Promise((ok) => { let d = ""; req.on("data", (c) => (d += c)); req.on("end", () => ok(d)); });
http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://x");
  const cuerpo = await leer(req);
  const fin = (st, obj, extra = {}) => { res.writeHead(st, { "Content-Type": "application/json", ...extra }); res.end(obj === undefined ? "" : JSON.stringify(obj)); };
  if (u.pathname === "/__estado") return fin(200, tablas);
  if (u.pathname === "/__bitacora") return fin(200, bitacora);
  if (u.pathname === "/__reiniciar") { tablas = semilla(); return fin(200, { ok: true }); }
  if (u.pathname === "/__poner" && req.method === "POST") { const { tabla, filas } = JSON.parse(cuerpo); tablas[tabla] = filas; return fin(200, { ok: true }); }
  const m = /^\/rest\/v1\/([a-z_]+)$/.exec(u.pathname);
  const reg = { metodo: req.method, ruta: u.pathname + u.search, prefer: req.headers.prefer ?? null, accept: req.headers.accept ?? null, cuerpo: cuerpo ? JSON.parse(cuerpo) : null, conocido: false };
  bitacora.push(reg);
  if (!m) return fin(404, { message: "ruta no simulada" });
  const tabla = m[1];
  if (!(tabla in tablas)) return fin(404, { code: "PGRST205", message: `tabla no simulada: ${tabla}` });
  reg.conocido = true;
  if (req.method === "GET") {
    const filas = filtrar(tablas[tabla], u.searchParams).map((f) => proyectar(f, u.searchParams.get("select")));
    if ((req.headers.accept ?? "").includes("vnd.pgrst.object")) {
      if (filas.length !== 1) return fin(406, { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned", details: `The result contains ${filas.length} rows` });
      return fin(200, filas[0]);
    }
    return fin(200, filas);
  }
  if (req.method === "POST") {
    const entrada = [].concat(JSON.parse(cuerpo));
    const clave = u.searchParams.get("on_conflict");
    const fusiona = (req.headers.prefer ?? "").includes("resolution=merge-duplicates");
    for (const fila of entrada) {
      const i = clave ? tablas[tabla].findIndex((f) => f[clave] === fila[clave]) : -1;
      if (i >= 0) { if (!fusiona) return fin(409, { code: "23505", message: "duplicate key" }); tablas[tabla][i] = { ...tablas[tabla][i], ...fila }; }
      else tablas[tabla].push(fila);
    }
    return fin(201, undefined);
  }
  return fin(405, { message: `método no simulado: ${req.method}` });
}).listen(PUERTO, "127.0.0.1", () => console.log(`PostgREST falso en http://127.0.0.1:${PUERTO}`));
