// Motor de reels v2 · composición cuadro a cuadro (Canvas 2D sobre placas 3D de Three.js).
// Tiempo de cada cuadro = i / fps: determinístico y atado a los tiempos reales de la voz.
import {W, H, clamp, lerp, inv, eOut, eIn, eIO, eBack, eElast, rng, hash, ruido, sh, rgba, mix, lienzo, rr, sombra, sinSombra, MARCAS, REG, registrar, registrarCtx, ajustar} from './base.js';
import {crearPersonaje} from './pj.js';
import {personajeDe, PROPS} from './personajes.js';
import {dibujarObjeto, sello as dibSello, celular, setEscala, altoPapel, altoTicket, radiografia, papel as dibPapel, lupaSobre, MIN_PX} from './objetos.js';

let TICKET = ['Precio de lista'], FORZAR = null, TL, M, PJ, PER, C, X, bufA, bufB, bufC, LOGO, VIN, TINTE, GRANOS = [], PLACAS = {}, NOMBRES = [], FONDO_OBJ, MESA, SUBS = [];
const SUB_Y = 1330;            // centro de los subtítulos (fuera de la franja de abajo de Instagram)
const SEGURO = {x0: 70, x1: 940, y0: 230, y1: 1500};

const lugarFijo = i => NOMBRES.includes('vereda') ? NOMBRES[i % NOMBRES.length] : NOMBRES[0];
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
  // renglones del ticket que se acumulan de una escena a la otra (sin montos inventados)
  TICKET = ['Precio de lista']; for (const e of tl.escenas) { e.ticketPrev = TICKET.length; if (/ticket|presupuesto/.test((e.objeto || '').toLowerCase()) && e.plano !== 'personaje') {
    const d = String(e.dice || '').replace(/[.!?¿¡]/g, '').trim(); if (d && d.split(/\s+/).length <= 4) for (const r of d.split(/,|\by\b/)) { const v = r.trim(); if (v) TICKET.push(v.charAt(0).toUpperCase() + v.slice(1)); } }
    e.ticketN = TICKET.length; }
  await Promise.all([`800 80px "${M.fs}"`, `${M.ftw} 120px "${M.ft}"`, `italic ${M.ftw} 120px "${M.ft}"`, `600 40px "${M.fs}"`, `300 100px "${M.fs}"`, '800 40px "Manrope"', '800 40px "Archivo"'].map(f => document.fonts.load(f)));
  LOGO = await cargarImg('/' + M.logo);
  PER = personajeDe(tl.personaje, tl.semilla); PJ = crearPersonaje({...PER, color: PER.color || M.apoyo});
  // placas 3D (de caché o renderizadas ahora)
  const lug = tl.lugar === 'calle' ? 'calle' : 'interior';
  const clave = `${tl.marca}-${lug}-${tl.lugar}-${tl.momento}-${/^(local|taller)$/.test(tl.lugar) ? 'v6' : 'v5'}`; // v6: local y taller rehechos (11/12)
  const nombres = lug === 'calle' ? ['vereda', 'esquina', 'cielo'] : ['oficina', 'casa'].includes(tl.lugar) ? ['sala', 'ventana', 'detalle'] : ['sala', 'ventana'];
  let faltan = false; for (const n of nombres) { try { PLACAS[n] = await cargarImg(`/cache/placas/${clave}-${n}.jpg`); } catch { faltan = true; } }
  if (faltan) { const {renderPlacas} = await import('./m3d/placas.js');
    const P = await renderPlacas(M, lug, tl.momento, clave, tl.lugar === 'calle' ? 'casa' : tl.lugar);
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
  TL.escenas.forEach((e, ei) => { let g = []; let pals = e.palabras;
    if (e.plano === 'cierre') { const k = pals.findIndex(p => /whatsapp/i.test(p[2])); pals = k >= 0 ? pals.slice(k + 1) : []; }
    const cerrar = () => { if (g.length) SUBS.push({ei, pal: g, t0: g[0][0], t1: g[g.length - 1][1]}); g = []; };
    pals.forEach(p => { const len = g.reduce((a, q) => a + q[2].length + 1, 0) + p[2].length; if (g.length >= 3 || len > 17) cerrar(); g.push(p); if (/[.,:;?!…]$/.test(p[2])) cerrar(); }); cerrar(); });
  for (let i = 0; i < SUBS.length; i++) { const nx = SUBS[i + 1]; SUBS[i].fin = nx && nx.ei === SUBS[i].ei ? nx.t0 : Math.min(SUBS[i].t1 + .35, TL.escenas[SUBS[i].ei].t1); }
}

// ------------------------------------------------------------------ cámara
function camara(e, t) { const u = t - e.t0; let tm = e.tomas[0]; for (const x of e.tomas) if (t >= x[0]) tm = x; const us = t - tm[0];
  const punch = 1 + .07 * (1 - eOut(clamp(us / .22, 0, 1))); const mano = {x: ruido(t * .9, 1) * 6, y: ruido(t * .7, 4) * 5, r: ruido(t * .5, 9) * .004};
  return {v: tm[2], us, u, punch, mano, d: tm[1] - tm[0]}; }

function placa(ctx, nombre, blur, z, ox, oy) { const b = PLACAS[nombre + ':b'][blur]; const s = Math.max(W / 648, H / 1152) * z;
  ctx.drawImage(b, W / 2 - 324 * s + ox, H / 2 - 576 * s + oy, 648 * s, 1152 * s); }

function aplicar(ctx, cam, z, cx = W / 2, cy = H / 2) { ctx.translate(W / 2 + cam.mano.x, H / 2 + cam.mano.y); ctx.rotate(cam.mano.r); ctx.scale(z * cam.punch, z * cam.punch); ctx.translate(-cx, -cy); }

// boca por sílabas: el visema del cuadro solo mientras suena la frase de la escena
const vozEn = (e, t) => e.palabras.length > 0 && t >= e.palabras[0][0] - .05 && t <= e.palabras[e.palabras.length - 1][1] + .05;
const visemaEn = (e, t) => vozEn(e, t) && TL.visemas ? (TL.visemas[Math.floor(t * TL.fps)] || null) : null;
// acentos: las palabras de énfasis (y las largas, más suave) marcan el compás del gesto, la cabeza y las cejas.
// El golpe arranca ~0,1 s antes de la palabra, como en el habla real (el gesto se adelanta a la sílaba tónica).
const ACENTOS = new Map();
function acentoDe(e) { const clave = e.t0 + '|' + (e.dice || ''); if (ACENTOS.has(clave)) return ACENTOS.get(clave);
  const enf = (e.enfasis || []).flatMap(x => String(x).split(/\s+/)).map(nw).filter(Boolean);
  const golpes = (e.palabras || []).map(p => [p[0], enf.includes(nw(p[2])) ? 1 : nw(p[2]).length >= 7 ? .45 : 0]).filter(g => g[1] > 0);
  const f = tt => { let v = 0; for (const [a, amp] of golpes) { const d = tt - a + .1; if (d <= 0 || d > .9) continue; v = Math.max(v, amp * (d < .1 ? d / .1 : Math.exp(-(d - .1) * 6))); } return v; };
  ACENTOS.set(clave, f); return f; }
// gesto que coincide con lo que se dice (sin texto en pantalla)
function accionDe(e) { const txa = sinT((e.dice || '') + ' ' + (e.muestra || ''));
  if (/rodilla/.test(txa) && /toca|agarra|frota|duele|mano/.test(txa)) return 'rodilla';
  if (/se toca la cabeza|mano en la frente|se agarra la cabeza/.test(txa)) return 'cabeza';
  if (/anota|escribe|calculadora|suma|tipea|teclea/.test(txa)) return 'escribe';
  if (/\bpara\.|\bfrena\b|\bstop\b/.test(sinT(e.dice || ''))) return 'para';
  if (/no sabe|tampoco sabe|ni idea|quien sabe/.test(txa)) return 'encoge';
  if (/despliega|abre la|muestra el|muestra la/.test(txa)) return 'muestra';
  return null; }
