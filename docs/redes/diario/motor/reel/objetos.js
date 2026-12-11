// Objetos protagonistas de los planos «objeto» y «documento», dibujados a mano en Canvas (sin fotos ni marcas reales).
// Todos se dibujan centrados en el origen, para un cuadro de ~760 px de ancho. o: {t, k (0..1 entrada), M, textos, foco}
import {rr, sh, rgba, clamp, eOut, eBack, lerp, ajustar, registrarCtx, sombra, sinSombra} from './base.js';
const registrar = () => {};

const ft = (M, w = 800, s = 40) => `${w} ${s}px "${M.fs}"`;

// texto prolijo dentro de un objeto (registrado para la revisión)
function texto(ctx, M, txt, x, y, maxW, tam, peso = 800, col = '#1a1a1a', lineas = 2, alin = 'left', fuente) {
  const f = fuente || M.fs; const {s, lineas: L} = ajustar(ctx, M.mayus ? txt.toUpperCase() : txt, f, peso, maxW, lineas, tam, Math.min(tam, 22));
  ctx.font = `${peso} ${s}px "${f}"`; ctx.fillStyle = col; ctx.textAlign = alin; ctx.textBaseline = 'alphabetic';
  L.forEach((l, i) => ctx.fillText(l, x, y + i * s * 1.15)); return s * 1.15 * L.length;
}

export function celular(ctx, o) {
  const {M, t} = o; const W = 480, H = 900;
  sombra(ctx, 'rgba(0,0,0,.55)', 70, 40); ctx.fillStyle = '#0d0f13'; rr(ctx, -W / 2, -H / 2, W, H, 62); ctx.fill(); sinSombra(ctx);
  ctx.strokeStyle = '#3a3f48'; ctx.lineWidth = 5; rr(ctx, -W / 2 + 3, -H / 2 + 3, W - 6, H - 6, 60); ctx.stroke();
  // pantalla bloqueada con la notificación (el golpe del gancho)
  const g = ctx.createLinearGradient(0, -H / 2, 0, H / 2); g.addColorStop(0, sh(M.base, -.1)); g.addColorStop(1, sh(M.fondo, -.2));
  ctx.fillStyle = g; rr(ctx, -W / 2 + 16, -H / 2 + 16, W - 32, H - 32, 48); ctx.fill();
  ctx.save(); rr(ctx, -W / 2 + 16, -H / 2 + 16, W - 32, H - 32, 48); ctx.clip();
  ctx.fillStyle = rgba(M.acc, .18); ctx.beginPath(); ctx.arc(120, -260, 260, 0, 7); ctx.fill();
  ctx.fillStyle = '#000'; rr(ctx, -60, -H / 2 + 30, 120, 34, 17); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.font = `300 96px "${M.fs}"`; ctx.textAlign = 'center'; ctx.fillText(o.hora || '22:47', 0, -200);
  ctx.font = ft(M, 600, 26); ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillText(o.fecha || 'jueves', 0, -150);
  const notis = o.notis || ['Aviso'];
  let yAcum = -110;
  notis.forEach((n, i) => { const kk = eOut(clamp((o.k * 1.4 - i * .3), 0, 1));
    const aj = ajustar(ctx, M.mayus ? n.toUpperCase() : n, M.fs, 800, W - 108, 3, 46, 34); const ch = 84 + aj.lineas.length * aj.s * 1.15; const y0 = yAcum; yAcum += ch + 18;
    if (kk <= 0) return; const y = y0 + (1 - kk) * 60;
    ctx.globalAlpha = kk; ctx.fillStyle = 'rgba(245,245,248,.95)'; rr(ctx, -W / 2 + 28, y, W - 56, ch, 26); ctx.fill();
    ctx.fillStyle = i === 0 ? M.malo : M.acc; rr(ctx, -W / 2 + 52, y + 20, 44, 44, 12); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '800 28px "Manrope"'; ctx.fillText('!', -W / 2 + 74, y + 53);
    ctx.textAlign = 'left'; ctx.fillStyle = '#6a6a72'; ctx.font = '700 19px "Manrope"'; ctx.fillText((o.app || 'AVISO').toUpperCase() + ' · ahora', -W / 2 + 108, y + 36);
    texto(ctx, M, n, -W / 2 + 50, y + 70 + aj.s * .85, W - 108, 46, 800, '#111', 3); registrarCtx(ctx, 'objeto', -W / 2 + 28, y, W - 56, ch, n); ctx.textAlign = 'center'; ctx.globalAlpha = 1; });
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,.07)'; ctx.beginPath(); ctx.moveTo(-W / 2, -H / 2); ctx.lineTo(W / 2 - 120, -H / 2); ctx.lineTo(-W / 2, H / 2 - 200); ctx.fill();
}

