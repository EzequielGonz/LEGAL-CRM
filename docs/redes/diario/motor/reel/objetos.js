// Objetos protagonistas de los planos «objeto» y «documento», dibujados a mano en Canvas (sin fotos ni marcas reales).
// Todos se dibujan centrados en el origen, para un cuadro de ~760 px de ancho. o: {t, k (0..1 entrada), M, textos, foco}
import {rr, sh, rgba, clamp, eOut, eBack, lerp, ajustar, registrarCtx, sombra, sinSombra} from './base.js';

const ft = (M, w = 800, s = 40) => `${w} ${s}px "${M.fs}"`;

// letra mínima en pantalla (dirección de arte: 40 px en reels). La escala efectiva sale de la transformación
// del lienzo o, si la escena la fija (setEscala), de la escala de reposo del objeto: así el texto no cambia
// de tamaño ni de renglones mientras la cámara se mueve.
export const MIN_PX = 40;
let ZREF = null;
export function setEscala(z) { ZREF = z; }
export const escalaDe = ctx => { const m = ctx.getTransform(); return Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) || 1; };
export const minObj = (ctx, px = MIN_PX) => Math.ceil(px / (ZREF ?? escalaDe(ctx)));
// último recurso: recorta con «…» para no salirse del objeto
function recortar(ctx, l, maxW) { if (ctx.measureText(l).width <= maxW) return l; let s = l; while (s.length > 1 && ctx.measureText(s + '…').width > maxW) s = s.slice(0, -1); return s.trimEnd() + '…'; }

// texto prolijo dentro de un objeto (registrado para la revisión con su tamaño efectivo en pantalla)
function texto(ctx, M, txt, x, y, maxW, tam, peso = 800, col = '#1a1a1a', lineas = 2, alin = 'left', fuente) {
  const f = fuente || M.fs; const T = M.mayus ? txt.toUpperCase() : txt;
  const min = Math.max(22, minObj(ctx));
  const cabe = r => r.lineas.length <= r.max && r.lineas.every(l => (ctx.font = `${peso} ${r.s}px "${f}"`, ctx.measureText(l).width <= maxW + 1));
  let r = {...ajustar(ctx, T, f, peso, maxW, lineas, Math.max(tam, min), min), max: lineas};
  if (!cabe(r)) r = {...ajustar(ctx, T, f, peso, maxW, lineas + 1, Math.max(tam, min), min), max: lineas + 1};
  const {s} = r; ctx.font = `${peso} ${s}px "${f}"`; let L = r.lineas;
  if (!cabe(r)) L = L.slice(0, r.max).map(l => recortar(ctx, l, maxW));
  ctx.fillStyle = col; ctx.textAlign = alin; ctx.textBaseline = 'alphabetic';
  L.forEach((l, i) => ctx.fillText(l, x, y + i * s * 1.15)); texto.px = s * (ZREF ?? escalaDe(ctx)); texto.n = L.length; return s * 1.15 * L.length;
}

let SIN_REG = false; // la copia ampliada de la lupa no se registra dos veces
const reg = (ctx, x, y, w, h, t, px) => { if (!SIN_REG) registrarCtx(ctx, 'objeto', x, y, w, h, t, px); };
const pxDe = (ctx, s) => s * (ZREF ?? escalaDe(ctx));

// o.notiTam: tamaño del texto de la notificación (el gancho lo agranda para que se lea al segundo 1)
export function celular(ctx, o) {
  const {M, t} = o; const W = 480, H = 900; const nt = o.notiTam || 46;
  sombra(ctx, 'rgba(0,0,0,.55)', 70, 40); ctx.fillStyle = '#0d0f13'; rr(ctx, -W / 2, -H / 2, W, H, 62); ctx.fill(); sinSombra(ctx);
  ctx.strokeStyle = '#3a3f48'; ctx.lineWidth = 5; rr(ctx, -W / 2 + 3, -H / 2 + 3, W - 6, H - 6, 60); ctx.stroke();
  // pantalla bloqueada con la notificación (el golpe del gancho)
  const g = ctx.createLinearGradient(0, -H / 2, 0, H / 2); g.addColorStop(0, sh(M.base, -.1)); g.addColorStop(1, sh(M.fondo, -.2));
  ctx.fillStyle = g; rr(ctx, -W / 2 + 16, -H / 2 + 16, W - 32, H - 32, 48); ctx.fill();
  ctx.save(); rr(ctx, -W / 2 + 16, -H / 2 + 16, W - 32, H - 32, 48); ctx.clip();
  ctx.fillStyle = rgba(M.acc, .18); ctx.beginPath(); ctx.arc(120, -260, 260, 0, 7); ctx.fill();
  ctx.fillStyle = '#000'; rr(ctx, -60, -H / 2 + 30, 120, 34, 17); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.font = `300 96px "${M.fs}"`; ctx.textAlign = 'center'; ctx.fillText(o.hora || '22:47', 0, -230);
  ctx.font = ft(M, 600, Math.max(34, minObj(ctx, 34))); ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillText(o.fecha || 'jueves', 0, -176);
  const notis = o.notis || ['Aviso'];
  let yAcum = -140; const fm = Math.max(nt, minObj(ctx)); const fa = Math.max(26, minObj(ctx, 32));
  notis.forEach((n, i) => { const kk = eOut(clamp((o.k * 1.4 - i * .3), 0, 1));
    const aj = ajustar(ctx, M.mayus ? n.toUpperCase() : n, M.fs, 800, W - 100, 3, fm, Math.max(28, minObj(ctx))); const ch = 40 + fa * 1.3 + aj.lineas.length * aj.s * 1.15; const y0 = yAcum; yAcum += ch + 18;
    if (kk <= 0) return; const y = y0 + (1 - kk) * 60 - (o.cae ? (1 - eBack(clamp(o.cae, 0, 1))) * 160 : 0);
    ctx.globalAlpha = kk; sombra(ctx, 'rgba(0,0,0,.35)', 30, 10); ctx.fillStyle = 'rgba(246,246,249,.97)'; rr(ctx, -W / 2 + 26, y, W - 52, ch, 28); ctx.fill(); sinSombra(ctx);
    const ic = fa * 1.15; ctx.fillStyle = i === 0 ? M.malo : M.acc; rr(ctx, -W / 2 + 48, y + 22, ic, ic, ic * .28); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = `800 ${ic * .7}px "Manrope"`; ctx.textAlign = 'center'; ctx.fillText('!', -W / 2 + 48 + ic / 2, y + 22 + ic * .76);
    ctx.textAlign = 'left'; ctx.fillStyle = '#5d5d66'; ctx.font = `700 ${fa}px "Manrope"`; ctx.fillText((o.app || 'Aviso'), -W / 2 + 60 + ic, y + 22 + ic * .78);
    ctx.textAlign = 'right'; ctx.fillStyle = '#8a8a92'; ctx.font = `600 ${fa * .9}px "Manrope"`; ctx.fillText('ahora', W / 2 - 48, y + 22 + ic * .78);
    const yt = y + 40 + fa * 1.3 + aj.s * .85; texto(ctx, M, n, -W / 2 + 48, yt, W - 100, aj.s, 800, '#111', 3); reg(ctx, -W / 2 + 26, y, W - 52, ch, n, texto.px); ctx.textAlign = 'center'; ctx.globalAlpha = 1; });
  // reflejo del vidrio, dentro de la pantalla
  ctx.fillStyle = 'rgba(255,255,255,.07)'; ctx.beginPath(); ctx.moveTo(-W / 2, -H / 2); ctx.lineTo(W / 2 - 120, -H / 2); ctx.lineTo(-W / 2, H / 2 - 200); ctx.fill();
  ctx.restore();
}