const emoAntes = ei => { for (let j = ei - 1; j >= 0; j--) { const p = TL.escenas[j]; if (['personaje', 'calle', 'impacto', 'contraste'].includes(p.plano)) return emoDe(p); } return null; };
const hablaEn = (e, t) => { const f = Math.floor(t * TL.fps); const en = e.palabras.length && t >= e.palabras[0][0] - .05 && t <= e.palabras[e.palabras.length - 1][1] + .05; return en ? (TL.boca[f] || 0) : 0; };
const propDe = () => PER.prop ? (c => PROPS[PER.prop](c, {acc: M.acc})) : null;

// ------------------------------------------------------------------ escenas
// inserto: la mano del personaje sobre la rodilla que duele (plano detalle, sin texto)
function insertoRodilla(ctx, e, t, ei, cam) {
  ctx.save(); placa(ctx, lugarFijo(ei + 1), 'f', 1.15, 0, 0); ctx.restore(); ctx.fillStyle = rgba(M.fondo, .35); ctx.fillRect(0, 0, W, H);
  const piel = PJ.A.piel, remera = PJ.A.color || M.apoyo, pant = '#2b2f3a'; const u = t - e.t0;
  ctx.save(); aplicar(ctx, cam, 1.04 + .03 * u); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const K = [560, 800]; const lin = c => rgba(sh(c, -.6), .9);
  // miembro con volumen: contorno que se afina entre puntos (ancho por punto), relleno, luz de un lado y sombra del otro
  const miembro = (P, A, col) => { const izq = [], der = []; for (let i = 0; i < P.length; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
      const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d; izq.push([P[i][0] + nx * A[i] / 2, P[i][1] + ny * A[i] / 2]); der.push([P[i][0] - nx * A[i] / 2, P[i][1] - ny * A[i] / 2]); }
    const forma = () => { ctx.beginPath(); ctx.moveTo(izq[0][0], izq[0][1]); for (let i = 1; i < izq.length; i++) { const m = [(izq[i - 1][0] + izq[i][0]) / 2, (izq[i - 1][1] + izq[i][1]) / 2]; ctx.quadraticCurveTo(izq[i - 1][0], izq[i - 1][1], m[0], m[1]); }
      ctx.lineTo(izq[izq.length - 1][0], izq[izq.length - 1][1]); for (let i = der.length - 1; i >= 0; i--) ctx.lineTo(der[i][0], der[i][1]); ctx.closePath(); };
    const g = ctx.createLinearGradient(izq[1][0], izq[1][1], der[1][0], der[1][1]); g.addColorStop(0, sh(col, .16)); g.addColorStop(.45, col); g.addColorStop(1, sh(col, -.3));
    ctx.fillStyle = g; forma(); ctx.fill(); ctx.strokeStyle = lin(col); ctx.lineWidth = 7; ctx.stroke(); return {izq, der, forma}; };
  // sombra de la pierna en el piso del plano
  ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(520, 1660, 560, 90, -.1, 0, 7); ctx.fill();
  // pierna sentada: muslo que viene de abajo a la izquierda, rodilla marcada y canilla que baja (jean con costura y luz)
  const pierna = miembro([[-200, 1330], [140, 1060], [440, 860], [K[0], K[1] - 6], [650, 900], [760, 1260], [840, 1720]], [330, 312, 280, 262, 236, 210, 196], pant);
  ctx.save(); pierna.forma(); ctx.clip();
  ctx.strokeStyle = rgba(sh(pant, .55), .5); ctx.lineWidth = 4; ctx.setLineDash([14, 10]); ctx.beginPath(); ctx.moveTo(-200, 1450); ctx.quadraticCurveTo(300, 1000, K[0] + 40, 900); ctx.quadraticCurveTo(700, 1100, 860, 1760); ctx.stroke(); ctx.setLineDash([]);
  ctx.strokeStyle = rgba(sh(pant, .25), .45); ctx.lineWidth = 5; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(K[0] + 30, K[1] + 90, 70 + i * 26, -2.4, -1.3); ctx.stroke(); } // pliegues detrás de la rodilla
  const kn = ctx.createRadialGradient(K[0] - 20, K[1] - 40, 10, K[0], K[1], 170); kn.addColorStop(0, rgba(sh(pant, .35), .55)); kn.addColorStop(1, rgba(pant, 0)); ctx.fillStyle = kn; ctx.fillRect(K[0] - 200, K[1] - 200, 400, 400);
  ctx.restore();
  // dolor: anillos que laten desde la rodilla
  for (let i = 0; i < 3; i++) { const f = ((t * 1.6 + i / 3) % 1); ctx.strokeStyle = rgba(M.malo, (1 - f) * .7); ctx.lineWidth = 12 * (1 - f) + 2; ctx.beginPath(); ctx.arc(K[0], K[1], 150 + f * 260, 0, 7); ctx.stroke(); }
  // brazo y mano que frota la rodilla en un óvalo chico (los dedos la abrazan por arriba)
  const hx = K[0] - 20 + Math.cos(t * 5) * 20, hy = K[1] - 70 + Math.sin(t * 5) * 12; const ang = Math.atan2(hy - 160, hx + 140);
  miembro([[-180, 150], [hx - 330, hy - 230], [hx - 140, hy - 96]], [210, 176, 150], remera);
  ctx.fillStyle = sh(remera, -.18); ctx.save(); ctx.translate(hx - 140, hy - 96); ctx.rotate(ang); ctx.beginPath(); ctx.roundRect(-30, -78, 44, 156, 18); ctx.fill(); ctx.restore(); // puño de la manga
  miembro([[hx - 140, hy - 96], [hx - 60, hy - 40]], [118, 112], piel);
  ctx.save(); ctx.translate(hx, hy); ctx.rotate(ang); ctx.scale(1.3, 1.3); ctx.fillStyle = piel; ctx.strokeStyle = lin(piel); ctx.lineWidth = 5; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.ellipse(-10, 0, 92, 74, 0, 0, 7); ctx.fill(); ctx.stroke();
  for (let i = 0; i < 4; i++) { const y = -48 + i * 32; ctx.beginPath(); ctx.roundRect(40, y - 15, 104 - Math.abs(i - 1.3) * 14, 30, 15); ctx.fill(); ctx.stroke(); } // dedos sobre la rodilla
  ctx.fillStyle = piel; ctx.beginPath(); ctx.ellipse(28, 0, 40, 64, 0, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.save(); ctx.translate(-10, -64); ctx.rotate(-.5); ctx.roundRect(0, -18, 92, 36, 18); ctx.restore(); ctx.fill(); ctx.stroke(); // pulgar
  ctx.strokeStyle = rgba(sh(piel, -.4), .45); ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(-20, 10, 40, -.6, .8); ctx.stroke();
  ctx.restore();
  ctx.restore();
}