// papel: telegrama, contrato, recibo, formulario, carta, folleto, cartilla. o.resaltar: índice de línea, o.kRes 0..1
export function papel(ctx, o) {
  const {M} = o; const W = 700, H = 940; const tipo = o.tipo || 'documento';
  ctx.save(); ctx.rotate(o.rot ?? -.035);
  sombra(ctx, 'rgba(0,0,0,.5)', 60, 30); ctx.fillStyle = tipo === 'telegrama' ? '#f1ead2' : '#f8f5ee'; ctx.fillRect(-W / 2, -H / 2, W, H); sinSombra(ctx);
  const gr = ctx.createLinearGradient(-W / 2, -H / 2, W / 2, H / 2); gr.addColorStop(0, 'rgba(255,255,255,.25)'); gr.addColorStop(1, 'rgba(120,100,70,.12)'); ctx.fillStyle = gr; ctx.fillRect(-W / 2, -H / 2, W, H);
  // encabezado
  const cab = o.titulo || {telegrama: 'TELEGRAMA', recibo: 'RECIBO DE SUELDO', contrato: 'CONTRATO', formulario: 'FORMULARIO', folleto: 'PLAN 0 KM', cartilla: 'CARTILLA', carta: 'AVISO'}[tipo] || 'DOCUMENTO';
  ctx.fillStyle = tipo === 'telegrama' ? '#2d3f7a' : sh(M.base, -.1); ctx.fillRect(-W / 2, -H / 2, W, 120);
  texto(ctx, M, cab, -W / 2 + 46, -H / 2 + 80, W - 92, 54, 800, '#fff', 1); registrarCtx(ctx, 'objeto', -W / 2, -H / 2, W, 120, cab);
  // renglones con texto real (lo que dice la escena) y líneas de relleno
  const L = o.lineas || []; let y = -H / 2 + 200;
  for (let i = 0; i < 9; i++) { const real = L[i];
    if (o.resaltar === i && real) { const w = Math.min(W - 92, ctx.measureText ? 610 : 610); ctx.fillStyle = rgba('#f5d90a', .7); ctx.fillRect(-W / 2 + 36, y - 46, (w + 16) * clamp(o.kRes ?? 1, 0, 1), 62); }
    if (real) { const h = texto(ctx, M, real, -W / 2 + 46, y, W - 92, 50, i === o.resaltar ? 800 : 600, '#23201b', 1); registrarCtx(ctx, 'objeto', -W / 2 + 46, y - 34, W - 92, h, real); }
    else { ctx.fillStyle = 'rgba(60,50,40,.16)'; ctx.fillRect(-W / 2 + 46, y - 18, (W - 92) * (.55 + ((i * 37) % 40) / 100), 14); }
    y += 96; }
  ctx.strokeStyle = 'rgba(40,30,20,.5)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(W / 2 - 300, H / 2 - 90); ctx.bezierCurveTo(W / 2 - 250, H / 2 - 140, W / 2 - 200, H / 2 - 60, W / 2 - 80, H / 2 - 110); ctx.stroke();
  ctx.restore();
}

// sello de la marca que cae y golpea
export function sello(ctx, o) {
  const {M, k} = o; if (k <= 0) return; const caida = 1 - eOut(clamp(k * 3, 0, 1)); const s = 1 + caida * 1.6; const a = clamp(k * 3, 0, 1);
  ctx.save(); ctx.rotate(-.16); ctx.scale(s, s); ctx.globalAlpha = a; sombra(ctx, 'rgba(0,0,0,.35)', 10, 4);
  const c = M.mayus ? M.acc : (M === undefined ? '#c33' : (o.color || M.acc)); ctx.strokeStyle = c; ctx.fillStyle = c; ctx.lineWidth = 12;
  const txt = o.texto || 'OJO'; ctx.font = `900 92px "${M.ft}"`; const w = Math.max(320, ctx.measureText(txt).width + 90);
  rr(ctx, -w / 2, -80, w, 160, 26); ctx.stroke(); ctx.lineWidth = 4; rr(ctx, -w / 2 + 16, -64, w - 32, 128, 18); ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, 0, 6); registrarCtx(ctx, 'objeto', -w / 2, -80, w, 160, txt);
  ctx.restore(); ctx.globalAlpha = 1; ctx.textBaseline = 'alphabetic';
}

