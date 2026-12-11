// Personaje animado expresivo (dibujo propio, sin caras reales): cara con cejas, párpados, mirada y boca que
// siguen la emoción y la voz; brazos con cinemática inversa para los gestos; cuerpo entero con caminata.
import {clamp, lerp, sh, rgba, ruido, hash, rng, eOut} from './base.js';

const PIELES = ['#f1c7a5', '#e3b08a', '#c98e6b', '#a86e4c', '#7d4f35'];
const PELOS = ['#1d1512', '#2f2119', '#4a3020', '#6b4528', '#8a5a2b', '#b07a3a'];

// Expresiones: cejas (subida del lado interno, altura), ojos (apertura, párpado), boca (curva, apertura, ancho)
const EXP = {
  neutro:      {ci: .15, cy: 0, ojo: 1, parp: .2, bc: .02, ab: 0, an: .92, rubor: 0, cab: 0, feliz: 0},
  dolor:       {ci: 1.7, cy: 7, ojo: .78, parp: .45, bc: -.85, ab: .22, an: 1.12, rubor: .35, cab: -7, feliz: 0},
  preocupado:  {ci: 1.5, cy: 4, ojo: 1.08, parp: .22, bc: -.55, ab: .08, an: .78, rubor: 0, cab: -5, feliz: 0},
  enojado:     {ci: -1.15, cy: 6, ojo: .86, parp: .42, bc: -.7, ab: .32, an: 1.08, rubor: 1, cab: 3, feliz: 0},
  sorprendido: {ci: .55, cy: -16, ojo: 1.34, parp: 0, bc: 0, ab: .85, an: .58, rubor: 0, cab: -2, feliz: 0},
  aliviado:    {ci: .45, cy: -4, ojo: 1, parp: .1, bc: .95, ab: .12, an: 1.1, rubor: .45, cab: 6, feliz: 1},
};
// Gestos: destino de cada mano en coordenadas del cuerpo (origen en la base del cuello)
const GESTO = {
  neutro: {R: [-178, 430], L: [178, 430]},
  preocupado: {R: [-118, -270], L: [150, 420]},
  enojado: {R: [-150, 215], L: [150, 215], puno: true},
  sorprendido: {R: [-185, -120], L: [185, -120], abierta: true},
  aliviado: {R: [-28, 150], L: [176, 430], abierta: true},
  dolor: {R: [-96, 330], L: [150, 420], puno: true},
};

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