// inserto del gancho: el celular en la mano, con la notificación que se lee al segundo 1 (sin caras ni carteles).
// Va en la primera toma de una escena de personaje con celular y una notificación citada («…») en «muestra».
const quiereInserto = (e, ei) => e.plano === 'personaje' && /celular|notific|telefono/.test((e.objeto || '').toLowerCase()) && citas(e.muestra).length > 0 && /notific|aviso|mensaje|mira el celular/.test(sinT(e.muestra || '')) && (ei === 0 || e.tomas.length > 1);
function insertoCelular(ctx, e, t, ei, cam) {
  ctx.save(); placa(ctx, lugarFijo(ei + 1), 'f', 1.15, 0, 0); ctx.restore(); ctx.fillStyle = rgba(M.fondo, .42); ctx.fillRect(0, 0, W, H);
  const u = t - e.t0; const piel = PJ.A.piel || '#c98f6a', manga = PJ.A.color || M.apoyo; const borde = rgba(sh(piel, -.45), .55);
  const noti = citas(e.muestra)[0]; const vib = u < .7 ? Math.sin(u * 90) * 6 * (1 - u / .7) : 0;
  // luz del aviso detrás del teléfono
  const hl = ctx.createRadialGradient(540, 560, 40, 540, 600, 620); hl.addColorStop(0, rgba(M.luzGrade, .3)); hl.addColorStop(1, rgba(M.luzGrade, 0)); ctx.fillStyle = hl; ctx.fillRect(0, 0, W, H);
  const z = .9; ctx.save(); aplicar(ctx, cam, 1 + .02 * u); ctx.translate(540 + vib, 610); ctx.rotate(-.06 + vib * .002); ctx.scale(z, z);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // antebrazo y palma por detrás del teléfono
  ctx.strokeStyle = manga; ctx.lineWidth = 230; ctx.beginPath(); ctx.moveTo(-520, 1150); ctx.lineTo(-150, 560); ctx.stroke();
  ctx.strokeStyle = rgba('#000', .18); ctx.lineWidth = 60; ctx.beginPath(); ctx.moveTo(-430, 1150); ctx.lineTo(-90, 600); ctx.stroke();
  ctx.fillStyle = piel; ctx.strokeStyle = borde; ctx.lineWidth = 5; ctx.beginPath(); ctx.ellipse(-60, 430, 240, 170, -.35, 0, 7); ctx.fill(); ctx.stroke();
  setEscala(z); celular(ctx, {M, t, k: 1, notis: [noti], app: e.app || ({vita: 'ART', mkt: 'Mensajes', cob: 'Prepaga', autos: 'Concesionaria'}[TL.marca]), notiTam: 76, cae: clamp((u + .12) / .4, 0, 1)}); setEscala(null);
  // pulgar por la izquierda y cuatro dedos que abrazan el borde derecho
  const dedo = (x0, y0, x1, y1, a) => { ctx.strokeStyle = borde; ctx.lineWidth = a + 10; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.strokeStyle = piel; ctx.lineWidth = a; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.fillStyle = rgba('#fff', .25); ctx.beginPath(); ctx.ellipse(x1 + (x1 > x0 ? -8 : 8), y1, a * .22, a * .14, 0, 0, 7); ctx.fill(); };
  dedo(-300, 420, -238, 250, 74);
  for (const [i, y] of [180, 262, 344, 420].entries()) dedo(300, y + 20, 226 - i * 4, y, 66 - i * 4);
  ctx.restore();
  cortarAbajo(ctx, LIM_OBJ + 60);
}

function escPersonaje(ctx, e, t, ei, extra = 1) {
  const cam = camara(e, t); const emo = emoDe(e); const luz = (ei % 2) ? -1 : 1;
  const accion = accionDe(e);
  if (accion === 'rodilla' && FORZAR == null && cam.v % 2 === (ei === 0 ? 1 : 0)) return insertoRodilla(ctx, e, t, ei, cam);
  const tipo = FORZAR ?? (ei === 0 && cam.v === 0 ? 1 : [0, 1, 2][(cam.v + ei) % 3]); // 0 medio, 1 primer plano, 2 general
  const nom = lugarFijo(ei + cam.v);
  const z = [1.06, 1.18, 1.0][tipo] + cam.us * .025; const dx = Math.sin(t * .35 + ei) * 26;
  ctx.save(); placa(ctx, nom, tipo === 1 ? 'f' : tipo === 0 ? 'm' : 's', z + (NOMBRES.includes('vereda') ? 0 : .06 * ((cam.v + ei) % 3)), dx * .5 + (NOMBRES.includes('vereda') ? 0 : (((cam.v + ei) % 3) - 1) * 90), -40); ctx.restore();
  // luz de ambiente detrás del personaje (separa figura y fondo)
  const halo = ctx.createRadialGradient(540, 700, 40, 540, 760, 760); halo.addColorStop(0, rgba(M.luzGrade, .22)); halo.addColorStop(1, rgba(M.luzGrade, 0)); ctx.fillStyle = halo; ctx.fillRect(0, 0, W, H);
  ctx.save(); aplicar(ctx, cam, extra);
  const o = {emo, k: 1, t, t0: e.t0, habla: hablaEn(e, t), vis: visemaEn(e, t), habla0: vozEn(e, t), acento: acentoDe(e), emoPrev: ei > 0 ? emoAntes(ei) : null,
    luz, tEmo: (t - e.t0) / .7, prop: propDe(), gesto: PER.gesto, accion: accion === 'rodilla' ? null : accion, plano: tipo};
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
  PJ.dibujar(ctx, {emo: emoDe(e), t, t0: e.t0, habla: hablaEn(e, t), vis: visemaEn(e, t), habla0: vozEn(e, t), acento: acentoDe(e), emoPrev: ei > 0 ? emoAntes(ei) : null,
    luz: 1, x, y: 930, s: .8, entero: true, camina: u * 6.8, tEmo: u / .7, prop: propDe(), gesto: null, plano: 2});
  ctx.restore();
}

const NUM = {uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, quince: 15, veinte: 20, treinta: 30};
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
function numeros(txt) { const out = []; for (const w of String(txt).split(/\s+/)) { const n = nw(w); if (/^\d+$/.test(n)) out.push(+n); else if (NUM[n] != null) out.push(NUM[n]); } return out; }
export function emoDe(e) { const em = (e.emocion || 'neutro').toLowerCase(); const d = sinT(e.dice || '');
  if (/dolor|dolid|lastim/.test(em)) return 'dolor'; if (/trist|angust|miedo|duda/.test(em)) return 'preocupado'; if (/feliz|content|tranq/.test(em)) return 'aliviado';
  if (em === 'neutro' && /\b(dolor|duele|doliendo|hinchad|lastim)/.test(d)) return 'dolor'; return ['neutro', 'preocupado', 'enojado', 'sorprendido', 'aliviado', 'dolor'].includes(em) ? em : 'neutro'; }

function lineasDoc(e) { const q = citas(e.muestra); if (q.length) return q.slice(0, 5).map(s => s.charAt(0).toUpperCase() + s.slice(1));
  const m = String(e.muestra || ''); const tras = m.includes(':') ? m.slice(m.lastIndexOf(':') + 1) : '';
  let L = tras ? tras.split(/,|;|·|\by\b/).map(s => s.trim()).filter(Boolean) : [];
  if (L.length < 2 || L.some(l => l.split(/\s+/).length > 4)) L = /lista|checklist|pasos/.test((e.objeto || '').toLowerCase()) ? (e.enfasis || []).filter(w => isNaN(+w)) : []; return L.slice(0, 5).map(s => s.charAt(0).toUpperCase() + s.slice(1)); }
function tituloDe(e) { const ms = sinT(e.muestra || ''); const kw = ['presupuesto', 'recibo', 'telegrama', 'cartilla', 'contrato'].find(k => ms.includes(k)); if (kw && !e.titulo) return kw.toUpperCase(); const cap = String(e.muestra || '').match(/(?<![A-Za-zÁÉÍÓÚÑáéíóúñ])[A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ0-9 ]{2,}(?![A-Za-zÁÉÍÓÚÑáéíóúñ0-9])/g); return e.titulo || (cap ? cap[0].trim() : undefined); }
function selloDe(e) { const m = String(e.dice || '').match(/[Ss]ello[^:]*:\s*([A-ZÁÉÍÓÚÑ¿?]+)/); if (m) return m[1].replace(/[¿?]/g, '');
  const w = (e.enfasis || []).find(x => x.length <= 9 && !/\d/.test(x)); return e.sello_texto || (w ? w.toUpperCase() : {vita: 'ESPERÁ', mkt: 'OJO', cob: 'REVISÁ', autos: 'OJO'}[TL.marca]); }

// fondo del mundo: la placa del lugar, muy desenfocada y oscurecida, para que el objeto viva «ahí»
function fondoMundo(ctx, ei, t, oscuro = .45) { placa(ctx, lugarFijo(ei + 1), 'f', 1.12 + Math.sin(t * .2) * .02, 0, 0); ctx.fillStyle = rgba(M.fondo, oscuro); ctx.fillRect(0, 0, W, H); }
const LIMITE = 1190; // los objetos terminan acá con un fundido: abajo viven los subtítulos y nunca se pisan
// planos de objeto: el objeto vive en el 55 % de arriba del cuadro (hasta y = 1056) y se centra un poco más arriba
const LIM_OBJ = 1056, CY_OBJ = 640;
function cortarAbajo(ctx, lim = LIMITE) { const g = ctx.createLinearGradient(0, lim - 40, 0, H); g.addColorStop(0, rgba(sh(M.fondo, -.3), 0)); g.addColorStop(.3, rgba(sh(M.fondo, -.3), .6)); g.addColorStop(1, rgba(sh(M.fondo, -.35), .8)); ctx.fillStyle = g; ctx.fillRect(0, lim - 40, W, H - lim + 40); }