// ticket que se imprime renglón por renglón (sin montos inventados)
export function ticket(ctx, o) {
  const {M} = o; const W = 740; const L = o.lineas || ['PRECIO DE LISTA']; const n = L.length; const H = 230 + n * 100;
  const sale = clamp(o.k * 1.15, 0, 1); const vis = H * sale;
  ctx.save(); ctx.fillStyle = '#1b1e24'; rr(ctx, -W / 2 - 50, -H / 2 - 70, W + 100, 90, 24); ctx.fill(); ctx.fillStyle = '#0a0b0e'; ctx.fillRect(-W / 2 - 10, -H / 2 - 22, W + 20, 12);
  ctx.beginPath(); ctx.rect(-W / 2 - 20, -H / 2 - 16, W + 40, vis + 30); ctx.clip();
  sombra(ctx, 'rgba(0,0,0,.45)', 40, 20); ctx.fillStyle = '#fbfaf6'; ctx.beginPath(); ctx.moveTo(-W / 2, -H / 2 - 16); ctx.lineTo(W / 2, -H / 2 - 16); ctx.lineTo(W / 2, H / 2 - 16);
  for (let i = 0; i <= 14; i++) ctx.lineTo(W / 2 - i * W / 14, H / 2 - 16 + (i % 2 ? 16 : 0)); ctx.closePath(); ctx.fill(); sinSombra(ctx);
  ctx.fillStyle = '#222'; ctx.font = `800 28px "${M.fs}"`; ctx.textAlign = 'center'; ctx.fillText('— — — — — — — — — —', 0, -H / 2 + 40);
  L.forEach((l, i) => { const y = -H / 2 + 125 + i * 100; const ult = i === n - 1 && n > 1 && o.total !== false; const kd = ult ? clamp(o.kTotal ?? 1, 0, 1) : 1;
    if (ult) { ctx.save(); ctx.translate(0, y - 14); const sc = 1 + (1 - eBack(kd)) * .5 + (o.duele || 0) * Math.sin(o.t * 40) * .02; ctx.scale(sc, sc); ctx.translate(0, -(y - 14));
      ctx.fillStyle = o.duele ? M.malo : M.acc; ctx.fillRect(-W / 2 + 26, y - 58, W - 52, 86); }
    texto(ctx, M, l, -W / 2 + 50, y, W - 110, ult ? 58 : 54, 800, ult ? '#fff' : '#1b1b1b', 1); if (ult) ctx.restore();
    if (!ult) { ctx.fillStyle = '#1b1b1b'; ctx.font = `800 34px "${M.fs}"`; ctx.textAlign = 'right'; ctx.fillText('+', W / 2 - 50, y); ctx.textAlign = 'left'; }
    registrarCtx(ctx, 'objeto', -W / 2 + 30, y - 40, W - 60, 50, l); });
  ctx.restore();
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
  ctx.fillStyle = o.M.acc; ctx.fillRect(220, -190, 100, 120); texto(ctx, o.M, o.titulo || 'AVISO IMPORTANTE', -310, 150, 520, 38, 800, '#333', 1); ctx.restore(); }