// papel: telegrama, contrato, recibo, formulario, carta, folleto, cartilla. o.resaltar: índice de línea, o.kRes 0..1
// El alto sale de los renglones reales (más un renglón de relleno): el papel entra más grande en el cuadro.
export const altoPapel = n => 200 + Math.max(3, n + 1) * 96 + 110;
export function papel(ctx, o) {
  const {M} = o; const W = 700; const tipo = o.tipo || 'documento'; const L = o.lineas || []; const filas = Math.max(3, L.length + 1); const H = altoPapel(L.length);
  ctx.save(); ctx.rotate(o.rot ?? -.035);
  sombra(ctx, 'rgba(0,0,0,.5)', 60, 30); ctx.fillStyle = tipo === 'telegrama' ? '#f1ead2' : '#f8f5ee'; ctx.fillRect(-W / 2, -H / 2, W, H); sinSombra(ctx);
  const gr = ctx.createLinearGradient(-W / 2, -H / 2, W / 2, H / 2); gr.addColorStop(0, 'rgba(255,255,255,.25)'); gr.addColorStop(1, 'rgba(120,100,70,.12)'); ctx.fillStyle = gr; ctx.fillRect(-W / 2, -H / 2, W, H);
  // encabezado
  const cab = o.titulo || {telegrama: 'TELEGRAMA', recibo: 'RECIBO DE SUELDO', contrato: 'CONTRATO', formulario: 'FORMULARIO', folleto: 'PLAN 0 KM', cartilla: 'CARTILLA', carta: 'AVISO'}[tipo] || 'DOCUMENTO';
  ctx.fillStyle = tipo === 'telegrama' ? '#2d3f7a' : sh(M.base, -.1); ctx.fillRect(-W / 2, -H / 2, W, 120);
  texto(ctx, M, cab, -W / 2 + 46, -H / 2 + 80, W - 92, 54, 800, '#fff', 1); reg(ctx, -W / 2, -H / 2, W, 120, cab, texto.px);
  // renglones con texto real (lo que dice la escena) y líneas de relleno
  let y = -H / 2 + 200;
  for (let i = 0; i < filas; i++) { const real = L[i];
    if (real) { const h = texto(ctx, M, real, -W / 2 + 46, y, W - 92, 50, i === o.resaltar ? 800 : 600, '#23201b', 1); const px = texto.px; const s = h / 1.15;
      if (o.resaltar === i) { const w = Math.min(W - 72, ctx.measureText(M.mayus ? real.toUpperCase() : real).width + 24); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = rgba('#f5d90a', .75); ctx.fillRect(-W / 2 + 36, y - s * .95, w * clamp(o.kRes ?? 1, 0, 1), s * 1.3); ctx.globalCompositeOperation = 'source-over'; }
      reg(ctx, -W / 2 + 46, y - s * .9, W - 92, h, real, px); y += Math.max(96, h + 40); }
    else { ctx.fillStyle = 'rgba(60,50,40,.16)'; ctx.fillRect(-W / 2 + 46, y - 18, (W - 92) * (.55 + ((i * 37) % 40) / 100), 14); y += 96; } }
  ctx.strokeStyle = 'rgba(40,30,20,.5)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(W / 2 - 300, H / 2 - 70); ctx.bezierCurveTo(W / 2 - 250, H / 2 - 120, W / 2 - 200, H / 2 - 40, W / 2 - 80, H / 2 - 90); ctx.stroke();
  ctx.restore();
}