// renglones del ticket: cuántos hay impresos en t (con fracción para el que está saliendo) y cuándo salta el total
function renglones(e, t, n, desde, dur) {
  let rt = Array.isArray(e.renglones_t) && e.renglones_t.length === n - desde ? e.renglones_t : null;
  if (!rt) { const paso = Math.min(.42, Math.max(.22, (dur * .72) / Math.max(1, n - desde))); rt = Array.from({length: n - desde}, (_, i) => e.t0 + (desde === 0 && i === 0 ? -.3 : .15 + i * paso)); }
  let v = desde; for (const r of rt) v += clamp((t - r) / .22, 0, 1); return {v, tTotal: rt[rt.length - 1] + .22};
}

function escObjeto(ctx, e, t, ei, documento, impacto = false) {
  const cam = camara(e, t); const u = t - e.t0; const k = ei === 0 ? 1 : eOut(clamp(u / .45, 0, 1));
  const tipoObj = (e.objeto || (documento ? 'documento' : 'celular')).toLowerCase(); const esCel = /celular|notific|whatsapp|mensaje|telefono/.test(tipoObj);
  const radio = /lupa/.test(tipoObj) && /radiograf/.test(sinT(e.muestra || '')) || /radiograf/.test(tipoObj);
  if (documento && !esCel && !radio && !/calendario|monitor|grafico|contador|credencial/.test(tipoObj)) ctx.drawImage(MESA, 0, 0, W, H); else fondoMundo(ctx, ei, t, impacto ? .5 : .4);
  const g = ctx.createLinearGradient(540, 0, 540, 1300); g.addColorStop(0, rgba(M.luzGrade, .2)); g.addColorStop(1, rgba(M.luzGrade, 0)); ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(400, 0); ctx.lineTo(680, 0); ctx.lineTo(980, 1400); ctx.lineTo(100, 1400); ctx.fill();
  const L = lineasDoc(e); const enf = (e.enfasis || []).map(nw); let res = L.findIndex(l => enf.some(w => nw(l).includes(w))); if (res < 0) res = 0;
  const notis = citas(e.muestra).length ? citas(e.muestra) : ei === 0 ? [e.dice.split(/[.!?]/)[0]] : ['Nuevo mensaje']; const nums = numeros(e.dice).length ? numeros(e.dice) : numeros(e.muestra || '');
  const dur = Math.max(.6, (e.palabras.length ? e.palabras[e.palabras.length - 1][1] : e.t1) - e.t0);
  const o = {t, k: ei === 0 ? 1 : clamp(u / Math.min(1.4, dur), 0, 1), M, lineas: L.length ? L : undefined, resaltar: L.length ? res : undefined, kRes: clamp((u - .4) / .6, 0, 1), notis: notis.slice(0, 2),
    app: e.app || ({vita: 'ART', mkt: 'Mensajes', cob: 'Prepaga', autos: 'Concesionaria'}[TL.marca]), titulo: tituloDe(e),
    dias: nums.filter(n => n >= 1 && n <= 31).slice(0, 2), mes: MESES.find(m => sinT(e.dice + ' ' + (e.muestra || '')).includes(m)),
    numero: nums.length ? nums[nums.length > 1 ? 1 : 0] : null, de: nums.length > 1 ? nums[0] : null, malo: /enojado|sorprendido|preocupado/.test(e.emocion || ''),
    frase: citas(e.muestra)[0] || (e.enfasis || []).join(' '), kTotal: ei === 0 ? clamp((u - .25) / .3, 0, 1) : clamp((u - dur * .7) / .3, 0, 1), duele: ei === 0 ? 1 : 0};
  if (/credencial|tarjeta/.test(tipoObj)) { o.lineas = (e.enfasis || []).filter(w => w.length > 2).map(w => w.charAt(0).toUpperCase() + w.slice(1)); o.malo = /sorprendido|preocupado|enojado/.test(e.emocion || ''); }
  if (/reloj/.test(tipoObj)) { const tx = sinT((e.dice || '') + ' ' + (e.muestra || '')); const hm = tx.match(/\b(\d{1,2}):(\d{2})\b/); const pal = tx.match(/las (una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)\b/);
    if (!/gira|retrocede|vuela|corre|sin agujas/.test(tx)) { if (hm) { o.horaFija = +hm[1]; o.minFija = +hm[2]; } else if (pal) { o.horaFija = NUM[pal[1]]; o.minFija = 0; } } }
  const esTicket = /ticket/.test(tipoObj);
  if (esTicket) { const gancho = ei === 0 || L.some(l => /llave en mano|total/i.test(l));
    // el ticket se estira renglón por renglón: en el gancho sale entero; en las otras escenas, solo los renglones nuevos
    if (gancho) { o.lineas = L.length >= 3 ? L : ['Precio de lista', 'Flete', 'Formularios', 'Patentamiento', 'Precio llave en mano']; o.total = true;
      const r = renglones(e, t, o.lineas.length, 0, dur); o.v = r.v; o.kTotal = clamp((t - r.tTotal) / .3, 0, 1); }
    else { o.lineas = TICKET.slice(0, Math.max(1, e.ticketN || 1)); o.total = false; o.kRes = 1; const desde = Math.min(o.lineas.length, Math.max(0, e.ticketPrev ?? 0));
      o.v = desde < o.lineas.length ? renglones(e, t, o.lineas.length, desde, dur).v : o.lineas.length; } }
  const tipo = (ei === 0 && cam.v === 0) ? 1 : impacto ? 1 : cam.v % 3; const caida = (1 - k) * 220; const flota = Math.sin(t * 1.6) * 8;
  // golpe de cámara del impacto: entra de muy cerca y se asienta, con temblor
  const slam = impacto ? 1 + .45 * (1 - eOut(clamp(u / .3, 0, 1))) : 1; const tiembla = impacto && u < .5 ? (1 - u / .5) * 16 : 0;
  ctx.save(); aplicar(ctx, cam, slam); ctx.translate(Math.sin(t * 70) * tiembla, Math.cos(t * 63) * tiembla);
  const cx = 540, cy = CY_OBJ;
  ctx.translate(cx, cy + caida + flota);
  const grande = /calendario|monitor|grafico|contador|credencial|lista|pantalla|pizarra/.test(tipoObj);
  let z = (tipo === 1 ? (grande ? 1.35 : 1.5) : tipo === 2 ? (grande ? 1.2 : 1.08) : (grande ? 1.05 : .9)) + cam.us * .03; if (esCel) z *= 1.15;
  ctx.rotate(tipo === 2 ? -.06 : 0);
  const esPapel = !esCel && !grande && !radio && !/ticket|reloj|llave|auto|lupa|local|sobre|carta|mail|cuenta|presupuesto|casco|termometro|termómetro/.test(tipoObj);
  const nL = (o.lineas || []).length || 3;
  const media = esCel ? 370 : radio ? 440 : esPapel || /lupa/.test(tipoObj) ? altoPapel((o.lineas || []).length) / 2 + 10 : esTicket ? altoTicket(nL) / 2 + 80 : /lista|checklist|pasos/.test(tipoObj) ? (220 + nL * 120) / 2 + 60
    : /calendario|fecha|agenda/.test(tipoObj) ? 380 : /credencial|tarjeta/.test(tipoObj) ? 240 : /monitor|grafico|contador|pantalla|pizarra|cartel|numero|barra/.test(tipoObj) ? 300
    : /reloj/.test(tipoObj) ? 320 : /casco/.test(tipoObj) ? 330 : /termometro|termómetro/.test(tipoObj) ? 370 : /sobre|carta|mail/.test(tipoObj) ? 250 : 400;
  const ancho = esCel ? 480 : radio ? 700 : esPapel || /lupa/.test(tipoObj) ? 700 : /credencial|tarjeta/.test(tipoObj) ? 680 : /monitor|grafico|contador|pantalla|pizarra|cartel|numero|barra/.test(tipoObj) ? 820 : /lista|checklist|pasos/.test(tipoObj) ? 730 : /calendario|fecha|agenda/.test(tipoObj) ? 640 : /sobre|carta|mail/.test(tipoObj) ? 720 : /casco/.test(tipoObj) ? 680 : 640;
  const zMax = Math.min(z, (LIM_OBJ - 30 - cy) / media, (cy - (esCel ? 220 : 270)) / media, 900 / ancho); z = Math.min(zMax, zMax * .92 * (1 + .03 * Math.max(0, u)));
  if (esTicket) { // la cámara sigue al ticket: arranca cerca del primer renglón y se abre a medida que el papel crece
    const vis = Math.max(1, Math.min(nL, o.v ?? nL)); const zT = Math.min(1.12, (LIM_OBJ - 40 - 270) / (altoTicket(vis) + 130)) * (tipo === 2 ? .95 : 1);
    z = zT; ctx.translate(0, (270 + LIM_OBJ - 40) / 2 + (altoTicket(vis) - 120) * z / 2 - cy); }
  REG.limiteY = LIM_OBJ; setEscala(z); // escala de reposo: la letra mínima se cumple con el objeto quieto
  ctx.save(); ctx.scale(z, z); ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(0, Math.min(520, media + 40), 330, 40, 0, 0, 7); if (!documento && !esTicket) ctx.fill();
  if (/lupa/.test(tipoObj)) { // la lupa recorre el papel o la radiografía y agranda de verdad lo que tiene abajo
    const m = sinT(e.muestra || ''); o.titulo = o.titulo || (radio ? 'RADIOGRAFÍA' : /cartilla/.test(m) ? 'CARTILLA' : /contrato/.test(m) ? 'CONTRATO' : 'DOCUMENTO');
    const base = radio ? () => radiografia(ctx, o) : () => dibPapel(ctx, {...o, tipo: /cartilla/.test(m) ? 'cartilla' : 'documento'}); base();
    const lx = radio ? Math.sin(t * 1.3) * 120 : Math.sin(t * 1.4) * 150, ly = radio ? 30 + Math.cos(t * 1.1) * 150 : -60 + Math.cos(t * 1.1) * 170; lupaSobre(ctx, o, base, lx, ly, 175, 1.7); }
  else dibujarObjeto(ctx, radio ? 'radiografia' : tipoObj, o);
  const ts = impacto && /contrato|recibo|papel|documento|formulario|telegrama|alta|folleto/.test(tipoObj) ? e.t0 + .35 : e.sello;
  if (ts && esPapel) { const ks = (t - ts) / .5; if (ks > 0) { ctx.save(); ctx.translate(90, 60); dibSello(ctx, {M, k: clamp(ks, 0, 1), texto: selloDe(e)}); ctx.restore(); } }
  ctx.restore(); ctx.restore(); REG.limiteY = undefined; setEscala(null);
  cortarAbajo(ctx, LIM_OBJ + 60);
  if (impacto) lineasVelocidad(ctx, clamp(1 - u / .4, 0, 1), 680);
  if (ts) { const ks = (t - ts) / .5; if (ks > 0 && ks < .25) { ctx.fillStyle = `rgba(255,255,255,${.25 * (1 - ks * 4)})`; ctx.fillRect(0, 0, W, H); } }
}