// elige y dibuja. Devuelve el «foco» (punto donde la cámara hace el primer plano), en coordenadas del objeto.
export function dibujarObjeto(ctx, tipo, o) {
  const t = (tipo || '').toLowerCase();
  if (/calendario|fecha|agenda/.test(t)) { calendario(ctx, o); return [0, 0]; }
  if (/credencial|tarjeta/.test(t)) { credencial(ctx, o); return [0, 0]; }
  if (/grafico|gráfico|contador|monitor|pantalla|pizarra|cartel|numero|número|barra|termometro|termómetro/.test(t)) { monitor(ctx, o); return [0, 0]; }
  if (/lista|checklist|pasos/.test(t)) { lista(ctx, o); return [0, 0]; }
  if (/celular|whatsapp|notific|telefono|teléfono|mensaje/.test(t)) { celular(ctx, o); return [0, 0]; }
  if (/ticket|presupuesto|cuenta/.test(t)) { ticket(ctx, o); return [0, 120]; }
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
  ctx.fillStyle = '#fff'; ctx.font = `900 64px "${M.ft}"`; ctx.textAlign = 'center'; ctx.fillText(mes, 0, -H / 2 + 96); registrarCtx(ctx, 'objeto', -W / 2, -H / 2, W, 140, mes);
  const c0 = 4; for (let d = 1; d <= 31; d++) { const k = d - 1 + c0; const cx = -W / 2 + 60 + (k % 7) * 87, cy = -H / 2 + 220 + Math.floor(k / 7) * 92;
    const marc = dias.includes(d) || (dias.length === 2 && d >= dias[0] && d <= dias[1]);
    if (marc) { const kk = eOut(clamp((o.k ?? 1) * 1.6 - (d - (dias[0] || d)) * .04, 0, 1)); ctx.fillStyle = rgba(M.acc, .95); ctx.beginPath(); ctx.arc(cx, cy - 16, 38 * kk, 0, 7); ctx.fill(); }
    ctx.fillStyle = marc ? '#fff' : '#3a3530'; ctx.font = `${marc ? 900 : 700} 40px "${M.fs}"`; ctx.fillText(String(d), cx, cy); }
  ctx.textAlign = 'left';
}
// credencial plástica de la cobertura (sin marca real)
export function credencial(ctx, o) {
  const {M} = o; const W = 680, H = 430; ctx.save(); ctx.rotate(-.06 + Math.sin(o.t * 1.3) * .03);
  sombra(ctx, 'rgba(0,0,0,.5)', 60, 30); const g = ctx.createLinearGradient(-W / 2, -H / 2, W / 2, H / 2); g.addColorStop(0, sh(M.acc, .2)); g.addColorStop(1, sh(M.base, -.1));
  ctx.fillStyle = g; rr(ctx, -W / 2, -H / 2, W, H, 34); ctx.fill(); sinSombra(ctx);
  ctx.fillStyle = '#e8c46a'; rr(ctx, -W / 2 + 50, -60, 90, 70, 12); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 2; for (let i = 1; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-W / 2 + 50, -60 + i * 23); ctx.lineTo(-W / 2 + 140, -60 + i * 23); ctx.stroke(); }
  ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.font = `800 52px "${M.fs}"`; ctx.fillText(o.titulo || 'CREDENCIAL', -W / 2 + 50, -H / 2 + 80); registrarCtx(ctx, 'objeto', -W / 2 + 50, -H / 2 + 40, 400, 50, 'credencial');
  const datos = (o.lineas || []).slice(0, 2);
  if (datos.length) datos.forEach((d, i) => { texto(ctx, M, d, -W / 2 + 170, -12 + i * 74, W - 220, 52, 800, i === datos.length - 1 && o.malo ? '#ffd2c8' : '#fff', 1); registrarCtx(ctx, 'objeto', -W / 2 + 170, -56 + i * 74, W - 220, 60, d); });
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
    registrarCtx(ctx, 'objeto', -300, -110, 600, 200, String(o.numero)); if (o.de) { ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.font = `700 52px "${M.fs}"`; ctx.fillText(`de ${o.de}`, 0, 170); } }
  else { const {s, lineas} = ajustar(ctx, (o.frase || '').toUpperCase(), M.ft, 900, W - 140, 3, 120, 50); ctx.font = `900 ${s}px "${M.ft}"`; ctx.fillStyle = '#fff';
    lineas.forEach((l, i) => ctx.fillText(l, 0, -((lineas.length - 1) * s * .55) + i * s * 1.1 + s * .35)); registrarCtx(ctx, 'objeto', -W / 2 + 70, -s * lineas.length * .6, W - 140, s * lineas.length * 1.1, o.frase || ''); }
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
    texto(ctx, M, l.charAt(0).toUpperCase() + l.slice(1), -W / 2 + 140, y, W - 180, 52, 800, '#23201b', 1); registrarCtx(ctx, 'objeto', -W / 2 + 140, y - 52, W - 180, 60, l); });
  ctx.restore();
}