// ticket que sale de la impresora renglón por renglón (sin montos inventados). La impresora está abajo, en el
// origen: el papel crece hacia arriba y se lee de arriba a abajo, con el total al final, pegado a la ranura.
// o.v: renglones impresos (con fracción: el último está saliendo). o.total: el último renglón es el total.
export const altoTicket = n => 150 + n * 104;
export function ticket(ctx, o) {
  const {M} = o; const W = 720; const L = o.lineas || ['PRECIO DE LISTA']; const n = L.length; const v = clamp(o.v ?? n, 0, n);
  const vEnt = Math.floor(v), frac = v - vEnt; const vis = vEnt + eOut(frac); const imprimiendo = frac > 0 && frac < 1;
  const tiembla = imprimiendo ? Math.sin(o.t * 90) * 2.5 : 0; const alto = altoTicket(vis);
  ctx.save(); ctx.translate(tiembla * .4, 0);
  // papel
  ctx.save(); ctx.beginPath(); ctx.rect(-W / 2 - 40, -alto - 60, W + 80, alto + 50); ctx.clip();
  sombra(ctx, 'rgba(0,0,0,.45)', 40, 16); ctx.fillStyle = '#fbfaf6'; ctx.beginPath(); ctx.moveTo(-W / 2, -10);
  for (let i = 0; i <= 16; i++) ctx.lineTo(-W / 2 + i * W / 16, -alto + (i % 2 ? 0 : 14)); ctx.lineTo(W / 2, -10); ctx.closePath(); ctx.fill(); sinSombra(ctx);
  const gp = ctx.createLinearGradient(0, -alto, 0, 0); gp.addColorStop(0, 'rgba(0,0,0,0)'); gp.addColorStop(1, 'rgba(70,60,40,.10)'); ctx.fillStyle = gp; ctx.fillRect(-W / 2, -alto, W, alto);
  // encabezado del papel
  const yCab = -alto + 72; texto(ctx, M, o.titulo || 'PRESUPUESTO', 0, yCab, W - 120, 48, 800, '#1b1b1b', 1, 'center'); reg(ctx, -W / 2 + 60, yCab - 44, W - 120, 56, o.titulo || 'PRESUPUESTO', texto.px);
  ctx.fillStyle = 'rgba(30,30,30,.45)'; for (let x = -W / 2 + 40; x < W / 2 - 40; x += 28) ctx.fillRect(x, yCab + 22, 14, 4);
  for (let i = 0; i < vEnt + (frac > 0 ? 1 : 0) && i < n; i++) {
    const y = -alto + 150 + i * 104 + 52; const ult = i === n - 1 && n > 1 && o.total !== false; const kl = i < vEnt ? 1 : eOut(frac);
    ctx.save(); ctx.beginPath(); ctx.rect(-W / 2, y - 80, (W) * clamp(kl * 1.25, 0, 1), 110); ctx.clip();
    if (ult) { const kd = clamp(o.kTotal ?? 1, 0, 1); ctx.save(); ctx.translate(0, y - 14); const sc = 1 + (1 - eBack(kd)) * .35 + (o.duele || 0) * Math.sin(o.t * 40) * .015; ctx.scale(sc, sc); ctx.translate(0, -(y - 14));
      ctx.fillStyle = o.duele ? M.malo : M.acc; rr(ctx, -W / 2 + 22, y - 60, W - 44, 88, 10); ctx.fill(); }
    texto(ctx, M, L[i], -W / 2 + 46, y, W - 150, ult ? 56 : 52, 800, ult ? '#fff' : '#1b1b1b', 1); const px = texto.px;
    if (ult) { ctx.fillStyle = '#fff'; ctx.font = `900 ${Math.max(56, minObj(ctx))}px "${M.fs}"`; ctx.textAlign = 'right'; ctx.fillText('?', W / 2 - 50, y); ctx.textAlign = 'left'; ctx.restore(); }
    else { ctx.fillStyle = 'rgba(30,30,30,.35)'; for (let x = W / 2 - 200; x < W / 2 - 90; x += 18) ctx.fillRect(x, y - 6, 7, 6); ctx.fillStyle = '#1b1b1b'; ctx.font = `800 ${Math.max(44, minObj(ctx))}px "${M.fs}"`; ctx.textAlign = 'right'; ctx.fillText('+', W / 2 - 46, y); ctx.textAlign = 'left'; }
    ctx.restore(); reg(ctx, -W / 2 + 30, y - 50, W - 60, 60, L[i], px); }
  ctx.restore();
  // impresora (adelante del papel)
  sombra(ctx, 'rgba(0,0,0,.5)', 50, 20); const gi = ctx.createLinearGradient(0, -20, 0, 120); gi.addColorStop(0, '#2b2f37'); gi.addColorStop(1, '#14161b'); ctx.fillStyle = gi; rr(ctx, -W / 2 - 70, -22, W + 140, 140, 30); ctx.fill(); sinSombra(ctx);
  ctx.fillStyle = '#07080a'; rr(ctx, -W / 2 - 14, -16, W + 28, 16, 8); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.08)'; rr(ctx, -W / 2 - 60, -14, W + 120, 8, 4); ctx.fill();
  const led = imprimiendo || Math.sin(o.t * 6) > .6; ctx.fillStyle = led ? M.acc : sh(M.acc, -.6); ctx.beginPath(); ctx.arc(W / 2 + 20, 50, 13, 0, 7); ctx.fill();
  if (led) { ctx.fillStyle = rgba(M.acc, .35); ctx.beginPath(); ctx.arc(W / 2 + 20, 50, 26, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#3a3f48'; for (let i = 0; i < 3; i++) { rr(ctx, -W / 2 - 20 + i * 70, 40, 46, 22, 8); ctx.fill(); }
  ctx.restore();
}

// sello de la marca que cae y golpea
export function sello(ctx, o) {
  const {M, k} = o; if (k <= 0) return; const caida = 1 - eOut(clamp(k * 3, 0, 1)); const s = 1 + caida * 1.6; const a = clamp(k * 3, 0, 1);
  ctx.save(); ctx.rotate(-.16); ctx.scale(s, s); ctx.globalAlpha = a; sombra(ctx, 'rgba(0,0,0,.35)', 10, 4);
  const c = M.mayus ? M.acc : (M === undefined ? '#c33' : (o.color || M.acc)); ctx.strokeStyle = c; ctx.fillStyle = c; ctx.lineWidth = 12;
  const txt = o.texto || 'OJO'; ctx.font = `900 92px "${M.ft}"`; const w = Math.max(320, ctx.measureText(txt).width + 90);
  rr(ctx, -w / 2, -80, w, 160, 26); ctx.stroke(); ctx.lineWidth = 4; rr(ctx, -w / 2 + 16, -64, w - 32, 128, 18); ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, 0, 6); reg(ctx, -w / 2, -80, w, 160, txt, pxDe(ctx, 92));
  ctx.restore(); ctx.globalAlpha = 1; ctx.textBaseline = 'alphabetic';
}

