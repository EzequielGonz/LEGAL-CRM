// Motor de reels v2 · composición cuadro a cuadro (Canvas 2D sobre placas 3D de Three.js).
// Tiempo de cada cuadro = i / fps: determinístico y atado a los tiempos reales de la voz.
import {W, H, clamp, lerp, inv, eOut, eIn, eIO, eBack, eElast, rng, hash, ruido, sh, rgba, mix, lienzo, rr, sombra, sinSombra, MARCAS, REG, registrar, ajustar} from './base.js';
import {crearPersonaje} from './pj.js';
import {personajeDe, PROPS} from './personajes.js';
import {dibujarObjeto, sello as dibSello, celular} from './objetos.js';

let FORZAR = null, TL, M, PJ, PER, C, X, bufA, bufB, bufC, LOGO, VIN, TINTE, GRANOS = [], PLACAS = {}, NOMBRES = [], FONDO_OBJ, MESA, SUBS = [];
const SUB_Y = 1330;            // centro de los subtítulos (fuera de la franja de abajo de Instagram)
const SEGURO = {x0: 70, x1: 940, y0: 230, y1: 1500};

const sinT = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const nw = s => sinT(s).replace(/[^a-z0-9ñ]/g, '');
const citas = s => [...String(s || '').matchAll(/«([^»]+)»|"([^"]+)"/g)].map(m => m[1] || m[2]);
const F = (peso, tam, fam, ital) => `${ital ? 'italic ' : ''}${peso} ${tam}px "${fam}"`;
const mayus = s => M.mayus ? s.toLocaleUpperCase('es-AR') : s;

function cargarImg(src) { return new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = mal; i.src = src; }); }

// ------------------------------------------------------------------ carga
export async function cargar(tl, opciones = {}) {
  TL = tl; M = MARCAS[tl.marca]; C = opciones.canvas; X = C.getContext('2d');
  bufA = lienzo(W, H); bufB = lienzo(W, H); bufC = lienzo(W, H);
  await Promise.all([`800 80px "${M.fs}"`, `${M.ftw} 120px "${M.ft}"`, `italic ${M.ftw} 120px "${M.ft}"`, `600 40px "${M.fs}"`, `300 100px "${M.fs}"`, '800 40px "Manrope"', '800 40px "Archivo"'].map(f => document.fonts.load(f)));
  LOGO = await cargarImg('/' + M.logo);
  PER = personajeDe(tl.personaje, tl.semilla); PJ = crearPersonaje({...PER, color: PER.color || M.apoyo});
  // placas 3D (de caché o renderizadas ahora)
  const lug = tl.lugar === 'calle' ? 'calle' : 'interior';
  const clave = `${tl.marca}-${lug}-${tl.lugar}-${tl.momento}-v4`;
  const nombres = lug === 'calle' ? ['vereda', 'esquina', 'cielo'] : ['oficina', 'casa'].includes(tl.lugar) ? ['sala', 'ventana', 'detalle'] : ['sala', 'ventana'];
  let faltan = false; for (const n of nombres) { try { PLACAS[n] = await cargarImg(`/cache/placas/${clave}-${n}.jpg`); } catch { faltan = true; } }
  if (faltan) { const {renderPlacas} = await import('./m3d/placas.js');
    const P = renderPlacas(M, lug, tl.momento, clave, tl.lugar === 'calle' ? 'casa' : tl.lugar);
    for (const n of nombres) { PLACAS[n] = P[n]; await fetch(`/cache/placas/${clave}-${n}.jpg`, {method: 'PUT', body: P[n].toDataURL('image/jpeg', .9)}); } }
  NOMBRES = nombres;
  // versiones desenfocadas (profundidad de campo) hechas una sola vez
  for (const n of nombres) { const b = {}; for (const [k, r] of [['s', 1.2], ['m', 5], ['f', 12]]) { const c = lienzo(648, 1152); const g = c.getContext('2d'); g.filter = `blur(${r / 2}px)`;
    g.drawImage(PLACAS[n], 0, 0, 648, 1152); // grado de la placa: hacia los tonos de la marca
    g.filter = 'none'; g.globalCompositeOperation = 'soft-light'; const gr = g.createLinearGradient(0, 0, 0, 1152); gr.addColorStop(0, rgba(M.luzGrade, .55)); gr.addColorStop(1, rgba(M.sombraGrade, .8)); g.fillStyle = gr; g.fillRect(0, 0, 648, 1152);
    g.globalCompositeOperation = 'source-over'; b[k] = c; } PLACAS[n + ':b'] = b; }
  prepararFijos(); prepararSubs();
}