function escChat(ctx, e, t, ei) {
  const cam = camara(e, t); const u = t - e.t0; const q = citas(e.muestra); const msgs = q.length ? q : [e.dice];
  ctx.save(); placa(ctx, lugarFijo(ei), 'f', 1.1, 0, 0); ctx.restore(); ctx.fillStyle = rgba(M.fondo, .45); ctx.fillRect(0, 0, W, H);
  const z = (cam.v % 2 ? 1.06 : .95) + cam.us * .02; const ent = ei === 0 ? 1 : eOut(clamp(u / .35, 0, 1));
  REG.limiteY = LIMITE; ctx.save(); aplicar(ctx, cam, 1); ctx.translate(540, 705 + (1 - ent) * 500); ctx.scale(z, z); ctx.rotate(-.025);
  const Wp = 620, Hp = 1000; sombra(ctx, 'rgba(0,0,0,.6)', 80, 40); ctx.fillStyle = '#0d0f13'; rr(ctx, -Wp / 2, -Hp / 2, Wp, Hp, 66); ctx.fill(); sinSombra(ctx);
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
    const minB = Math.ceil(MIN_PX / z); const {s: ts, lineas} = ajustar(ctx, m, M.fs, 600, Wp - 120, 8, Math.max(52, minB), minB); /* 40 px efectivos como mínimo */ const bh = lineas.length * ts * 1.25 + 56; const bw = Math.min(Wp - 90, Math.max(...lineas.map(l => (ctx.font = F(600, ts, M.fs), ctx.measureText(l).width))) + 44);
    const bx = sale ? Wp / 2 - 34 - bw : -Wp / 2 + 34; ctx.save(); ctx.translate(bx + (sale ? bw : 0), y); ctx.scale(s, s); ctx.translate(-(bx + (sale ? bw : 0)), -y);
    sombra(ctx, 'rgba(0,0,0,.12)', 6, 3); ctx.fillStyle = sale ? '#d9fdd3' : '#fff'; rr(ctx, bx, y, bw, bh, 22); ctx.fill(); sinSombra(ctx);
    ctx.fillStyle = '#1b1b1b'; ctx.font = F(600, ts, M.fs); lineas.forEach((l, j) => ctx.fillText(l, bx + 22, y + 22 + ts + j * ts * 1.25)); registrarCtx(ctx, 'objeto', bx, y, bw, bh, m, ts * z);
    ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.font = F(600, 17, M.fs); ctx.textAlign = 'right'; ctx.fillText(sale ? `${9 + i}:0${i} ✓✓` : `9:0${i}`, bx + bw - 16, y + bh - 12); ctx.textAlign = 'left';
    ctx.restore(); y += bh + 22; });
  ctx.restore(); ctx.restore(); REG.limiteY = undefined; cortarAbajo(ctx);
}

// impacto: acción, no cartel. Con objeto, el objeto entra de golpe; sin objeto, el personaje reacciona en primer plano.
const OBJ_MUNDO = /celular|telegrama|recibo|contrato|formulario|folleto|cartilla|ticket|reloj|llave|auto|lupa|local|sobre|carta|calendario|credencial|grafico|gráfico|contador|monitor|pantalla|pizarra|cartel|lista|documento|papel|alta|presupuesto|termometro/;
function escImpacto(ctx, e, t, ei) {
  const ob = (e.objeto || '').toLowerCase();
  if (OBJ_MUNDO.test(ob)) return escObjeto(ctx, e, t, ei, false, true);
  const u = t - e.t0; FORZAR = 1; escPersonaje(ctx, {...e, emocion: e.emocion && e.emocion !== 'neutro' ? e.emocion : 'sorprendido'}, t, ei, 1 + .4 * (1 - eOut(clamp(u / .3, 0, 1)))); FORZAR = null;
  lineasVelocidad(ctx, clamp(1 - u / .45, 0, 1), 640);
}