export function reloj(ctx, o) {
  const R = 300; sombra(ctx, 'rgba(0,0,0,.5)', 60, 30); ctx.fillStyle = '#f4f1ea'; ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.fill(); sinSombra(ctx);
  ctx.strokeStyle = '#222'; ctx.lineWidth = 22; ctx.stroke(); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; ctx.lineWidth = i % 3 ? 6 : 12; ctx.beginPath(); ctx.moveTo(Math.cos(a) * (R - 40), Math.sin(a) * (R - 40)); ctx.lineTo(Math.cos(a) * (R - 70), Math.sin(a) * (R - 70)); ctx.stroke(); }
  const fija = o.horaFija != null; const m = fija ? (o.minFija || 0) / 60 * Math.PI * 2 + Math.sin(o.t * 6) * .01 : (o.t * 7) % (Math.PI * 2), h = fija ? ((o.horaFija % 12) + (o.minFija || 0) / 60) / 12 * Math.PI * 2 : o.t * .6; ctx.lineCap = 'round';
  ctx.lineWidth = 16; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.sin(h) * 150, -Math.cos(h) * 150); ctx.stroke();
  ctx.strokeStyle = o.M.malo; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.sin(m) * 230, -Math.cos(m) * 230); ctx.stroke();
  ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(0, 0, 18, 0, 7); ctx.fill();
  ctx.strokeStyle = o.M.acc; ctx.lineWidth = 4; const sg = o.t * 6.2832; ctx.beginPath(); ctx.moveTo(-Math.sin(sg) * 40, Math.cos(sg) * 40); ctx.lineTo(Math.sin(sg) * 250, -Math.cos(sg) * 250); ctx.stroke(); // segundero
}

export function llave(ctx, o) {
  ctx.save(); ctx.rotate(-.5 + Math.sin(o.t * 2) * .06); sombra(ctx, 'rgba(0,0,0,.5)', 50, 26);
  ctx.fillStyle = '#16181d'; rr(ctx, -110, -220, 220, 300, 80); ctx.fill(); sinSombra(ctx);
  ctx.fillStyle = '#2a2e36'; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(0, -150 + i * 80, 30, 0, 7); ctx.fill(); }
  ctx.fillStyle = o.M.acc; ctx.beginPath(); ctx.arc(0, -150, 18, 0, 7); ctx.fill();
  const g = ctx.createLinearGradient(-40, 0, 40, 0); g.addColorStop(0, '#9aa1ab'); g.addColorStop(.5, '#e7ebf0'); g.addColorStop(1, '#8a919b');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-34, 70); ctx.lineTo(34, 70); ctx.lineTo(34, 420); ctx.lineTo(10, 400); ctx.lineTo(34, 370); ctx.lineTo(0, 340); ctx.lineTo(34, 300); ctx.lineTo(-34, 300); ctx.closePath(); ctx.fill();
  ctx.restore();
}

export function auto(ctx, o) {
  const c = o.M.acc; ctx.save(); ctx.scale(1.25, 1.25);
  ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.ellipse(0, 120, 330, 30, 0, 0, 7); ctx.fill();
  const g = ctx.createLinearGradient(0, -120, 0, 110); g.addColorStop(0, sh(c, .25)); g.addColorStop(.5, c); g.addColorStop(1, sh(c, -.4));
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-320, 70); ctx.lineTo(-310, 10); ctx.quadraticCurveTo(-250, -20, -170, -30); ctx.lineTo(-90, -110); ctx.quadraticCurveTo(0, -125, 110, -105);
  ctx.lineTo(200, -30); ctx.quadraticCurveTo(300, -20, 320, 20); ctx.lineTo(325, 80); ctx.lineTo(-320, 85); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(20,30,45,.85)'; ctx.beginPath(); ctx.moveTo(-150, -32); ctx.lineTo(-80, -96); ctx.lineTo(10, -102); ctx.lineTo(10, -32); ctx.fill(); ctx.beginPath(); ctx.moveTo(30, -32); ctx.lineTo(30, -102); ctx.lineTo(100, -96); ctx.lineTo(170, -32); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(-300, 8, 600, 6);
  for (const x of [-190, 190]) { ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(x, 85, 62, 0, 7); ctx.fill(); ctx.fillStyle = '#c9ced6'; ctx.beginPath(); ctx.arc(x, 85, 32, 0, 7); ctx.fill();
    ctx.strokeStyle = '#7a808a'; ctx.lineWidth = 5; for (let i = 0; i < 5; i++) { const a = i * 1.256 + o.t * 2; ctx.beginPath(); ctx.moveTo(x, 85); ctx.lineTo(x + Math.cos(a) * 30, 85 + Math.sin(a) * 30); ctx.stroke(); } }
  ctx.fillStyle = '#fff6d0'; ctx.beginPath(); ctx.ellipse(310, 30, 14, 10, 0, 0, 7); ctx.fill(); ctx.restore();
}

export function lupa(ctx, o) { ctx.save(); ctx.scale(2.6, 2.6); ctx.rotate(.3); ctx.strokeStyle = '#2b2b2b'; ctx.lineWidth = 22; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, 60); ctx.lineTo(0, 150); ctx.stroke();
  ctx.strokeStyle = o.M.acc; ctx.lineWidth = 14; ctx.beginPath(); ctx.arc(0, 0, 70, 0, 7); ctx.stroke(); ctx.fillStyle = 'rgba(220,245,255,.25)'; ctx.fill(); ctx.restore(); }

export function local(ctx, o) { const {M} = o; ctx.save();
  ctx.fillStyle = '#e8dcc6'; ctx.fillRect(-380, -420, 760, 840); ctx.fillStyle = sh(M.acc, -.1); ctx.fillRect(-380, -420, 760, 110);
  for (let i = 0; i < 8; i++) { ctx.fillStyle = i % 2 ? '#f2ece0' : M.acc; ctx.beginPath(); ctx.moveTo(-380 + i * 95, -310); ctx.lineTo(-380 + (i + 1) * 95, -310); ctx.lineTo(-380 + (i + 1) * 95 + 10, -220); ctx.lineTo(-380 + i * 95 + 10, -220); ctx.fill(); }
  ctx.fillStyle = 'rgba(25,35,50,.85)'; ctx.fillRect(-330, -180, 420, 520); ctx.fillStyle = '#4a2f1d'; ctx.fillRect(130, -180, 200, 600);
  ctx.fillStyle = 'rgba(255,210,140,.35)'; ctx.fillRect(-320, -170, 400, 500); ctx.restore(); }

export function sobre(ctx, o) { ctx.save(); sombra(ctx, 'rgba(0,0,0,.45)', 50, 26); ctx.fillStyle = '#f3efe4'; ctx.fillRect(-360, -230, 720, 460); sinSombra(ctx);
  ctx.strokeStyle = 'rgba(0,0,0,.12)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-360, -230); ctx.lineTo(0, 40); ctx.lineTo(360, -230); ctx.stroke();
  ctx.fillStyle = o.M.acc; ctx.fillRect(220, -190, 100, 120); texto(ctx, o.M, o.titulo || 'AVISO IMPORTANTE', -310, 160, 520, 46, 800, '#333', 2); ctx.restore(); }

