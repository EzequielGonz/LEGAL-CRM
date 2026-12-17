// Prueba con clics de CHATS y FICHA del panel (producción). Auditoría 05/12.
// Uso: SESION=/ruta/sesion.json SHOTS=/ruta/capturas node flujo-chats-ficha.js <paso>
// REGLA DURA: nada se escribe en producción. Todo POST/PUT/PATCH/DELETE se corta en el navegador
// (context.route) y se contesta con una respuesta simulada (modo 'ok' = 200, modo 'fail' = 500).
// Al final cada paso imprime cortados vs. salidos; «salidos» debe ser 0.
// Sin claves ni datos personales: la sesión se lee de la variable SESION y no se copia al repo.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const B = 'https://legal-crm-nine.vercel.app';
const SESION = process.env.SESION;
const SHOTS = process.env.SHOTS || '/tmp';
const RUBROS = ['juridico', 'coberturas_medicas', 'agencia_0km', 'marketing'];
const LISTA = { juridico: '/conversaciones?perfil=juridico', coberturas_medicas: '/panel/coberturas_medicas/chats', agencia_0km: '/panel/agencia_0km/chats', marketing: '/panel/marketing/chats' };
// GET que gastan IA o disparan tareas: se cortan igual (no son lecturas puras).
const GET_VEDADO = /\/api\/(cron|auto-|webhook|outreach|latido|disparo|send|enviar|meta\/sync|wasender|jarvis\/parte)/i;

// Respuesta simulada de éxito según la ruta (imita la forma que lee cada pantalla).
function exito(url, metodo) {
  const u = url.replace(B, '');
  if (/toggle-ai/.test(u)) return { ok: true };
  if (/\/messages/.test(u)) return { ok: true, id: 'simulado' };
  if (/\/subida/.test(u)) return { bucket: 'x', path: 'x', token: 'x' };
  if (/\/api\/oportunidades\//.test(u)) return { ok: true, respondio: false };
  if (/\/appointments/.test(u)) return { ok: true, id: 'simulado' };
  return { ok: true };
}

async function abrir(o = {}) {
  const browser = await chromium.launch();
  const base = o.telefono ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: o.ancho || 1440, height: o.alto || 900 } };
  const ctx = await browser.newContext({ ...base, colorScheme: o.claro ? 'light' : 'dark', storageState: SESION });
  const a = { browser, ctx, modo: 'ok', demora: 0, cortados: [], vistosEscritura: 0, getVedados: [], erroresJs: [], consola: [], fallidos: [], http: [], pedidos: [] };
  await ctx.route('**/*', async (r) => {
    const q = r.request(); const u = q.url(); const m = q.method();
    if (!u.startsWith(B)) return r.continue();
    if (m === 'GET' || m === 'HEAD') {
      if (GET_VEDADO.test(u)) { a.getVedados.push(u.replace(B, '')); return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }); }
      return r.continue();
    }
    // ESCRITURA: nunca sale.
    a.cortados.push(m + ' ' + u.replace(B, '') + ' [' + a.modo + '] ' + (q.postData() || '').slice(0, 80).replace(/"body":"[^"]*"/, '"body":"…"'));
    if (a.demora) await new Promise((s) => setTimeout(s, a.demora));
    if (a.modo === 'fail') return r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'Falla simulada' }) });
    if (a.modo === 'red') return r.abort('failed');
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(exito(u, m)) });
  });
  ctx.on('request', (q) => { if (q.url().startsWith(B) && !['GET', 'HEAD'].includes(q.method())) a.vistosEscritura++; });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => a.erroresJs.push(String(e.message).slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error') a.consola.push(m.text().slice(0, 200)); });
  page.on('requestfailed', (q) => { if (q.url().startsWith(B) && q.method() === 'GET') a.fallidos.push(q.url().replace(B, '').slice(0, 90) + ' ' + (q.failure()?.errorText || '')); });
  page.on('response', (res) => { if (res.url().startsWith(B) && res.status() >= 400 && res.request().method() === 'GET') a.http.push(res.status() + ' ' + res.url().replace(B, '').slice(0, 90)); });
  a.page = page;
  a.ir = async (ruta, espera = 2000) => {
    const t0 = Date.now();
    const resp = await page.goto(B + ruta, { waitUntil: 'domcontentloaded', timeout: 60000 }).catch((e) => ({ err: String(e).slice(0, 120) }));
    await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(espera);
    return { fin: page.url().replace(B, ''), estado: resp?.status?.() ?? resp?.err, ms: Date.now() - t0 };
  };
  a.texto = () => page.evaluate(() => document.body.innerText);
  a.foto = (n, completa = false) => page.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: completa });
  a.perfil = (slug) => ctx.addCookies([{ name: 'perfil_activo', value: slug, domain: 'legal-crm-nine.vercel.app', path: '/', httpOnly: true, secure: true, sameSite: 'Lax' }]);
  a.resumen = () => ({ cortados: a.cortados.length, vistosEscritura: a.vistosEscritura, salidosReales: a.vistosEscritura - a.cortados.length, getVedados: a.getVedados.length, erroresJs: a.erroresJs.length, consola: a.consola.length, fallidos: a.fallidos.length, http: a.http.length });
  return a;
}
module.exports = { abrir, B, RUBROS, LISTA };