// contraste: dos mini escenas del personaje, lo que hace mal y lo que hace bien (sin tarjetas de texto)
function insignia(ctx, malo, k) { if (k <= 0) return; const x = 930, y = 330, r = 58 * eBack(k); ctx.fillStyle = malo ? M.malo : M.acc; sombra(ctx, 'rgba(0,0,0,.4)', 20, 6); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); sinSombra(ctx);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 12; ctx.lineCap = 'round'; ctx.beginPath(); if (malo) { ctx.moveTo(x - r * .35, y - r * .35); ctx.lineTo(x + r * .35, y + r * .35); ctx.moveTo(x + r * .35, y - r * .35); ctx.lineTo(x - r * .35, y + r * .35); } else { ctx.moveTo(x - r * .4, y); ctx.lineTo(x - r * .1, y + r * .3); ctx.lineTo(x + r * .42, y - r * .3); } ctx.stroke(); }
function escContraste(ctx, e, t, ei) {
  if (e.objeto && !/partid|tachad|\bvs\b|·|mitad|del otro lado/.test(sinT(e.muestra || ''))) return escObjeto(ctx, e, t, ei, false);
  const u = t - e.t0; const pal = e.palabras; let iMid = pal.findIndex((p, i) => i > 0 && /[.:;]$/.test(pal[i - 1][2])); if (iMid < 1) iMid = Math.floor(pal.length / 2);
  const tB = e.corte_t ?? (pal[iMid] ? pal[iMid][0] - .1 : e.t0 + (e.t1 - e.t0) / 2);
  const malo = ['enojado', 'preocupado', 'sorprendido', 'dolor'].includes(emoDe(e)) ? emoDe(e) : 'preocupado';
  const bueno = emoDe(e) === 'aliviado' ? 'aliviado' : 'neutro';
  const pintar = (c, emo, frio, tt) => { FORZAR = frio ? 0 : 1; escPersonaje(c, {...e, emocion: emo, plano: 'personaje'}, tt, ei + (frio ? 0 : 1)); FORZAR = null;
    c.globalCompositeOperation = frio ? 'saturation' : 'soft-light'; c.fillStyle = frio ? 'rgba(40,40,40,.85)' : rgba(M.luzGrade, .5); c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'source-over';
    if (frio) { c.fillStyle = 'rgba(10,20,45,.28)'; c.fillRect(0, 0, W, H); } };
  // bien/mal solo si el guion lo plantea así; si no, dos caras del mismo problema (personaje y objeto)
  const bienMal = emoDe(e) === 'aliviado' || /\bno es\b|\bsino\b|en vez|mejor|asi si|arreglo|correct/.test(sinT(e.dice || ''));
  const pintarB = c => { if (bienMal) pintar(c, bueno, false, t); else if (e.objeto) escObjeto(c, {...e, plano: 'objeto'}, t, ei + 1, false); else pintar(c, malo, false, t); };
  if (t < tB) { pintar(ctx, malo, true, t); if (bienMal) insignia(ctx, true, clamp(u / .25, 0, 1)); return; }
  // corte limpio en la frase: B entra entera con un empujón de cámara (nunca dos escenas en el mismo cuadro)
  const kc = clamp((t - tB) / .3, 0, 1); const zc = 1 + .09 * (1 - eOut(kc));
  ctx.save(); ctx.translate(540, 760); ctx.scale(zc, zc); ctx.translate(-540, -760); pintarB(ctx); ctx.restore();
  if (kc < .3) { ctx.fillStyle = rgba(M.luzGrade, .22 * (1 - kc / .3)); ctx.fillRect(0, 0, W, H); }
  if (bienMal) insignia(ctx, false, clamp((t - tB - .2) / .25, 0, 1));
}

function waIcono(ctx, x, y, r) { ctx.fillStyle = '#25D366'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.beginPath(); ctx.moveTo(x - r * .55, y + r * .78); ctx.lineTo(x - r * .9, y + r * .95); ctx.lineTo(x - r * .75, y + r * .55); ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = r * .12; ctx.beginPath(); ctx.arc(x, y, r * .62, 0, 7); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.save(); ctx.translate(x, y); ctx.rotate(-.6); rr(ctx, -r * .14, -r * .34, r * .28, r * .68, r * .12); ctx.fill(); ctx.restore(); }

// ------------------------------------------------------------------ cierre
// Placa de cierre propia de cada marca (colores, letras y logo del kit), de 2 s como máximo: logo, «Escribinos»,
// la PALABRA y «al WhatsApp». Después, si la voz sigue, vuelve la historia con un botón chico arriba.
const NOMBRE_KIT = {vita: 'VITA Abogados', mkt: 'Kocos Marketing', cob: 'Compara Tu Obra Social', autos: 'Automotores Kocos'};
function finPlaca(e) { const w = e.palabras.findIndex(p => /whatsapp/i.test(p[2])); const fw = w >= 0 ? e.palabras[w][1] + .3 : e.t0 + 1.6; return Math.min(e.t0 + 2.0, Math.max(e.t0 + 1.25, fw), e.t1); }
function logoEn(ctx, x, y, h, a = 1) { const ar = LOGO.width / LOGO.height; const w = ar * h; ctx.globalAlpha = a; ctx.drawImage(LOGO, x - w / 2, y, w, h); ctx.globalAlpha = 1; registrar('logo', x - w / 2, y, w, h, 'logo'); return w; }
function textoC(ctx, txt, x, y, fuente, a = 1, color = M.claro) { if (a <= 0) return; ctx.globalAlpha = a; ctx.fillStyle = color; ctx.font = fuente; ctx.textAlign = 'center'; ctx.fillText(txt, x, y); const w = ctx.measureText(txt).width; const px = +(/(\d+)px/.exec(fuente) || [0, 0])[1];
  registrar('titulo', x - w / 2, y - px * .8, w, px, txt, px); ctx.globalAlpha = 1; }
function lineaWa(ctx, y, k, tam, color = M.claro, fam = M.fs) { if (k <= 0) return; const tx = mayus('al WhatsApp'); ctx.font = F(800, tam, fam); const tw = ctx.measureText(tx).width; const r = tam * .48; const x0 = 540 - (tw + r * 2 + 24) / 2; const dy = (1 - eOut(k)) * 26;
  ctx.globalAlpha = k; waIcono(ctx, x0 + r, y - tam * .34 + dy, r); ctx.fillStyle = color; ctx.textAlign = 'left'; ctx.fillText(tx, x0 + r * 2 + 24, y + dy); ctx.textAlign = 'center'; registrar('titulo', x0, y - tam * .85, tw + r * 2 + 24, tam * 1.1, tx, tam); ctx.globalAlpha = 1; }