export function crearPersonaje(asp) {
  const A = aspectoDe(asp); const P = A.piel; const R = rng(A.semilla); const fase = R() * 10;
  const ropa = A.ropa, col = A.color;
  const esp = (e, k) => { const a = EXP.neutro, b = EXP[e] || a; const o = {}; for (const key in a) o[key] = lerp(a[key], b[key], k); return o; };

  function peloAtras(ctx) {
    ctx.fillStyle = sh(A.pelo, -.12);
    if (A.peinado === 'largo' || A.peinado === 'colita') { ctx.beginPath(); ctx.moveTo(-112, -170); ctx.bezierCurveTo(-135, -310, 135, -310, 112, -170);
      const lb = A.peinado === 'largo' ? 70 : -40; ctx.lineTo(122, lb); ctx.bezierCurveTo(70, lb + 34, -70, lb + 34, -122, lb); ctx.closePath(); ctx.fill(); }
    if (A.peinado === 'rodete') { ctx.beginPath(); ctx.arc(0, -292, 42, 0, 7); ctx.fill(); }
    if (A.peinado === 'rulos') { for (let i = 0; i < 16; i++) { const a = Math.PI * (1.02 + i / 15 * .96); ctx.beginPath(); ctx.arc(Math.cos(a) * 112, -170 + Math.sin(a) * 118 + (A.mujer ? 0 : 6), A.mujer ? 34 : 26, 0, 7); ctx.fill(); }
      if (A.mujer) for (const s of [-1, 1]) for (let j = 0; j < 4; j++) { ctx.beginPath(); ctx.arc(s * (112 + (j % 2) * 8), -150 + j * 42, 32, 0, 7); ctx.fill(); } }
  }
  function cara(ctx, o) {
    const {ex, t, habla, mira, luz} = o;
    // orejas
    ctx.fillStyle = sh(P, -.06); for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * 94, -158, 17, 25, 0, 0, 7); ctx.fill(); }
    // cara
    const g = ctx.createRadialGradient(luz * 40, -205, 20, 0, -165, 135); g.addColorStop(0, sh(P, .1)); g.addColorStop(.6, P); g.addColorStop(1, sh(P, -.16));
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, -275); ctx.bezierCurveTo(58, -275, 96, -236, 96, -172); ctx.bezierCurveTo(96, -110, 62, -58, 0, -55);
    ctx.bezierCurveTo(-62, -58, -96, -110, -96, -172); ctx.bezierCurveTo(-96, -236, -58, -275, 0, -275); ctx.fill();
    // sombra del lado opuesto a la luz
    ctx.save(); ctx.clip(); ctx.fillStyle = rgba(sh(P, -.35), .22); ctx.beginPath(); ctx.ellipse(-luz * 95, -150, 60, 140, 0, 0, 7); ctx.fill(); ctx.restore();
    // rubor (enojo: rojo fuerte; alivio: cálido)
    if (ex.rubor > .02) { const enojo = (o.emo === 'enojado'); for (const s of [-1, 1]) { const rg = ctx.createRadialGradient(s * 52, -128, 2, s * 52, -128, 40);
      rg.addColorStop(0, rgba(enojo ? '#e0302a' : '#ff8a7a', .5 * ex.rubor)); rg.addColorStop(1, rgba('#ff8a7a', 0)); ctx.fillStyle = rg; ctx.fillRect(s * 52 - 45, -175, 90, 90); }
      if (enojo) { ctx.fillStyle = rgba('#d8262a', .16 * ex.rubor); ctx.beginPath(); ctx.ellipse(0, -215, 80, 50, 0, 0, 7); ctx.fill(); } }
    if (A.barba) { ctx.fillStyle = rgba(A.pelo, .92); ctx.beginPath(); ctx.moveTo(-92, -165); ctx.bezierCurveTo(-90, -95, -55, -50, 0, -48); ctx.bezierCurveTo(55, -50, 90, -95, 92, -165);
      ctx.bezierCurveTo(80, -120, 55, -100, 30, -104); ctx.bezierCurveTo(12, -112, -12, -112, -30, -104); ctx.bezierCurveTo(-55, -100, -80, -120, -92, -165); ctx.fill(); }
    // ojos
    const parpadeo = (() => { const per = 3.1 + (A.semilla % 7) * .17; const f = ((t + fase) % per) / per; return f > .965 ? 1 - Math.abs(f - .982) / .017 : 0; })();
    const oy = -168, ox = 37;
    for (const s of [-1, 1]) {
      ctx.save(); ctx.translate(s * ox, oy);
      if (ex.feliz > .5 && o.emo === 'aliviado') { ctx.strokeStyle = '#2a1712'; ctx.lineWidth = 6.5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(0, 8, 16, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); ctx.restore(); continue; }
      const ry = 21 * ex.ojo, rx = 17.5 * (ex.ojo > 1.2 ? 1.08 : 1);
      ctx.fillStyle = '#fbf7f1'; ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, 7); ctx.fill();
      ctx.save(); ctx.clip(); const mx = mira[0] * 6, my = mira[1] * 5;
      ctx.fillStyle = A.ojos; ctx.beginPath(); ctx.arc(mx, my + 2, 11.5, 0, 7); ctx.fill(); ctx.fillStyle = '#0b0705'; ctx.beginPath(); ctx.arc(mx, my + 2, ex.ojo > 1.2 ? 5 : 6.5, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.beginPath(); ctx.arc(mx + 4, my - 3, 3.6, 0, 7); ctx.fill();
      // párpado superior inclinado según la emoción
      const p = clamp(ex.parp + parpadeo, 0, 1); const incl = (o.emo === 'enojado' ? 1 : (o.emo === 'preocupado' || o.emo === 'dolor') ? -1 : 0) * s * 10;
      ctx.fillStyle = sh(P, -.05); ctx.beginPath(); ctx.moveTo(-rx - 4, -ry - 4); ctx.lineTo(rx + 4, -ry - 4); ctx.lineTo(rx + 4, -ry + p * 2 * ry - incl); ctx.lineTo(-rx - 4, -ry + p * 2 * ry + incl); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#21140f'; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(-rx - 2, -ry + p * 2 * ry + incl); ctx.lineTo(rx + 2, -ry + p * 2 * ry - incl); ctx.stroke();
      ctx.restore(); ctx.strokeStyle = 'rgba(40,22,16,.55)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, 7); ctx.stroke(); ctx.restore();
    }
    // cejas
    ctx.strokeStyle = sh(A.pelo === '#d9d6d0' ? '#8a8580' : A.pelo, -.15); ctx.lineWidth = 11; ctx.lineCap = 'round';
    for (const s of [-1, 1]) { const yb = oy - 40 + ex.cy; const yi = yb - ex.ci * 12, yo = yb + ex.ci * 6;
      ctx.beginPath(); ctx.moveTo(s * 15, yi); ctx.quadraticCurveTo(s * 38, Math.min(yi, yo) - 9, s * 60, yo); ctx.stroke(); }
    // nariz
    ctx.fillStyle = rgba(sh(P, -.3), .5); ctx.beginPath(); ctx.ellipse(luz * -3, -128, 12, 8, 0, 0, 7); ctx.fill();
    ctx.fillStyle = rgba(sh(P, .25), .55); ctx.beginPath(); ctx.ellipse(luz * 4, -138, 5, 7, 0, 0, 7); ctx.fill();
    // boca con sincronía de labios
    const ab = clamp(ex.ab + habla * (o.emo === 'sorprendido' ? .2 : o.emo === 'aliviado' ? .62 : .5), 0, 1.1); const an = 27 * ex.an; const my = -98; const cv = ex.bc * 15;
    if (ab < .07) { ctx.strokeStyle = '#4a1d1d'; ctx.lineWidth = 6.5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-an, my - cv); ctx.quadraticCurveTo(0, my + cv * 1.3, an, my - cv); ctx.stroke(); }
    else { const h = 8 + ab * 34; const w = o.emo === 'sorprendido' ? an * .9 + ab * 2 : an;
      ctx.fillStyle = '#4b1518'; ctx.beginPath(); ctx.moveTo(-w, my - cv);
      ctx.quadraticCurveTo(0, my - h * .25 + cv * .4, w, my - cv); ctx.quadraticCurveTo(w * .7, my + h, 0, my + h * .95 + cv * .3); ctx.quadraticCurveTo(-w * .7, my + h, -w, my - cv); ctx.fill();
      ctx.save(); ctx.clip(); if (o.emo !== 'sorprendido') { ctx.fillStyle = '#f6f0e8'; ctx.fillRect(-w, my - h * .3 - 4, w * 2, 10 + (o.emo === 'enojado' ? 6 : 0)); }
      ctx.fillStyle = '#c4545a'; ctx.beginPath(); ctx.ellipse(0, my + h * .9, w * .62, h * .38, 0, 0, 7); ctx.fill(); ctx.restore(); }
    if (A.anteojos) { ctx.strokeStyle = '#1c1c22'; ctx.lineWidth = 5; for (const s of [-1, 1]) { ctx.beginPath(); ctx.roundRect(s * ox - 27, oy - 23, 54, 44, 14); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(-10, oy - 6); ctx.quadraticCurveTo(0, oy - 13, 10, oy - 6); ctx.stroke(); ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 3;
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * ox - 14, oy - 14); ctx.lineTo(s * ox - 4, oy - 18); ctx.stroke(); } }
    // pelo de adelante
    ctx.fillStyle = A.pelo;
    const flequillo = () => { ctx.beginPath(); ctx.moveTo(-100, -160); ctx.bezierCurveTo(-108, -252, -42, -296, 8, -290); ctx.bezierCurveTo(72, -284, 112, -240, 100, -160);
      ctx.lineTo(93, -178); ctx.bezierCurveTo(78, -214, 40, -226, 2, -212); ctx.bezierCurveTo(-28, -232, -74, -220, -92, -182); ctx.closePath(); ctx.fill(); };
    if (A.peinado === 'pelado') { for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * 97, -205); ctx.quadraticCurveTo(s * 110, -170, s * 96, -128); ctx.lineTo(s * 84, -140); ctx.quadraticCurveTo(s * 92, -175, s * 84, -205); ctx.fill(); } }
    else if (A.peinado === 'rulos') { flequillo(); for (let i = 0; i < 9; i++) { const a = Math.PI * (1.08 + i / 8 * .84); ctx.beginPath(); ctx.arc(Math.cos(a) * 92, -180 + Math.sin(a) * 100, 24, 0, 7); ctx.fill(); } }
    else { flequillo(); if (A.peinado === 'largo' || A.peinado === 'colita') for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * 98, -200); ctx.quadraticCurveTo(s * 118, -120, s * 104, -40); ctx.lineTo(s * 86, -70); ctx.quadraticCurveTo(s * 98, -130, s * 86, -190); ctx.fill(); } }
    ctx.fillStyle = rgba(sh(A.pelo, .35), .35); ctx.beginPath(); ctx.ellipse(luz * 30, -262, 34, 9, luz * -.3, 0, 7); if (A.peinado !== 'pelado') ctx.fill();
  }

  function mano(ctx, P0, tipo, s) {
    ctx.fillStyle = P; ctx.strokeStyle = rgba(sh(P, -.4), .6); ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(P0[0], P0[1], tipo === 'puno' ? 29 : 27, 0, 7); ctx.fill(); ctx.stroke();
    if (tipo === 'abierta') for (let i = 0; i < 4; i++) { const a = -Math.PI / 2 + (i - 1.5) * .38; ctx.beginPath(); ctx.ellipse(P0[0] + Math.cos(a) * 30, P0[1] + Math.sin(a) * 30, 9, 17, a + Math.PI / 2, 0, 7); ctx.fill(); ctx.stroke(); }
    if (tipo === 'puno') { ctx.strokeStyle = rgba(sh(P, -.45), .7); ctx.lineWidth = 3; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(P0[0] - 14 + i * 12, P0[1] - 20); ctx.lineTo(P0[0] - 14 + i * 12, P0[1] - 6); ctx.stroke(); } }
    ctx.fillStyle = sh(P, -.05); ctx.beginPath(); ctx.ellipse(P0[0] - s * 22, P0[1] - 6, 10, 16, s * .6, 0, 7); ctx.fill();
  }

  function brazo(ctx, S, T, lado, tipo, manga) {
    const [E, M] = ik(S, T, 158, 150, lado);
    const c1 = manga, c2 = ropa === 'remera' || ropa === 'ambo' ? P : manga;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = rgba('#000', .18); ctx.lineWidth = 62; ctx.beginPath(); ctx.moveTo(S[0], S[1]); ctx.lineTo(E[0], E[1]); ctx.lineTo(M[0], M[1]); ctx.stroke();
    ctx.strokeStyle = c2; ctx.lineWidth = 46; ctx.beginPath(); ctx.moveTo(E[0], E[1]); ctx.lineTo(M[0], M[1]); ctx.stroke();
    ctx.strokeStyle = c1; ctx.lineWidth = 56; ctx.beginPath(); ctx.moveTo(S[0], S[1]); ctx.lineTo(E[0], E[1]); ctx.stroke();
    if (c2 === P) { ctx.strokeStyle = c1; ctx.lineWidth = 58; ctx.beginPath(); ctx.moveTo(S[0], S[1]); ctx.lineTo(lerp(S[0], E[0], .75), lerp(S[1], E[1], .75)); ctx.stroke(); }
    mano(ctx, M, tipo, lado);
    return M;
  }

  function torso(ctx, entero, luz) {
    const g = ctx.createLinearGradient(-200, 0, 200, 0); g.addColorStop(0, sh(col, luz < 0 ? .08 : -.22)); g.addColorStop(.55, col); g.addColorStop(1, sh(col, luz > 0 ? .1 : -.22));
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-44, -14);
    ctx.bezierCurveTo(-90, 2, -150, 10, -176, 52); ctx.bezierCurveTo(-198, 92, -200, 160, -196, 240);
    if (entero) { ctx.lineTo(-160, 440); ctx.lineTo(160, 440); } else { ctx.lineTo(-206, 760); ctx.lineTo(206, 760); }
    ctx.lineTo(196, 240); ctx.bezierCurveTo(200, 160, 198, 92, 176, 52); ctx.bezierCurveTo(150, 10, 90, 2, 44, -14); ctx.closePath(); ctx.fill();
    // escote y detalles de la ropa
    ctx.fillStyle = sh(P, -.1);
    if (ropa === 'ambo') { ctx.beginPath(); ctx.moveTo(-44, -14); ctx.lineTo(0, 80); ctx.lineTo(44, -14); ctx.fill(); }
    else { ctx.beginPath(); ctx.moveTo(-44, -14); ctx.quadraticCurveTo(0, 40, 44, -14); ctx.fill(); }
    ctx.strokeStyle = rgba(sh(col, -.4), .8); ctx.lineWidth = 5;
    if (ropa === 'camisa' || ropa === 'saco') { ctx.fillStyle = ropa === 'saco' ? '#f2f2ee' : sh(col, .15); ctx.beginPath(); ctx.moveTo(-48, -16); ctx.lineTo(-10, 60); ctx.lineTo(-58, 40); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(48, -16); ctx.lineTo(10, 60); ctx.lineTo(58, 40); ctx.closePath(); ctx.fill(); }
    if (ropa === 'saco') { ctx.fillStyle = '#f2f2ee'; ctx.beginPath(); ctx.moveTo(-40, -10); ctx.lineTo(0, 60); ctx.lineTo(40, -10); ctx.lineTo(30, 300); ctx.lineTo(-30, 300); ctx.fill();
      ctx.fillStyle = sh(col, -.12); for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * 46, -14); ctx.lineTo(s * 4, 120); ctx.lineTo(s * 14, 320); ctx.lineTo(s * 70, 320); ctx.lineTo(s * 96, 40); ctx.closePath(); ctx.fill(); }
      ctx.fillStyle = '#7a2a2a'; ctx.beginPath(); ctx.moveTo(-9, 30); ctx.lineTo(9, 30); ctx.lineTo(14, 200); ctx.lineTo(0, 225); ctx.lineTo(-14, 200); ctx.fill(); }
    if (ropa === 'campera') { ctx.beginPath(); ctx.moveTo(0, 30); ctx.lineTo(0, 760); ctx.stroke(); ctx.fillStyle = sh(col, -.15); ctx.beginPath(); ctx.moveTo(-60, -20); ctx.lineTo(-28, 40); ctx.lineTo(0, 30); ctx.lineTo(28, 40); ctx.lineTo(60, -20); ctx.lineTo(44, -30); ctx.lineTo(0, 6); ctx.lineTo(-44, -30); ctx.fill();
      ctx.fillStyle = 'rgba(230,240,255,.55)'; ctx.fillRect(-196, 250, 392, 16); }
    if (ropa === 'buzo') { ctx.fillStyle = sh(col, -.18); ctx.beginPath(); ctx.ellipse(0, -6, 90, 30, 0, Math.PI, 0); ctx.fill(); ctx.strokeStyle = '#eee'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-22, 20); ctx.lineTo(-26, 110); ctx.moveTo(22, 20); ctx.lineTo(26, 110); ctx.stroke(); }
    if (ropa === 'overol' || ropa === 'delantal') { ctx.fillStyle = ropa === 'overol' ? '#2f4f7a' : '#e9e2d4'; ctx.beginPath(); ctx.moveTo(-120, 150); ctx.lineTo(120, 150); ctx.lineTo(150, 760); ctx.lineTo(-150, 760); ctx.fill();
      ctx.fillRect(-110, 0, 30, 160); ctx.fillRect(80, 0, 30, 160); }
    // luz de borde del lado de la luz
    ctx.strokeStyle = 'rgba(255,240,215,.28)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(luz * 176, 52); ctx.bezierCurveTo(luz * 198, 92, luz * 200, 160, luz * 196, 300); ctx.stroke();
  }

  function piernas(ctx, ciclo, rodilla = 0) {
    const pant = ropa === 'overol' ? '#2f4f7a' : '#2b2f3a';
    if (rodilla > 0) { // se agarra la rodilla: la pierna derecha (a la izquierda de la pantalla) sube, la otra sostiene
      const r = rodilla; const HL = [70, 430 + 50 * r], FL = [80, 880]; const KL = [80, 655 + 25 * r];
      const HR = [-70, 430 + 50 * r], KR = [-70 - 45 * r, 655 - 220 * r], FR = [-70 - 40 * r, 880 - 210 * r];
      for (const [H0, K, F, os] of [[HL, KL, FL, true], [HR, KR, FR, false]]) { ctx.strokeStyle = os ? sh(pant, -.15) : pant; ctx.lineCap = 'round'; ctx.lineWidth = 74;
        ctx.beginPath(); ctx.moveTo(H0[0], H0[1]); ctx.lineTo(K[0], K[1]); ctx.lineTo(F[0], F[1]); ctx.stroke(); ctx.fillStyle = '#17171c'; ctx.beginPath(); ctx.ellipse(F[0] + 22, F[1] + 26, 52, 24, 0, 0, 7); ctx.fill(); }
      return; }
    for (const s of [-1, 1]) { const a = Math.sin(ciclo + (s > 0 ? Math.PI : 0)) * .42; const rod = Math.max(0, Math.sin(ciclo + (s > 0 ? Math.PI : 0) + 1.2)) * .5;
      const H0 = [s * 70, 430]; const K = [H0[0] + Math.sin(a) * 210, H0[1] + Math.cos(a) * 210]; const F = [K[0] + Math.sin(a - rod) * 200, K[1] + Math.cos(a - rod) * 200];
      ctx.strokeStyle = s > 0 ? sh(pant, -.15) : pant; ctx.lineCap = 'round'; ctx.lineWidth = 74; ctx.beginPath(); ctx.moveTo(H0[0], H0[1]); ctx.lineTo(K[0], K[1]); ctx.lineTo(F[0], F[1]); ctx.stroke();
      ctx.fillStyle = '#17171c'; ctx.beginPath(); ctx.ellipse(F[0] + 22, F[1] + 26, 52, 24, 0, 0, 7); ctx.fill(); }
  }

  // o: {emo, k, t, habla, x, y, s, entero, camina, prop(dibujaProp), sacude, luz, mira}
  return {A, dibujar(ctx, o) {
    const emo = o.emo || 'neutro'; const ex = esp(emo, o.k ?? 1); const t = o.t; const luz = o.luz ?? 1;
    const resp = Math.sin(t * 2.1 + fase) * .012; const temb = emo === 'enojado' ? ruido(t * 9, 3) * 3.5 : emo === 'dolor' ? ruido(t * 11, 2) * 2.2 : emo === 'preocupado' ? ruido(t * 4, 1) * 1.2 : 0;
    const salto = emo === 'sorprendido' ? -Math.max(0, Math.sin(clamp(o.tEmo ?? 1, 0, 1) * Math.PI)) * 40 : 0;
    ctx.save(); ctx.translate(o.x + temb, o.y + salto); ctx.scale(o.s * (o.flip || 1), o.s);
    if (o.entero) { ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(0, 880, 190, 30, 0, 0, 7); ctx.fill(); piernas(ctx, o.camina || 0, o.accion === 'rodilla' ? clamp((o.tEmo ?? 1) * 2.2, 0, 1) : 0); }
    const ag = o.entero && o.accion === 'rodilla' ? clamp((o.tEmo ?? 1) * 2.2, 0, 1) : 0; ctx.save(); ctx.translate(0, 50 * ag); ctx.scale(1, 1 + resp);
    const cab = (ex.cab + ruido(t * .8, fase) * 2.5) * Math.PI / 180; const HS = 1.24;
    const enCabeza = f => { ctx.save(); ctx.translate(0, -20); ctx.rotate(cab); ctx.translate(0, 20 + Math.sin(t * 2.1 + fase) * 2); ctx.translate(0, -20); ctx.scale(HS, HS); ctx.translate(0, 20); f(); ctx.restore(); };
    enCabeza(() => peloAtras(ctx));
    // cuerpo
    torso(ctx, o.entero, luz);
    ctx.fillStyle = sh(P, -.14); ctx.beginPath(); ctx.roundRect(-40, -100, 80, 100, 22); ctx.fill();
    ctx.fillStyle = rgba('#000', .12); ctx.beginPath(); ctx.ellipse(0, -60, 44, 26, 0, 0, 7); ctx.fill();
    const mira = o.mira || [Math.sin(t * .7 + fase) * .4, emo === 'preocupado' ? .4 : 0];
    enCabeza(() => cara(ctx, {ex, t, habla: o.habla || 0, mira, luz, emo}));
    // brazos y gesto
    const ges = GESTO[emo] || GESTO.neutro; const manga = ropa === 'saco' ? sh(col, -.05) : col;
    let TR = ges.R.slice(), TL = ges.L.slice();
    if (o.entero && o.camina !== undefined && !o.prop && emo !== 'sorprendido') { const sw = Math.sin(o.camina) * 70; TR = [-150 - Math.abs(sw) * .2, 360 + sw]; TL = [150 + Math.abs(sw) * .2, 360 - sw]; }
    if (emo === 'enojado') { TR[1] += Math.sin(t * 14) * 10; TL[1] += Math.sin(t * 14 + 1) * 10; }
    if (o.prop) TL = [70, 250];
    if (o.accion === 'rodilla' && o.entero) { TR = [-112, 372 + Math.sin(t * 5) * 6]; if (!o.prop) TL = [-30, 400]; }
    if (o.accion === 'cabeza') TR = [-118, -270];
    // gesto propio del personaje (su firma), en los planos tranquilos
    const gs = (emo === 'neutro' || emo === 'aliviado') && !o.accion ? o.gesto : null; let gAb = false;
    if (gs === 'nada') { TR = [-110 + Math.sin(t * 7) * 34, -40]; gAb = true; }
    if (gs === 'palmas') { TR = [-215, 130]; if (!o.prop) TL = [215, 130]; gAb = true; }
    if (gs === 'hombros') { TR = [-245, 300]; if (!o.prop) TL = [245, 300]; gAb = true; }
    if (gs === 'audio' && o.prop) TL = [34, -30];
    if (gs === 'lejos' && o.prop) TL = [175, -95];
    if (gs === 'cuenta' && o.prop) { TL = [70, 110]; TR = [-10, 160]; }
    if (gs === 'subraya' && o.prop) TL = [50, 170 + Math.sin(t * 5) * 20];
    const kk = eOut(clamp(o.tEmo ?? 1, 0, 1) * 1.6);
    const base = GESTO.neutro; TR = [lerp(base.R[0], TR[0], kk), lerp(base.R[1], TR[1], kk)]; if (!o.prop) TL = [lerp(base.L[0], TL[0], kk), lerp(base.L[1], TL[1], kk)];
    const tipoR = gAb ? 'abierta' : ges.puno ? 'puno' : ges.abierta ? 'abierta' : 'normal';
    brazo(ctx, [-158, 52], TR, -1, tipoR, manga);
    const ML = brazo(ctx, [158, 52], TL, 1, o.prop ? 'normal' : (ges.puno ? 'puno' : emo === 'sorprendido' ? 'abierta' : 'normal'), manga);
    if (o.prop) { ctx.save(); ctx.translate(ML[0] - 20, ML[1] - 40); o.prop(ctx); ctx.restore(); mano(ctx, ML, 'normal', 1); }
    ctx.restore();
    // efectos de emoción (sin texto)
    if (emo === 'preocupado' || emo === 'dolor') { const f = ((t * .7 + fase) % 1); ctx.fillStyle = 'rgba(190,225,255,.9)'; ctx.beginPath(); const sx = 100, sy = -250 + f * 120;
      ctx.moveTo(sx, sy - 22); ctx.bezierCurveTo(sx + 14, sy, sx + 14, sy + 14, sx, sy + 14); ctx.bezierCurveTo(sx - 14, sy + 14, sx - 14, sy, sx, sy - 22); ctx.globalAlpha = 1 - f * .7; ctx.fill(); ctx.globalAlpha = 1; }
    if (emo === 'enojado') { for (let i = 0; i < 2; i++) { const f = ((t * .9 + i * .5) % 1); ctx.fillStyle = `rgba(235,235,240,${.55 * (1 - f)})`;
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * (120 + f * 30), -330 - f * 110, 10 + f * 22, 0, 7); ctx.fill(); } } }
    if (emo === 'sorprendido') { const f = clamp(o.tEmo ?? 1, 0, 1); if (f < .9) { ctx.strokeStyle = `rgba(255,255,255,${.9 * (1 - f)})`; ctx.lineWidth = 8; ctx.lineCap = 'round';
      for (let i = 0; i < 7; i++) { const a = -Math.PI * (.15 + i * .117); const r1 = 150 + f * 60, r2 = 200 + f * 110; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r1, -170 + Math.sin(a) * r1); ctx.lineTo(Math.cos(a) * r2, -170 + Math.sin(a) * r2); ctx.stroke(); } } }
    if (emo === 'aliviado') { for (let i = 0; i < 5; i++) { const f = ((t * .35 + i / 5) % 1); const a = i * 1.3 + fase; ctx.fillStyle = `rgba(255,236,170,${.8 * Math.sin(f * Math.PI)})`;
      const x = Math.cos(a) * (150 + f * 40), y = -200 + Math.sin(a) * 120 - f * 60; ctx.beginPath(); for (let j = 0; j < 8; j++) { const r = j % 2 ? 4 : 13; const aa = j * Math.PI / 4; ctx.lineTo(x + Math.cos(aa) * r, y + Math.sin(aa) * r); } ctx.fill(); } }
    ctx.restore();
  }};
}
