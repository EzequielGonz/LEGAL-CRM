// Personaje animado expresivo (dibujo propio, sin caras reales).
// v3 (11/12): oficio de animación. Todo se calcula en función del tiempo (sin estado entre cuadros), así que el
// seguimiento y la superposición salen de mirar la pose un instante antes (t − δ):
//  · anticipación y rebote al cambiar de gesto, con la mano que viaja en arco;
//  · transición suave de una expresión a la otra (la cara no salta de golpe);
//  · respiración según la emoción (suspiro en el alivio), balanceo del peso y cabeza que compensa;
//  · parpadeos irregulares (a veces dobles) y un parpadeo al cambiar de emoción; mirada por sacadas;
//  · compás del habla: las palabras de énfasis levantan las cejas, asientan la cabeza y golpean la mano;
//  · boca por visemas (vocales) con mandíbula que baja, dientes y labios; m/b/p cierran, f/v muerden;
//  · pelo y ropa que siguen a la cabeza y al cuerpo con retraso; estirar y encoger medido en el salto;
//  · contorno propio, manos con pulgar y dedos, brazos que se afinan, sombra de contacto.
import {clamp, lerp, sh, rgba, ruido, hash, rng, eOut, eIO} from './base.js';

const PIELES = ['#f1c7a5', '#e3b08a', '#c98e6b', '#a86e4c', '#7d4f35'];
const PELOS = ['#1d1512', '#2f2119', '#4a3020', '#6b4528', '#8a5a2b', '#b07a3a'];

// Expresiones: cejas (subida del lado interno, altura), ojos (apertura, párpado), boca (curva, apertura, ancho)
const EXP = {
  neutro:      {ci: .15, cy: 0, ojo: 1, parp: .2, bc: .12, ab: 0, an: .92, rubor: 0, cab: 0, feliz: 0, inf: 0},
  dolor:       {ci: 1.7, cy: 7, ojo: .78, parp: .45, bc: -.85, ab: .22, an: 1.12, rubor: .35, cab: -7, feliz: 0, inf: .5},
  preocupado:  {ci: 1.5, cy: 4, ojo: 1.08, parp: .22, bc: -.55, ab: .08, an: .78, rubor: 0, cab: -5, feliz: 0, inf: .15},
  enojado:     {ci: -1.15, cy: 6, ojo: .86, parp: .42, bc: -.7, ab: .32, an: 1.08, rubor: 1, cab: 3, feliz: 0, inf: .3},
  sorprendido: {ci: .55, cy: -16, ojo: 1.34, parp: 0, bc: 0, ab: .85, an: .58, rubor: 0, cab: -2, feliz: 0, inf: 0},
  aliviado:    {ci: .45, cy: -4, ojo: 1, parp: .1, bc: .95, ab: .12, an: 1.1, rubor: .45, cab: 6, feliz: 1, inf: .45},
};
// Gestos: destino de cada mano en coordenadas del cuerpo (origen en la base del cuello). Poses pensadas para leerse
// en silueta: las manos se separan del torso.
const GESTO = {
  neutro: {R: [-182, 430], L: [182, 430]},
  preocupado: {R: [-108, -262], L: [150, 410]},
  enojado: {R: [-176, 196], L: [176, 196], puno: true},
  sorprendido: {R: [-228, -150], L: [228, -150], abierta: true},
  aliviado: {R: [-26, 150], L: [182, 430], abierta: true},
  dolor: {R: [-92, 322], L: [150, 410], puno: true},
};
// respiraciones por minuto según la emoción
const RESP = {neutro: 15, preocupado: 26, dolor: 30, enojado: 28, sorprendido: 22, aliviado: 12};

export function aspectoDe(a = {}) {
  const r = rng(hash(a.semilla || 'x'));
  const mujer = a.genero === 'f';
  const edad = a.edad || 35;
  const piel = a.piel ? PIELES[clamp(a.piel, 0, 4)] : PIELES[Math.floor(r() * 4)];
  let pelo = PELOS[Math.floor(r() * PELOS.length)]; if (edad >= 58) pelo = edad >= 68 ? '#d9d6d0' : '#9c958c';
  const peinado = a.peinado || (mujer ? ['largo', 'rodete', 'colita', 'rulos'][Math.floor(r() * 4)] : (edad >= 60 ? 'pelado' : ['corto', 'corto', 'rulos', 'corto'][Math.floor(r() * 4)]));
  return {mujer, edad, piel, pelo, peinado, ropa: a.ropa || 'remera', color: a.color || '#3a5a8c', barba: a.barba ?? (!mujer && r() < .35 && edad > 22),
    anteojos: a.anteojos ?? (edad >= 52 || r() < .15), ojos: ['#3b2618', '#2a1a10', '#4a6a3a', '#3a5070'][Math.floor(r() * 4)], semilla: hash(a.semilla || 'x')};
}

function ik(S, T, a, b, lado) {
  const dx = T[0] - S[0], dy = T[1] - S[1]; let d = Math.hypot(dx, dy); d = clamp(d, 20, a + b - 2);
  const ang = Math.atan2(dy, dx); const c = (a * a + d * d - b * b) / (2 * a * d); const off = Math.acos(clamp(c, -1, 1));
  const E1 = [S[0] + Math.cos(ang + off) * a, S[1] + Math.sin(ang + off) * a], E2 = [S[0] + Math.cos(ang - off) * a, S[1] + Math.sin(ang - off) * a];
  const E = (E1[0] * lado > E2[0] * lado) ? E1 : E2;
  const k = d / Math.hypot(dx, dy) || 1; return [E, [S[0] + dx * Math.min(1, k), S[1] + dy * Math.min(1, k)]];
}

// anticipación (retrocede un poco), acción y rebote que se asienta: 0 → −0,1 → 1,07 → 1
const anticipa = k => { k = clamp(k); const a = .17; if (k < a) return -.1 * Math.sin(k / a * Math.PI / 2);
  const x = (k - a) / (1 - a); const c1 = 1.25, c3 = c1 + 1; return lerp(-.1, 1, 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2)); };
// recorrido en arco entre dos puntos (las manos no van en línea recta)
function arco(A, B, k, sentido = 1) { const dx = B[0] - A[0], dy = B[1] - A[1]; const d = Math.hypot(dx, dy) || 1; const b = Math.sin(Math.PI * clamp(k, 0, 1)) * d * .22 * sentido;
  return [lerp(A[0], B[0], k) - dy / d * b, lerp(A[1], B[1], k) + dx / d * b]; }