function placaCierre(ctx, u, t) {
  const k1 = eOut(clamp(u / .3, 0, 1)), k2 = clamp((u - .08) / .25, 0, 1), k3 = clamp((u - .16) / .28, 0, 1), k4 = clamp((u - .34) / .28, 0, 1);
  const pw = TL.palabra; const m = TL.marca; ctx.textBaseline = 'alphabetic';
  if (m === 'vita') { // editorial: azul noche, marco fino dorado que se dibuja, Playfair en cursiva
    const g = ctx.createRadialGradient(540, 760, 80, 540, 900, 1250); g.addColorStop(0, '#1d3270'); g.addColorStop(.55, M.base); g.addColorStop(1, M.fondo); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = rgba(M.acc, .85); ctx.lineWidth = 3; const per = 2 * (W - 140 + H - 380); ctx.setLineDash([per * k1, per]); ctx.strokeRect(70, 200, W - 140, H - 380); ctx.setLineDash([]);
    ctx.strokeStyle = rgba(M.acc2, .4); ctx.lineWidth = 1.5; ctx.strokeRect(88, 218, W - 176, H - 416);
    logoEn(ctx, 540, 330 - (1 - k1) * 30, 330, k1);
    textoC(ctx, NOMBRE_KIT.vita, 540, 726, F(700, 44, 'Playfair Display'), k1 * .9, M.acc2);
    textoC(ctx, 'Escribinos', 540, 878 + (1 - eOut(k2)) * 24, F(700, 96, 'Playfair Display', true), k2);
    if (k3 > 0) { const {s} = ajustar(ctx, pw, 'Playfair Display', 700, 820, 1, 200, 90); ctx.save(); ctx.translate(540, 1090); const sc = .92 + .08 * eBack(k3); ctx.scale(sc, sc); ctx.globalAlpha = clamp(k3 * 2, 0, 1);
      sombra(ctx, rgba(M.acc, .45), 40, 0); ctx.fillStyle = M.acc; ctx.font = F(700, s, 'Playfair Display'); ctx.textAlign = 'center'; ctx.fillText(pw, 0, s * .34); sinSombra(ctx); const tw = ctx.measureText(pw).width; ctx.restore();
      ctx.globalAlpha = 1; ctx.fillStyle = M.acc; const lw = (tw / 2 + 40) * eOut(k3); ctx.fillRect(540 - lw, 1090 + s * .55, lw * 2, 4); registrar('titulo', 540 - tw / 2, 1090 - s * .6, tw, s, pw, s); }
    lineaWa(ctx, 1310, k4, 66);
  } else if (m === 'mkt') { // picante: carbón, dos bandas naranjas en diagonal y la PALABRA como sticker que cae
    ctx.fillStyle = M.fondo; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.translate(540, 980); ctx.rotate(-.32); const sx = (1 - eOut(k1)) * 1400; ctx.fillStyle = M.acc; ctx.fillRect(-1400 + sx, -380, 2800, 64); ctx.fillStyle = rgba(M.acc, .35); ctx.fillRect(-1400 - sx, 420, 2800, 28); ctx.restore();
    ctx.fillStyle = rgba('#fff', .035); for (let i = 0; i < 14; i++) for (let j = 0; j < 24; j++) { ctx.beginPath(); ctx.arc(40 + i * 78, 40 + j * 80, 3, 0, 7); ctx.fill(); }
    logoEn(ctx, 540, 330 - (1 - k1) * 30, 200, k1);
    textoC(ctx, NOMBRE_KIT.mkt, 540, 610, F(700, 46, 'Outfit'), k1, M.claro);
    textoC(ctx, 'Escribinos', 540, 800 + (1 - eOut(k2)) * 24, F(800, 104, 'Outfit'), k2);
    if (k3 > 0) { const {s} = ajustar(ctx, pw, 'Outfit', 900, 760, 1, 190, 90); ctx.font = F(900, s, 'Outfit'); const tw = ctx.measureText(pw).width; const caida = (1 - eOut(clamp(k3 * 1.6, 0, 1))) * -260;
      ctx.save(); ctx.translate(540, 1030 + caida); ctx.rotate(-.06); const sc = .7 + .3 * eBack(k3); ctx.scale(sc, sc);
      sombra(ctx, 'rgba(0,0,0,.5)', 30, 14); ctx.fillStyle = M.claro; rr(ctx, -tw / 2 - 64, -s * .72, tw + 128, s * 1.44, 40); ctx.fill(); sinSombra(ctx);
      ctx.fillStyle = M.acc; rr(ctx, -tw / 2 - 48, -s * .6, tw + 96, s * 1.2, 30); ctx.fill(); ctx.fillStyle = M.tinta; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(pw, 0, 6); ctx.textBaseline = 'alphabetic'; ctx.restore();
      registrar('titulo', 540 - tw / 2 - 64, 1030 - s * .72, tw + 128, s * 1.44, pw, s); }
    lineaWa(ctx, 1270, k4, 74);
  } else if (m === 'cob') { // cercano: verde profundo, luces suaves y una tarjeta redondeada clara con la PALABRA
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, M.base); g.addColorStop(1, M.fondo); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const r = rng(5); for (let i = 0; i < 9; i++) { const x = r() * W, y = r() * H, rad = 120 + r() * 220; const b = ctx.createRadialGradient(x, y + Math.sin(t + i) * 20, 0, x, y, rad); b.addColorStop(0, rgba(M.acc, .16)); b.addColorStop(1, rgba(M.acc, 0)); ctx.fillStyle = b; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
    logoEn(ctx, 540, 320 - (1 - k1) * 30, 220, k1);
    textoC(ctx, NOMBRE_KIT.cob, 540, 630, F(800, 46, 'Manrope'), k1, M.acc2);
    const ky = (1 - eOut(k2)) * 60; ctx.globalAlpha = clamp(k2 * 1.5, 0, 1); sombra(ctx, 'rgba(0,0,0,.35)', 50, 18); ctx.fillStyle = M.acc2; rr(ctx, 110, 700 + ky, 860, 540, 56); ctx.fill(); sinSombra(ctx); ctx.globalAlpha = 1;
    textoC(ctx, 'Escribinos', 540, 845 + ky, F(800, 88, 'Manrope'), k2, M.tinta);
    if (k3 > 0) { const {s} = ajustar(ctx, pw, 'Manrope', 800, 700, 1, 150, 80); ctx.font = F(800, s, 'Manrope'); const tw = ctx.measureText(pw).width; ctx.save(); ctx.translate(540, 1015 + ky); const sc = .85 + .15 * eBack(k3); ctx.scale(sc, sc); ctx.globalAlpha = clamp(k3 * 2, 0, 1);
      ctx.fillStyle = M.apoyo; rr(ctx, -tw / 2 - 50, -s * .62, tw + 100, s * 1.24, s * .62); ctx.fill(); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(pw, 0, 4); ctx.textBaseline = 'alphabetic'; ctx.restore(); ctx.globalAlpha = 1;
      registrar('titulo', 540 - tw / 2 - 50, 1015 - s * .62, tw + 100, s * 1.24, pw, s); }
    lineaWa(ctx, 1170 + ky, k4, 62, M.tinta);
  } else { // autos: azul profundo, franjas de velocidad y la PALABRA en un paralelogramo eléctrico
    const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, M.base); g.addColorStop(1, M.fondo); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.transform(1, 0, -.35, 1, 0, 0); for (let i = 0; i < 7; i++) { const y = 140 + i * 260, w = 600 + (i % 3) * 300, sp = ((t * (700 + i * 90) + i * 400) % 2600) - 900; ctx.fillStyle = rgba(i % 2 ? M.acc : M.apoyo, .12 + (i % 3) * .05); ctx.fillRect(sp, y, w, 10 + (i % 2) * 14); } ctx.restore();
    logoEn(ctx, 540, 290 - (1 - k1) * 30, 300, k1);
    textoC(ctx, mayus(NOMBRE_KIT.autos), 540, 680, F(800, 42, 'Archivo'), k1, M.acc);
    if (k2 > 0) { const tx = mayus('Escribinos'); ctx.save(); ctx.translate(540 - (1 - eOut(k2)) * 200, 830); ctx.transform(1, 0, -.12, 1, 0, 0); ctx.globalAlpha = k2; ctx.fillStyle = M.claro; ctx.font = F(800, 96, 'Archivo'); ctx.textAlign = 'center'; ctx.fillText(tx, 0, 0); const w = ctx.measureText(tx).width; ctx.restore(); ctx.globalAlpha = 1; registrar('titulo', 540 - w / 2, 830 - 77, w, 96, tx, 96); }
    if (k3 > 0) { const {s} = ajustar(ctx, pw, 'Archivo', 900, 760, 1, 180, 90); ctx.font = F(900, s, 'Archivo'); const tw = ctx.measureText(pw).width; const ent = (1 - eOut(k3)) * 900;
      ctx.save(); ctx.translate(540 + ent, 1040); ctx.transform(1, 0, -.18, 1, 0, 0); sombra(ctx, rgba(M.acc, .6), 50, 0); ctx.fillStyle = M.apoyo; ctx.fillRect(-tw / 2 - 60, -s * .62, tw + 120, s * 1.24); sinSombra(ctx);
      ctx.fillStyle = M.acc; ctx.fillRect(-tw / 2 - 60, s * .5, tw + 120, s * .12); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(pw, 0, 6); ctx.textBaseline = 'alphabetic'; ctx.restore();
      registrar('titulo', 540 - tw / 2 - 60, 1040 - s * .62, tw + 120, s * 1.24, pw, s); }
    lineaWa(ctx, 1270, k4, 70, '#fff', 'Archivo');
  }
  ctx.textAlign = 'left';
}

// botón chico de la llamada a la acción, arriba, mientras termina la voz del cierre
function chipCierre(ctx, k) { if (k <= 0) return; const tx = mayus(`${TL.palabra} al WhatsApp`); ctx.font = F(800, 46, M.fs); const tw = ctx.measureText(tx).width; const w = tw + 130, h = 92, x = 540 - w / 2, y = 250 - (1 - eOut(k)) * 40;
  ctx.globalAlpha = k; sombra(ctx, 'rgba(0,0,0,.45)', 24, 8); ctx.fillStyle = rgba(M.fondo, .88); rr(ctx, x, y, w, h, h / 2); ctx.fill(); sinSombra(ctx); ctx.strokeStyle = M.acc; ctx.lineWidth = 4; rr(ctx, x, y, w, h, h / 2); ctx.stroke();
  waIcono(ctx, x + 52, y + h / 2, 26); ctx.fillStyle = M.claro; ctx.textAlign = 'left'; ctx.fillText(tx, x + 96, y + h / 2 + 16); ctx.globalAlpha = 1; registrar('titulo', x, y, w, h, tx, 46); }

function escCierre(ctx, e, t, ei) {
  const u = t - e.t0; const fin = finPlaca(e);
  if (t < fin || e.t1 - fin < .5) return placaCierre(ctx, u, t);
  // cola de la voz: vuelve la historia (corte limpio, cámara nueva) y el botón queda arriba
  const e2 = {...e, plano: 'personaje', tomas: [[fin, e.t1, 1]]}; const ob = (e.objeto || '').toLowerCase();
  if (/llave|reloj|ticket|credencial|calendario/.test(ob)) escObjeto(ctx, {...e2, plano: 'objeto'}, t, ei, false); else escPersonaje(ctx, e2, t, ei);
  chipCierre(ctx, clamp((t - fin) / .3, 0, 1));
}