// elige y dibuja. Devuelve el «foco» (punto donde la cámara hace el primer plano), en coordenadas del objeto.
export function dibujarObjeto(ctx, tipo, o) {
  const t = (tipo || '').toLowerCase();
  if (/radiograf|placa de rodilla|rayos/.test(t)) { radiografia(ctx, o); return [0, 30]; }
  if (/casco/.test(t)) { casco(ctx, o); return [0, 0]; }
  if (/termometro|termómetro|fiebre/.test(t)) { termometro(ctx, o); return [0, -100]; }
  if (/calendario|fecha|agenda/.test(t)) { calendario(ctx, o); return [0, 0]; }
  if (/credencial|tarjeta/.test(t)) { credencial(ctx, o); return [0, 0]; }
  if (/grafico|gráfico|contador|monitor|pantalla|pizarra|cartel|numero|número|barra/.test(t)) { monitor(ctx, o); return [0, 0]; }
  if (/lista|checklist|pasos/.test(t)) { lista(ctx, o); return [0, 0]; }
  if (/celular|whatsapp|notific|telefono|teléfono|mensaje/.test(t)) { celular(ctx, o); return [0, 0]; }
  if (/ticket|presupuesto|cuenta/.test(t)) { ticket(ctx, o); return [0, -200]; }
  if (/reloj|hora|tiempo|cron/.test(t)) { reloj(ctx, o); return [0, 0]; }
  if (/llave/.test(t)) { llave(ctx, o); return [0, -100]; }
  if (/auto|0 ?km|coche/.test(t)) { auto(ctx, o); return [0, 0]; }
  if (/lupa/.test(t)) { lupa(ctx, o); return [0, 0]; }
  if (/local|negocio|vidriera|inmobiliaria/.test(t)) { local(ctx, o); return [0, -100]; }
  if (/sobre|carta|mail/.test(t)) { sobre(ctx, o); return [0, 0]; }
  const tp = /telegrama/.test(t) ? 'telegrama' : /recibo/.test(t) ? 'recibo' : /contrato/.test(t) ? 'contrato' : /folleto|plan/.test(t) ? 'folleto' : /cartilla/.test(t) ? 'cartilla' : /formulario|alta/.test(t) ? 'formulario' : 'documento';
  papel(ctx, {...o, tipo: tp}); return [0, -150 + (o.resaltar ?? 2) * 74];
}