export function crearPersonaje(asp) {
  const A = aspectoDe(asp); const P = A.piel; const R = rng(A.semilla); const fase = R() * 10;
  const ropa = A.ropa, col = A.color;
  const linea = c => rgba(sh(c, -.62), .85);           // contorno: el color propio, oscurecido (nunca negro puro)
  const mezclaExp = (a, b, k) => { const x = EXP[a] || EXP.neutro, y = EXP[b] || EXP.neutro; const o = {}; for (const key in x) o[key] = lerp(x[key], y[key], k); return o; };

  // parpadeos: intervalos irregulares de 1,6 a 5 s, a veces dobles (semilla propia del personaje)
  const PARP = []; { const r = rng(A.semilla ^ 0x5bd1e995); let tt = .3 + r() * 1.6; while (tt < 240) { PARP.push(tt); if (r() < .2) PARP.push(tt + .26); tt += 1.6 + r() * 3.4; } }
  const parpEn = t => { let v = 0; let lo = 0, hi = PARP.length; while (lo < hi) { const m = (lo + hi) >> 1; if (PARP[m] < t - .25) lo = m + 1; else hi = m; }
    for (let i = lo; i < PARP.length && PARP[i] <= t; i++) { const d = t - PARP[i]; if (d < .2) v = Math.max(v, d < .055 ? d / .055 : d < .085 ? 1 : 1 - (d - .085) / .115); } return v; };
  // mirada por sacadas: la vista salta y se queda (no flota)
  const MIRA = []; { const r = rng(A.semilla ^ 0x27d4eb2f); let tt = 0; while (tt < 240) { MIRA.push([tt, r() * 2 - 1, r() * 2 - 1, r()]); tt += .45 + r() * 1.7; } }
  const objetivoMira = (i, habla, prop) => { const m = MIRA[i]; if (!m) return [0, 0];
    if (habla) return m[3] < .75 ? [m[1] * .18, m[2] * .1] : [m[1] * .6, m[2] * .25];  // hablando, casi siempre a cámara
    if (prop && m[3] < .4) return [.55, .75];                                           // mira lo que tiene en la mano
    return [m[1] * .55, m[2] * .3 + .05]; };
  const miraEn = (t, habla, prop) => { let lo = 0, hi = MIRA.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (MIRA[m][0] <= t) lo = m; else hi = m - 1; }
    const a = objetivoMira(lo - 1, habla, prop), b = objetivoMira(lo, habla, prop); const k = eOut(clamp((t - MIRA[lo][0]) / .07, 0, 1)); return [lerp(a[0], b[0], k), lerp(a[1], b[1], k)]; };

  function peloAtras(ctx, lag) {
    ctx.fillStyle = sh(A.pelo, -.12); ctx.strokeStyle = linea(A.pelo); ctx.lineWidth = 4;
    if (A.peinado === 'largo' || A.peinado === 'colita') {
      ctx.save(); ctx.translate(0, -250); ctx.rotate(lag * 1.4); ctx.translate(0, 250);
      ctx.beginPath(); ctx.moveTo(-112, -170); ctx.bezierCurveTo(-135, -310, 135, -310, 112, -170);
      const lb = A.peinado === 'largo' ? 70 : -40; const sw = lag * 140; ctx.lineTo(122 + sw, lb); ctx.bezierCurveTo(70 + sw, lb + 34, -70 + sw, lb + 34, -122 + sw, lb); ctx.closePath(); ctx.fill(); ctx.stroke();
      if (A.peinado === 'colita') { // cola de caballo: péndulo que sigue a la cabeza con retraso
        ctx.translate(0, -262); ctx.rotate(lag * 3 + Math.sin(lag * 9) * .05); ctx.fillStyle = sh(A.pelo, -.08); ctx.beginPath(); ctx.moveTo(-22, 0);
        ctx.bezierCurveTo(-58, 60, -40, 150, 6, 196); ctx.bezierCurveTo(30, 150, 48, 60, 22, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = sh(col, .1); ctx.beginPath(); ctx.ellipse(0, 4, 26, 12, 0, 0, 7); ctx.fill(); }
      ctx.restore(); }
    if (A.peinado === 'rodete') { ctx.save(); ctx.translate(lag * 30, 0); ctx.beginPath(); ctx.arc(0, -292, 42, 0, 7); ctx.fill(); ctx.stroke(); ctx.restore(); }
    if (A.peinado === 'rulos') { ctx.save(); ctx.translate(0, -170); ctx.rotate(lag * .8); ctx.translate(0, 170);
      for (let i = 0; i < 16; i++) { const a = Math.PI * (1.02 + i / 15 * .96); ctx.beginPath(); ctx.arc(Math.cos(a) * 112, -170 + Math.sin(a) * 118 + (A.mujer ? 0 : 6), A.mujer ? 34 : 26, 0, 7); ctx.fill(); }
      if (A.mujer) for (const s of [-1, 1]) for (let j = 0; j < 4; j++) { ctx.beginPath(); ctx.arc(s * (112 + (j % 2) * 8) + lag * 40 * (j / 3), -150 + j * 42, 32, 0, 7); ctx.fill(); } ctx.restore(); }
  }

  function cara(ctx, o) {
    const {ex, t, habla, mira, luz, beat, parp} = o;
    // boca primero: la mandíbula baja con la abertura
    const vis = o.vis;
    const ab = vis ? clamp(Math.max(ex.ab * .45, vis[0] * (o.emo === 'sorprendido' ? .75 : 1)), 0, 1.1) : clamp(ex.ab + habla * (o.emo === 'sorprendido' ? .2 : o.emo === 'aliviado' ? .62 : .5), 0, 1.1);
    const jaw = ab * 11;
    // orejas
    ctx.fillStyle = sh(P, -.06); ctx.strokeStyle = linea(P); ctx.lineWidth = 3.5;
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * 94, -158, 17, 25, 0, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = rgba(sh(P, -.3), .5); ctx.beginPath(); ctx.ellipse(s * 96, -156, 7, 13, 0, 0, 7); ctx.fill(); ctx.fillStyle = sh(P, -.06); }
    // cara (el mentón sigue a la mandíbula)
    const forma = () => { ctx.beginPath(); ctx.moveTo(0, -275); ctx.bezierCurveTo(58, -275, 96, -236, 96, -172); ctx.bezierCurveTo(96, -110, 62, -58 + jaw * .7, 0, -55 + jaw);
      ctx.bezierCurveTo(-62, -58 + jaw * .7, -96, -110, -96, -172); ctx.bezierCurveTo(-96, -236, -58, -275, 0, -275); };
    const g = ctx.createRadialGradient(luz * 40, -205, 20, 0, -165, 135); g.addColorStop(0, sh(P, .1)); g.addColorStop(.6, P); g.addColorStop(1, sh(P, -.16));
    ctx.fillStyle = g; forma(); ctx.fill();
    // sombra del lado opuesto a la luz y sombra bajo el pelo
    ctx.save(); forma(); ctx.clip(); ctx.fillStyle = rgba(sh(P, -.35), .22); ctx.beginPath(); ctx.ellipse(-luz * 95, -150, 60, 140, 0, 0, 7); ctx.fill();
    ctx.fillStyle = rgba(sh(P, -.4), .16); ctx.beginPath(); ctx.ellipse(0, -232, 100, 30, 0, 0, 7); ctx.fill(); ctx.restore();
    forma(); ctx.strokeStyle = linea(P); ctx.lineWidth = 4; ctx.stroke();
    // rubor (enojo: rojo fuerte; alivio: cálido)
    if (ex.rubor > .02) { const enojo = (o.emo === 'enojado'); for (const s of [-1, 1]) { const rg = ctx.createRadialGradient(s * 52, -128, 2, s * 52, -128, 40);
      rg.addColorStop(0, rgba(enojo ? '#e0302a' : '#ff8a7a', .5 * ex.rubor)); rg.addColorStop(1, rgba('#ff8a7a', 0)); ctx.fillStyle = rg; ctx.fillRect(s * 52 - 45, -175, 90, 90); }
      if (enojo) { ctx.fillStyle = rgba('#d8262a', .16 * ex.rubor); ctx.beginPath(); ctx.ellipse(0, -215, 80, 50, 0, 0, 7); ctx.fill(); } }
    if (A.barba) { ctx.fillStyle = rgba(A.pelo, .92); ctx.beginPath(); ctx.moveTo(-92, -165); ctx.bezierCurveTo(-90, -95, -55, -50 + jaw * .8, 0, -48 + jaw); ctx.bezierCurveTo(55, -50 + jaw * .8, 90, -95, 92, -165);
      ctx.bezierCurveTo(80, -120, 55, -100 + jaw * .5, 30, -104 + jaw * .4); ctx.bezierCurveTo(12, -112, -12, -112, -30, -104 + jaw * .4); ctx.bezierCurveTo(-55, -100 + jaw * .5, -80, -120, -92, -165); ctx.fill();
      ctx.strokeStyle = rgba(sh(A.pelo, .3), .25); ctx.lineWidth = 2.5; for (let i = 0; i < 9; i++) { const x = -70 + i * 17.5; ctx.beginPath(); ctx.moveTo(x, -118 + Math.abs(x) * .3); ctx.lineTo(x * .92, -100 + Math.abs(x) * .25 + jaw * .6); ctx.stroke(); } }
    // ojos
    const oy = -168, ox = 37;
    for (const s of [-1, 1]) {
      ctx.save(); ctx.translate(s * ox, oy);
      if (ex.feliz > .5 && o.emo === 'aliviado') { ctx.strokeStyle = '#2a1712'; ctx.lineWidth = 6.5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(0, 8 + parp * 3, 16, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
        ctx.strokeStyle = rgba(sh(P, -.35), .5); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 18, 14, Math.PI * .2, Math.PI * .8); ctx.stroke(); ctx.restore(); continue; }
      const ry = 21 * ex.ojo, rx = 17.5 * (ex.ojo > 1.2 ? 1.08 : 1);
      ctx.fillStyle = '#fbf7f1'; ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, 7); ctx.fill();
      ctx.save(); ctx.clip(); const mx = mira[0] * 7, my = mira[1] * 6;
      ctx.fillStyle = A.ojos; ctx.beginPath(); ctx.arc(mx, my + 2, 11.5, 0, 7); ctx.fill(); ctx.fillStyle = '#0b0705'; ctx.beginPath(); ctx.arc(mx, my + 2, ex.ojo > 1.2 ? 5 : 6.5, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.beginPath(); ctx.arc(mx + 4, my - 3, 3.6, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(mx - 3.5, my + 5, 1.6, 0, 7); ctx.fill();
      // sombra del párpado sobre el ojo
      ctx.fillStyle = 'rgba(60,30,20,.16)'; ctx.fillRect(-rx, -ry, rx * 2, 7);
      // párpado superior inclinado según la emoción; el inferior sube en el dolor y en la sonrisa
      const p = clamp(ex.parp + parp * (1 - ex.parp), 0, 1); const incl = (o.emo === 'enojado' ? 1 : (o.emo === 'preocupado' || o.emo === 'dolor') ? -1 : 0) * s * 10 * o.kEmo;
      ctx.fillStyle = sh(P, -.05); ctx.beginPath(); ctx.moveTo(-rx - 4, -ry - 4); ctx.lineTo(rx + 4, -ry - 4); ctx.lineTo(rx + 4, -ry + p * 2 * ry - incl); ctx.lineTo(-rx - 4, -ry + p * 2 * ry + incl); ctx.closePath(); ctx.fill();
      if (ex.inf > .02) { ctx.beginPath(); ctx.moveTo(-rx - 4, ry + 4); ctx.lineTo(rx + 4, ry + 4); ctx.lineTo(rx + 4, ry - ex.inf * ry * .7); ctx.quadraticCurveTo(0, ry - ex.inf * ry * 1.1, -rx - 4, ry - ex.inf * ry * .7); ctx.fill(); }
      ctx.strokeStyle = '#21140f'; ctx.lineWidth = 3.6; ctx.beginPath(); ctx.moveTo(-rx - 2, -ry + p * 2 * ry + incl); ctx.lineTo(rx + 2, -ry + p * 2 * ry - incl); ctx.stroke();
      ctx.restore(); ctx.strokeStyle = 'rgba(40,22,16,.6)'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, 7); ctx.stroke();
      // pestañas sobre el párpado
      ctx.strokeStyle = '#21140f'; ctx.lineWidth = 3; ctx.lineCap = 'round'; const yp = -ry + p * 2 * ry; ctx.beginPath(); ctx.moveTo(s * rx * .9, yp - incl * s * .9); ctx.lineTo(s * (rx + 6), yp - 5 - incl * s); ctx.stroke();
      ctx.restore();
    }
    // cejas: la emoción más el "flash" de las palabras de énfasis; bajan un poco al parpadear
    ctx.strokeStyle = sh(A.pelo === '#d9d6d0' ? '#8a8580' : A.pelo, -.15); ctx.lineWidth = 11; ctx.lineCap = 'round';
    const flash = beat * (o.emo === 'enojado' ? -4 : 9);
    for (const s of [-1, 1]) { const yb = oy - 40 + ex.cy - flash + parp * 3; const asim = o.emo === 'preocupado' && s > 0 ? -3 : 0; const yi = yb - ex.ci * 12 + asim, yo = yb + ex.ci * 6;
      ctx.beginPath(); ctx.moveTo(s * 15, yi); ctx.quadraticCurveTo(s * 38, Math.min(yi, yo) - 9, s * 60, yo); ctx.stroke(); }
    // arrugas de expresión (entrecejo) en dolor, preocupación y enojo
    if (Math.abs(ex.ci) > .9) { ctx.strokeStyle = rgba(sh(P, -.4), .45 * clamp(Math.abs(ex.ci) - .9, 0, 1)); ctx.lineWidth = 3; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * 6, oy - 34); ctx.quadraticCurveTo(s * 3, oy - 24, s * 6, oy - 16); ctx.stroke(); } }
    // nariz
    ctx.fillStyle = rgba(sh(P, -.3), .5); ctx.beginPath(); ctx.ellipse(luz * -3, -128, 12, 8, 0, 0, 7); ctx.fill();
    ctx.fillStyle = rgba(sh(P, .25), .55); ctx.beginPath(); ctx.ellipse(luz * 4, -138, 5, 7, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = rgba(sh(P, -.45), .5); ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(-luz * 9, -126, 6, Math.PI * .5, Math.PI * 1.2); ctx.stroke();
    // boca con sincronía de labios por sílaba: o.vis = [abertura, ancho, redondez] de la vocal que suena (a, e, i, o, u o cerrada)
    const my = -98 + jaw * .35; const cv = ex.bc * 15; const an = 27 * ex.an * (vis ? vis[1] : 1); const rd = vis ? vis[2] : 0;
    const muerde = vis && ab > .04 && ab < .16 && vis[1] > 1.02;   // f / v: dientes de arriba sobre el labio de abajo
    if (ab < .07 || muerde) { ctx.strokeStyle = '#4a1d1d'; ctx.lineWidth = vis && vis[1] < .97 && ab < .02 ? 8.5 : 6.5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-an, my - cv); ctx.quadraticCurveTo(0, my + cv * 1.3, an, my - cv); ctx.stroke();
      if (vis && vis[1] < .97 && ab < .02) { ctx.strokeStyle = rgba(sh(P, -.3), .45); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-an * .6, my + 9); ctx.quadraticCurveTo(0, my + 13, an * .6, my + 9); ctx.stroke(); }
      if (muerde) { ctx.fillStyle = '#f6f0e8'; ctx.beginPath(); ctx.roundRect(-an * .45, my - 6, an * .9, 9, 3); ctx.fill(); }
      // comisuras: la sonrisa o la pena se ven aunque la boca esté cerrada
      ctx.strokeStyle = rgba(sh(P, -.4), .5); ctx.lineWidth = 3; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * (an + 2), my - cv - 4); ctx.quadraticCurveTo(s * (an + 7), my - cv, s * (an + 4), my - cv + 5); ctx.stroke(); } }
    else if (rd > .5) { // o / u: boca redonda con labios
      const h = 10 + ab * 30, w = an; ctx.fillStyle = sh(P, -.38); ctx.beginPath(); ctx.ellipse(0, my + h * .35, w + 7, h * .62 + 7, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#4b1518'; ctx.beginPath(); ctx.ellipse(0, my + h * .35, w, h * .62, 0, 0, 7); ctx.fill();
      ctx.save(); ctx.clip(); ctx.fillStyle = '#f6f0e8'; ctx.fillRect(-w, my + h * .35 - h * .62, w * 2, 6); ctx.fillStyle = '#c4545a'; ctx.beginPath(); ctx.ellipse(0, my + h * .85, w * .7, h * .3, 0, 0, 7); ctx.fill(); ctx.restore(); }
    else { const h = 6 + ab * 36; const w = o.emo === 'sorprendido' ? an * .9 + ab * 2 : an;
      const boca = () => { ctx.beginPath(); ctx.moveTo(-w, my - cv); ctx.quadraticCurveTo(0, my - h * .25 + cv * .4, w, my - cv); ctx.quadraticCurveTo(w * .7, my + h, 0, my + h * .95 + cv * .3); ctx.quadraticCurveTo(-w * .7, my + h, -w, my - cv); };
      ctx.fillStyle = '#4b1518'; boca(); ctx.fill();
      ctx.save(); boca(); ctx.clip(); if (o.emo !== 'sorprendido') { ctx.fillStyle = '#f6f0e8'; ctx.fillRect(-w, my - h * .3 - 4, w * 2, 10 + (o.emo === 'enojado' ? 6 : 0) + (vis && vis[1] > 1.1 ? 4 : 0));
        if (vis && vis[1] > 1.1 && ab < .6) { ctx.fillRect(-w * .7, my + h * .78, w * 1.4, 6); } }
      ctx.fillStyle = '#c4545a'; ctx.beginPath(); ctx.ellipse(0, my + h * .9, w * .62, h * .38, 0, 0, 7); ctx.fill(); ctx.restore();
      boca(); ctx.strokeStyle = rgba(sh(P, -.5), .7); ctx.lineWidth = 3; ctx.stroke();
      ctx.strokeStyle = rgba(sh(P, -.25), .35); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-w * .5, my + h + 6); ctx.quadraticCurveTo(0, my + h + 11, w * .5, my + h + 6); ctx.stroke(); }
    if (A.anteojos) { ctx.strokeStyle = '#1c1c22'; ctx.lineWidth = 5; for (const s of [-1, 1]) { ctx.beginPath(); ctx.roundRect(s * ox - 27, oy - 23, 54, 44, 14); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(-10, oy - 6); ctx.quadraticCurveTo(0, oy - 13, 10, oy - 6); ctx.stroke(); ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 3;
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * ox - 14, oy - 14); ctx.lineTo(s * ox - 4, oy - 18); ctx.stroke(); } }
    // pelo de adelante (el flequillo sigue a la cabeza con retraso)
    ctx.fillStyle = A.pelo; ctx.strokeStyle = linea(A.pelo); ctx.lineWidth = 4; const lg = o.lag * 60;
    const flequillo = () => { ctx.beginPath(); ctx.moveTo(-100, -160); ctx.bezierCurveTo(-108, -252, -42 + lg * .3, -296, 8 + lg * .4, -290); ctx.bezierCurveTo(72, -284, 112, -240, 100, -160);
      ctx.lineTo(93, -178); ctx.bezierCurveTo(78, -214, 40 + lg, -226, 2 + lg, -212 + Math.abs(lg) * .2); ctx.bezierCurveTo(-28 + lg, -232, -74, -220, -92, -182); ctx.closePath(); ctx.fill(); ctx.stroke(); };
    if (A.peinado === 'pelado') { for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * 97, -205); ctx.quadraticCurveTo(s * 110, -170, s * 96, -128); ctx.lineTo(s * 84, -140); ctx.quadraticCurveTo(s * 92, -175, s * 84, -205); ctx.fill(); } }
    else if (A.peinado === 'rulos') { flequillo(); for (let i = 0; i < 9; i++) { const a = Math.PI * (1.08 + i / 8 * .84); ctx.beginPath(); ctx.arc(Math.cos(a) * 92 + lg * .2, -180 + Math.sin(a) * 100, 24, 0, 7); ctx.fill(); } }
    else { flequillo(); if (A.peinado === 'largo' || A.peinado === 'colita') for (const s of [-1, 1]) { const sw = lg * .8; ctx.beginPath(); ctx.moveTo(s * 98, -200); ctx.quadraticCurveTo(s * 118 + sw * .5, -120, s * 104 + sw, -40); ctx.lineTo(s * 86 + sw, -70); ctx.quadraticCurveTo(s * 98 + sw * .4, -130, s * 86, -190); ctx.fill(); } }
    ctx.fillStyle = rgba(sh(A.pelo, .3), .22); ctx.beginPath(); ctx.ellipse(luz * 30, -262, 26, 7, luz * -.3, 0, 7); if (A.peinado !== 'pelado') ctx.fill();
    // mechones: textura mínima
    if (A.peinado !== 'pelado') { ctx.strokeStyle = rgba(sh(A.pelo, .3), .3); ctx.lineWidth = 3; for (let i = 0; i < 4; i++) { const x = -60 + i * 38; ctx.beginPath(); ctx.moveTo(x, -272 + Math.abs(x) * .12); ctx.quadraticCurveTo(x + 14 + lg * .3, -250, x + 22 + lg * .5, -226); ctx.stroke(); } }
  }

  // mano orientada según el antebrazo: palma, dedos juntos (normal), abiertos o puño, y pulgar
  function mano(ctx, M, tipo, lado, ang) {
    ctx.save(); ctx.translate(M[0], M[1]); ctx.rotate(ang - Math.PI / 2); // +y = hacia los dedos
    ctx.fillStyle = P; ctx.strokeStyle = linea(P); ctx.lineWidth = 3.5; ctx.lineJoin = 'round';
    if (tipo === 'puno') {
      ctx.beginPath(); ctx.roundRect(-28, -6, 56, 50, 20); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = rgba(sh(P, -.45), .7); ctx.lineWidth = 3; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-14 + i * 14, 30); ctx.lineTo(-14 + i * 14, 42); ctx.stroke(); }
      ctx.fillStyle = sh(P, -.04); ctx.strokeStyle = linea(P); ctx.lineWidth = 3.5; ctx.beginPath(); ctx.ellipse(lado * -8, 16, 22, 10, lado * .2, 0, 7); ctx.fill(); ctx.stroke();
    } else if (tipo === 'abierta') {
      ctx.beginPath(); ctx.ellipse(0, 14, 25, 27, 0, 0, 7); ctx.fill(); ctx.stroke();
      for (let i = 0; i < 4; i++) { const a = (i - 1.5) * .27; ctx.save(); ctx.translate(Math.sin(a) * 18, 30); ctx.rotate(-a); ctx.beginPath(); ctx.roundRect(-7.5, 0, 15, 36 - Math.abs(i - 1.5) * 5, 7.5); ctx.fill(); ctx.stroke(); ctx.restore(); }
      ctx.save(); ctx.translate(lado * -22, 12); ctx.rotate(lado * .95); ctx.beginPath(); ctx.roundRect(-8, 0, 16, 30, 8); ctx.fill(); ctx.stroke(); ctx.restore();
      ctx.fillStyle = P; ctx.beginPath(); ctx.ellipse(0, 18, 21, 20, 0, 0, 7); ctx.fill();
    } else {
      ctx.beginPath(); ctx.moveTo(-24, 0); ctx.bezierCurveTo(-28, 30, -24, 56, 0, 60); ctx.bezierCurveTo(24, 56, 28, 30, 24, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = rgba(sh(P, -.45), .55); ctx.lineWidth = 2.5; for (let i = 0; i < 2; i++) { ctx.beginPath(); ctx.moveTo(-8 + i * 14, 40); ctx.lineTo(-8 + i * 14, 54); ctx.stroke(); }
      ctx.fillStyle = P; ctx.strokeStyle = linea(P); ctx.lineWidth = 3.5; ctx.save(); ctx.translate(lado * -20, 10); ctx.rotate(lado * .55); ctx.beginPath(); ctx.roundRect(-8, 0, 16, 28, 8); ctx.fill(); ctx.stroke(); ctx.restore();
    }
    ctx.restore();
  }

  function brazo(ctx, S, T, lado, tipo, manga, luz) {
    const [E, M] = ik(S, T, 158, 150, lado);
    const piel = ropa === 'remera' || ropa === 'ambo'; const c2 = piel ? P : manga;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // contorno y relleno: el brazo se afina del hombro a la muñeca
    ctx.strokeStyle = linea(c2); ctx.lineWidth = 51; ctx.beginPath(); ctx.moveTo(E[0], E[1]); ctx.lineTo(M[0], M[1]); ctx.stroke();
    ctx.strokeStyle = linea(manga); ctx.lineWidth = 64; ctx.beginPath(); ctx.moveTo(S[0], S[1]); ctx.lineTo(E[0], E[1]); ctx.stroke();
    ctx.strokeStyle = c2; ctx.lineWidth = 43; ctx.beginPath(); ctx.moveTo(E[0], E[1]); ctx.lineTo(M[0], M[1]); ctx.stroke();
    ctx.strokeStyle = manga; ctx.lineWidth = 56; ctx.beginPath(); ctx.moveTo(S[0], S[1]); ctx.lineTo(E[0], E[1]); ctx.stroke();
    if (piel) { const K = [lerp(S[0], E[0], .78), lerp(S[1], E[1], .78)]; ctx.strokeStyle = linea(manga); ctx.lineWidth = 66; ctx.beginPath(); ctx.moveTo(S[0], S[1]); ctx.lineTo(K[0], K[1]); ctx.stroke();
      ctx.strokeStyle = manga; ctx.lineWidth = 59; ctx.beginPath(); ctx.moveTo(S[0], S[1]); ctx.lineTo(K[0], K[1]); ctx.stroke(); }
    else { // puño de la manga
      const k = .88, C = [lerp(E[0], M[0], k), lerp(E[1], M[1], k)]; ctx.strokeStyle = sh(manga, -.2); ctx.lineWidth = 47; ctx.beginPath(); ctx.moveTo(C[0], C[1]); ctx.lineTo(lerp(E[0], M[0], .95), lerp(E[1], M[1], .95)); ctx.stroke(); }
    // luz y pliegue del codo
    const dx = E[0] - S[0], dy = E[1] - S[1], d = Math.hypot(dx, dy) || 1; const nx = -dy / d * luz * lado, ny = dx / d * luz * lado;
    ctx.strokeStyle = rgba(sh(manga, .35), .35); ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(S[0] + nx * 14, S[1] + ny * 14); ctx.lineTo(lerp(S[0], E[0], .8) + nx * 14, lerp(S[1], E[1], .8) + ny * 14); ctx.stroke();
    ctx.strokeStyle = rgba(sh(manga, -.45), .5); ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(E[0], E[1], 16, Math.atan2(dy, dx) + 1.9, Math.atan2(dy, dx) + 3); ctx.stroke();
    mano(ctx, M, tipo, lado, Math.atan2(M[1] - E[1], M[0] - E[0]));
    return [M, Math.atan2(M[1] - E[1], M[0] - E[0])];
  }

  function torso(ctx, entero, luz, resp) {
    const hom = -resp * 5; // los hombros suben al inspirar
    const g = ctx.createLinearGradient(-200, 0, 200, 0); g.addColorStop(0, sh(col, luz < 0 ? .08 : -.22)); g.addColorStop(.55, col); g.addColorStop(1, sh(col, luz > 0 ? .1 : -.22));
    const forma = () => { ctx.beginPath(); ctx.moveTo(-44, -14);
      ctx.bezierCurveTo(-90, 2 + hom, -150, 10 + hom, -176, 52 + hom);
      if (entero) { // cuerpo entero: pecho, cintura que se angosta y cadera (silueta en V, no una caja)
        ctx.bezierCurveTo(-196, 96, -194, 170, -178, 240); ctx.bezierCurveTo(-164, 310, -150, 360, -152, 446); ctx.lineTo(152, 446);
        ctx.bezierCurveTo(150, 360, 164, 310, 178, 240); ctx.bezierCurveTo(194, 170, 196, 96, 176, 52 + hom); }
      else { ctx.bezierCurveTo(-198, 92, -202, 160, -194, 240); ctx.lineTo(-206, 760); ctx.lineTo(206, 760); ctx.lineTo(194, 240); ctx.bezierCurveTo(202, 160, 198, 92, 176, 52 + hom); } ctx.bezierCurveTo(150, 10 + hom, 90, 2 + hom, 44, -14); ctx.closePath(); };
    ctx.fillStyle = g; forma(); ctx.fill();
    // pliegues de la ropa (en la axila y la cintura), del lado de la sombra
    ctx.save(); forma(); ctx.clip(); ctx.strokeStyle = rgba(sh(col, -.45), .35); ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * 150, 120); ctx.quadraticCurveTo(s * 120, 150 - resp * 6, s * 96, 160); ctx.stroke(); ctx.beginPath(); ctx.moveTo(s * 165, 210); ctx.quadraticCurveTo(s * 135, 226, s * 110, 228); ctx.stroke(); }
    ctx.fillStyle = rgba(sh(col, -.5), .18); ctx.beginPath(); ctx.ellipse(-luz * 170, 300, 70, 360, 0, 0, 7); ctx.fill(); ctx.restore();
    // escote y detalles de la ropa
    ctx.fillStyle = sh(P, -.1);
    if (ropa === 'ambo') { ctx.beginPath(); ctx.moveTo(-44, -14); ctx.lineTo(0, 80); ctx.lineTo(44, -14); ctx.fill(); }
    else { ctx.beginPath(); ctx.moveTo(-44, -14); ctx.quadraticCurveTo(0, 40, 44, -14); ctx.fill(); }
    ctx.strokeStyle = rgba(sh(col, -.4), .8); ctx.lineWidth = 5;
    if (ropa === 'camisa' || ropa === 'saco') { ctx.fillStyle = ropa === 'saco' ? '#f2f2ee' : sh(col, .15); ctx.beginPath(); ctx.moveTo(-48, -16); ctx.lineTo(-10, 60); ctx.lineTo(-58, 40); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(48, -16); ctx.lineTo(10, 60); ctx.lineTo(58, 40); ctx.closePath(); ctx.fill();
      if (ropa === 'camisa') { ctx.fillStyle = sh(col, -.35); for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(0, 100 + i * 80, 5, 0, 7); ctx.fill(); } } }
    if (ropa === 'saco') { ctx.fillStyle = '#f2f2ee'; ctx.beginPath(); ctx.moveTo(-40, -10); ctx.lineTo(0, 60); ctx.lineTo(40, -10); ctx.lineTo(30, 300); ctx.lineTo(-30, 300); ctx.fill();
      ctx.fillStyle = sh(col, -.12); for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * 46, -14); ctx.lineTo(s * 4, 120); ctx.lineTo(s * 14, 320); ctx.lineTo(s * 70, 320); ctx.lineTo(s * 96, 40); ctx.closePath(); ctx.fill(); }
      ctx.fillStyle = '#7a2a2a'; ctx.beginPath(); ctx.moveTo(-9, 30); ctx.lineTo(9, 30); ctx.lineTo(14, 200); ctx.lineTo(0, 225); ctx.lineTo(-14, 200); ctx.fill(); }
    if (ropa === 'campera') { ctx.beginPath(); ctx.moveTo(0, 30); ctx.lineTo(0, entero ? 444 : 760); ctx.stroke(); ctx.fillStyle = sh(col, -.15); ctx.beginPath(); ctx.moveTo(-60, -20); ctx.lineTo(-28, 40); ctx.lineTo(0, 30); ctx.lineTo(28, 40); ctx.lineTo(60, -20); ctx.lineTo(44, -30); ctx.lineTo(0, 6); ctx.lineTo(-44, -30); ctx.fill();
      ctx.save(); forma(); ctx.clip(); ctx.fillStyle = 'rgba(230,240,255,.55)'; ctx.fillRect(-206, 250, 412, 16); ctx.restore(); ctx.fillStyle = '#c9ccd2'; ctx.beginPath(); ctx.roundRect(-6, 40, 12, 22, 4); ctx.fill(); }
    if (ropa === 'buzo') { ctx.fillStyle = sh(col, -.18); ctx.beginPath(); ctx.ellipse(0, -6, 90, 30, 0, Math.PI, 0); ctx.fill(); ctx.strokeStyle = '#eee'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-22, 20); ctx.lineTo(-26, 110); ctx.moveTo(22, 20); ctx.lineTo(26, 110); ctx.stroke(); }
    if (ropa === 'overol' || ropa === 'delantal') { ctx.save(); forma(); ctx.clip(); ctx.fillStyle = ropa === 'overol' ? '#2f4f7a' : '#e9e2d4'; ctx.beginPath(); ctx.moveTo(-120, 150); ctx.lineTo(120, 150); ctx.lineTo(150, 760); ctx.lineTo(-150, 760); ctx.fill();
      ctx.fillRect(-110, 0, 30, 160); ctx.fillRect(80, 0, 30, 160); ctx.restore(); }
    // luz de borde del lado de la luz y contorno
    ctx.strokeStyle = 'rgba(255,240,215,.28)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(luz * 176, 52 + hom); ctx.bezierCurveTo(luz * 198, 92, luz * 200, 160, luz * 196, 300); ctx.stroke();
    forma(); ctx.strokeStyle = linea(col); ctx.lineWidth = 5; ctx.stroke();
  }

  // piernas: caminata con rodilla, o parado con el peso en una pierna (la otra floja)
  function piernas(ctx, ciclo, cad) {
    const pant = ropa === 'overol' ? '#2f4f7a' : '#2b2f3a';
    for (const s of [-1, 1]) {
      let a, rod; if (ciclo !== undefined) { a = Math.sin(ciclo + (s > 0 ? Math.PI : 0)) * .42; rod = Math.max(0, Math.sin(ciclo + (s > 0 ? Math.PI : 0) + 1.2)) * .5; }
      else { const apoyo = s === 1; a = apoyo ? -.02 + cad * .02 : .08 + cad * .03; rod = apoyo ? 0 : .16; }
      const H0 = [s * 76 + (ciclo === undefined ? cad * 10 : 0), 432]; const K = [H0[0] + Math.sin(a) * 210, H0[1] + Math.cos(a) * 210]; const F = [K[0] + Math.sin(a - rod) * 200, K[1] + Math.cos(a - rod) * 200];
      ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = linea(pant); ctx.lineWidth = 92; ctx.beginPath(); ctx.moveTo(H0[0], H0[1]); ctx.lineTo(K[0], K[1]); ctx.lineTo(F[0], F[1]); ctx.stroke();
      ctx.strokeStyle = s > 0 ? sh(pant, -.15) : pant; ctx.lineWidth = 84; ctx.beginPath(); ctx.moveTo(H0[0], H0[1]); ctx.lineTo(K[0], K[1]); ctx.lineTo(F[0], F[1]); ctx.stroke();
      ctx.fillStyle = '#17171c'; ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(F[0] + 22, F[1] + 26, 54, 25, 0, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e6e2da'; ctx.fillRect(F[0] - 26, F[1] + 40, 100, 8); }
  }

  // o: {emo, emoPrev, k, t, t0, habla, habla0, vis, acento(tt), x, y, s, entero, camina, prop, gesto, accion, luz, mira, tEmo, flip, plano}
  return {A, dibujar(ctx, o) {
    const emo = o.emo || 'neutro'; const t = o.t; const luz = o.luz ?? 1; const t0 = o.t0 ?? (t - (o.tEmo ?? 1) * .7);
    const u = t - t0; const kEmo = o.emoPrev && o.emoPrev !== emo ? eIO(clamp(u / .38, 0, 1)) : 1;
    const ex = mezclaExp(kEmo < 1 ? o.emoPrev : 'neutro', emo, kEmo < 1 ? kEmo : (o.k ?? 1));
    const acento = o.acento || (() => 0); const beat = acento(t);
    // pose de la cabeza en un instante (para el seguimiento del pelo, se evalúa también un poco antes)
    const cabEn = tt => { const b = acento(tt); return (ex.cab + ruido(tt * .8, fase) * 2.5 + b * (emo === 'enojado' ? -3 : 3.5) * luz) * Math.PI / 180 + ruido(tt * .35, fase + 3) * .012; };
    const cab = cabEn(t); const lag = clamp((cabEn(t - .12) - cab) * 3.2 + (o.camina !== undefined ? Math.sin((o.camina || 0) * 2) * .02 : 0), -.18, .18);
    // respiración (suspiro al llegar al alivio) y peso
    let resp = Math.sin((t + fase) * (RESP[emo] || 15) / 60 * Math.PI * 2);
    if (emo === 'aliviado' && u > 0 && u < 2) resp = u < .7 ? -1 + 3 * eIO(u / .7) : 2 - 3 * eIO((u - .7) / 1.3);
    const cad = Math.sin(t * .42 + fase) ; // cadera que balancea el peso
    const temb = emo === 'enojado' ? ruido(t * 9, 3) * 3.5 : emo === 'dolor' ? ruido(t * 11, 2) * 2.2 : emo === 'preocupado' ? ruido(t * 4, 1) * 1.2 : 0;
    // salto de sorpresa con estirar y encoger medido
    const kS = clamp(o.tEmo ?? 1, 0, 1.3); const salto = emo === 'sorprendido' && kS < 1 ? -Math.sin(kS * Math.PI) * 40 : 0;
    const sq = emo === 'sorprendido' && kS < 1.25 ? (kS < .12 ? 1 - kS / .12 * .05 : kS < 1 ? 1 + Math.sin((kS - .12) / .88 * Math.PI) * .04 : 1 - Math.sin((kS - 1) / .25 * Math.PI) * .045) : 1;
    const bob = o.camina !== undefined ? -Math.abs(Math.cos(o.camina || 0)) * 10 + 5 : 0;
    ctx.save(); ctx.translate(o.x + temb, o.y + salto + bob); ctx.scale(o.s * (o.flip || 1), o.s);
    if (o.entero) { // sombra de contacto: se achica y se aclara cuando salta
      const ks = 1 + salto / 160; ctx.save(); ctx.translate(0, 890 - salto - bob); ctx.scale(ks, ks); const sg = ctx.createRadialGradient(0, 0, 10, 0, 0, 230);
      sg.addColorStop(0, 'rgba(0,0,0,.5)'); sg.addColorStop(.45, 'rgba(0,0,0,.28)'); sg.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = sg; ctx.scale(1, .17); ctx.beginPath(); ctx.arc(0, 0, 230, 0, 7); ctx.fill(); ctx.restore();
      piernas(ctx, o.camina, cad); }
    // cuerpo: estirar/encoger desde los pies o la cintura; el torso se mece apenas y la cabeza compensa
    ctx.translate(0, 600); ctx.scale(2 - sq, sq); ctx.translate(0, -600);
    const giro = (o.entero && o.camina === undefined ? cad * .018 : ruido(t * .35, fase + 7) * .01) + beat * .012 * luz;
    ctx.translate(0, 600); ctx.rotate(giro); ctx.translate(0, -600);
    ctx.translate(0, -resp * 3);
    const HS = 1.42; const nod = beat * 6 + (o.habla0 ? Math.max(0, o.habla - .5) * 4 : 0);
    const enCabeza = f => { ctx.save(); ctx.translate(0, -20); ctx.rotate(cab - giro * .7); ctx.translate(0, 20 + nod - resp * 1.5); ctx.translate(0, -20); ctx.scale(HS, HS); ctx.translate(0, 20); f(); ctx.restore(); };
    enCabeza(() => peloAtras(ctx, lag));
    torso(ctx, o.entero, luz, resp);
    // cuello con la sombra del mentón
    ctx.fillStyle = sh(P, -.14); ctx.beginPath(); ctx.roundRect(-40, -100, 80, 100, 22); ctx.fill(); ctx.strokeStyle = linea(P); ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-40, -90); ctx.lineTo(-40, -14); ctx.moveTo(40, -90); ctx.lineTo(40, -14); ctx.stroke();
    ctx.fillStyle = rgba('#000', .14); ctx.beginPath(); ctx.ellipse(0, -60 + nod * .5, 44, 28, 0, 0, 7); ctx.fill();
    // mirada: sacadas; el dolor y la preocupación miran abajo; parpadeo propio + uno al cambiar de emoción
    const hablando = !!(o.habla0 || o.habla > .02);
    let mira = o.mira || miraEn(t, hablando, !!o.prop); if (o.mira) mira = [o.mira[0] + miraEn(t, true, false)[0] * .4, o.mira[1]];
    if (emo === 'preocupado' || emo === 'dolor') mira = [mira[0] * .6, Math.max(mira[1], .35)];
    let parp = parpEn(t); if (o.emoPrev && o.emoPrev !== emo && u > .02 && u < .22) { const d = u - .02; parp = Math.max(parp, d < .055 ? d / .055 : d < .085 ? 1 : 1 - (d - .085) / .115); }
    enCabeza(() => cara(ctx, {ex, t, habla: o.habla || 0, vis: o.vis, mira, luz, emo, beat, parp, lag, kEmo}));
    // brazos y gesto: el gesto viaja en arco, con anticipación y rebote
    const ges = GESTO[emo] || GESTO.neutro; const gesA = GESTO[o.emoPrev] || GESTO.neutro; const manga = ropa === 'saco' ? sh(col, -.05) : col;
    let TR = ges.R.slice(), TL = ges.L.slice();
    if (o.entero && o.camina !== undefined && !o.prop && emo !== 'sorprendido') { const sw = Math.sin(o.camina) * 70; TR = [-150 - Math.abs(sw) * .2, 360 + sw]; TL = [150 + Math.abs(sw) * .2, 360 - sw]; }
    if (emo === 'enojado') { TR[1] += Math.sin(t * 14) * 10; TL[1] += Math.sin(t * 14 + 1) * 10; }
    if (o.prop) TL = [70, 250];
    let tipoR = null, tipoL = null;
    if (o.accion === 'cabeza') TR = [-108, -262];
    if (o.accion === 'escribe' && o.prop) { TL = [62, 170]; TR = [8 + Math.sin(t * 13) * 8, 196 + Math.abs(Math.sin(t * 13)) * -12]; tipoR = 'normal'; }
    if (o.accion === 'para') { TR = [-150, 60]; tipoR = 'abierta'; }
    if (o.accion === 'encoge') { TR = [-250, 250]; if (!o.prop) TL = [250, 250]; tipoR = 'abierta'; if (!o.prop) tipoL = 'abierta'; }
    if (o.accion === 'muestra' && o.prop) { TL = [96, 10]; }
    // gesto propio del personaje (su firma), en los planos tranquilos
    const gs = (emo === 'neutro' || emo === 'aliviado') && !o.accion ? o.gesto : null; let gAb = false;
    if (gs === 'nada') { TR = [-110 + Math.sin(t * 7) * 34, -40]; gAb = true; }
    if (gs === 'palmas') { TR = [-215, 130]; if (!o.prop) TL = [215, 130]; gAb = true; }
    if (gs === 'hombros') { TR = [-245, 300]; if (!o.prop) TL = [245, 300]; gAb = true; }
    if (gs === 'audio' && o.prop) TL = [104, -6]; // el celular al costado de la boca, que no la tape (se ve la sincronía)
    if (gs === 'lejos' && o.prop) TL = [175, -95];
    if (gs === 'cuenta' && o.prop) { TL = [70, 110]; TR = [-10, 160]; }
    if (gs === 'subraya' && o.prop) TL = [50, 170 + Math.sin(t * 5) * 20];
    // golpe de compás en la mano dominante (si está libre): baja y vuelve con la palabra de énfasis
    const libreR = !o.accion && !gs && emo !== 'preocupado' && emo !== 'sorprendido';
    if (libreR && hablando) { if (emo === 'neutro') { TR = [-150, 250]; tipoR = 'abierta'; } TR = [TR[0] - beat * 26, TR[1] + beat * 40]; }
    // vida en las manos quietas
    TR = [TR[0] + ruido(t * .9, fase + 1) * 6, TR[1] + ruido(t * .8, fase + 2) * 6]; if (!o.prop) TL = [TL[0] + ruido(t * .85, fase + 4) * 6, TL[1] + ruido(t * .75, fase + 5) * 6];
    // transición: desde la pose de la emoción anterior (o la neutra), con anticipación, arco y rebote
    const kk = anticipa(clamp(u / .6, 0, 1));
    const baseR = o.emoPrev ? gesA.R : GESTO.neutro.R, baseL = o.emoPrev ? gesA.L : GESTO.neutro.L;
    TR = arco(baseR, TR, kk, -1); if (!o.prop) TL = arco(baseL, TL, kk, 1);
    const tR = tipoR || (gAb ? 'abierta' : ges.puno ? 'puno' : ges.abierta ? 'abierta' : 'normal');
    brazo(ctx, [-158, 52 - resp * 5], TR, -1, tR, manga, luz);
    const [ML, aL] = brazo(ctx, [158, 52 - resp * 5], TL, 1, o.prop ? 'normal' : tipoL || (ges.puno ? 'puno' : emo === 'sorprendido' ? 'abierta' : 'normal'), manga, luz);
    if (o.prop) { ctx.save(); ctx.translate(ML[0] - 20, ML[1] - 40); o.prop(ctx); ctx.restore(); mano(ctx, ML, 'normal', 1, aL); }
    // efectos de emoción (sin texto)
    if (emo === 'preocupado' || emo === 'dolor') { const f = ((t * .7 + fase) % 1); ctx.fillStyle = 'rgba(190,225,255,.9)'; ctx.beginPath(); const sx = 100, sy = -250 + f * 120;
      ctx.moveTo(sx, sy - 22); ctx.bezierCurveTo(sx + 14, sy, sx + 14, sy + 14, sx, sy + 14); ctx.bezierCurveTo(sx - 14, sy + 14, sx - 14, sy, sx, sy - 22); ctx.globalAlpha = (1 - f * .7) * kEmo; ctx.fill(); ctx.globalAlpha = 1; }
    if (emo === 'enojado') { for (let i = 0; i < 2; i++) { const f = ((t * .9 + i * .5) % 1); ctx.fillStyle = `rgba(235,235,240,${.55 * (1 - f) * kEmo})`;
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * (120 + f * 30), -330 - f * 110, 10 + f * 22, 0, 7); ctx.fill(); } } }
    if (emo === 'sorprendido') { const f = clamp(o.tEmo ?? 1, 0, 1); if (f < .9) { ctx.strokeStyle = `rgba(255,255,255,${.9 * (1 - f)})`; ctx.lineWidth = 8; ctx.lineCap = 'round';
      for (let i = 0; i < 7; i++) { const a = -Math.PI * (.15 + i * .117); const r1 = 150 + f * 60, r2 = 200 + f * 110; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r1, -170 + Math.sin(a) * r1); ctx.lineTo(Math.cos(a) * r2, -170 + Math.sin(a) * r2); ctx.stroke(); } } }
    if (emo === 'aliviado') { for (let i = 0; i < 5; i++) { const f = ((t * .35 + i / 5) % 1); const a = i * 1.3 + fase; ctx.fillStyle = `rgba(255,236,170,${.8 * Math.sin(f * Math.PI) * kEmo})`;
      const x = Math.cos(a) * (150 + f * 40), y = -200 + Math.sin(a) * 120 - f * 60; ctx.beginPath(); for (let j = 0; j < 8; j++) { const r = j % 2 ? 4 : 13; const aa = j * Math.PI / 4; ctx.lineTo(x + Math.cos(aa) * r, y + Math.sin(aa) * r); } ctx.fill(); } }
    ctx.restore();
  }};
}