function lineasVelocidad(ctx, k, cy = 900) { if (k <= 0) return; const r = rng(11); ctx.fillStyle = `rgba(255,255,255,${.22 * k})`;
  for (let i = 0; i < 46; i++) { const a = r() * Math.PI * 2; const r0 = 420 + r() * 260 - (1 - k) * 200; const r1 = r0 + 300 + r() * 500; const w = .008 + r() * .01;
    ctx.beginPath(); ctx.moveTo(540 + Math.cos(a - w) * r0, cy + Math.sin(a - w) * r0); ctx.lineTo(540 + Math.cos(a) * r1, cy + Math.sin(a) * r1); ctx.lineTo(540 + Math.cos(a + w) * r0, cy + Math.sin(a + w) * r0); ctx.fill(); } }

function escena(ctx, ei, t) { const e = TL.escenas[ei];
  ctx.save(); ctx.fillStyle = M.fondo; ctx.fillRect(0, 0, W, H);
  switch (e.plano) { case 'objeto': escObjeto(ctx, e, t, ei, false); break; case 'documento': escObjeto(ctx, e, t, ei, true); break; case 'chat': escChat(ctx, e, t, ei); break;
    case 'contraste': escContraste(ctx, e, t, ei); break; case 'impacto': escImpacto(ctx, e, t, ei); break; case 'cierre': escCierre(ctx, e, t, ei); break;
    case 'calle': escCalle(ctx, e, t, ei); break;
    default: if (FORZAR == null && quiereInserto(e, ei) && camara(e, t).v === 0) insertoCelular(ctx, e, t, ei, camara(e, t)); else escPersonaje(ctx, e, t, ei); }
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

// noche real: el cuadro baja a azul frío casi negro y solo vuelven las luces que ya estaban encendidas
// (faroles, ventanas, la lámpara, la cara iluminada), con un halo cálido. Las luces se sacan de una copia a
// media resolución con umbral (contraste alto) y se suman en modo screen.
let LUCES = null;
function noche(ctx, objeto) { // noche real: el cuadro baja a azul profundo y solo las fuentes de luz (lámparas, ventanas) quedan encendidas y brillan
  if (!LUCES) LUCES = lienzo(W / 2, H / 2); const g = LUCES.getContext('2d');
  g.globalCompositeOperation = 'source-over'; g.filter = 'grayscale(1) brightness(.53) contrast(16)'; g.drawImage(ctx.canvas, 0, 0, W / 2, H / 2); g.filter = 'none';
  g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgb(255,200,140)'; g.fillRect(0, 0, W / 2, H / 2); g.globalCompositeOperation = 'source-over';
  if (objeto) { // planos de objeto: pozo de luz cálida de la lámpara sobre el objeto (se lee con contraste) y noche azul alrededor
    ctx.globalCompositeOperation = 'multiply'; const p = ctx.createRadialGradient(540, 700, 120, 540, 760, 900);
    p.addColorStop(0, 'rgb(255,244,226)'); p.addColorStop(.38, 'rgb(236,220,200)'); p.addColorStop(.7, 'rgb(122,128,170)'); p.addColorStop(1, 'rgb(64,80,134)'); ctx.fillStyle = p; ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = .9; ctx.drawImage(LUCES, 0, 0, W, H);
    ctx.filter = 'blur(22px)'; ctx.globalAlpha = .75; ctx.drawImage(LUCES, 0, 0, W, H); ctx.filter = 'none'; ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over'; return; }
  ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = 'rgb(80,96,152)'; ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'screen'; const k = ctx.createRadialGradient(560, 700, 40, 540, 760, 700); // luz práctica cálida sobre el personaje (que se le lea la cara)
  k.addColorStop(0, 'rgba(255,170,105,.34)'); k.addColorStop(.55, 'rgba(255,170,105,.12)'); k.addColorStop(1, 'rgba(255,170,105,0)'); ctx.fillStyle = k; ctx.fillRect(0, 0, W, H);
  const v = ctx.createRadialGradient(540, 820, 260, 540, 900, 1250); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(6,10,30,.6)'); ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = .9; ctx.drawImage(LUCES, 0, 0, W, H);
  ctx.filter = 'blur(22px)'; ctx.globalAlpha = .75; ctx.drawImage(LUCES, 0, 0, W, H); ctx.filter = 'none'; ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over'; }
function grado(ctx, t, i) {
  const escA = TL.escenas.find(e => t >= e.t0 && t < e.t1) || {}; const esNoche = TL.momento === 'noche' && !escA.plano?.includes('cierre');
  if (esNoche) noche(ctx, !['personaje', 'calle'].includes(escA.plano));
  ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = esNoche ? .5 : 1; ctx.drawImage(TINTE, 0, 0, W, H); ctx.globalAlpha = 1;
  if (esNoche) { ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = .07; ctx.drawImage(GRANOS[i % 4], 0, 0, W, H); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.drawImage(VIN, 0, 0, W, H); return; }
  ctx.globalCompositeOperation = 'screen'; const lx = 540 + Math.sin(t * .4) * 420, ly = 300 + Math.cos(t * .3) * 200; const g = ctx.createRadialGradient(lx, ly, 10, lx, ly, 700);
  g.addColorStop(0, rgba(M.luzGrade, .13)); g.addColorStop(1, rgba(M.luzGrade, 0)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = .07; ctx.drawImage(GRANOS[i % 4], 0, 0, W, H); ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over'; ctx.drawImage(VIN, 0, 0, W, H);
}

// ------------------------------------------------------------------ transiciones
const TR = 6 / 30;
function transicion(ctx, tipo, k, A, B) { // k 0..1, A escena saliente, B entrante
  const e = eIO(k);
  if (tipo === 'flash') { ctx.drawImage(k < .5 ? A : B, 0, 0); const z = k < .5 ? 1 + e * .15 : 1.15 - (e - .5) * .3; if (k >= .5) { ctx.save(); ctx.translate(540, 960); ctx.scale(z, z); ctx.drawImage(B, -540, -960); ctx.restore(); }
    ctx.fillStyle = `rgba(255,255,255,${.7 * (1 - Math.abs(k - .5) * 2)})`; ctx.fillRect(0, 0, W, H); return; }
  if (tipo === 'subir') { const src = k < .5 ? A : B; const dy = k < .5 ? -e * 110 : (1 - e) * 110; ctx.save(); ctx.translate(540, 960 + dy); ctx.scale(1.12, 1.12); ctx.drawImage(src, -540, -960); ctx.restore(); return; }
  if (tipo === 'corte') { ctx.drawImage(k < .5 ? A : B, 0, 0); if (k >= .5 && k < .85) { ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.fillRect(0, 0, W, H); } return; }
  if (tipo === 'zoom') { const z = k < .5 ? 1 + e * .4 : 1.2 - (e - .5) * .4; ctx.save(); ctx.translate(540, 960); ctx.scale(z, z); ctx.drawImage(k < .5 ? A : B, -540, -960); ctx.restore(); return; }
  if (tipo === 'glitch') { const src = k < .5 ? A : B; const r = rng(Math.floor(k * 20) + 1); ctx.drawImage(src, 0, 0); for (let i = 0; i < 9; i++) { const y = r() * H, h = 30 + r() * 140, dx = (r() - .5) * 160 * (1 - Math.abs(k - .5) * 2);
    ctx.drawImage(src, 0, y, W, h, dx, y, W, h); } ctx.fillStyle = rgba(M.acc, .12 * (1 - Math.abs(k - .5) * 2)); ctx.fillRect(0, 0, W, H); return; }
  // barrido con estela (whip)
  const src = k < .5 ? A : B; const dx = k < .5 ? -e * 140 : (1 - e) * 140; ctx.save(); ctx.translate(540 + dx, 960); ctx.scale(1.15, 1.15); ctx.drawImage(src, -540, -960); ctx.restore(); lineasVelocidad(ctx, Math.sin(k * Math.PI) * .8, 960);
}
const tipoTr = p => ({impacto: 'corte', chat: 'subir', documento: 'subir', contraste: 'glitch', cierre: 'zoom'}[p] || 'barrido');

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