// calendario de pared: marca los días que nombra la escena
export function calendario(ctx, o) {
  const {M} = o; const W = 640, H = 720; const dias = o.dias || []; const mes = (o.mes || 'DICIEMBRE').toUpperCase();
  sombra(ctx, 'rgba(0,0,0,.5)', 60, 30); ctx.fillStyle = '#f7f4ec'; rr(ctx, -W / 2, -H / 2, W, H, 18); ctx.fill(); sinSombra(ctx);
  ctx.fillStyle = M.malo; rr(ctx, -W / 2, -H / 2, W, 140, 18); ctx.fill(); ctx.fillRect(-W / 2, -H / 2 + 100, W, 40);
  for (const x of [-180, 180]) { ctx.fillStyle = '#333'; rr(ctx, x - 12, -H / 2 - 30, 24, 60, 10); ctx.fill(); }
  ctx.fillStyle = '#fff'; ctx.font = `900 64px "${M.ft}"`; ctx.textAlign = 'center'; ctx.fillText(mes, 0, -H / 2 + 96); reg(ctx, -W / 2, -H / 2, W, 140, mes, pxDe(ctx, 64));
  const c0 = 4; for (let d = 1; d <= 31; d++) { const k = d - 1 + c0; const cx = -W / 2 + 60 + (k % 7) * 87, cy = -H / 2 + 220 + Math.floor(k / 7) * 92;
    const marc = dias.includes(d) || (dias.length === 2 && d >= dias[0] && d <= dias[1]);
    if (marc) { const kk = eOut(clamp((o.k ?? 1) * 1.6 - (d - (dias[0] || d)) * .04, 0, 1)); ctx.fillStyle = rgba(M.acc, .95); ctx.beginPath(); ctx.arc(cx, cy - 16, 38 * kk, 0, 7); ctx.fill(); }
    ctx.fillStyle = marc ? '#fff' : '#3a3530'; ctx.font = `${marc ? 900 : 700} ${Math.max(44, minObj(ctx))}px "${M.fs}"`; ctx.fillText(String(d), cx, cy); }
  ctx.textAlign = 'left';
}
// credencial plástica de la cobertura (sin marca real)
export function credencial(ctx, o) {
  const {M} = o; const W = 680, H = 430; ctx.save(); ctx.rotate(-.06 + Math.sin(o.t * 1.3) * .03);
  sombra(ctx, 'rgba(0,0,0,.5)', 60, 30); const g = ctx.createLinearGradient(-W / 2, -H / 2, W / 2, H / 2); g.addColorStop(0, sh(M.acc, .2)); g.addColorStop(1, sh(M.base, -.1));
  ctx.fillStyle = g; rr(ctx, -W / 2, -H / 2, W, H, 34); ctx.fill(); sinSombra(ctx);
  ctx.fillStyle = '#e8c46a'; rr(ctx, -W / 2 + 50, -60, 90, 70, 12); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 2; for (let i = 1; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-W / 2 + 50, -60 + i * 23); ctx.lineTo(-W / 2 + 140, -60 + i * 23); ctx.stroke(); }
  ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.font = `800 52px "${M.fs}"`; ctx.fillText(o.titulo || 'CREDENCIAL', -W / 2 + 50, -H / 2 + 80); reg(ctx, -W / 2 + 50, -H / 2 + 40, 400, 50, 'credencial', pxDe(ctx, 52));
  const datos = (o.lineas || []).slice(0, 2);
  if (datos.length) datos.forEach((d, i) => { texto(ctx, M, d, -W / 2 + 170, -12 + i * 74, W - 220, 52, 800, i === datos.length - 1 && o.malo ? '#ffd2c8' : '#fff', 1); reg(ctx, -W / 2 + 170, -56 + i * 74, W - 220, 60, d, texto.px); });
  ctx.fillStyle = 'rgba(255,255,255,.55)'; for (let i = datos.length; i < 3; i++) rr(ctx, -W / 2 + 50, 60 + i * 40, 330 - i * 60, 16, 8), ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.beginPath(); ctx.arc(W / 2 - 80, -H / 2 + 60, 160, 0, 7); ctx.fill(); ctx.restore();
}
// monitor o pizarra del lugar: un número que sube, o la frase clave escrita
export function monitor(ctx, o) {
  const {M} = o; const W = 820, H = 560; ctx.fillStyle = '#15171c'; sombra(ctx, 'rgba(0,0,0,.55)', 60, 30); rr(ctx, -W / 2, -H / 2, W, H, 26); ctx.fill(); sinSombra(ctx);
  ctx.fillStyle = '#2a2d33'; ctx.fillRect(-30, H / 2, 60, 90); rr(ctx, -150, H / 2 + 80, 300, 24, 12); ctx.fill();
  const g = ctx.createLinearGradient(0, -H / 2, 0, H / 2); g.addColorStop(0, sh(M.fondo, .12)); g.addColorStop(1, sh(M.fondo, -.2)); ctx.fillStyle = g; rr(ctx, -W / 2 + 24, -H / 2 + 24, W - 48, H - 48, 14); ctx.fill();
  ctx.save(); rr(ctx, -W / 2 + 24, -H / 2 + 24, W - 48, H - 48, 14); ctx.clip();
  // barras de fondo
  for (let i = 0; i < 9; i++) { const hb = (40 + ((i * 53) % 170)) * clamp((o.k ?? 1) * 1.4 - i * .05, 0, 1); ctx.fillStyle = rgba(i === 6 ? M.malo : M.acc, .25); ctx.fillRect(-W / 2 + 60 + i * 80, H / 2 - 60 - hb, 50, hb); }
  ctx.textAlign = 'center';
  if (o.numero != null) { const v = Math.round(o.numero * eOut(clamp((o.k ?? 1) * 1.2, 0, 1))); ctx.fillStyle = o.malo ? M.malo : M.acc; ctx.font = `900 230px "${M.ft}"`; ctx.fillText(String(v), 0, 70);
    reg(ctx, -300, -110, 600, 200, String(o.numero), pxDe(ctx, 230)); if (o.de) { ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.font = `700 52px "${M.fs}"`; ctx.fillText(`de ${o.de}`, 0, 170); } }
  else { const {s, lineas} = ajustar(ctx, (o.frase || '').toUpperCase(), M.ft, 900, W - 140, 3, 120, 50); ctx.font = `900 ${s}px "${M.ft}"`; ctx.fillStyle = '#fff';
    lineas.forEach((l, i) => ctx.fillText(l, 0, -((lineas.length - 1) * s * .55) + i * s * 1.1 + s * .35)); reg(ctx, -W / 2 + 70, -s * lineas.length * .6, W - 140, s * lineas.length * 1.1, o.frase || '', pxDe(ctx, s)); }
  ctx.restore(); ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(255,255,255,.06)'; ctx.beginPath(); ctx.moveTo(-W / 2 + 24, -H / 2 + 24); ctx.lineTo(0, -H / 2 + 24); ctx.lineTo(-W / 2 + 24, H / 2 - 100); ctx.fill();
}
// lista que se tilda renglón por renglón
export function lista(ctx, o) {
  const {M} = o; const L = (o.lineas && o.lineas.length ? o.lineas : ['Paso 1', 'Paso 2', 'Paso 3']).slice(0, 5); const W = 680, H = 220 + L.length * 120;
  ctx.save(); ctx.rotate(-.03); sombra(ctx, 'rgba(0,0,0,.5)', 60, 30); ctx.fillStyle = '#6b4a2b'; rr(ctx, -W / 2 - 24, -H / 2 - 24, W + 48, H + 48, 22); ctx.fill(); sinSombra(ctx);
  ctx.fillStyle = '#fbf8f0'; rr(ctx, -W / 2, -H / 2, W, H, 12); ctx.fill(); ctx.fillStyle = '#9aa0a8'; rr(ctx, -80, -H / 2 - 50, 160, 56, 14); ctx.fill();
  L.forEach((l, i) => { const y = -H / 2 + 150 + i * 120; const kk = clamp((o.k ?? 1) * (L.length + 1) - i - .5, 0, 1);
    ctx.strokeStyle = '#8a8378'; ctx.lineWidth = 5; rr(ctx, -W / 2 + 50, y - 48, 64, 64, 12); ctx.stroke();
    if (kk > 0) { const bx = -W / 2 + 82, by = y - 16, sp = 1 + .1 * Math.sin(Math.PI * clamp(kk * 1.4, 0, 1)); ctx.save(); ctx.translate(bx, by); ctx.scale(sp, sp); ctx.translate(-bx, -by); ctx.strokeStyle = M.acc; ctx.lineWidth = 12; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-W / 2 + 62, y - 16); ctx.lineTo(-W / 2 + 62 + 18 * Math.min(1, kk * 2), y - 16 + 18 * Math.min(1, kk * 2)); if (kk > .5) ctx.lineTo(-W / 2 + 80 + 34 * (kk - .5) * 2, y - 2 - 44 * (kk - .5) * 2); ctx.stroke(); ctx.restore(); }
    texto(ctx, M, l.charAt(0).toUpperCase() + l.slice(1), -W / 2 + 140, y, W - 180, 52, 800, '#23201b', 1); reg(ctx, -W / 2 + 140, y - 52, W - 180, 60, l, texto.px); });
  ctx.restore();
}