function prepararFijos() {
  VIN = lienzo(540, 960); let g = VIN.getContext('2d'); const v = g.createRadialGradient(270, 430, 180, 270, 480, 640); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(.7, 'rgba(0,0,0,.18)'); v.addColorStop(1, 'rgba(0,0,0,.62)'); g.fillStyle = v; g.fillRect(0, 0, 540, 960);
  TINTE = lienzo(540, 960); g = TINTE.getContext('2d'); const t = g.createLinearGradient(0, 0, 0, 960); t.addColorStop(0, rgba(M.luzGrade, .5)); t.addColorStop(.55, 'rgba(128,128,128,0)'); t.addColorStop(1, rgba(M.sombraGrade, .7)); g.fillStyle = t; g.fillRect(0, 0, 540, 960);
  const r = rng(7); for (let k = 0; k < 4; k++) { const c = lienzo(360, 640); const gg = c.getContext('2d'); const im = gg.createImageData(360, 640);
    for (let i = 0; i < im.data.length; i += 4) { const n = 128 + (r() - .5) * 120; im.data[i] = im.data[i + 1] = im.data[i + 2] = n; im.data[i + 3] = 255; } gg.putImageData(im, 0, 0); GRANOS.push(c); }
  // fondo de estudio para objetos: degradé de marca, luz cenital, bokeh
  FONDO_OBJ = lienzo(540, 960); g = FONDO_OBJ.getContext('2d'); let gr = g.createRadialGradient(270, 330, 30, 270, 420, 700); gr.addColorStop(0, sh(M.apoyo, .1)); gr.addColorStop(.45, M.base); gr.addColorStop(1, sh(M.fondo, -.3)); g.fillStyle = gr; g.fillRect(0, 0, 540, 960);
  for (let i = 0; i < 22; i++) { const x = r() * 540, y = r() * 600, rad = 8 + r() * 38; const b = g.createRadialGradient(x, y, 0, x, y, rad); b.addColorStop(0, rgba(i % 3 ? M.acc : M.acc2, .22)); b.addColorStop(1, rgba(M.acc, 0)); g.fillStyle = b; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
  gr = g.createLinearGradient(0, 640, 0, 960); gr.addColorStop(0, rgba(sh(M.fondo, -.4), 0)); gr.addColorStop(.15, sh(M.fondo, -.25)); gr.addColorStop(1, sh(M.fondo, -.5)); g.fillStyle = gr; g.fillRect(0, 640, 540, 320);
  // mesa vista desde arriba (documentos)
  MESA = lienzo(540, 960); g = MESA.getContext('2d'); g.fillStyle = sh(M.fondo, .05); g.fillRect(0, 0, 540, 960);
  for (let i = 0; i < 60; i++) { g.strokeStyle = rgba(i % 2 ? sh(M.base, .2) : sh(M.fondo, -.2), .25); g.lineWidth = 1 + r() * 2; g.beginPath(); const y = r() * 960; g.moveTo(0, y); g.bezierCurveTo(180, y + (r() - .5) * 30, 360, y + (r() - .5) * 30, 540, y + (r() - .5) * 20); g.stroke(); }
  gr = g.createRadialGradient(330, 300, 40, 270, 480, 620); gr.addColorStop(0, rgba(M.luzGrade, .22)); gr.addColorStop(1, 'rgba(0,0,0,.5)'); g.fillStyle = gr; g.fillRect(0, 0, 540, 960);
}

// subtítulos: grupos de hasta 3 palabras / 17 letras, cortados en los signos
function prepararSubs() {
  SUBS = [];
  TL.escenas.forEach((e, ei) => { if (['impacto', 'cierre', 'contraste'].includes(e.plano)) return; let g = [];
    const cerrar = () => { if (g.length) SUBS.push({ei, pal: g, t0: g[0][0], t1: g[g.length - 1][1]}); g = []; };
    e.palabras.forEach(p => { const len = g.reduce((a, q) => a + q[2].length + 1, 0) + p[2].length; if (g.length >= 3 || len > 17) cerrar(); g.push(p); if (/[.,:;?!…]$/.test(p[2])) cerrar(); }); cerrar(); });
  for (let i = 0; i < SUBS.length; i++) { const nx = SUBS[i + 1]; SUBS[i].fin = nx && nx.ei === SUBS[i].ei ? nx.t0 : Math.min(SUBS[i].t1 + .35, TL.escenas[SUBS[i].ei].t1); }
}

// ------------------------------------------------------------------ cámara
function camara(e, t) { const u = t - e.t0; let tm = e.tomas[0]; for (const x of e.tomas) if (t >= x[0]) tm = x; const us = t - tm[0];
  const punch = 1 + .07 * (1 - eOut(clamp(us / .22, 0, 1))); const mano = {x: ruido(t * .9, 1) * 6, y: ruido(t * .7, 4) * 5, r: ruido(t * .5, 9) * .004};
  return {v: tm[2], us, u, punch, mano, d: tm[1] - tm[0]}; }

function placa(ctx, nombre, blur, z, ox, oy) { const b = PLACAS[nombre + ':b'][blur]; const s = Math.max(W / 648, H / 1152) * z;
  ctx.drawImage(b, W / 2 - 324 * s + ox, H / 2 - 576 * s + oy, 648 * s, 1152 * s); }

function aplicar(ctx, cam, z, cx = W / 2, cy = H / 2) { ctx.translate(W / 2 + cam.mano.x, H / 2 + cam.mano.y); ctx.rotate(cam.mano.r); ctx.scale(z * cam.punch, z * cam.punch); ctx.translate(-cx, -cy); }

const hablaEn = (e, t) => { const f = Math.floor(t * TL.fps); const en = e.palabras.length && t >= e.palabras[0][0] - .05 && t <= e.palabras[e.palabras.length - 1][1] + .05; return en ? (TL.boca[f] || 0) : 0; };
const propDe = () => PER.prop ? (c => PROPS[PER.prop](c, {acc: M.acc})) : null;

// ------------------------------------------------------------------ escenas
function escPersonaje(ctx, e, t, ei) {
  const cam = camara(e, t); const emo = e.emocion || 'neutro'; const luz = (ei % 2) ? -1 : 1;
  const tipo = FORZAR ?? (ei === 0 && cam.v === 0 ? 1 : [0, 1, 2][(cam.v + ei) % 3]); // 0 medio, 1 primer plano, 2 general
  const nom = NOMBRES[(ei + cam.v) % NOMBRES.length];
  const z = [1.06, 1.18, 1.0][tipo] + cam.us * .025; const dx = Math.sin(t * .35 + ei) * 26;
  ctx.save(); placa(ctx, nom, tipo === 1 ? 'f' : tipo === 0 ? 'm' : 's', z, dx * .5, -40); ctx.restore();
  // luz de ambiente detrás del personaje (separa figura y fondo)
  const halo = ctx.createRadialGradient(540, 700, 40, 540, 760, 760); halo.addColorStop(0, rgba(M.luzGrade, .22)); halo.addColorStop(1, rgba(M.luzGrade, 0)); ctx.fillStyle = halo; ctx.fillRect(0, 0, W, H);
  ctx.save(); aplicar(ctx, cam, 1);
  const o = {emo, k: 1, t, habla: hablaEn(e, t), luz, tEmo: (t - e.t0) / .7, prop: propDe(), gesto: PER.gesto};
  if (tipo === 0) PJ.dibujar(ctx, {...o, x: 540 + dx * .3, y: 1110, s: 1.32});
  else if (tipo === 1) PJ.dibujar(ctx, {...o, x: 540 + dx * .2, y: 1270, s: 2.25, mira: [luz * -.5, .1]});
  else PJ.dibujar(ctx, {...o, x: 500 + dx, y: 950, s: .8, entero: true, camina: e.plano === 'calle' ? t * 6.5 : undefined});
  ctx.restore();
  // luz de borde en el color de la marca, del lado de la luz
  const rim = ctx.createLinearGradient(luz > 0 ? W : 0, 0, W / 2, 0); rim.addColorStop(0, rgba(M.acc, .2)); rim.addColorStop(1, rgba(M.acc, 0)); ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = rim; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'source-over';
}

function escCalle(ctx, e, t, ei) {
  const cam = camara(e, t); const u = t - e.t0; const nom = NOMBRES.includes('vereda') ? (cam.v % 2 ? 'esquina' : 'vereda') : NOMBRES[cam.v % 2];
  ctx.save(); placa(ctx, nom, 's', 1.04 + u * .02, -u * 14, -30); ctx.restore();
  ctx.save(); aplicar(ctx, cam, 1); const x = 330 + u * 90;
  PJ.dibujar(ctx, {emo: e.emocion || 'neutro', t, habla: hablaEn(e, t), luz: 1, x, y: 930, s: .8, entero: true, camina: u * 6.8, tEmo: u / .7, prop: propDe(), gesto: null});
  ctx.restore();
}

function lineasDoc(e) { const q = citas(e.muestra); let L = q.length ? q : String(e.muestra || '').split(/[,·;:]/).map(s => s.trim()).filter(s => s && s.length < 60);
  if (!L.length) L = (e.enfasis || []).length ? [e.enfasis.join(' ')] : []; return L.slice(0, 4).map(s => s.charAt(0).toUpperCase() + s.slice(1)); }

function escObjeto(ctx, e, t, ei, documento) {
  const cam = camara(e, t); const u = t - e.t0; const k = ei === 0 ? 1 : eOut(clamp(u / .45, 0, 1));
  const tipoObj = (e.objeto || (documento ? 'documento' : 'celular')).toLowerCase(); const esCel = /celular|notific|whatsapp|mensaje|telefono/.test(tipoObj);
  ctx.drawImage(documento && !esCel ? MESA : FONDO_OBJ, 0, 0, W, H);
  // haz de luz
  const g = ctx.createLinearGradient(540, 0, 540, 1300); g.addColorStop(0, rgba(M.luzGrade, .18)); g.addColorStop(1, rgba(M.luzGrade, 0)); ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(400, 0); ctx.lineTo(680, 0); ctx.lineTo(980, 1400); ctx.lineTo(100, 1400); ctx.fill();
  const L = lineasDoc(e); const enf = (e.enfasis || []).map(nw); let res = L.findIndex(l => enf.some(w => nw(l).includes(w))); if (res < 0) res = 0;
  const notis = citas(e.muestra).length ? citas(e.muestra) : [e.dice.split(/[.!?]/)[0]];
  const o = {t, k, M, lineas: L.length ? L : undefined, resaltar: L.length ? res : undefined, kRes: clamp((u - .5) / .7, 0, 1), notis: notis.slice(0, 2), app: e.app || ({vita: 'ART', mkt: 'Mensajes', cob: 'Prepaga', autos: 'Concesionaria'}[TL.marca]),
    titulo: e.titulo};
  // cámara por toma: entero, macro sobre el foco, holandés
  const tipo = (ei === 0 && cam.v === 0) ? 1 : cam.v % 3; const caida = (1 - k) * 220; const flota = Math.sin(t * 1.6) * 8;
  ctx.save(); aplicar(ctx, cam, 1);
  const cx = 540, cy = documento ? 800 : 780;
  ctx.translate(cx, cy + caida + flota);
  let z = (tipo === 1 ? 1.75 : tipo === 2 ? 1.18 : .96) + cam.us * .03; if (esCel) z *= 1.22;
  ctx.rotate(tipo === 2 ? -.07 : 0);
  const esPapel = !esCel && !/ticket|reloj|llave|auto|lupa|local|sobre|carta|mail|cuenta|presupuesto/.test(tipoObj);
  if (tipo === 1 && /ticket/.test(tipoObj)) z *= .78;
  if (tipo === 1) { const fy = esPapel ? -270 + (o.resaltar ?? 1) * 84 : /ticket/.test(tipoObj) ? 60 : -60; ctx.translate(0, -fy * z * .85); }
  // sombra de contacto
  ctx.save(); ctx.scale(z, z); ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(0, 520, 330, 40, 0, 0, 7); if (!documento) ctx.fill();
  dibujarObjeto(ctx, tipoObj, o);
  if (documento && e.sello) { const ks = (t - e.sello) / .5; if (ks > 0) { ctx.save(); ctx.translate(110, 330); const tx = {vita: 'ESPERÁ', mkt: 'OJO', cob: 'REVISÁ', autos: 'OJO'}[TL.marca]; dibSello(ctx, {M, k: clamp(ks, 0, 1), texto: e.sello_texto || tx}); ctx.restore(); } }
  ctx.restore(); ctx.restore();
  if (documento && e.sello) { const ks = (t - e.sello) / .5; if (ks > 0 && ks < .25) { ctx.fillStyle = `rgba(255,255,255,${.25 * (1 - ks * 4)})`; ctx.fillRect(0, 0, W, H); } }
}

function escChat(ctx, e, t, ei) {
  const cam = camara(e, t); const u = t - e.t0; const q = citas(e.muestra); const msgs = q.length ? q : [e.dice];
  ctx.save(); placa(ctx, NOMBRES[ei % NOMBRES.length], 'f', 1.1, 0, 0); ctx.restore(); ctx.fillStyle = rgba(M.fondo, .45); ctx.fillRect(0, 0, W, H);
  const z = (cam.v % 2 ? 1.4 : 1.12) + cam.us * .03; const ent = ei === 0 ? 1 : eOut(clamp(u / .35, 0, 1));
  ctx.save(); aplicar(ctx, cam, 1); ctx.translate(540, 760 + (1 - ent) * 500); ctx.scale(z, z); ctx.rotate(-.025);
  const Wp = 520, Hp = 1000; sombra(ctx, 'rgba(0,0,0,.6)', 80, 40); ctx.fillStyle = '#0d0f13'; rr(ctx, -Wp / 2, -Hp / 2, Wp, Hp, 66); ctx.fill(); sinSombra(ctx);
  ctx.fillStyle = '#ece5dd'; rr(ctx, -Wp / 2 + 16, -Hp / 2 + 16, Wp - 32, Hp - 32, 52); ctx.fill();
  ctx.save(); rr(ctx, -Wp / 2 + 16, -Hp / 2 + 16, Wp - 32, Hp - 32, 52); ctx.clip();
  // fondo con trama suave
  ctx.fillStyle = 'rgba(0,0,0,.035)'; for (let y = -Hp / 2; y < Hp / 2; y += 46) for (let x = -Wp / 2 + ((y / 46) % 2) * 23; x < Wp / 2; x += 46) { ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fill(); }
  ctx.fillStyle = sh(M.base, -.05); ctx.fillRect(-Wp / 2, -Hp / 2, Wp, 150);
  ctx.fillStyle = sh(M.acc, -.1); ctx.beginPath(); ctx.arc(-Wp / 2 + 80, -Hp / 2 + 100, 34, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = F(800, 30, M.fs); ctx.textAlign = 'center'; const nombre = e.contacto || ({mkt: 'Cliente', vita: 'Ramiro', cob: 'Prepaga', autos: 'Concesionaria'}[TL.marca]);
  ctx.fillText(nombre.charAt(0), -Wp / 2 + 80, -Hp / 2 + 111); ctx.textAlign = 'left'; ctx.fillText(nombre, -Wp / 2 + 130, -Hp / 2 + 96);
  ctx.font = F(600, 20, M.fs); ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillText('en línea', -Wp / 2 + 130, -Hp / 2 + 124);
  // burbujas
  let bt = e.burbujas_t || msgs.map((_, i) => e.t0 + .35 + i * .9); if (ei === 0) bt = bt.map((b, i) => i === 0 ? e.t0 - 1 : b); let y = -Hp / 2 + 200;
  msgs.slice(0, 4).forEach((m, i) => { const kb = clamp((t - bt[i]) / .25, 0, 1); const sale = i % 2 === 1; const escribiendo = !sale && t > bt[i] - .7 && t < bt[i];
    if (escribiendo) { ctx.fillStyle = '#fff'; rr(ctx, -Wp / 2 + 34, y, 110, 60, 24); ctx.fill(); for (let d = 0; d < 3; d++) { ctx.fillStyle = `rgba(90,90,90,${.4 + .5 * Math.max(0, Math.sin(t * 9 - d))})`; ctx.beginPath(); ctx.arc(-Wp / 2 + 64 + d * 25, y + 30, 7, 0, 7); ctx.fill(); } }
    if (kb <= 0) return; const s = eBack(kb);
    const {s: ts, lineas} = ajustar(ctx, m, M.fs, 600, Wp - 150, 5, 36, 24); const bh = lineas.length * ts * 1.25 + 56; const bw = Math.min(Wp - 90, Math.max(...lineas.map(l => (ctx.font = F(600, ts, M.fs), ctx.measureText(l).width))) + 44);
    const bx = sale ? Wp / 2 - 34 - bw : -Wp / 2 + 34; ctx.save(); ctx.translate(bx + (sale ? bw : 0), y); ctx.scale(s, s); ctx.translate(-(bx + (sale ? bw : 0)), -y);
    sombra(ctx, 'rgba(0,0,0,.12)', 6, 3); ctx.fillStyle = sale ? '#d9fdd3' : '#fff'; rr(ctx, bx, y, bw, bh, 22); ctx.fill(); sinSombra(ctx);
    ctx.fillStyle = '#1b1b1b'; ctx.font = F(600, ts, M.fs); lineas.forEach((l, j) => ctx.fillText(l, bx + 22, y + 22 + ts + j * ts * 1.25));
    ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.font = F(600, 17, M.fs); ctx.textAlign = 'right'; ctx.fillText(sale ? `${9 + i}:0${i} ✓✓` : `9:0${i}`, bx + bw - 16, y + bh - 12); ctx.textAlign = 'left';
    ctx.restore(); y += bh + 22; });
  ctx.restore(); ctx.restore();
  ctx.fillStyle = 'rgba(0,0,0,0)';
}

function partes(e) { // contraste: «malo» y «bueno»
  let a, b; const q = citas(e.muestra);
  if (q.length >= 2) [a, b] = q; else { const m = String(e.muestra || '').split(/\s*(?:·|\||\bvs\.?\b|✓|✔)\s*/i).map(s => s.replace(/[✗✘×]/g, '').trim()).filter(Boolean);
    if (m.length >= 2) [a, b] = m; else { const d = e.dice.split(/(?<=[.:;])\s+/); a = d[0]; b = d.slice(1).join(' ') || d[0]; } }
  return [a.replace(/[.:]$/, ''), b.replace(/[.:]$/, '')];
}
function escContraste(ctx, e, t, ei) {
  const u = t - e.t0; const [A, B] = partes(e); const pal = e.palabras; const iMid = Math.max(1, pal.findIndex((p, i) => i > 0 && /[.:;]$/.test(pal[i - 1][2])));
  const tB = pal[iMid] ? pal[iMid][0] : e.t0 + (e.t1 - e.t0) / 2;
  ctx.fillStyle = sh(M.fondo, -.2); ctx.fillRect(0, 0, W, H);
  const panel = (y0, h, malo, txt, k, tachar) => { ctx.save(); ctx.beginPath(); ctx.rect(0, y0, W, h); ctx.clip();
    const g = ctx.createLinearGradient(0, y0, W, y0 + h); if (malo) { g.addColorStop(0, '#2a2d33'); g.addColorStop(1, '#17181c'); } else { g.addColorStop(0, sh(M.base, .1)); g.addColorStop(1, sh(M.fondo, -.1)); }
    ctx.fillStyle = g; ctx.fillRect(0, y0, W, h);
    ctx.strokeStyle = rgba(malo ? '#ffffff' : M.acc, .05); ctx.lineWidth = 26; for (let d = -h; d < W + h; d += 90) { ctx.beginPath(); ctx.moveTo(d, y0); ctx.lineTo(d - h * .6, y0 + h); ctx.stroke(); }
    const xo = (1 - eOut(k)) * (malo ? -W : W); ctx.translate(xo, 0);
    // ícono
    const ix = 540, iy = y0 + (malo ? 250 : 110); ctx.lineWidth = 16; ctx.lineCap = 'round'; ctx.strokeStyle = malo ? M.malo : M.acc; ctx.beginPath(); ctx.arc(ix, iy, 74, 0, 7); ctx.stroke();
    ctx.beginPath(); if (malo) { ctx.moveTo(ix - 26, iy - 26); ctx.lineTo(ix + 26, iy + 26); ctx.moveTo(ix + 26, iy - 26); ctx.lineTo(ix - 26, iy + 26); } else { ctx.moveTo(ix - 30, iy + 2); ctx.lineTo(ix - 8, iy + 26); ctx.lineTo(ix + 32, iy - 22); } ctx.stroke();
    const {s, lineas} = ajustar(ctx, mayus(txt), M.ft, M.ftw, 820, 3, 124, 60, M.ftItal && !malo);
    ctx.font = F(M.ftw, s, M.ft, M.ftItal && !malo); ctx.fillStyle = malo ? '#c9c9cf' : M.claro; ctx.textAlign = 'center';
    const ty = y0 + (malo ? 400 : 220) + s; lineas.forEach((l, i) => ctx.fillText(l, 540, ty + i * s * 1.08)); const mw = Math.max(...lineas.map(l => ctx.measureText(l).width)); if (k >= 1) registrar('titulo', 540 - mw / 2, ty - s, mw, lineas.length * s * 1.08, txt);
    if (tachar > 0) { ctx.strokeStyle = M.malo; ctx.lineWidth = 12; lineas.forEach((l, i) => { const lw = ctx.measureText(l).width; const w = lw * clamp(tachar * 1.3 - i * .3, 0, 1); const yy = ty + i * s * 1.08 - s * .32; ctx.beginPath(); ctx.moveTo(540 - lw / 2 - 6, yy); ctx.lineTo(540 - lw / 2 + w + 6, yy); ctx.stroke(); }); }
    ctx.textAlign = 'left'; ctx.restore(); };
  const kA = clamp(u / .3, 0, 1), kB = clamp((t - tB + .1) / .3, 0, 1);
  panel(0, 960, true, A, kA, clamp((t - tB + .3) / .4, 0, 1)); panel(960, 960, false, B, kB, 0);
  ctx.fillStyle = M.acc; ctx.fillRect(0, 954, W * eOut(kA), 12);
}

function escImpacto(ctx, e, t, ei) {
  const u = t - e.t0; const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, sh(M.base, .08)); g.addColorStop(1, sh(M.fondo, -.3)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // rayos de luz que giran
  ctx.save(); ctx.translate(540, 900); ctx.rotate(t * .15); for (let i = 0; i < 12; i++) { ctx.rotate(Math.PI / 6); ctx.fillStyle = rgba(M.acc, .05); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-120, -1500); ctx.lineTo(120, -1500); ctx.fill(); } ctx.restore();
  lineasVelocidad(ctx, clamp(1 - u / .45, 0, 1), 900);
  const pal = e.palabras.length ? e.palabras : [[e.t0, e.t1, e.dice]]; const enf = (e.enfasis || []).map(nw);
  // armado de líneas con la fuente de títulos
  const frases = []; let cur = []; pal.forEach(p => { cur.push(mayus(p[2])); if (/[.:;?!]$/.test(p[2])) { frases.push(cur.join(' ')); cur = []; } }); if (cur.length) frases.push(cur.join(' '));
  let s = 172, lineas = []; for (; s >= 76; s -= 4) { lineas = []; let ok = true; for (const f of frases) { const r = ajustar(ctx, f, M.ft, M.ftw, 840, 4, s, s, M.ftItal); if (r.s !== s) ok = false; lineas.push(...r.lineas); } if (!ok) continue; ctx.font = F(M.ftw, s, M.ft, M.ftItal); if (lineas.length <= 5 && lineas.every(l => ctx.measureText(l).width <= 840)) break; }
  ctx.font = F(M.ftw, s, M.ft, M.ftItal); ctx.textBaseline = 'alphabetic';
  let idx = 0; const alto = lineas.length * s * 1.05; const y0 = 860 - alto / 2 + s * .8;
  const sacud = u < .15 ? (1 - u / .15) * 14 : 0;
  lineas.forEach((l, li) => { const ws = l.split(' '); const lw = ctx.measureText(l).width; let x = 540 - lw / 2; const y = y0 + li * s * 1.05;
    ws.forEach(w => { const p = pal[Math.min(idx, pal.length - 1)]; idx++; const kw = clamp((t - p[0] + .06) / .16, 0, 1); const ww = ctx.measureText(w + ' ').width;
      if (kw > 0) { const esE = enf.includes(nw(w)); const sc = lerp(1.6, 1, eOut(kw)); ctx.save(); ctx.translate(x + ww / 2 + (Math.random() - .5) * 0 + sacud * Math.sin(t * 90), y); ctx.scale(sc, sc);
        ctx.globalAlpha = kw; ctx.fillStyle = esE ? M.acc : M.claro; ctx.textAlign = 'center'; ctx.fillText(w, -ctx.measureText(' ').width / 2, 0);
        if (esE) { ctx.fillStyle = M.acc; ctx.fillRect(-ww / 2, s * .14, (ww - ctx.measureText(' ').width) * eOut(clamp((t - p[0]) / .3, 0, 1)), Math.max(8, s * .07)); }
        ctx.restore(); } x += ww; });
    registrar('titulo', 540 - lw / 2, y - s * .8, lw, s * 1.05, l); });
  ctx.globalAlpha = 1; ctx.textAlign = 'left';
}

function waIcono(ctx, x, y, r) { ctx.fillStyle = '#25D366'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.beginPath(); ctx.moveTo(x - r * .55, y + r * .78); ctx.lineTo(x - r * .9, y + r * .95); ctx.lineTo(x - r * .75, y + r * .55); ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = r * .12; ctx.beginPath(); ctx.arc(x, y, r * .62, 0, 7); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.save(); ctx.translate(x, y); ctx.rotate(-.6); rr(ctx, -r * .14, -r * .34, r * .28, r * .68, r * .12); ctx.fill(); ctx.restore(); }

function escCierre(ctx, e, t, ei) {
  const u = t - e.t0; const g = ctx.createRadialGradient(540, 760, 60, 540, 900, 1250); g.addColorStop(0, sh(M.base, .12)); g.addColorStop(1, sh(M.fondo, -.35)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const r = rng(3); for (let i = 0; i < 26; i++) { const x = r() * W, y = (r() * H - t * 30 * (.5 + r())) % H; ctx.fillStyle = rgba(M.acc, .1 + r() * .15); ctx.beginPath(); ctx.arc(x, (y + H) % H, 2 + r() * 5, 0, 7); ctx.fill(); }
  const k1 = eOut(clamp(u / .4, 0, 1)), k2 = clamp((u - .12) / .3, 0, 1), k3 = clamp((u - .32) / .45, 0, 1), k4 = clamp((u - .55) / .35, 0, 1);
  // logo grande
  const lh = 250, lw = LOGO.width / LOGO.height * lh; const ly = 330 + (1 - k1) * -60; ctx.globalAlpha = k1;
  ctx.drawImage(LOGO, 540 - Math.min(lw, 560) / 2, ly, Math.min(lw, 560), Math.min(lw, 560) / lw * lh); registrar('logo', 540 - Math.min(lw, 560) / 2, ly, Math.min(lw, 560), lh, 'logo'); ctx.globalAlpha = 1;
  ctx.textAlign = 'center'; ctx.fillStyle = M.claro; ctx.globalAlpha = k2; ctx.font = F(800, 100, M.fs); ctx.fillText(mayus('Escribinos'), 540, 730 + (1 - eOut(k2)) * 30); registrar('titulo', 250, 650, 580, 100, 'Escribinos'); ctx.globalAlpha = 1;
  // PALABRA, enorme
  if (k3 > 0) { const pw = TL.palabra; const {s} = ajustar(ctx, pw, M.ft, 900, 820, 1, 190, 80); ctx.font = F(900, s, M.ft); const tw = ctx.measureText(pw).width;
    const sc = eBack(k3) * (1 + Math.sin(Math.max(0, u - 1) * 5) * .02); ctx.save(); ctx.translate(540, 920); ctx.scale(sc, sc); ctx.rotate(-.03);
    sombra(ctx, rgba(M.acc, .55), 60, 0); ctx.fillStyle = M.acc; rr(ctx, -tw / 2 - 50, -s * .62, tw + 100, s * 1.22, 34); ctx.fill(); sinSombra(ctx);
    ctx.fillStyle = M.tinta; ctx.textBaseline = 'middle'; ctx.fillText(pw, 0, 6); ctx.textBaseline = 'alphabetic'; ctx.restore(); registrar('titulo', 540 - tw / 2 - 50, 920 - s * .62, tw + 100, s * 1.22, pw); }
  // al WhatsApp
  if (k4 > 0) { ctx.globalAlpha = k4; ctx.font = F(800, 86, M.fs); const tx = mayus('al WhatsApp'); const tw = ctx.measureText(tx).width; const x0 = 540 - (tw + 100) / 2; ctx.textAlign = 'left';
    waIcono(ctx, x0 + 40, 1104 + (1 - eOut(k4)) * 30, 40 * (1 + Math.max(0, Math.sin((u - .9) * 6)) * .06)); ctx.fillStyle = M.claro; ctx.fillText(tx, x0 + 104, 1134 + (1 - eOut(k4)) * 30); registrar('titulo', x0, 1070, tw + 100, 90, tx); ctx.globalAlpha = 1; }
  ctx.textAlign = 'left';
}

function lineasVelocidad(ctx, k, cy = 900) { if (k <= 0) return; const r = rng(11); ctx.fillStyle = `rgba(255,255,255,${.22 * k})`;
  for (let i = 0; i < 46; i++) { const a = r() * Math.PI * 2; const r0 = 420 + r() * 260 - (1 - k) * 200; const r1 = r0 + 300 + r() * 500; const w = .008 + r() * .01;
    ctx.beginPath(); ctx.moveTo(540 + Math.cos(a - w) * r0, cy + Math.sin(a - w) * r0); ctx.lineTo(540 + Math.cos(a) * r1, cy + Math.sin(a) * r1); ctx.lineTo(540 + Math.cos(a + w) * r0, cy + Math.sin(a + w) * r0); ctx.fill(); } }

function escena(ctx, ei, t) { const e = TL.escenas[ei];
  ctx.save(); ctx.fillStyle = M.fondo; ctx.fillRect(0, 0, W, H);
  switch (e.plano) { case 'objeto': escObjeto(ctx, e, t, ei, false); break; case 'documento': escObjeto(ctx, e, t, ei, true); break; case 'chat': escChat(ctx, e, t, ei); break;
    case 'contraste': escContraste(ctx, e, t, ei); break; case 'impacto': escImpacto(ctx, e, t, ei); break; case 'cierre': escCierre(ctx, e, t, ei); break;
    case 'calle': escCalle(ctx, e, t, ei); break; default: escPersonaje(ctx, e, t, ei); }
  if (ei === 0 && t < .35) lineasVelocidad(ctx, 1 - t / .35);
  ctx.restore(); }

// ------------------------------------------------------------------ capas fijas
function subtitulos(ctx, t) {
  const s = SUBS.find(x => t >= x.t0 - .04 && t < x.fin); if (!s) return; const e = TL.escenas[s.ei]; if (t >= e.t1) return;
  const tam = 84; const enf = (e.enfasis || []).map(nw); ctx.font = F(800, tam, M.fs); ctx.textBaseline = 'middle';
  let ws = s.pal.map(p => ({p, txt: mayus(p[2]), w: 0})); ws.forEach(w => w.w = ctx.measureText(w.txt).width); const esp = ctx.measureText(' ').width + 30;
  let total = ws.reduce((a, w) => a + w.w, 0) + esp * (ws.length - 1); let sc = Math.min(1, 800 / total);
  const kin = eOut(clamp((t - s.t0 + .04) / .12, 0, 1)); const pop = lerp(.82, 1, eBack(kin));
  ctx.save(); ctx.translate(520, SUB_Y); ctx.scale(sc * pop, sc * pop); let x = -total / 2;
  // fondo suave para leer sobre cualquier imagen
  ctx.fillStyle = 'rgba(0,0,0,.28)'; rr(ctx, x - 30, -tam * .78, total + 60, tam * 1.56, 28); ctx.fill();
  let ia = -1; ws.forEach((w, j) => { if (t >= w.p[0] - .03) ia = j; }); if (t > s.t1 + .12) ia = -1;
  for (const [j, w] of ws.entries()) { const activa = j === ia; const esE = enf.includes(nw(w.p[2]));
    if (activa) { ctx.fillStyle = M.acc; rr(ctx, x - 14, -tam * .62, w.w + 28, tam * 1.22, 18); ctx.fill(); }
    ctx.lineJoin = 'round'; ctx.lineWidth = 12; ctx.strokeStyle = 'rgba(8,8,12,.9)'; if (!activa) ctx.strokeText(w.txt, x, 4);
    ctx.fillStyle = activa ? M.tinta : esE ? M.acc : '#ffffff'; ctx.fillText(w.txt, x, 4); x += w.w + esp; }
  ctx.restore(); ctx.textBaseline = 'alphabetic';
  registrar('sub', 520 - (total / 2 + 30) * sc, SUB_Y - tam * .78 * sc, (total + 60) * sc, tam * 1.56 * sc, s.pal.map(p => p[2]).join(' '));
}

function logo(ctx, t, e) { if (t < TL.logo_desde || e.plano === 'cierre') return; const k = eOut(clamp((t - TL.logo_desde) / .4, 0, 1));
  const ar = LOGO.width / LOGO.height; const h = ar < 1.2 ? 124 : 84, w = Math.min(ar * h, 280), hh = w / (LOGO.width / LOGO.height); const x = 64, y = 236 + (1 - k) * -20;
  ctx.globalAlpha = k * .96; sombra(ctx, 'rgba(0,0,0,.6)', 18, 4); ctx.drawImage(LOGO, x, y, w, hh); sinSombra(ctx); ctx.globalAlpha = 1; registrar('logo', x, y, w, hh, 'logo'); }

function grado(ctx, t, i) {
  ctx.globalCompositeOperation = 'soft-light'; ctx.drawImage(TINTE, 0, 0, W, H);
  ctx.globalCompositeOperation = 'screen'; const lx = 540 + Math.sin(t * .4) * 420, ly = 300 + Math.cos(t * .3) * 200; const g = ctx.createRadialGradient(lx, ly, 10, lx, ly, 700);
  g.addColorStop(0, rgba(M.luzGrade, .13)); g.addColorStop(1, rgba(M.luzGrade, 0)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = .07; ctx.drawImage(GRANOS[i % 4], 0, 0, W, H); ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over'; ctx.drawImage(VIN, 0, 0, W, H);
}

// ------------------------------------------------------------------ transiciones
const TR = .24;
function transicion(ctx, tipo, k, A, B) { // k 0..1, A escena saliente, B entrante
  const e = eIO(k);
  if (tipo === 'flash') { ctx.drawImage(k < .5 ? A : B, 0, 0); const z = k < .5 ? 1 + e * .15 : 1.15 - (e - .5) * .3; if (k >= .5) { ctx.save(); ctx.translate(540, 960); ctx.scale(z, z); ctx.drawImage(B, -540, -960); ctx.restore(); }
    ctx.fillStyle = `rgba(255,255,255,${.7 * (1 - Math.abs(k - .5) * 2)})`; ctx.fillRect(0, 0, W, H); return; }
  if (tipo === 'subir') { ctx.drawImage(A, 0, -e * H * .35); ctx.fillStyle = `rgba(0,0,0,${e * .5})`; ctx.fillRect(0, 0, W, H); sombra(ctx, 'rgba(0,0,0,.6)', 60, -20); ctx.drawImage(B, 0, (1 - e) * H); sinSombra(ctx); return; }
  if (tipo === 'zoom') { ctx.save(); ctx.translate(540, 960); ctx.scale(1 + e * .5, 1 + e * .5); ctx.globalAlpha = 1; ctx.drawImage(A, -540, -960); ctx.restore();
    ctx.save(); ctx.globalAlpha = e; ctx.translate(540, 960); ctx.scale(1.35 - e * .35, 1.35 - e * .35); ctx.drawImage(B, -540, -960); ctx.restore(); ctx.globalAlpha = 1; return; }
  if (tipo === 'glitch') { const src = k < .5 ? A : B; const r = rng(Math.floor(k * 20) + 1); ctx.drawImage(src, 0, 0); for (let i = 0; i < 9; i++) { const y = r() * H, h = 30 + r() * 140, dx = (r() - .5) * 160 * (1 - Math.abs(k - .5) * 2);
    ctx.drawImage(src, 0, y, W, h, dx, y, W, h); } ctx.fillStyle = rgba(M.acc, .12 * (1 - Math.abs(k - .5) * 2)); ctx.fillRect(0, 0, W, H); return; }
  // barrido con estela (whip)
  const off = e * W; for (let j = 3; j >= 0; j--) { ctx.globalAlpha = j ? .22 : 1; const d = j * 46 * Math.sin(k * Math.PI); ctx.drawImage(A, -off - d, 0); ctx.drawImage(B, W - off + d, 0); } ctx.globalAlpha = 1;
}
const tipoTr = p => ({impacto: 'flash', chat: 'subir', documento: 'subir', contraste: 'glitch', cierre: 'zoom'}[p] || 'barrido');

// ------------------------------------------------------------------ cuadro
export function cuadro(i) {
  REG.cajas = []; const t = i / TL.fps; const E = TL.escenas; let ei = E.findIndex(e => t >= e.t0 && t < e.t1); if (ei < 0) ei = E.length - 1; const e = E[ei];
  const fin = TL.dur - TR;
  if (t >= fin) { // loop: el final barre hacia el cuadro 1
    const a = bufA.getContext('2d'), b = bufB.getContext('2d'); escena(a, ei, t); grado(a, t, i); escena(b, 0, 0); grado(b, 0, 0);
    X.save(); transicion(X, 'barrido', (t - fin) / TR, bufA, bufB); X.restore(); REG.cajas = []; return REG.cajas; }
  if (ei > 0 && t < e.t0 + TR / 2 || (ei < E.length - 1 && t >= e.t1 - TR / 2)) { // transición centrada en el corte
    const sal = t < e.t0 + TR / 2 ? ei - 1 : ei; const ent = sal + 1; const tc = E[ent].t0; const k = clamp((t - (tc - TR / 2)) / TR, 0, 1);
    const a = bufA.getContext('2d'), b = bufB.getContext('2d'); escena(a, sal, t); escena(b, ent, Math.max(t, tc)); REG.cajas = [];
    X.save(); transicion(X, tipoTr(E[ent].plano), k, bufA, bufB); X.restore();
  } else { escena(X, ei, t); }
  grado(X, t, i); logo(X, t, e); subtitulos(X, t);
  return REG.cajas;
}

// portada: el gancho con el título grande
export function portada() {
  REG.cajas = []; const e = TL.escenas[0]; const ip = TL.escenas.findIndex(x => x.plano === 'personaje');
  if (ip >= 0) { FORZAR = 2; escena(X, ip, TL.escenas[ip].t0 + .9); FORZAR = null; } else escena(X, 0, Math.min(e.t1 - .1, e.t0 + 1.0));
  grado(X, 1, 1);
  const g = X.createLinearGradient(0, 180, 0, 1050); g.addColorStop(0, rgba(M.fondo, .92)); g.addColorStop(.7, rgba(M.fondo, .55)); g.addColorStop(1, rgba(M.fondo, 0)); X.fillStyle = g; X.fillRect(0, 0, W, 1100);
  const titulo = TL.titulo_portada || e.dice; const {s, lineas} = ajustar(X, mayus(titulo), M.ft, M.ftw, 860, 3, 118, 64, M.ftItal); X.font = F(M.ftw, s, M.ft, M.ftItal);
  const enf = (e.enfasis || []).map(nw); let y = 450 + s; X.textAlign = 'left';
  lineas.forEach(l => { let x = 110; for (const w of l.split(' ')) { X.fillStyle = enf.includes(nw(w)) ? M.acc : '#fff'; sombra(X, 'rgba(0,0,0,.5)', 20, 4); X.fillText(w, x, y); sinSombra(X); x += X.measureText(w + ' ').width; } registrar('titulo', 110, y - s, X.measureText(l).width, s * 1.1, l); y += s * 1.08; });
  X.fillStyle = M.acc; X.fillRect(110, y - s * .55, 160, 12);
  const ar = LOGO.width / LOGO.height; const h = ar < 1.2 ? 150 : 90, w = Math.min(ar * h, 300), hh = w / ar; X.drawImage(LOGO, 110, 250, w, hh); registrar('logo', 110, 250, w, hh, 'logo');
  return REG.cajas;
}