// radiografía de rodilla simplificada sobre un negatoscopio (sin datos de nadie). o.zona: 0..1 pulso en la articulación
export function radiografia(ctx, o) {
  const {M, t} = o; const W = 640, H = 820;
  sombra(ctx, 'rgba(0,0,0,.55)', 70, 30); ctx.fillStyle = '#d9e4ee'; rr(ctx, -W / 2 - 26, -H / 2 - 26, W + 52, H + 52, 22); ctx.fill(); sinSombra(ctx);
  const gl = ctx.createRadialGradient(0, -60, 60, 0, 0, 640); gl.addColorStop(0, '#1d3247'); gl.addColorStop(1, '#070d15'); ctx.fillStyle = gl; rr(ctx, -W / 2, -H / 2, W, H, 10); ctx.fill();
  ctx.save(); rr(ctx, -W / 2, -H / 2, W, H, 10); ctx.clip();
  const hueso = (dibujo, a = .9) => { ctx.save(); ctx.shadowColor = 'rgba(200,230,255,.55)'; ctx.shadowBlur = 26; ctx.fillStyle = `rgba(226,238,248,${a})`; ctx.beginPath(); dibujo(); ctx.fill(); ctx.restore();
    ctx.save(); ctx.beginPath(); dibujo(); ctx.clip(); const gi = ctx.createLinearGradient(-200, 0, 200, 0); gi.addColorStop(0, 'rgba(120,150,180,.55)'); gi.addColorStop(.5, 'rgba(255,255,255,0)'); gi.addColorStop(1, 'rgba(120,150,180,.55)'); ctx.fillStyle = gi; ctx.fillRect(-W, -H, W * 2, H * 2); ctx.restore(); };
  // fémur con los cóndilos
  hueso(() => { ctx.moveTo(-70, -H / 2 - 10); ctx.lineTo(70, -H / 2 - 10); ctx.bezierCurveTo(78, -150, 120, -90, 150, -40); ctx.bezierCurveTo(170, -6, 120, 24, 64, 14); ctx.quadraticCurveTo(0, -10, -64, 14); ctx.bezierCurveTo(-120, 24, -170, -6, -150, -40); ctx.bezierCurveTo(-120, -90, -78, -150, -70, -H / 2 - 10); });
  // rótula
  hueso(() => { ctx.ellipse(-8, -86, 58, 74, .12, 0, 7); }, .75);
  // tibia y peroné
  hueso(() => { ctx.moveTo(-150, 52); ctx.bezierCurveTo(-60, 36, 60, 36, 150, 52); ctx.bezierCurveTo(150, 110, 90, 150, 66, 200); ctx.lineTo(56, H / 2 + 10); ctx.lineTo(-56, H / 2 + 10); ctx.lineTo(-66, 200); ctx.bezierCurveTo(-90, 150, -150, 110, -150, 52); });
  hueso(() => { ctx.moveTo(150, 120); ctx.quadraticCurveTo(186, 110, 182, 150); ctx.lineTo(160, H / 2 + 10); ctx.lineTo(128, H / 2 + 10); ctx.lineTo(132, 170); ctx.closePath(); }, .7);
  // canal medular (más oscuro adentro del hueso)
  ctx.fillStyle = 'rgba(20,40,60,.35)'; rr(ctx, -26, -H / 2, 52, 250, 26); ctx.fill(); rr(ctx, -22, 230, 44, 200, 22); ctx.fill();
  // la zona que se revisa: un pulso suave en la articulación
  const z = .5 + .5 * Math.sin(t * 4); ctx.strokeStyle = rgba(M.malo, .55 + .35 * z); ctx.lineWidth = 8; ctx.setLineDash([22, 14]); ctx.beginPath(); ctx.ellipse(0, 30, 190 + z * 8, 70 + z * 5, 0, 0, 7); ctx.stroke(); ctx.setLineDash([]);
  // marcador de lado (como en las placas reales) y rótulo
  ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.font = `900 ${Math.max(46, minObj(ctx))}px "Archivo"`; ctx.textAlign = 'left'; ctx.fillText('D', W / 2 - 92, -H / 2 + 74);
  ctx.fillStyle = 'rgba(4,8,14,.72)'; ctx.fillRect(-W / 2, H / 2 - 110, W, 110);
  const tit = o.titulo || 'RADIOGRAFÍA'; texto(ctx, M, tit, -W / 2 + 34, H / 2 - 40, W - 68, 44, 800, 'rgba(255,255,255,.88)', 1); reg(ctx, -W / 2 + 34, H / 2 - 90, W - 68, 60, tit, texto.px);
  ctx.restore();
  // brillo del negatoscopio
  ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.beginPath(); ctx.moveTo(-W / 2, -H / 2); ctx.lineTo(W / 2 - 200, -H / 2); ctx.lineTo(-W / 2, H / 2 - 260); ctx.fill();
}

// casco de reparto, de perfil (sin marcas): carcasa con la franja de la marca, visor que refleja y correa
export function casco(ctx, o) {
  const {M, t} = o; const c = o.color || sh(M.apoyo, .05); ctx.save(); ctx.rotate(-.08 + Math.sin(t * 1.2) * .02);
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(0, 300, 300, 36, 0, 0, 7); ctx.fill();
  const forma = () => { ctx.beginPath(); ctx.moveTo(-300, 120); ctx.bezierCurveTo(-330, -120, -170, -300, 40, -300); ctx.bezierCurveTo(230, -300, 330, -150, 320, 40); ctx.lineTo(300, 200); ctx.bezierCurveTo(240, 270, 60, 280, -60, 250); ctx.bezierCurveTo(-200, 230, -290, 200, -300, 120); ctx.closePath(); };
  sombra(ctx, 'rgba(0,0,0,.5)', 50, 24); const g = ctx.createRadialGradient(-80, -160, 30, 0, 0, 420); g.addColorStop(0, sh(c, .35)); g.addColorStop(.6, c); g.addColorStop(1, sh(c, -.45)); ctx.fillStyle = g; forma(); ctx.fill(); sinSombra(ctx);
  ctx.save(); forma(); ctx.clip();
  ctx.fillStyle = M.acc; ctx.beginPath(); ctx.moveTo(-320, -40); ctx.bezierCurveTo(-200, -140, 60, -150, 340, -70); ctx.lineTo(340, -20); ctx.bezierCurveTo(60, -100, -200, -90, -320, 10); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(-340, 170, 700, 140);
  ctx.restore();
  // visor
  const gv = ctx.createLinearGradient(80, -180, 320, 120); gv.addColorStop(0, '#2a3440'); gv.addColorStop(.5, '#0b1016'); gv.addColorStop(1, '#1d2732');
  ctx.fillStyle = gv; ctx.beginPath(); ctx.moveTo(70, -170); ctx.bezierCurveTo(220, -190, 330, -90, 326, 40); ctx.lineTo(310, 120); ctx.bezierCurveTo(230, 110, 120, 80, 60, 20); ctx.closePath(); ctx.fill();
  const rf = (Math.sin(t * .8) + 1) / 2; ctx.fillStyle = rgba(M.luzGrade || '#ffffff', .22); ctx.beginPath(); ctx.moveTo(120 + rf * 40, -150); ctx.lineTo(190 + rf * 40, -150); ctx.lineTo(120 + rf * 40, 40); ctx.lineTo(90 + rf * 40, 20); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(80, -168); ctx.bezierCurveTo(220, -186, 318, -92, 318, 30); ctx.stroke();
  // ventilaciones, bisagra y correa
  ctx.fillStyle = sh(c, -.5); for (let i = 0; i < 3; i++) { rr(ctx, -150 + i * 60, -262 + i * 6, 34, 12, 6); ctx.fill(); }
  ctx.fillStyle = '#20242b'; ctx.beginPath(); ctx.arc(60, 30, 22, 0, 7); ctx.fill(); ctx.fillStyle = '#4a515c'; ctx.beginPath(); ctx.arc(60, 30, 9, 0, 7); ctx.fill();
  ctx.strokeStyle = '#1a1c20'; ctx.lineWidth = 16; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-60, 250); ctx.quadraticCurveTo(-40 + Math.sin(t * 2) * 10, 330, -100, 380); ctx.stroke();
  ctx.fillStyle = '#2e3239'; rr(ctx, -128, 370, 50, 30, 8); ctx.fill();
  // marcas de uso (rayones finos)
  ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = 3; for (const [x, y] of [[-200, 40], [-140, 110], [-230, -60]]) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 40, y - 8); ctx.stroke(); }
  ctx.restore();
}

// termómetro de vidrio: la columna sube a la zona roja (sin números)
export function termometro(ctx, o) {
  const {M, t} = o; const k = eOut(clamp((o.k ?? 1) * 1.2, 0, 1)); ctx.save(); ctx.rotate(-.5 + Math.sin(t * 1.5) * .02);
  const L = 820, R = 46;
  sombra(ctx, 'rgba(0,0,0,.45)', 50, 24); ctx.fillStyle = 'rgba(235,242,248,.92)'; rr(ctx, -R, -L / 2, R * 2, L - 80, R); ctx.fill(); ctx.beginPath(); ctx.arc(0, L / 2 - 60, 74, 0, 7); ctx.fill(); sinSombra(ctx);
  // escala sin cifras, con la franja de fiebre
  ctx.fillStyle = rgba(M.malo, .22); ctx.fillRect(-R + 6, -L / 2 + 70, R * 2 - 12, 190);
  ctx.strokeStyle = 'rgba(40,50,60,.55)'; for (let i = 0; i < 24; i++) { const y = -L / 2 + 70 + i * 26; ctx.lineWidth = i % 4 ? 3 : 6; ctx.beginPath(); ctx.moveTo(R - 4, y); ctx.lineTo(R - (i % 4 ? 22 : 38), y); ctx.stroke(); }
  // columna roja
  const top = lerp(L / 2 - 120, -L / 2 + 110, k) + Math.sin(t * 3) * 3 * k; ctx.fillStyle = M.malo; rr(ctx, -13, top, 26, L / 2 - 60 - top, 13); ctx.fill();
  ctx.beginPath(); ctx.arc(0, L / 2 - 60, 54, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.arc(-18, L / 2 - 78, 14, 0, 7); ctx.fill();
  // brillo del vidrio
  ctx.fillStyle = 'rgba(255,255,255,.45)'; rr(ctx, -R + 10, -L / 2 + 30, 10, L - 200, 5); ctx.fill();
  ctx.restore();
  // ondas de calor
  ctx.strokeStyle = rgba(M.malo, .5 * k); ctx.lineWidth = 7; ctx.lineCap = 'round'; for (let j = 0; j < 3; j++) { const x0 = 160 + j * 60; ctx.beginPath(); for (let y = -220; y < -40; y += 6) { const x = x0 + Math.sin(y * .05 + t * 6 + j) * 12; y === -220 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); } ctx.stroke(); }
}

// lupa que agranda de verdad lo que tiene debajo: dibuja el objeto otra vez, ampliado, dentro del vidrio
export function lupaSobre(ctx, o, base, lx, ly, R = 190, aum = 1.75) {
  ctx.save(); ctx.beginPath(); ctx.arc(lx, ly, R, 0, 7); ctx.clip(); ctx.fillStyle = '#0b0d12'; ctx.fillRect(lx - R, ly - R, R * 2, R * 2);
  ctx.translate(lx, ly); ctx.scale(aum, aum); ctx.translate(-lx, -ly); const ZR = ZREF; if (ZR) ZREF = ZR * aum; SIN_REG = true; base(); SIN_REG = false; ZREF = ZR; ctx.restore();
  ctx.save(); const gv = ctx.createRadialGradient(lx - R * .3, ly - R * .3, R * .1, lx, ly, R); gv.addColorStop(0, 'rgba(255,255,255,.18)'); gv.addColorStop(.8, 'rgba(255,255,255,0)'); gv.addColorStop(1, 'rgba(0,0,0,.25)'); ctx.fillStyle = gv; ctx.beginPath(); ctx.arc(lx, ly, R, 0, 7); ctx.fill();
  sombra(ctx, 'rgba(0,0,0,.45)', 30, 14); ctx.strokeStyle = '#26282d'; ctx.lineWidth = 30; ctx.lineCap = 'round'; const a = .9; ctx.beginPath(); ctx.moveTo(lx + Math.cos(a) * (R + 18), ly + Math.sin(a) * (R + 18)); ctx.lineTo(lx + Math.cos(a) * (R + 230), ly + Math.sin(a) * (R + 230)); ctx.stroke();
  ctx.strokeStyle = o.M.acc; ctx.lineWidth = 22; ctx.beginPath(); ctx.arc(lx, ly, R, 0, 7); ctx.stroke(); sinSombra(ctx);
  ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(lx, ly, R - 18, 3.6, 4.6); ctx.stroke(); ctx.restore();
}
