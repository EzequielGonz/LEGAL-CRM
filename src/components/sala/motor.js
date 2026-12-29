/* eslint-disable */
// @ts-nocheck
// GENERADO por scripts/sala/armar-motor.mjs a partir de docs/ejecucion-plan-2512/muestra-inicio. No se edita a mano.
import { AdditiveBlending, BackSide, BoxGeometry, BufferGeometry, CanvasTexture, CatmullRomCurve3, CircleGeometry, Color, CubeUVReflectionMapping, CylinderGeometry, DataTexture, DepthTexture, DirectionalLight, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, FrontSide, Group, HalfFloatType, HemisphereLight, InstancedMesh, LinearFilter, MathUtils, Matrix3, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, NormalBlending, Object3D, OrthographicCamera, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PointLight, Points, PointsMaterial, Quaternion, RepeatWrapping, RingGeometry, SRGBColorSpace, Scene, ShaderChunk, ShaderMaterial, SphereGeometry, Sprite, SpriteMaterial, TorusGeometry, TubeGeometry, UnsignedIntType, Vector2, Vector3, Vector4, WebGLRenderTarget, WebGLRenderer } from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
const T = { AdditiveBlending, BackSide, BoxGeometry, BufferGeometry, CanvasTexture, CatmullRomCurve3, CircleGeometry, Color, CubeUVReflectionMapping, CylinderGeometry, DataTexture, DepthTexture, DirectionalLight, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, FrontSide, Group, HalfFloatType, HemisphereLight, InstancedMesh, LinearFilter, MathUtils, Matrix3, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, NormalBlending, Object3D, OrthographicCamera, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PointLight, Points, PointsMaterial, Quaternion, Reflector, RepeatWrapping, RingGeometry, RoundedBoxGeometry, SRGBColorSpace, Scene, ShaderChunk, ShaderMaterial, SphereGeometry, Sprite, SpriteMaterial, TorusGeometry, TubeGeometry, UnsignedIntType, Vector2, Vector3, Vector4, WebGLRenderTarget, WebGLRenderer };

/** Arma la sala en op.nodos.stage. Todo lo que escucha o repite se corta con op.senal. */
export async function montarMotor(op) {
const G = { DATOS: { negocios: op.negocios }, LOGOS_IMG: op.logos };
const vivo = () => !op.senal.aborted;
const respiro = async (n) => { op.alAvanzar?.(n); await new Promise((ok) => globalThis.requestAnimationFrame(() => setTimeout(ok, 0))); if (!vivo()) throw new DOMException("Se cerró la sala", "AbortError"); };
const addEventListener = (t, f, o) => globalThis.addEventListener(t, f, { ...o, signal: op.senal });
const requestAnimationFrame = (f) => (vivo() ? globalThis.requestAnimationFrame((t) => { if (vivo()) f(t); }) : 0);
const setInterval = (f, ms) => { const id = globalThis.setInterval(f, ms); op.senal.addEventListener("abort", () => clearInterval(id)); return id; };

// Pantallas de la sala: la de pared y las cuatro bandejas de escritorio (canvas 2D).
// Datos inventados para la muestra (vienen de datos.js). Ver CONTRATO.md.
// `plano`: solo la pared, a media medida y sin las texturas caras (para ponerla sobre la foto, sin 3D). Los escritorios
// se dibujan recién cuando se piden.
G.pantallas = ({ T, plano = false }) => {
  const N = G.DATOS.negocios;
  const W = 2100, H = 1155, w = 1400, h = 770;
  const MARFIL = '#f6ead6', APAGADO = '#c3b49e', BRONCE = '#d39a62', MENTA = '#8de4c8';
  const FUENTE = op.letra;
  const ver = (v) => (v == null ? '—' : typeof v === 'number' ? v.toLocaleString('es-AR') : v); // sin dato no es cero
  const ZONA = 'America/Argentina/Buenos_Aires';
  const horaMinuto = (d) => d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: ZONA });
  const quieto = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

  // ---------- utilidades ----------
  const lienzo = (ancho, alto) => { const c = document.createElement('canvas'); c.width = ancho; c.height = alto; return c; };
  let semilla = 7;
  const azar = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;
  const fuente = (c, tam, peso = 600) => { c.font = `${peso} ${tam}px ${FUENTE}`; };
  // Escribe y achica si no entra en `max`.
  function texto(c, s, x, y, tam, color = MARFIL, peso = 600, max = 0, alinear = 'left') {
    s = String(s);
    fuente(c, tam, peso);
    if (max) { const m = c.measureText(s).width; if (m > max) { tam = Math.floor(tam * max / m); fuente(c, tam, peso); } }
    c.textAlign = alinear; c.textBaseline = 'alphabetic';
    c.save(); c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowOffsetY = Math.max(2, tam * .025); c.shadowBlur = 4;
    c.fillStyle = color; c.fillText(s, x, y); c.restore();
    const ancho = c.measureText(s).width;
    c.textAlign = 'left';
    return ancho;
  }
  const forma = (c, x, y, a, b, r) => { c.beginPath(); c.roundRect(x, y, a, b, r); };
  const relleno = (c, x, y, a, b, r, estilo) => { forma(c, x, y, a, b, r); c.fillStyle = estilo; c.fill(); };
  function degrade(c, x0, y0, x1, y1, paradas) {
    const g = c.createLinearGradient(x0, y0, x1, y1);
    paradas.forEach((col, i) => g.addColorStop(i / (paradas.length - 1), col));
    return g;
  }
  function luz(c, x, y, r, color) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color); g.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
    c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Objeto apoyado: sombra de contacto, sombra larga y canto iluminado desde arriba a la izquierda.
  function placa(c, x, y, a, b, r, estilo, { sombra = 30, canto = .3, pinta } = {}) {
    c.save();
    c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = sombra; c.shadowOffsetX = sombra * .25; c.shadowOffsetY = sombra * .55;
    relleno(c, x, y, a, b, r, '#0d0c0b');
    c.shadowBlur = 5; c.shadowOffsetX = 2; c.shadowOffsetY = 4;
    relleno(c, x, y, a, b, r, '#0d0c0b');
    c.restore();
    c.save(); forma(c, x, y, a, b, r); c.clip();
    c.fillStyle = estilo; c.fillRect(x, y, a, b);
    if (pinta) pinta();
    c.restore();
    forma(c, x + 1.5, y + 1.5, a - 3, b - 3, Math.max(0, r - 1));
    c.lineWidth = 3;
    c.strokeStyle = degrade(c, x, y, x + a * .35, y + b, [`rgba(255,238,210,${canto})`, 'rgba(255,238,210,.04)', 'rgba(0,0,0,.45)']);
    c.stroke();
  }
  function grano(c, ancho, alto, fuerza = .05, paso = 3) {
    const t = lienzo(256, 256), g = t.getContext('2d');
    for (let y = 0; y < 256; y += paso) for (let x = 0; x < 256; x += paso) {
      const v = azar();
      g.fillStyle = v > .5 ? `rgba(255,240,215,${(v - .5) * 2 * fuerza})` : `rgba(0,0,0,${(.5 - v) * 3 * fuerza})`;
      g.fillRect(x, y, paso, paso);
    }
    c.fillStyle = c.createPattern(t, 'repeat'); c.fillRect(0, 0, ancho, alto);
  }
  function vineta(c, ancho, alto, fuerza = .55) {
    const g = c.createRadialGradient(ancho * .42, alto * .3, alto * .2, ancho * .5, alto * .5, ancho * .7);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${fuerza})`);
    c.fillStyle = g; c.fillRect(0, 0, ancho, alto);
  }
  function logo(c, i, cx, cy, lado) {
    const img = (G.LOGOS_IMG || [])[i];
    if (!img || !(img.naturalWidth || img.width)) return;
    c.save(); c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = lado * .05; c.shadowOffsetY = lado * .04;
    c.drawImage(img, cx - lado / 2, cy - lado / 2, lado, lado);
    if (i === 0) { // el dorado de VITA es de trazo fino: se refuerza para que se lea de lejos
      c.shadowColor = 'transparent'; c.filter = 'brightness(1.35)';
      c.drawImage(img, cx - lado / 2, cy - lado / 2, lado, lado);
      c.drawImage(img, cx - lado / 2 + 1, cy - lado / 2, lado, lado);
    }
    c.restore();
  }

  // ---------- materiales de cada negocio (se generan una vez) ----------
  function cuero(c, a, b) {
    c.fillStyle = '#1b2c4d'; c.fillRect(0, 0, a, b);
    // poros: cada uno con luz arriba a la izquierda y sombra abajo a la derecha
    for (let i = 0; i < a * b / 120; i++) {
      const x = azar() * a, y = azar() * b, r = 3 + azar() * 6, g = azar() * 3.14;
      c.fillStyle = 'rgba(0,0,8,.34)'; c.beginPath(); c.ellipse(x + 1.6, y + 1.8, r, r * .7, g, 0, 7); c.fill();
      c.fillStyle = 'rgba(122,156,222,.13)'; c.beginPath(); c.ellipse(x - .8, y - .9, r * .82, r * .55, g, 0, 7); c.fill();
    }
    c.lineCap = 'round';
    for (let i = 0; i < 90; i++) { // arrugas
      let x = azar() * a, y = azar() * b; c.beginPath(); c.moveTo(x, y);
      c.quadraticCurveTo(x + azar() * 90 - 45, y + azar() * 60 - 30, x + azar() * 160 - 80, y + azar() * 80 - 40);
      c.strokeStyle = 'rgba(3,6,18,.3)'; c.lineWidth = 2; c.stroke();
    }
  }
  function trama(c, a, b) {
    c.fillStyle = '#23211f'; c.fillRect(0, 0, a, b);
    grano(c, a, b, .09, 2);
    // trama de imprenta: puntos que crecen hacia la esquina de arriba a la derecha
    for (let y = 0, f = 0; y < b + 20; y += 17, f++) for (let x = (f % 2) * 9; x < a + 20; x += 18) {
      const d = Math.max(0, 1 - Math.hypot(x - a, y) / (a * .62));
      c.fillStyle = d > .04 ? `rgba(255,122,52,${.16 + d * .5})` : 'rgba(255,235,210,.07)';
      c.beginPath(); c.arc(x, y, 1.7 + d * d * 8, 0, 7); c.fill();
    }
  }
  function tejido(c, a, b) {
    c.fillStyle = '#0d2b23'; c.fillRect(0, 0, a, b);
    const p = 14;
    for (let y = 0, f = 0; y < b; y += p / 2, f++) for (let x = (f % 2) * p / 2 - p; x < a; x += p) {
      const v = azar() * .07;
      c.fillStyle = `rgba(92,170,135,${.19 + v})`; c.fillRect(x, y + 1, p - 4, p / 2 - 2);
      c.fillStyle = 'rgba(210,255,230,.13)'; c.fillRect(x + 1, y + 1, p - 6, 1.6);
      c.fillStyle = 'rgba(0,0,0,.38)'; c.fillRect(x, y + p / 2 - 1.5, p - 3, 2);
    }
    for (let x = 0; x < a; x += 9 + azar() * 40) { c.fillStyle = `rgba(0,0,0,${azar() * .14})`; c.fillRect(x, 0, 3 + azar() * 7, b); }
  }
  function cepillado(c, a, b, claro) {
    c.fillStyle = degrade(c, 0, 0, a, b, claro ? ['#dfe4e8', '#a7b0b9', '#c9cfd5', '#8f98a2'] : ['#4a5058', '#2b3036', '#383e45', '#202429']);
    c.fillRect(0, 0, a, b);
    for (let i = 0; i < b * 2.2; i++) {
      const x = azar() * a - 200, y = azar() * b, l = 120 + azar() * 600;
      c.fillStyle = azar() > .5 ? `rgba(255,255,255,${azar() * (claro ? .3 : .1)})` : `rgba(10,14,20,${azar() * (claro ? .17 : .3)})`;
      c.fillRect(x, y, l, .6 + azar() * 1.4);
    }
  }
  const pintores = [cuero, trama, tejido, (c, a, b) => cepillado(c, a, b, false)], hechas = [];
  const unaVez = (k, alto, pintar) => { if (!hechas[k]) { hechas[k] = lienzo(w, alto); pintar(hechas[k].getContext('2d'), w, alto); } return hechas[k]; };
  const textura = (i) => unaVez(i, h, pintores[i]);
  const aluminio = () => unaVez(4, 250, (c, a, b) => cepillado(c, a, b, true));

  // ---------- salida ----------
  const escala = plano ? .5 : 1;
  const salidas = [lienzo(W * escala, H * escala), lienzo(w, h), lienzo(w, h), lienzo(w, h), lienzo(w, h)];
  const mats = salidas.map((cv) => {
    const map = new T.CanvasTexture(cv);
    map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8;
    return new T.MeshBasicMaterial({ map });
  });
  const marcar = (i) => { mats[i].map.needsUpdate = true; };

  // ---------- puestos ----------
  const resaltados = [false, false, false, false];
  function puesto(i, resaltado = false) {
    const n = N[i];
    if (!n) return;
    resaltados[i] = !!resaltado;
    const c = salidas[i + 1].getContext('2d');
    const acento = n.tinta;
    c.clearRect(0, 0, w, h);
    c.drawImage(textura(i), 0, 0);
    luz(c, 250, -60, 1000, `rgba(255,224,180,${resaltado ? .27 : .15})`);
    vineta(c, w, h, resaltado ? .3 : .5);

    // detalle propio y encabezado
    let tituloColor = MARFIL, rubroColor = acento;
    if (i === 0) { // filete dorado doble y costura
      const oro = degrade(c, 0, 0, w, h, ['#fbe3a6', '#a97c34', '#f0cf86', '#8a6428']);
      c.strokeStyle = oro; c.lineWidth = 7; forma(c, 20, 20, w - 40, h - 40, 20); c.stroke();
      c.lineWidth = 2.5; forma(c, 36, 36, w - 72, h - 72, 12); c.stroke();
      c.fillStyle = oro; c.fillRect(300, 232, 560, 4);
    } else if (i === 1) { // marcas de registro y regla naranja
      c.fillStyle = degrade(c, 0, 0, w, 0, ['#ff5a1f', '#ffb13b']); c.fillRect(0, 0, w, 20);
      c.strokeStyle = 'rgba(246,234,214,.55)'; c.lineWidth = 2;
      [[w - 62, 70], [w - 62, h - 40]].forEach(([x, y]) => {
        c.beginPath(); c.arc(x, y, 15, 0, 7); c.moveTo(x - 25, y); c.lineTo(x + 25, y); c.moveTo(x, y - 25); c.lineTo(x, y + 25); c.stroke();
      });
    } else if (i === 2) { // costura del tejido
      c.save(); c.setLineDash([24, 14]); c.lineCap = 'round';
      c.lineWidth = 6; c.strokeStyle = 'rgba(0,0,0,.55)'; forma(c, 27, 29, w - 50, h - 50, 30); c.stroke();
      c.strokeStyle = '#9fd9ba'; forma(c, 25, 25, w - 50, h - 50, 30); c.stroke(); c.restore();
    } else { // banda de aluminio con tornillos
      placa(c, -10, -10, w + 20, 255, 0, '#aab', { canto: .5, pinta: () => c.drawImage(aluminio(), 0, -5, w, 260) });
      [[w - 60, 55], [w - 60, 180]].forEach(([x, y]) => {
        c.fillStyle = degrade(c, x - 16, y - 16, x + 16, y + 16, ['#f4f6f8', '#59616b']); c.beginPath(); c.arc(x, y, 16, 0, 7); c.fill();
        c.strokeStyle = '#333a42'; c.lineWidth = 4; c.beginPath(); c.moveTo(x - 9, y + 5); c.lineTo(x + 9, y - 5); c.stroke();
      });
      tituloColor = '#14181d'; rubroColor = '#2c343d';
    }

    // logo en su chapa
    const chapa = ['#0e1830', '#161413', '#f1ead9', '#171b20'][i];
    placa(c, 62, 54, 190, 190, i === 0 ? 95 : 30, chapa, { canto: .5, sombra: 26 });
    if (i === 0) { c.strokeStyle = '#d8b168'; c.lineWidth = 6; c.beginPath(); c.arc(157, 149, 88, 0, 7); c.stroke(); }
    logo(c, i, 157, 149, i === 0 ? 190 : 176);
    const solido = i === 3; // sobre aluminio la sombra oscura embarra el texto
    if (solido) {
      fuente(c, 92, 750); c.fillStyle = 'rgba(255,255,255,.6)'; c.fillText(n.nombre, 298, 153);
      c.fillStyle = tituloColor; c.fillText(n.nombre, 298, 150);
      fuente(c, 52, 600); c.fillStyle = rubroColor; c.fillText('Bandeja de ' + n.rubro, 298, 215);
    } else {
      texto(c, n.nombre, 298, 150, 100, tituloColor, 750, w - 410);
      texto(c, 'Bandeja de ' + n.rubro, 298, 214, 50, rubroColor, 600);
    }

    // dos cifras
    const tarjeta = ['#0f1b35', '#191716', '#0a231c', '#1c2025'][i];
    [[n.captados, ['Captados', 'sin derivar'], 62], [n.esperan, ['Esperan', 'respuesta'], 716]].forEach(([valor, rot, x], k) => {
      placa(c, x, 278, 622, 232, 22, tarjeta, { pinta: () => luz(c, x + 120, 260, 420, 'rgba(255,230,195,.11)') });
      if (k === 1) relleno(c, x + 22, 300, 12, 188, 6, acento);
      const ancho = texto(c, ver(valor), x + 62, 463, 212, k === 1 ? acento : MARFIL, 800, 270);
      const tx = x + 62 + Math.max(ancho, 130) + 34;
      texto(c, rot[0], tx, 384, 66, MARFIL, 650, x + 596 - tx);
      texto(c, rot[1], tx, 456, 66, MARFIL, 650, x + 596 - tx);
    });

    // curva de la semana
    placa(c, 62, 536, 1276, 188, 22, tarjeta, {});
    if (n.dias) {
      texto(c, 'Escribieron', 96, 616, 50, MARFIL, 650);
      texto(c, 'en la semana', 96, 674, 46, APAGADO, 500);
      const d = n.dias, max = Math.max(...d, 1), min = Math.min(...d), x0 = 440, x1 = 1292;
      const p = d.map((v, k) => [x0 + (x1 - x0) * k / (d.length - 1), 696 - (v - min) / (max - min || 1) * 126]);
      const trazo = () => {
        c.beginPath(); c.moveTo(p[0][0], p[0][1]);
        for (let k = 1; k < p.length; k++) { const m = (p[k - 1][0] + p[k][0]) / 2; c.bezierCurveTo(m, p[k - 1][1], m, p[k][1], p[k][0], p[k][1]); }
      };
      trazo(); c.lineTo(x1, 724); c.lineTo(x0, 724); c.closePath();
      c.save(); c.globalAlpha = .34; c.fillStyle = degrade(c, 0, 560, 0, 724, [acento, 'rgba(0,0,0,0)']); c.fill(); c.restore();
      c.lineCap = 'round';
      c.save(); c.translate(0, 6); trazo(); c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = 15; c.stroke(); c.restore();
      trazo(); c.strokeStyle = acento; c.lineWidth = 13; c.stroke();
      const [ux, uy] = p[p.length - 1];
      c.fillStyle = MARFIL; c.beginPath(); c.arc(ux, uy, 17, 0, 7); c.fill();
    } else { // la semana en dos barras: los que escribieron y, de ellos, cuántos quedaron captados
      const sem = n.semana || {}, tope = Math.max(sem.escribieron || 0, sem.captados || 0, 1);
      texto(c, 'Esta semana', 96, 645, 50, APAGADO, 500, 290);
      [['escribieron', sem.escribieron, MARFIL], ['captados', sem.captados, acento]].forEach(([rot, v, color], k) => {
        const y = 560 + k * 80;
        texto(c, ver(v), 520, y + 50, 58, color, 750, 120, 'right');
        texto(c, rot, 544, y + 48, 44, MARFIL, 500);
        barra(c, 840, y + 14, 452, 36, (v || 0) / tope, color);
      });
    }

    // reflejo del vidrio
    c.fillStyle = degrade(c, 0, 0, w * .7, h, ['rgba(255,240,220,.07)', 'rgba(255,240,220,0)', 'rgba(255,240,220,0)']);
    c.fillRect(0, 0, w, h);
    if (resaltado) {
      c.save(); c.shadowColor = acento; c.shadowBlur = 40; c.strokeStyle = acento; c.lineWidth = 16; c.strokeRect(8, 8, w - 16, h - 16); c.restore();
    }
    marcar(i + 1);
  }

  // ---------- pared ----------
  const pared = salidas[0], P = pared.getContext('2d');
  const fondo = lienzo(W * escala, H * escala);
  P.scale(escala, escala);
  (() => {
    const c = fondo.getContext('2d'); c.scale(escala, escala);
    c.fillStyle = degrade(c, 0, 0, W * .4, H, ['#211d1a', '#151413', '#0d1412']); c.fillRect(0, 0, W, H);
    luz(c, 380, -140, 1250, 'rgba(232,166,96,.17)');
    luz(c, W, H + 100, 1100, 'rgba(40,120,108,.2)');
    for (let x = 0; x < W; x += 6) { c.fillStyle = `rgba(255,228,190,${azar() * .016})`; c.fillRect(x, 0, 2, H); } // veta vertical
    grano(c, W, H, .06, plano ? 5 : 2);
    vineta(c, W, H, .5);
    c.strokeStyle = degrade(c, 0, 0, W, H, ['#f0c590', '#7d532f', '#d39a62', '#5b3a22']);
    c.lineWidth = 10; forma(c, 16, 16, W - 32, H - 32, 22); c.stroke();
  })();
  let modo = 'hoy', minuto = '', ultima = null, copia = null;
  const limpiar = () => { P.clearRect(0, 0, W, H); P.drawImage(fondo, 0, 0, W, H); };

  // Barra metálica en una canaleta.
  function barra(c, x, y, largo, alto, fraccion, color) {
    relleno(c, x, y, largo, alto, alto / 2, 'rgba(0,0,0,.55)');
    forma(c, x, y, largo, alto, alto / 2); c.strokeStyle = 'rgba(255,232,200,.13)'; c.lineWidth = 2; c.stroke();
    if (fraccion <= 0) return;
    const a = Math.max(alto, largo * Math.min(1, fraccion));
    placa(c, x, y, a, alto, alto / 2, color, {
      sombra: 16, canto: .55,
      pinta: () => { c.fillStyle = degrade(c, 0, y, 0, y + alto, ['rgba(255,255,255,.42)', 'rgba(255,255,255,0)', 'rgba(0,0,0,.38)']); c.fillRect(x, y, a, alto); }
    });
  }
  // Ficha de la marca: su material y su logo.
  function ficha(c, i, x, y, lado) {
    placa(c, x, y, lado, lado, lado * .2, '#171513', {
      sombra: 18, canto: .55,
      pinta: () => {
        if (plano) { c.fillStyle = ['#1b2c4d', '#23211f', '', '#343a41'][i]; c.fillRect(x, y, lado, lado); }
        else c.drawImage(textura(i), 500, 260, lado * 2, lado * 2, x, y, lado, lado);
        if (i === 2) { c.fillStyle = '#f1ead9'; c.fillRect(x, y, lado, lado); }
      }
    });
    logo(c, i, x + lado / 2, y + lado / 2, lado * (i === 0 ? 1.12 : .9));
  }

  function hoy() {
    modo = 'hoy';
    const d = new Date();
    minuto = horaMinuto(d);
    limpiar();
    const c = P;
    const leidos = N.filter((n) => n.esperan != null), faltan = N.some((n) => n.esperan == null && !n.inactivo);
    const suma = leidos.reduce((s, n) => s + n.esperan, 0), total = !leidos.length || (faltan && !suma) ? null : suma; // «0» solo si se leyeron todos
    texto(c, minuto, 100, 340, 330, MARFIL, 700, 800);
    const fecha = d.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: ZONA }).replace(',', '');
    texto(c, fecha.charAt(0).toUpperCase() + fecha.slice(1), 112, 425, 58, APAGADO, 500, 780);
    placa(c, 960, 76, 1064, 372, 30, '#2a1d15', {
      pinta: () => { // nogal
        for (let y = 76; y < 448; y += 3) { c.fillStyle = `rgba(${azar() > .5 ? '150,95,58' : '8,4,2'},${.08 + azar() * .24})`; c.fillRect(960, y + Math.sin(y * .09) * 3, 1064, 1 + azar() * 3); }
        luz(c, 1150, 40, 700, 'rgba(255,205,140,.2)');
      }
    });
    const an = texto(c, ver(total), 1020, 362, 300, MENTA, 800, 380);
    const tx = 1020 + an + 48;
    texto(c, total === 1 ? 'persona espera' : 'personas esperan', tx, 250, 90, MARFIL, 700, 1990 - tx);
    texto(c, faltan ? 'falta leer una parte' : 'respuesta', tx, 352, 90, faltan ? BRONCE : MARFIL, 700, 1990 - tx);

    const max = Math.max(...N.map((n) => n.esperan || 0), 1);
    N.forEach((n, i) => {
      const y = 492 + i * 156;
      placa(c, 76, y, 1948, 140, 24, 'rgba(38,33,29,1)', { sombra: 22, canto: .2 });
      ficha(c, i, 100, y + 14, 112);
      texto(c, n.corto, 252, y + (n.viejo ? 70 : 94), 68, MARFIL, 650, 500);
      if (n.viejo) texto(c, n.viejo, 252, y + 122, 42, APAGADO, 500, 500);
      barra(c, 790, y + 45, 980, 50, (n.esperan || 0) / max, n.tinta);
      texto(c, ver(n.esperan), 1976, y + 112, 118, n.tinta, 800, 190, 'right');
    });
    ultima = hoy; marcar(0);
  }

  function renglones(c, s, max) {
    const salida = [''];
    String(s).split(/\s+/).forEach((palabra) => {
      const k = salida.length - 1, prueba = (salida[k] + ' ' + palabra).trim();
      if (c.measureText(prueba).width <= max || !salida[k]) salida[k] = prueba; else salida.push(palabra);
    });
    return salida;
  }
  function respuesta(dato = {}) {
    modo = 'respuesta';
    limpiar();
    const c = P, filas = (dato.filas || []).slice(0, 6);
    emblema(c, 148, 152, 68, 0);
    texto(c, dato.titulo || '', 260, 190, 104, MARFIL, 750, 1760);
    c.fillStyle = degrade(c, 80, 0, 2020, 0, [BRONCE, 'rgba(211,154,98,0)']); c.fillRect(80, 252, 1940, 5);
    const hayNota = !!dato.nota;
    const zona = hayNota ? 690 : 800, alto = Math.min(190, zona / Math.max(1, filas.length));
    const max = Math.max(...filas.map((f) => Math.abs(parseFloat(f.valor)) || 0), 1);
    const y0 = 290 + (zona - alto * filas.length) / 2;
    filas.forEach((f, k) => {
      const y = y0 + k * alto, n = N[f.negocio] || N[0], idx = N.indexOf(n), ph = alto - 18;
      placa(c, 76, y, 1948, ph, 24, '#26211d', { sombra: 22, canto: .2 });
      const lado = Math.min(128, ph - 24);
      ficha(c, idx, 100, y + (ph - lado) / 2, lado);
      texto(c, f.etiqueta || n.corto, 100 + lado + 38, y + ph / 2 + 22, Math.min(64, ph * .46), MARFIL, 650, 600 - lado);
      const bh = Math.min(56, ph * .38);
      barra(c, 770, y + (ph - bh) / 2, 900, bh, (Math.abs(parseFloat(f.valor)) || 0) / max, n.tinta);
      const tam = Math.min(132, ph * .84);
      texto(c, ver(f.valor), 1984, y + ph / 2 + tam * .36, tam, n.tinta, 800, 280, 'right');
    });
    if (hayNota) {
      fuente(c, 54, 500);
      const l = renglones(c, dato.nota, 1900);
      if (l.length > 2) { l.length = 2; l[1] += '…'; }
      l.forEach((s, k) => texto(c, s, 100, (l.length === 1 ? 1062 : 1030) + k * 66, 54, APAGADO, 500, 1900));
    }
    ultima = () => respuesta(dato); marcar(0);
  }

  // Jarvis: tres arcos y un trazo, como el cartel de la sala.
  function emblema(c, x, y, r, giro) {
    c.lineCap = 'round'; c.lineWidth = r * .15;
    for (let i = 0; i < 3; i++) {
      const rr = r * (1 - i * .3), a = Math.PI + giro * (i === 1 ? -1.3 : 1) * (1 + i * .35);
      c.strokeStyle = i === 1 ? BRONCE : MENTA;
      c.beginPath(); c.arc(x, y, rr, a, a + Math.PI * 1.45); c.stroke();
    }
    c.fillStyle = MARFIL; c.beginPath(); c.arc(x, y, r * .13, 0, 7); c.fill();
  }

  // "Pensando": todo lo caro queda dibujado de antemano.
  const CX = W / 2, CY = 500;
  const nodos = [[330, 270], [330, 730], [1770, 270], [1770, 730]];
  const orden = [0, 2, 1, 3]; // qué negocio va en cada esquina
  const curva = (k, u) => {
    const [x, y] = nodos[k], lado = x < CX ? 1 : -1;
    const a = [x + lado * 120, y], b = [CX - lado * 420, y], d = [CX - lado * 420, CY], e = [CX - lado * 225, CY];
    const v = 1 - u, p = (j) => v * v * v * a[j] + 3 * v * v * u * b[j] + 3 * v * u * u * d[j] + u * u * u * e[j];
    return [p(0), p(1)];
  };
  let base = null;
  const brillo = lienzo(160, 160);
  luz(brillo.getContext('2d'), 80, 80, 80, 'rgba(141,228,200,.6)');
  luz(brillo.getContext('2d'), 80, 80, 30, 'rgba(235,255,247,1)');
  const halo = lienzo(800, 800); luz(halo.getContext('2d'), 400, 400, 400, 'rgba(91,196,164,.3)');
  function armarBase() {
    base = lienzo(W, H);
    const c = base.getContext('2d');
    c.drawImage(fondo, 0, 0);
    nodos.forEach(([x, y], k) => {
      const i = orden[k];
      c.beginPath(); c.moveTo(...curva(k, 0));
      for (let u = 1; u <= 30; u++) c.lineTo(...curva(k, u / 30));
      c.lineCap = 'round'; c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = 16; c.stroke();
      c.strokeStyle = 'rgba(211,154,98,.55)'; c.lineWidth = 6; c.stroke();
      ficha(c, i, x - 110, y - 110, 220);
      texto(c, N[i].corto, x, y + 190, 66, MARFIL, 650, 440, 'center');
    });
    // dial de bronce
    placa(c, CX - 225, CY - 225, 450, 450, 225, '#1b1815', { sombra: 60, canto: .4 });
    c.strokeStyle = degrade(c, CX - 225, CY - 225, CX + 225, CY + 225, ['#f3cb98', '#6d482a', '#c48d58']);
    c.lineWidth = 20; c.beginPath(); c.arc(CX, CY, 212, 0, 7); c.stroke();
    c.lineWidth = 3; c.strokeStyle = 'rgba(246,234,214,.3)';
    for (let k = 0; k < 60; k++) {
      const a = k / 60 * Math.PI * 2, r = k % 5 ? 187 : 178;
      c.beginPath(); c.moveTo(CX + Math.cos(a) * r, CY + Math.sin(a) * r); c.lineTo(CX + Math.cos(a) * 196, CY + Math.sin(a) * 196); c.stroke();
    }
    texto(c, 'Jarvis está mirando', CX, 990, 88, MARFIL, 700, 1500, 'center');
    texto(c, 'las cuatro bandejas', CX, 1088, 88, MARFIL, 700, 1500, 'center');
  }
  function pensando(t = 0) {
    modo = 'pensando';
    if (!base) armarBase();
    const s = quieto.matches ? 0 : t;
    const c = P;
    c.drawImage(base, 0, 0);
    c.globalAlpha = .75 + .25 * Math.sin(s * 2.4);
    c.drawImage(halo, CX - 400, CY - 400);
    c.globalAlpha = 1;
    for (let k = 0; k < 4; k++) {
      for (let j = 0; j < 9; j++) { // pulso que viaja de cada bandeja hacia Jarvis
        const u = (s * .55 + k * .23) % 1 - j * .022;
        if (u < 0) continue;
        const [x, y] = curva(k, u), lado = 92 - j * 8;
        c.globalAlpha = 1 - j * .105;
        c.drawImage(brillo, x - lado / 2, y - lado / 2, lado, lado);
      }
    }
    c.globalAlpha = 1;
    emblema(c, CX, CY, 145, s * 1.6);
    ultima = null; marcar(0);
  }

  // f: 0 encendida, 1 apagada del todo (sirve para fundir).
  function apagada(f = 1) {
    f = Math.max(0, Math.min(1, +f));
    if (modo !== 'apagada') {
      copia = copia || lienzo(W, H);
      const c = copia.getContext('2d'); c.clearRect(0, 0, W, H); c.drawImage(pared, 0, 0);
      modo = 'apagada';
    }
    P.drawImage(copia, 0, 0);
    P.globalAlpha = f; P.fillStyle = '#0a0908'; P.fillRect(0, 0, W, H);
    P.fillStyle = degrade(P, 0, 0, W * .7, H, ['rgba(255,225,190,.09)', 'rgba(255,225,190,0)', 'rgba(255,225,190,0)']); P.fillRect(0, 0, W, H);
    P.globalAlpha = 1; marcar(0);
  }

  G.Pared = { hoy, pensando, respuesta, apagada };
  G.Puesto = { dibujar: puesto };

  const todo = () => {
    if (!plano) N.forEach((_, i) => puesto(i, resaltados[i]));
    base = null;
    if (modo === 'pensando') pensando(0); else if (modo !== 'apagada') (ultima || hoy)();
  };
  if (!plano) todo();
  // La tipografía puede llegar después: se vuelve a dibujar una vez.
  if (document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(() => { if (vivo()) todo(); }).catch(() => {});
  // El reloj de la pared sigue la hora real.
  setInterval(() => {
    const d = new Date();
    if (modo === 'hoy' && minuto !== horaMinuto(d)) hoy();
  }, 5000);

  return mats;
};
await respiro(1);
// El relieve no puede devolver un valor inválido en el borde de la pantalla: dejaba rayas blancas.
{const k='bumpmap_pars_fragment',v='return normalize( abs( fDet ) * surf_norm - vGrad );';if(!T.ShaderChunk[k].includes(v)&&!T.ShaderChunk[k].includes('inversesqrt(lr)'))console.warn('relieve sin corregir');
T.ShaderChunk[k]=T.ShaderChunk[k].replace(v,'vec3 nr=abs(fDet)*surf_norm-vGrad;float lr=dot(nr,nr);return lr>1e-24&&lr<1e24?nr*inversesqrt(lr):surf_norm;')}
const $=id=>op.nodos[id],PI=Math.PI, tau=PI*2, sin=Math.sin,cos=Math.cos,V=(x,y,z)=>new T.Vector3(x,y,z)
let seed=9687;const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
// Sólo se dibuja el rectángulo de posproceso en este contexto. El MSAA vive en target.
const renderer=new T.WebGLRenderer({canvas:$('stage'),antialias:false,powerPreference:'high-performance',preserveDrawingBuffer:false})
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true
const scene=new T.Scene(),camera=new T.PerspectiveCamera(43,1,.035,135)
scene.background=new T.Color('#ffc89d')
const group=(x=0,y=0,z=0,p=scene)=>{let o=new T.Group();o.position.set(x,y,z);p.add(o);return o}
const mat=(color,roughness=.55,metalness=0,o={})=>new T.MeshStandardMaterial({color,roughness,metalness,...o})
const unlit=(color,o={})=>new T.MeshBasicMaterial({color,...o})
const tex=(w,h,paint,srgb=true)=>{let c=document.createElement('canvas');c.width=w;c.height=h;paint(c.getContext('2d',{willReadFrequently:true}),w,h);let t=new T.CanvasTexture(c);if(srgb)t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t}
const repeat=(t,u,v)=>{t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(u,v);return t}
const noiseMap=(kind,u,v)=>repeat(tex(192,192,(c,w,h)=>{
 let a=c.createImageData(w,h)
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  let k=4*(j*w+i),n=rnd()-.5,t=j+3.4*sin(i/85+j/25)+2*sin(i/27-j/38)+1.5*sin(i/209)
  let b=kind===0?174+25*sin(t*.9+sin(t*4))+15*sin(t*3.5)+18*sin(t*.19+i/129)+n*32:
      kind===1?185+26*sin(i*2)+19*cos(j*2)+13*cos((j+i)*2.9)+67*n:190+41*n+4*sin(i/6+j/8)+5*cos(i/30)*sin(j/20)
  a.data[k]=a.data[k+1]=a.data[k+2]=b;a.data[k+3]=255
 }c.putImageData(a,0,0)
},false),u,v)
// El acabado definitivo del nogal y las telas se genera al preparar el interior.
const stoneTex=noiseMap(2,2,2),woodTex=stoneTex,fabricTex=stoneTex
const textured=(col,t,rough=.74,b=.011)=>mat(col,rough,0,{map:t,bumpMap:t,bumpScale:b})
const oak=textured(0xd99965,woodTex,.43,.0065),darkOak=textured(0x754637,woodTex,.55,.007),grain=textured(0xa06b4d,woodTex,.43,.008),plaster=textured(0xf4dcc0,stoneTex), charcoal=mat(0x20212a,.42,.29), petrol=textured(0x264744,fabricTex,.84,.006),ink=mat(0x15191b,.3,.27),bronze=mat(0xc09266,.35,.51),alum=mat(0x9a9392,.28,.68),cream=mat(0xeac9a5,.53),glass=mat(0x9fc2be,.15,.1,{transparent:true,opacity:.13,depthWrite:false}),brass=mat(0xedc88b,.28,.61)
const warm=unlit(0xffdda0),bright=unlit(0xfff3d0),mint=unlit(0x8af9df)
const gcache=new Map()
function cached(k,fn){if(!gcache.has(k))gcache.set(k,fn());return gcache.get(k)}
function mesh(g,m,x,y,z,p=scene){let o=new T.Mesh(g,m);o.position.set(x,y,z);p.add(o);o.castShadow=!(m.isMeshBasicMaterial||m.transparent);o.receiveShadow=!m.isMeshBasicMaterial;return o}
const cube=new T.BoxGeometry(1,1,1)
function box(x,y,z,w,h,d,m,r=0,p=scene){if(r>0)return mesh(cached([w,h,d,r]+'',()=>new T.RoundedBoxGeometry(w,h,d,2,r)),m,x,y,z,p)
 let o=mesh(cube,m,x,y,z,p);o.scale.set(w,h,d);return o}
const Gball=new T.SphereGeometry(1,24,14)
function ball(x,y,z,w,h,d,m,p=scene){let o=mesh(Gball,m,x,y,z,p);o.scale.set(w,h,d);return o}
function cyl(x,y,z,r,h,m,p=scene,k=1,n=32){let o=mesh(cached('c'+k+'/'+n,()=>new T.CylinderGeometry(k,1,1,n)),m,x,y,z,p);o.scale.set(r,h,r);return o}
function torus(x,y,z,r,t,m,p=scene){let o=mesh(cached('t'+r+'/'+t,()=>new T.TorusGeometry(r,t,r>.2?8:6,r>.6?88:r>.2?52:28)),m,x,y,z,p);o.rotation.x=PI/2;return o}
function line(a,b,r,m,p=scene,k=1){const A=V(...a),B=V(...b),C=A.clone().lerp(B,.5);let o=cyl(C.x,C.y,C.z,r,A.distanceTo(B),m,p,k,10);o.quaternion.setFromUnitVectors(V(0,1,0),B.sub(A).normalize());return o}
function bend(points,r,m,p=scene,n=20){return mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(a=>V(...a))),n,r,7,false),m,0,0,0,p)}
const planeGeo=new T.PlaneGeometry(1,1)
function panel(x,y,z,w,h,m,p=scene){let o=mesh(planeGeo,m,x,y,z,p);o.scale.set(w,h,1);o.castShadow=false;return o}
function gradient(stops){return tex(128,128,(c,w,h)=>{let g=c.createRadialGradient(64,64,0,64,64,64);stops.forEach(([v,col])=>g.addColorStop(v,col));c.fillStyle=g;c.fillRect(0,0,w,h)})}
const shadowTex=gradient([[0,'#100a0bda'],[.5,'#100a0b88'],[1,'#100a0b00']]),glowTex=gradient([[0,'#fff1c2ff'],[.12,'#ffbd7980'],[.35,'#ff955132'],[1,'#ff611000']])
const shadowM=new Map()
function shade(x,y,z,w,d,p=scene,op=.65){if(!shadowM.has(op))shadowM.set(op,unlit(0xffffff,{map:shadowTex,transparent:true,depthWrite:false,opacity:op}));let o=panel(x,y,z,w,d,shadowM.get(op),p);o.rotation.x=-PI/2;return o}
function halo(x,y,z,w,h,op,p=scene){let s=new T.Sprite(new T.SpriteMaterial({map:glowTex,transparent:true,opacity:op,blending:T.AdditiveBlending,depthWrite:false}));s.position.set(x,y,z);s.scale.set(w,h,1);p.add(s);return s}
function lit(x,y,z,col,power,dist,p=scene){let l=new T.PointLight(col,power,dist,2);l.position.set(x,y,z);p.add(l);return l}
const skyLight=new T.HemisphereLight(0xfff0e9,0xbc988d,1.54);scene.add(skyLight)
let key=new T.DirectionalLight(0xffdeb0,2.65);key.position.set(-8,6,-3);key.target.position.set(1,0,2);scene.add(key,key.target);key.castShadow=true
Object.assign(key.shadow.camera,{left:-8,right:8,top:7,bottom:-7,near:.1,far:26});const shadowSize=Math.min(renderer.capabilities.maxTextureSize,matchMedia('(pointer: coarse)').matches?2048:3072);key.shadow.mapSize.set(shadowSize,shadowSize);key.shadow.normalBias=.008;key.shadow.bias=-.00014;key.shadow.radius=2.5
const fill=new T.HemisphereLight(0xffdfbf,0xc19b86,.37);scene.add(fill)
// El cielo nocturno definitivo se genera en mejorarExterior.
const skyline=tex(4,4,(c,w,h)=>{c.fillStyle='#354a60';c.fillRect(0,0,w,h)})
const outside=mesh(new T.CylinderGeometry(46,46,52,128,1,true),unlit(0xffffff,{map:skyline,side:T.BackSide}),0,1,0);outside.rotation.y=1.13;outside.castShadow=false
// Interior
const floorM=textured(0x6c5650,stoneTex,.42);floorM.transparent=true;floorM.opacity=.9;floorM.depthWrite=false
const mirror=new T.Reflector(new T.PlaneGeometry(15,14),{color:0x908579,textureWidth:1024,textureHeight:576,clipBias:.002});mirror.rotation.x=-PI/2;mirror.position.set(0,-.009,1.5);scene.add(mirror)
const ground=panel(0,0,1.5,15,14,floorM);ground.rotation.x=-PI/2;ground.renderOrder=-4
const joint=mat(0x433a36)
for(let i=-5;i<=5;i++)box(i*1.45,.001,1.5,.006,.002,14,joint)
for(let i=-3;i<6;i++)box(0,.001,i*1.45,15,.002,.006,joint)
box(0,5.28,1.5,14.2,.28,11.8,darkOak)
for(let i=-23;i<=23;i++)box(i*.3,5.08,1.5,.085,.18,11.7,grain)
for(let i of [-5,-1.6,1.6,5])box(i,4.97,1.5,.035,.023,11,warm)
function windowWall(x,z,len,rot){let p=group(x,0,z);p.rotation.y=rot
 for(let j=0;j<=len;j++){let a=j-len/2;box(a,2.56,0,.047,5.13,.14,charcoal,0,p);box(a+.027,2.56,.07,.012,5.13,.012,bronze,0,p)}
 for(let y of [.2,1.06,4.25,5])box(0,y,0,len,.052,.135,charcoal,0,p)
 box(0,.1,0,len,.2,.29,bronze,0,p);box(0,.21,0,len,.04,.33,oak,0,p)
}
windowWall(-4,-4.25,6,0);windowWall(-7,1.25,11,PI/2)
box(3,2.56,-4.45,8.15,5.12,.38,darkOak)
for(let i=0;i<106;i++){const x=-1+i*.076;box(x,2.61,-4.2,.053,4.98,.11,i%3?grain:oak)}
box(3,4.89,-4.04,8,.23,.38,darkOak);box(3,4.75,-4.04,8,.025,.22,warm)
box(3,.33,-3.93,8,.58,.6,grain,.045);box(3,.649,-3.93,8,.05,.66,ink,.015)
for(let i=0;i<11;i++)box(-.92+i*.73,.32,-3.62,.009,.58,.01,ink)
box(3,.08,-3.59,7.9,.032,.024,warm)
shade(3,.014,-3.53,11.5,1.5)
box(7,2.55,1.52,.24,5.1,11.65,plaster)
lit(2.3,4.48,-3.32,0xffba74,3.6,4.3)
lit(-2,2.85,-.4,0xffc584,5,4)
lit(4.9,2.91,1.4,0xffc895,5.5,5)
function type(c,str,x,y,size,color='#fff0d8',weight=500,font='Segoe UI'){c.fillStyle=color;c.font=weight+' '+size+'px "'+font+'",Arial';c.fillText(str,x,y)}
function rect(c,x,y,w,h,col,r=0){c.fillStyle=col;c.beginPath();c.roundRect(x,y,w,h,r);c.fill()}
// Aplazar los lienzos hasta que la GPU tenga en cola los programas 3D.
const charts=[], soportes=[]
function monitor(i,x,y,z,w,h,p=scene){
  // Oscuro como un monitor apagado; con mapa, para compartir el programa con la pantalla encendida.
  soportes[i]=panel(x,y,z,w,h,unlit(0x2a2622,{map:skyline}),p)
}
const title=unlit(0xffebc2,{depthWrite:false,transparent:true,map:tex(1700,300,(c,w,h)=>{c.strokeStyle='#fff';c.lineWidth=17;c.lineCap='round';for(let i=0;i<3;i++){c.beginPath();c.arc(170,153,100-i*31,PI,2*PI);c.lineTo(270-i*31,211+i*16);c.stroke();c.beginPath();c.moveTo(70+i*31,153);c.lineTo(70+i*31,211+i*16);c.stroke()}c.fillStyle='#fff';c.fillRect(161,146,18,116);type(c,'J A R V I S',342,232,223,'#fff',500)})})
panel(1.67,3.82,-4.055,3.51,.62,title)
box(1.58,2.19,-4.05,4.12,2.34,.13,ink,.065)
monitor(0,1.58,2.19,-3.976,4,2.2)
box(1.58,.992,-4,3.6,.015,.045,warm)
function shelves(x,y,z,rot,n){let p=group(x,y,z);p.rotation.y=rot
box(0,2.46,0,n,4.7,.15,darkOak,0,p)
for(let k=0;k<5;k++){let yy=.71+k*.9;box(0,yy,.23,n,.064,.43,grain,.018,p)
 if(k>0)box(0,yy-.04,.315,n-.12,.013,.023,warm,0,p)
 if(k===4)continue
 for(let s=-1;s<=1;s+=2){
 let a=n*.235*s
 if((k+s+1)%3===0){let col=k===0?bronze:cream;cyl(a,yy+.17,.23,.123,.28,col,p,1.22);cyl(a,yy+.34,.23,.15,.11,col,p,.57);cyl(a,yy+.46,.23,.086,.15,col,p,.87)}
 else {let u=a-.44;for(let i=0;i<6+rnd()*5;i++){let h=.29+rnd()*.27,w=.054+rnd()*.05;box(u,yy+.032+h/2,.235,w,h,.22,[petrol,cream,darkOak,ink,grain][Math.floor(rnd()*5)],0,p);box(u,yy+.11,.35,w*.7,.013,.009,brass,0,p);u+=w+.009}}
 }}
for(let side of [-1,0,1])box(n/2*side,2.46,.225,.047,4.7,.46,grain,0,p)
}
shelves(5.47,0,-4.09,0,2.82)
shelves(6.84,0,-1.07,-PI/2,4.35)
function pendant(x,y,z,r){line([x,y,z],[x,5.19,z],.009,ink)
cyl(x,y+.81*r,z,.066,.12,bronze)
ball(x,y,z,r,r*.81,r,bright);for(let t=-6;t<=6;t++){let a=t*.135;torus(x,y+a*r*.81,z,r*Math.sqrt(1-a*a),.0036,warm)}
halo(x,y,z+.35*r,r*5,r*5,.52)}
pendant(-4.65,3.61,-1.6,.52);pendant(-3.63,3.16,-1.87,.37);pendant(-4.77,2.84,-.65,.29)
function ring(x,y,z,r){for(let a of [0,tau/3,tau*2/3])line([x+r*cos(a),y,z+r*sin(a)],[x+r*cos(a),5.16,z+r*sin(a)],.006,bronze)
torus(x,y,z,r,.044,bronze);torus(x,y-.03,z,r,.036,bright);halo(x,y-.1,z,2.1*r,.46,.38)}
ring(1.75,3.83,1.12,1.56);ring(1.75,4.12,1.12,1.16)
const plantCols=[0x355143,0x546b42,0x83994d,0x687d3d,0x263f32].map(v=>mat(v,.56,0,{side:T.DoubleSide}))
const leafG=new T.BufferGeometry();leafG.setAttribute('position',new T.Float32BufferAttribute([0,0,0,-.125,.24,.018,-.17,.49,.075,-.096,.79,.056,0,1,-.03,.096,.79,.056,.17,.49,.075,.125,.24,.018,0,.24,.07,0,.5,.11,0,.79,.071],3));leafG.setIndex([0,8,1,0,7,8,1,8,2,8,9,2,8,7,9,9,7,6,9,3,2,9,10,3,9,6,5,9,5,10,10,4,3,10,5,4]);leafG.computeVertexNormals()
const soil=textured(0x3d3025,stoneTex),coffee=mat(0x361b0d,.14),stitch=mat(0xdacba7,.75);
function plant(x,y,z,s,p=scene,tall=false){
 const pot=group(x,y,z,p);pot.scale.setScalar(s)
 shade(0,.008,0,1.66,1.66,pot,.95)
 cyl(0,.29,0,.30,.58,plaster,pot,1.26);torus(0,.575,0,.37,.019,cream,pot);cyl(0,.575,0,.36,.014,soil,pot)
 for(let i=0;i<7;i++){let a=i*2.399,xx=.55*cos(a),zz=.55*sin(a),h=tall?2.05+rnd()*1.42:1+rnd()*.85
 let end=[xx,h,zz];const trunk=bend([[0,.52,0],[xx*.25,h*.55,zz*.2],[xx*.42,h*.68,zz*.58],end],tall?.025:.012,darkOak,pot,8)
 for(let j=0;j<(tall?14:4);j++){let q=j*2.4,rad=tall?.23+rnd()*.39:.19,f=.68+.31*rnd(),tip=[xx*f+rad*cos(q),h*f+.1,zz*f+rad*sin(q)]
 line(trunk.geometry.parameters.path.getPoint(.56+(f-.68)*.92).toArray(),tip,.009,darkOak,pot,.55)
 for(let k=0;k<(tall?6:4);k++){let scale=tall?.19+rnd()*.18:.37+rnd()*.35,leaf=mesh(leafG,plantCols[Math.floor(rnd()*5)],...tip,pot);leaf.rotation.order='YXZ';leaf.rotation.set(.4+rnd()*1.57,k*2.4+j,rnd()*.6);leaf.scale.set(scale*(tall?1.08:1.33),scale,scale)}}}}
// Las bases de bronce y las macetas comparten anclaje. Dejar libre la pared
// también desde la perspectiva oblicua de entrada.
const macetas=[[-5.89,-3.05,1.09,true],[-2.12,-3.18,.64],[4.66,-2.87,.62],[6.38,3.58,.88,true],[-4.21,3.24,.98]]
for(const [x,z,s,tall] of macetas)plant(x,0,z,s,scene,tall)
const tapetes=[0x24406e,0xb4541f,0x1f6a55,0x767f86].map(c=>textured(c,fabricTex,.85,.006))
const faces=[],gestures=[],armAngles=[-.144,.18,-.12,.09]
function loft(rows,m,p){let positions=[],uv=[],idx=[],n=24
 rows.forEach(([y,w,d,z=0,x=0],k)=>{for(let i=0;i<=n;i++){let a=i*tau/n;positions.push(x+sin(a)*w,y,z+cos(a)*d);uv.push(i/n,k/(rows.length-1));if(k&&i){let a=k*(n+1)+i;idx.push(a-n-2,a-n-1,a,a-n-2,a,a-1)}}})
 let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return mesh(g,m,0,0,0,p)}
const skin=[0xe1a179,0xa96b4e,0xcc8058,0xf4b998].map(c=>mat(c,.74))
const fabrics=[0xc46c42,0xf0d8bf,0x257b75,0x62819a].map(c=>textured(c,fabricTex))
const haircolors=[0x2e1f1d,0x241a18,0x50312b,0x925334].map(c=>mat(c,.78))
function person(p,n){
 // El torso, manos y cabeza se modelan una sola vez en mejorarInterior.
 const b=group(0,0,.685,p);b.rotation.y=armAngles[n]
 const head=group(0,1.207,-.125,b);head.rotation.order='YXZ';faces.push(head)
 for(let a of [-1,1]){
 gestures.push(group(0,0,0,b))
 line([a*.09,.51,0],[a*.144,.479,-.391],.094,charcoal,b,.74);line([a*.143,.476,-.394],[a*.175,.118,-.42],.072,charcoal,b,.65);ball(a*.17,.083,-.472,.061,.049,.127,ink,b)
}
const chair=group(0,0,.674,p);shade(0,.054,0,1.14,1.1,chair,.79)
for(let i=0;i<5;i++){let a=1.257*i;line([0,.185,0],[.276*cos(a),.10,.276*sin(a)],.021,ink,chair);ball(.276*cos(a),.081,.276*sin(a),.033,.037,.03,ink,chair)}
cyl(0,.29,0,.036,.251,alum,chair);box(0,.422,-.022,.49,.099,.446,petrol,.045,chair)
box(0,.69,.179,.456,.51,.09,tapetes[n],.045,chair).rotation.x=.101
for(let i=-2;i<=2;i++)box(i*.076,.703,.231,.009,.39,.01,tapetes[n],.004,chair).rotation.x=.101
for(let a of [-1,1]){line([a*.23,.41,.05],[a*.235,.665,.048],.015,ink,chair);box(a*.24,.692,0,.042,.035,.238,ink,.015,chair)}
}
function station(x,z,a,n){
 let p=group(x,0,z);p.rotation.y=a
 shade(0,.052,0,2.75,1.5,p,.78)
 for(let k of [-1,1]){box(k*.809,.4,0,.082,.671,.73,darkOak,.031,p);shade(k*.809,.054,0,.5,1.63,p)}
 box(0,.717,0,1.65,.06,.69,ink,.02,p)
 box(0,.754,0,1.96,.056,.9,oak,.026,p)
 box(0,.72,.371,1.5,.008,.014,warm,0,p)
 shade(0,.785,-.119,.91,.421,p)
 box(0,.791,-.185,.265,.018,.167,alum,.009,p)
 box(0,.933,-.19,.056,.283,.034,alum,.011,p)
 box(0,1.155,-.17,.861,.486,.039,ink,.018,p)
 monitor(n+1,0,1.155,-.148,.832,.457,p)
 for(let i=0;i<30;i++)box(-.35+i*.024,.79,.322,.012,.001,.002,stitch,0,p);const mousepad=box(0,.786,.183,.76,.006,.31,tapetes[n],.003,p)
 box(-.043,.797,.143,.383,.017,.129,charcoal,.006,p)
 for(let i=0;i<13;i++)for(let k=0;k<4;k++)box(-.21+i*.027,.808,.094+k*.03,.023,.008,.021,k===0?alum:ink,0,p)
 ball(.238,.803,.154,.034,.022,.055,cream,p)
 let q=n%2===1?-.58:.589
 shade(q,.785,.17,.3,.25,p,.91);shade(q,.7851,.17,.145,.145,p,.94);cyl(q,.84,.17,.046,.114,cream,p,1.14);cyl(q,.897,.17,.049,.002,coffee,p);torus(q+.05,.841,.17,.03,.007,cream,p).rotation.x=0
 shade(-q,.785,.105,.49,.56,p,.81);box(-q,.804,.105,.237,.033,.296,tapetes[n],.01,p).rotation.y=-.17;line([-q,.832,.03],[-q+.038,.831,.195],.006,brass,p)
 if(n===0||n===3)plant(-q*1.435,.783,.14,.125,p)
 else{cyl(-q,.798,-.177,.098,.026,bronze,p);line([-q,.8,-.177],[-q,1.06,-.177],.009,brass,p);cyl(-q,1.084,-.177,.116,.082,bronze,p,.78);cyl(-q,1.041,-.177,.109,.008,bright,p);halo(-q,1.03,-.125,.43,.27,.49,p)}
 person(p,n)
}
const rug=textured(0x385050,repeat(fabricTex.clone(),6,5),.91)
box(-.12,.031,.52,8.85,.038,4.69,rug,.016)
for(let a of [-1,1]){box(-.12,.051,.52+2.204*a,8.66,.001,.011,bronze);box(-.12+4.306*a,.051,.52,.013,.001,4.421,bronze)}
station(-3.27,-.812,.19,0);station(-1.18,-.916,-.08,1);station(1.06,.736,.033,2);station(3.22,.73,-.116,3)
function sofa(x,z){let p=group(x,0,z);p.rotation.y=PI/2;shade(0,.013,0,4,1.72,p)
box(0,.245,0,2.94,.38,1.01,petrol,.157,p)
box(0,.52,-.346,2.91,.655,.322,petrol,.15,p)
for(let k of [-1,1]){box(k*.637,.461,.121,1.251,.197,.67,petrol,.082,p);box(k*1.344,.542,.036,.265,.46,.9,petrol,.128,p);box(k*.923,.707,.009,.468,.454,.19,fabrics[k+1],.087,p).rotation.set(-.321,.16*k,.23*k)}
cyl(.124,.219,1.33,.33,.38,darkOak,p,.714);cyl(.124,.429,1.33,.591,.055,oak,p);plant(.29,.46,1.389,.183,p);shade(.124,.017,1.33,2,1.5,p)
}
sofa(-6.22,.465)
const stone=textured(0xc4ae94,stoneTex)
for(let x of [-1.195,5.117]){box(x,2.56,-3.732,.27,5.12,.48,stone,.047);box(x+.142,2.56,-3.522,.018,4.64,.021,warm)}
// Batch like pieces, preserving independent heads.
scene.updateMatrixWorld(true)
const batches=new Map()
scene.traverse(o=>{if(!o.isMesh||(o.material.transparent&&o.material.map!==shadowTex)||o===mirror||o===outside)return
let p=o.parent;while(p){if(faces.includes(p))return;p=p.parent}
let id=o.geometry.uuid+o.material.uuid;if(!batches.has(id))batches.set(id,[]);batches.get(id).push(o)})
for(let list of batches.values()){if(list.length<2)continue
let first=list[0],batch=new T.InstancedMesh(first.geometry,first.material,list.length);batch.castShadow=first.castShadow;batch.receiveShadow=first.receiveShadow
list.forEach((o,i)=>{batch.setMatrixAt(i,o.matrixWorld);o.removeFromParent()});scene.add(batch)}
op.senal.addEventListener("abort", () => {
  scene.traverse((o) => {
    o.geometry?.dispose();
    for (const m of [o.material].flat()) if (m) { for (const v of Object.values(m)) if (v?.isTexture) v.dispose(); m.dispose(); }
    o.dispose?.();
  });
  renderer.dispose();
  renderer.forceContextLoss();
});
await respiro(2);
'use strict';
/* Waterfront seen from the west and south glazing. All distances use scene units. */
G.mejorarExterior = function mejorarExterior({ THREE: T, scene, renderer }) {

  const installed = scene.getObjectByName('Oficina · muelle nocturno');
  if (installed) return installed.userData.animate;
  const root = new T.Group();
  root.name = 'Oficina · muelle nocturno';
  scene.add(root);
  const turn = Math.PI * 2;
  let seed = 50831;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function canvasTexture(width, height, draw) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    draw(canvas.getContext('2d',{willReadFrequently:true}), width, height);
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    return texture;
  }
  // ponerHora modifica la ganancia de los materiales básicos. Conservar el
  // albedo de cada pieza por separado evita perder piso, cubierta y casco.
  const painted=[];
  function basic(color,extra={}){
    const material=new T.MeshBasicMaterial({color,...extra});
    if(color!==0xffffff)painted.push([material,material.color.clone()]);
    return material;
  }
  function add(geometry, material, parent = root) {
    const obj = new T.Mesh(geometry, material);
    parent.add(obj);
    return obj;
  }
  const sky = canvasTexture(2048, 1024, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    for (const [y, c] of [[0,'#101b35'], [.23,'#213955'], [.38,'#3d5875'], [.48,'#6b7e90'], [.54,'#8b8794'], [.61,'#3d5369'], [.72,'#20374d'], [1,'#11263b']]) grad.addColorStop(y,c);
    ctx.fillStyle = grad;
    ctx.fillRect(0,0,w,h);
    for (let i=0; i<135; i++) {
      const x=random()*w, y=random()**1.22*h*.47, radius=.25+random()*.75;
      ctx.fillStyle='rgba(224,238,247,'+(.05+random()*.20)*(1-y/h)+')';
      ctx.beginPath(); ctx.arc(x,y,radius,0,turn); ctx.fill();
    }
    for (let i=0; i<95; i++) {
      const x=random()*w, y=220+random()*290, breadth=30+random()*140;
      const g=ctx.createRadialGradient(0,0,0,0,0,1);
      g.addColorStop(0,'rgba(164,177,193,.033)'); g.addColorStop(1,'rgba(164,177,193,0)');
      for(const shift of [-w,0,w]) {
        ctx.save(); ctx.translate(x+shift,y); ctx.scale(breadth,2+random()*4);
        ctx.fillStyle=g; ctx.fillRect(-1,-1,2,2); ctx.restore();
      }
    }
    // Broad layers of coastal haze and warm city glow; low contrast, no hard horizon.
    for(const [cy,rx,ry,alpha,col] of [[410,740,76,.18,'147,156,172'],[463,950,42,.23,'185,162,151'],[505,1150,32,.27,'115,150,167']]){
      for(const cx of [w*.2,w*.75]){
        ctx.save();ctx.translate(cx,cy);ctx.scale(rx,ry);
        const haze=ctx.createRadialGradient(0,0,0,0,0,1);
        haze.addColorStop(0,'rgba('+col+','+alpha+')');haze.addColorStop(1,'rgba('+col+',0)');
        ctx.fillStyle=haze;ctx.fillRect(-1,-1,2,2);ctx.restore();
      }
    }
    // Low distant blocks give a second scale behind the actual 3D skyline.
    for(let x=0; x<w;) {
      const width=2+random()*8, y=546-random()**2*35;
      ctx.fillStyle='#354a60'; ctx.fillRect(x,y,width,h-y);
      x+=width+random()*3;
    }
  });
  const oldSky=scene.children.find(o=>o.geometry?.type==='CylinderGeometry' &&
    o.geometry.parameters?.radiusTop===46 && o.material?.side===T.BackSide);
  if(oldSky) {
    oldSky.material.map=sky;
    oldSky.material.needsUpdate=true;
  } else {
    const skyMesh=add(new T.CylinderGeometry(48,48,54,96,1,true),basic(0xffffff,{map:sky,side:T.BackSide}));
    skyMesh.position.y=1;
  }
  scene.background=new T.Color('#122239');

  // Batch solid details and tree crowns. Exterior materials are independent of office lights.
  const cube=new T.BoxGeometry(1,1,1);
  // Crossed foliage cards keep the crown irregular at oblique viewpoints.
  // Every cluster is drawn once into a shared alpha-tested texture.
  const leaves=canvasTexture(256,256,(ctx,w,h)=>{
    for(let i=0;i<1050;i++){
      const a=random()*turn, r=Math.sqrt(random()), x=w*.5+Math.cos(a)*r*(103+10*Math.sin(5*a)),
        y=h*.5+Math.sin(a)*r*(98+11*Math.sin(7*a+.8));
      const size=2+random()*7, value=130+Math.floor(random()*115);
      ctx.save();ctx.translate(x,y);ctx.rotate(random()*turn);
      ctx.fillStyle='rgb('+value+','+Math.min(255,value+14)+','+Math.max(80,value-15)+')';
      ctx.beginPath();ctx.moveTo(-size,0);ctx.quadraticCurveTo(-size*.12,-size*.68,size,0);
      ctx.quadraticCurveTo(size*.1,size*.48,-size,0);ctx.fill();ctx.restore();
    }
  });
  const crown=new T.BufferGeometry();
  const leafPos=[],leafUV=[],leafIndex=[];
  for(let k=0;k<4;k++){
    const a=k*Math.PI/4,dx=Math.cos(a),dz=Math.sin(a),base=leafPos.length/3;
    leafPos.push(-dx,-1,-dz,dx,-1,dz,dx,1,dz,-dx,1,-dz);
    leafUV.push(0,0,1,0,1,1,0,1);leafIndex.push(base,base+1,base+2,base,base+2,base+3);
  }
  crown.setAttribute('position',new T.Float32BufferAttribute(leafPos,3));crown.setAttribute('uv',new T.Float32BufferAttribute(leafUV,2));crown.setIndex(leafIndex);
  const bars=new T.CylinderGeometry(.55,1,1,7), batches=new Map();
  const dummy=new T.Object3D(), up=new T.Vector3(0,1,0);
  // Tonos diurnos por plano de profundidad, en espacio lineal.
  const mist=new T.Color('#bed1dc'),sun=new T.Color('#f4eada');
  const brick=new T.Color('#b97c5d'),pane=new T.Color('#8aabbc');
  function instance(geometry,position,scale,color,angle=0,quaternion=null) {
    dummy.position.set(...position); dummy.scale.set(...scale);
    dummy.rotation.set(0,angle,0);
    if(quaternion) dummy.quaternion.copy(quaternion);
    dummy.updateMatrix();
    if(!batches.has(geometry)) batches.set(geometry,[]);
    const night=new T.Color(color),day=night.clone();
    const distance=Math.hypot(position[0],position[2]);
    if(distance>40)day.lerp(mist,.58);
    else if(distance>35)day.lerp(mist,.37);
    else if(distance>28){
      if(color==='#cbab78'||color==='#73858a')day.copy(pane);
      else if(color==='#624941'||color==='#574941')day.lerp(brick,.64);
      day.lerp(mist,.15);
    }else if(distance>16)day.lerp(sun,.17);
    else if(color==='#ffe2a6')day.set('#a9afb0');
    else day.multiplyScalar(1.36);
    batches.get(geometry).push([dummy.matrix.clone(),night,day]);
  }
  function beam(a,b,radius,color) {
    const start=new T.Vector3(...a), end=new T.Vector3(...b);
    const direction=end.clone().sub(start), len=direction.length();
    instance(bars,start.lerp(end,.5).toArray(),[radius,len,radius],color,0,
      new T.Quaternion().setFromUnitVectors(up,direction.normalize()));
  }
  const positions=[], uvs=[], indices=[], colors=[];
  function quad(a,b,c,d,uv,shade) {
    const base=positions.length/3;
    positions.push(...a,...b,...c,...d); uvs.push(...uv);
    for(let i=0;i<4;i++) colors.push(shade,shade,shade);
    indices.push(base,base+1,base+2,base,base+2,base+3);
  }
  const atlas=canvasTexture(1024,512,(ctx)=>{
    for(let cell=0;cell<8;cell++) {
      const left=cell*128, floors=15+(cell%4)*4, columns=cell%4===1?4:6+cell%3;
      const base=['#243747','#344654','#304452','#25374b','#3b4b55','#293745','#4b4850','#2c4555'][cell];
      ctx.fillStyle=base; ctx.fillRect(left,0,128,512);
      for(let row=0;row<floors;row++) {
        const y=Math.floor(row*512/floors), rh=Math.floor(512/floors);
        ctx.fillStyle='#1a2a39';ctx.fillRect(left,y,128,2);if(row%6===0){ctx.fillStyle='rgba(126,156,172,.16)';ctx.fillRect(left,y+2,128,1);}
        for(let col=0;col<columns;col++) {
          const x=left+col*128/columns+2, cw=128/columns-3;
          const light=random()+(Math.sin(row*.73+cell*2.5)+Math.cos(col*1.2+row*.24))*.14;
          ctx.fillStyle=light<.095?['#c7ae85','#cda989','#a9bfcb'][Math.floor(random()*3)]:
            light<.29?['#657987','#766e6b','#4d6c85'][Math.floor(random()*3)]:
            ['#203649','#2b4557','#344c5e'][Math.floor(random()*3)];
          const lit=ctx.fillStyle;
          ctx.fillStyle='#172633';ctx.fillRect(x-1,y+2,cw+2,rh-3);
          ctx.fillStyle=lit;ctx.fillRect(x+1,y+4,cw-2,rh-8);
          ctx.fillStyle='rgba(10,22,34,.38)';ctx.fillRect(x+1,y+4,cw-2,2);
          ctx.fillStyle='rgba(154,182,199,.15)';ctx.fillRect(x+1,y+rh-5,cw-2,1);
          if(light<.12 && random()<.68){
            ctx.fillStyle='rgba(34,42,49,.35)';ctx.fillRect(x+1,y+4,cw*.4,rh-8);
          }
          if(random()<.44){ctx.fillStyle='rgba(19,39,51,.53)';ctx.fillRect(x,y+3,cw,3+random()*(rh*.45));}
          if(cell%3===0){ctx.fillStyle='#314456';ctx.fillRect(x+cw*.55,y+3,1,rh-6);}
        }
      }
    }
  });
  // Las mismas fachadas de día: revoque claro, vidrio que refleja el cielo y cortinas a medio correr.
  let sd=77;const azar=()=>(sd=(sd*16807)%2147483647)/2147483647;
  const atlasDia=canvasTexture(1024,512,(ctx)=>{
    for(let cell=0;cell<8;cell++) {
      const left=cell*128, floors=15+(cell%4)*4, columns=cell%4===1?4:6+cell%3;
      ctx.fillStyle=['#a9b3b8','#c3b8a6','#8f9ea8','#b4a08d','#bcc2c1','#9aa6ab','#cbbfa9','#a3aeb4'][cell];ctx.fillRect(left,0,128,512);
      for(let i=0;i<260;i++){ctx.fillStyle=azar()<.5?'rgba(255,255,255,.05)':'rgba(40,46,52,.05)';ctx.fillRect(left+azar()*128,azar()*512,1+azar()*5,4+azar()*26)}
      // El horizonte reflejado es continuo a lo ancho de una fachada.
      const glazing=cell%3===2;
      for(let row=0;row<floors;row++) {
        const y=Math.floor(row*512/floors), rh=Math.floor(512/floors);
        ctx.fillStyle='rgba(38,44,52,.4)';ctx.fillRect(left,y,128,2);ctx.fillStyle='rgba(255,250,238,.3)';ctx.fillRect(left,y+2,128,1);
        for(let col=0;col<columns;col++) {
          const x=left+col*128/columns+2, cw=128/columns-3;
          ctx.fillStyle=glazing?'#7090a3':'#667983';ctx.fillRect(x-1,y+3,cw+2,rh-4);
          const g=ctx.createLinearGradient(0,y+4,0,y+rh-3),n=azar();
          const high=row/floors<.47+.11*Math.sin(col*.7+cell);
          g.addColorStop(0,high?'#c3dfec':n<.21?'#aec9da':'#8aafc3');
          g.addColorStop(1,high?'#83aec6':glazing?'#638295':'#556e80');
          ctx.fillStyle=g;
          if(glazing)ctx.fillRect(x,y+1,cw+1,rh-2);
          else ctx.fillRect(x+1,y+5,cw-2,rh-8);
          ctx.fillStyle='rgba(18,28,38,.45)';ctx.fillRect(x+1,y+5,cw-2,2);
          if(azar()<(glazing?.085:.26)){ctx.fillStyle='rgba(226,218,202,.6)';ctx.fillRect(x+1,y+6,cw-2,2+azar()*rh*.4);}
          ctx.fillStyle='rgba(255,252,244,.4)';ctx.fillRect(x-1,y+rh-2,cw+2,1);
          if(cell%3===0){
            ctx.fillStyle='rgba(255,238,214,.72)';ctx.fillRect(x-2,y,3,rh);
            ctx.fillStyle='rgba(38,55,70,.25)';ctx.fillRect(x+1,y+1,3,rh-1);
          }
        }
      }
    }
  });
  const lightBearings=[];
  const liveWindows=[];
  function building(x,z,width,depth,height,angle,index) {
    const cs=Math.cos(angle), sn=Math.sin(angle), base=-2.15;
    function point(u,y,v){return [x+cs*u+sn*v,y,z-sn*u+cs*v];}
    const corners=[[-width/2,depth/2],[width/2,depth/2],[width/2,-depth/2],[-width/2,-depth/2]];
    for(let s=0;s<4;s++){
      const a=corners[s],b=corners[(s+1)%4],tile=index%8;
      const l=(tile*128+2)/1024, r=((tile+1)*128-2)/1024;
      const floors=15+(tile%4)*4;
      const v=Math.min(.998,Math.round(height/.51)/floors);
      const light=Math.max(0,-Math.sin(angle+s*turn/4)-.42*Math.cos(angle+s*turn/4));
      quad(point(a[0],base,a[1]),point(b[0],base,b[1]),point(b[0],base+height,b[1]),point(a[0],base+height,a[1]),[l,.004,r,.004,r,v,l,v],.74+.31*light+.085*(index%3));
    }
    instance(cube,[x,base+height+.045,z],[width+.07,.09,depth+.07],'#526573',angle);
    if(index%3===0) instance(cube,point(0,base+height+.27,0),[width*.44,.46,depth*.54],'#314453',angle);
    if(index%7===0){
      instance(cube,point(0,base+height+.58,0),[width*.68,1.1,depth*.64],'#3b4d5c',angle);
      instance(cube,point(0,base+height+1.22,0),[width*.37,.26,depth*.39],'#6e7c85',angle);
    }
    if(index%4===1){
      for(let u of [-.34,.28])instance(cube,point(width*u,base+height*.53,depth*.501),[.045,height*.94,.035],'#50677a',angle);
    }
    if(index%5===0) {
      const yy=base+height+.12;
      instance(cube,point(0,yy,depth*.5),[width,.035,.03],'#a7c3c6',angle);
      beam(point(0,yy,0),point(0,yy+.85,0),.032,'#566879');
    }
    if(index%4===2){
      // Losas voladas y una medianera vertical rompen la repetición de la grilla.
      for(let floor=1;floor<height/.54;floor++){
        instance(cube,point(-width*.21,base+floor*.54,depth*.51),[width*.55,.046,.16],'#879399',angle);
      }
      instance(cube,point(width*.065,base+height*.5,depth*.51),[.065,height,.13],'#697b85',angle);
    }
    for(let k=0;k<3;k++){
      const u=(random()-.5)*width*.78;
      liveWindows.push([point(u,base+height*(.24+random()*.62),depth*.5+.017),angle]);
    }
    lightBearings.push([Math.atan2(z,x),.32+random()*.65]);
  }
  // Arcs preserve an open channel and a largely unobstructed view of the bridge.
  let serial=0;
  for(let angle=0;angle<turn;){
    const radius=37+random()*3, width=1.5+random()*2.3, depth=1.2+random()*1.2;
    let height=3+random()**1.8*9;
    if(angle>3.74 && angle<4.04) height*=.6;
    building(Math.cos(angle)*radius,Math.sin(angle)*radius,width,depth,height,-angle-Math.PI/2,serial++);
    angle+=(width+.45+random()*1.5)/radius;
  }
  // Far shoreline behind the main arc. Vary the silhouette, and reserve the
  // opening around the bridge rather than filling it with repetitive towers.
  for(let a=2.45;a<4.92;){
    const r=42.1+random()*1.6,w=.65+random()*1.65,h=2.0+random()**1.9*7.9;
    const x=Math.cos(a)*r,z=Math.sin(a)*r;
    instance(cube,[x,-2.1+h*.5,z],[w,h,.94+random()*.7],
      ['#3b5166','#465e72','#435469','#536575'][Math.floor(random()*4)],-a-Math.PI/2);
    if(random()<.21)instance(cube,[x,-2.1+h+.17,z],[w*.68,.34,.67],'#6b7682',-a-Math.PI/2);
    a+=(w+.54+random()*.6)/r;
  }
  // Low brick warehouses border the opposite quay.
  for(let i=0;i<8;i++) {
    const theta=2.86+i*.236, radius=31;
    const x=Math.cos(theta)*radius,z=Math.sin(theta)*radius;
    const rot=-theta-Math.PI/2;
    instance(cube,[x,-1.58,z],[5.35,1.42,1.95],i%2?'#624941':'#574941',rot);
    instance(cube,[x,-.83,z],[5.52,.15,2.08],'#404957',rot);
    for(let j=-4;j<=4;j++) {
      const u=j*.52;
      instance(cube,[x+Math.cos(rot)*u+Math.sin(rot)*.99,-1.48,z-Math.sin(rot)*u+Math.cos(rot)*.99],
        [.30,.46,.022],j%3===0?'#cbab78':'#73858a',rot);
    }
  }
  const facades=new T.BufferGeometry();
  facades.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  facades.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  facades.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  facades.setIndex(indices);
  const fachada=basic(0xffffff,{map:atlas,vertexColors:true,side:T.DoubleSide});
  fachada.userData={noche:atlas,dia:atlasDia};add(facades,fachada);

  const clock={value:0};
  const reflectionTexture=canvasTexture(1024,8,(ctx,w,h)=>{
    ctx.fillStyle='#0b1520';ctx.fillRect(0,0,w,h);
    for(const [bearing,power] of lightBearings){
      const x=(bearing/turn+.5)*w;
      for(let k=0;k<5;k++){
        const width=.6+random()*1.8, offset=(random()-.5)*8;
        ctx.fillStyle=random()<.58?'rgba(224,189,135,'+(.52*power)+')':'rgba(139,179,206,.40)';
        for(const shift of [-w,0,w])ctx.fillRect(x+offset+shift,0,width,h);
      }
    }
  });
  reflectionTexture.wrapS=T.RepeatWrapping;
  const water=add(new T.CircleGeometry(44,96),new T.ShaderMaterial({
    uniforms:{uDia:{value:0},uTono:{value:new T.Vector3(.2,.33,.42)},uTime:clock,uReflections:{value:reflectionTexture}},
    vertexShader:'varying vec2 worldXZ; void main(){vec4 wp=modelMatrix*vec4(position,1.);worldXZ=wp.xz;gl_Position=projectionMatrix*viewMatrix*wp;}',
    fragmentShader:`varying vec2 worldXZ; uniform sampler2D uReflections; uniform float uTime; uniform float uDia; uniform vec3 uTono;
      float n2(vec2 p) {
        vec2 q=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        float a=fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);
        float b=fract(sin(dot(q+vec2(1.,0.),vec2(127.1,311.7)))*43758.5453);
        float c=fract(sin(dot(q+vec2(0.,1.),vec2(127.1,311.7)))*43758.5453);
        float d=fract(sin(dot(q+vec2(1.,1.),vec2(127.1,311.7)))*43758.5453);
        return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
      }
      void main(){
        vec2 p=worldXZ;
        vec2 ray=normalize(p-cameraPosition.xz+vec2(.0001,.0001));
        vec2 across=vec2(-ray.y,ray.x);
        vec2 q=vec2(dot(p,across),dot(p,ray));
        // Project the water point along the observer's ray towards the city ring.
        // Reflections follow the viewpoint rather than an arbitrary fixed centre.
        float b=dot(p,ray), hit=max(0.,b*b+38.*38.-dot(p,p));
        vec2 shore=p+ray*max(0.,-b+sqrt(hit));
        float a=atan(shore.y,shore.x)/6.2831853+.5;
        float coarse=n2(q*vec2(.65,1.7)+vec2(uTime*.034,-uTime*.11));
        float small=n2(q*vec2(2.6,7.)+vec2(-uTime*.16,uTime*.42));
        float ripple=n2(q*vec2(.36,18.)+vec2(.5*sin(uTime*.07),uTime*.31));
        float drift=(coarse-.5)*.006+(small-.5)*.003;
        vec3 light=texture2D(uReflections,vec2(a+drift,.5)).rgb;
        vec3 halo=texture2D(uReflections,vec2(a+drift+.002,.5)).rgb+
                  texture2D(uReflections,vec2(a+drift-.002,.5)).rgb;
        float glint=pow(max(0.,ripple*.75+small*.25),4.)*(.3+.7*coarse);
        float broken=smoothstep(.25,.72,ripple)*(.14+.86*glint);
        float shoreline=smoothstep(6.,34.,length(p));
        float fresnel=pow(1.-clamp(abs(cameraPosition.y+2.21)/max(length(p-cameraPosition.xz),1.),0.,.96),2.);
        vec3 dark=mix(vec3(.003,.009,.018),vec3(.009,.022,.037),fresnel);
        dark+=vec3(.006,.011,.02)*(small-.3)*.38;
        vec3 reflected=(light*.37+halo*.055)*broken*(.65+.35*shoreline);
        // El cielo y las torres se quiebran en bandas sobre el agua diurna.
        float tower=smoothstep(.38,.77,n2(vec2(a*90.+drift*64.,3.7)));
        vec3 claro=uTono*(.57+.57*fresnel+.43*(ripple-.4)*(.4+coarse));
        claro*=1.-.26*tower*shoreline;
        claro+=vec3(.16,.18,.19)*glint*fresnel;
        gl_FragColor=vec4(mix(dark+reflected,claro,uDia),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  water.rotation.x=-Math.PI/2; water.position.y=-2.21;

  // The pedestrian bridge has a lit, inclined spar and a backstay fan.
  const bridgeOrigin=[-18.2,-1.35,-18.5], bridgeAngle=-.43;
  function bridgePoint(u,y,v=0) {
    return [bridgeOrigin[0]+Math.cos(bridgeAngle)*u+Math.sin(bridgeAngle)*v,
      bridgeOrigin[1]+y,bridgeOrigin[2]-Math.sin(bridgeAngle)*u+Math.cos(bridgeAngle)*v];
  }
  instance(cube,bridgePoint(0,0),[16,.20,.84],'#9cabb0',bridgeAngle);
  for(const side of [-1,1]){
    instance(cube,bridgePoint(0,.10,side*.43),[16,.035,.03],'#e1bd84',bridgeAngle);
    beam(bridgePoint(-7.9,.35,side*.39),bridgePoint(7.9,.35,side*.39),.018,'#98a6ad');
  }
  const tip=bridgePoint(-2.6,6.8);
  beam(bridgePoint(-5.7,.05),tip,.20,'#b4c8cc');
  for(let i=0;i<11;i++) beam(bridgePoint(-2.75-i*.07,6.52-i*.17),bridgePoint(-2.9+i*.97,.16,.30),.014,'#9dafb6');
  beam(bridgePoint(-7.7,.16),tip,.027,'#a4b4b9');
  for(const u of [-6.15,4.8])instance(cube,bridgePoint(u,-.48),[.47,.94,.8],'#4f6571',bridgeAngle);

  // A planted strip wraps the corner. Its surface sits below the sill line.
  const pathCurve=new T.CatmullRomCurve3([
    [-10,-.81,16],[-10.8,-.81,8],[-9.75,-.81,1],[-10.5,-.81,-5.8],
    [-9.1,-.81,-8.9],[-4.8,-.81,-9.9],[2,-.81,-8.7],[12,-.81,-8.9]
  ].map(p=>new T.Vector3(...p)));
  function atPath(u,offset=0){
    const p=pathCurve.getPointAt(u), dir=pathCurve.getTangentAt(u);
    p.x+=dir.z*offset;p.z-=dir.x*offset;return p;
  }
  // Pavimento curvo. Las juntas y la oclusión de cada apoyo se hornean
  // sobre la misma UV longitudinal, sin una malla por baldosa.
  const paving=canvasTexture(2048,128,(ctx,w,h)=>{
    ctx.fillStyle='#777e80';ctx.fillRect(0,0,w,h);
    for(let j=0;j<4;j++)for(let i=-1;i<64;i++){
      const x=i*32+(j%2)*16;
      ctx.fillStyle=['#bcb8ad','#bcbeb7','#c4c1b7','#afb5b6'][Math.floor(azar()*4)];
      ctx.fillRect(x+1,j*32+1,31,31);
    }
    for(let i=0;i<11000;i++){
      ctx.fillStyle=azar()>.5?'#36404518':'#ffffff26';
      ctx.fillRect(azar()*w,azar()*h,1+azar()*2,1);
    }
    const rim=ctx.createLinearGradient(0,0,0,h);
    for(const [t,c] of [[0,'#1825319e'],[.19,'#18253100'],[.82,'#18253100'],[1,'#18253189']])rim.addColorStop(t,c);
    ctx.fillStyle=rim;ctx.fillRect(0,0,w,h);
    for(const u of [.08,.21,.39,.52,.72,.92]){
      ctx.save();ctx.translate(w*u-17,h*.19);ctx.scale(48,97);
      const gradient=ctx.createRadialGradient(0,0,0,0,0,1);
      gradient.addColorStop(0,'#13263399');gradient.addColorStop(1,'#13263300');
      ctx.fillStyle=gradient;ctx.fillRect(-1,-1,2,2);ctx.restore();
    }
  });
  function strip(left,right,y,color,map=null){
    const pos=[],ix=[],uv=[];
    for(let i=0;i<=72;i++){
      for(const offset of [left,right]){
        const p=atPath(i/72,offset);pos.push(p.x,y,p.z);
        uv.push(i/72,offset===left?0:1);
      }
      if(i){const a=i*2;ix.push(a-2,a-1,a,a-1,a+1,a);}
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);
    add(g,basic(color,{side:T.DoubleSide,map}));
  }
  strip(-1.8,1.32,-.86,'#29423b');strip(-.54,.62,-.81,'#8898a4',paving);
  strip(.60,.65,-.80,'#929189');strip(-.57,-.54,-.80,'#777c77');
  const gardenColors=['#16372f','#24493d','#304e3f','#41624c','#52705b'];
  for(let i=0;i<40;i++){
    const u=(i+.2)/41, p=atPath(u,i%3?1.02+random()*.18:-1.15);
    const h=.15+random()*.17;
    instance(crown,[p.x,-.83+h*.62,p.z],[.28+random()*.23,h,.30+random()*.22],gardenColors[i%5],random()*turn);
  }
  for(const u of [.08,.21,.39,.52,.72,.92]){
    const p=atPath(u,1.19),height=1.45+random()*.55;
    const origin=[p.x,-.85,p.z];
    beam(origin,[p.x+.08,-.85+height,p.z],.074,'#554f46');
    for(let j=0;j<24;j++){
      const angle=j*2.40, span=.18+random()*.66, y=-.85+height-.14+random()*.69;
      const x=p.x+Math.cos(angle)*span, z=p.z+Math.sin(angle)*span;
      if(j%3===0)beam([p.x,-.85+height*(.46+random()*.26),p.z],[x,y,z],.026,'#514838');
      instance(crown,[x,y,z],[.30+random()*.31,.31+random()*.34,.30+random()*.33],gardenColors[j%5],angle);
    }
  }
  const lanterns=[];
  for(let j=0;j<15;j++){
    const p=atPath((j+.35)/15,-.75), y=-.80+.68;
    instance(cube,[p.x,-.48,p.z],[.09,.65,.09],'#384647');
    instance(cube,[p.x,y,p.z],[.13,.15,.13],'#ffe2a6');
    instance(cube,[p.x,y+.086,p.z],[.16,.032,.16],'#534f48');
    lanterns.push([p.x,y,p.z]);
  }
  const groups=[];
  for(const [geometry,list] of batches){
    const material=geometry===crown?basic(0xffffff,{map:leaves,alphaTest:.48,side:T.DoubleSide}):basic(0xffffff);
    const obj=new T.InstancedMesh(geometry,material,list.length);
    list.forEach(([matrix,color],i)=>{obj.setMatrixAt(i,matrix);obj.setColorAt(i,color);});
    root.add(obj);groups.push([obj,list]);
  }
  // Glows are depth-tested quads; they illuminate only the visible lamp air.
  const bloom=canvasTexture(64,64,(ctx)=>{
    const grad=ctx.createRadialGradient(32,32,0,32,32,32);
    grad.addColorStop(0,'rgba(255,237,196,.88)');grad.addColorStop(.14,'rgba(255,203,134,.52)');
    grad.addColorStop(.45,'rgba(246,175,104,.11)');grad.addColorStop(1,'rgba(228,151,92,0)');
    ctx.fillStyle=grad;ctx.fillRect(0,0,64,64);
  });
  const dots=new T.BufferGeometry();
  dots.setAttribute('position',new T.Float32BufferAttribute(lanterns.flat(),3));
  root.add(new T.Points(dots,new T.PointsMaterial({size:.72,map:bloom,transparent:true,
    depthWrite:false,blending:T.AdditiveBlending})));

  // Selected panes brighten progressively, grouped in one draw call.
  const active=new T.InstancedMesh(new T.PlaneGeometry(.19,.12),basic(0xffffff,{side:T.DoubleSide}),liveWindows.length);
  const amber=new T.Color('#e1c193'),dark=new T.Color('#334c5b'),tint=new T.Color();
  liveWindows.forEach(([p,angle],i)=>{
    dummy.position.set(...p);dummy.rotation.set(0,angle,0);dummy.scale.set(1,1,1);dummy.updateMatrix();
    active.setMatrixAt(i,dummy.matrix);active.setColorAt(i,dark);
  });
  root.add(active);
  const boat=new T.Group();root.add(boat);
  function boatPart(x,y,z,w,h,d,color) {
    const hull=add(cube,basic(color),boat);hull.position.set(x,y,z);hull.scale.set(w,h,d);
  }
  boatPart(0,0,0,1.32,.16,.40,'#667d88');
  boatPart(-.10,.13,0,.64,.16,.34,'#526777');
  boatPart(-.1,.17,.174,.46,.080,.013,'#eac79a');
  boatPart(-.1,.17,-.174,.46,.080,.013,'#eac79a');
  boatPart(-.05,.25,0,.78,.034,.38,'#98a6aa');
  // Compact distant shore traffic. Body and paired lights share instanced
  // geometry, no dynamic lights or extra meshes per vehicle.
  const road=new T.RingGeometry(33.05,33.54,112,1,-5.02,2.52);
  const lane=add(road,basic('#29333c',{side:T.DoubleSide}));lane.rotation.x=-Math.PI/2;lane.position.y=-1.99;
  const count=17, traffic=new T.InstancedMesh(cube,basic(0xffffff),count*3);
  for(let i=0;i<count;i++){
    traffic.setColorAt(i*3,new T.Color(i%4===0?'#777d83':i%4===1?'#3c4c58':'#6c5a5a'));
    traffic.setColorAt(i*3+1,new T.Color('#ffd5a4'));traffic.setColorAt(i*3+2,new T.Color('#a43e34'));
  }
  traffic.instanceMatrix.setUsage(T.DynamicDrawUsage);root.add(traffic);
  function moverTrafico(t){
    for(let i=0;i<count;i++){
      const a=2.5+((i*.167+t*(.014+i%4*.002))%2.5),r=33.27+(i%2-.5)*.16;
      const x=Math.cos(a)*r,z=Math.sin(a)*r,angle=-a-Math.PI/2;
      dummy.rotation.set(0,angle,0);
      for(let k=0;k<3;k++){
        const offset=k===1?.13:k===2?-.13:0;
        dummy.position.set(x-Math.sin(a)*offset,-1.89,z+Math.cos(a)*offset);
        dummy.scale.set(k===0?.29:.022,k===0?.095:.03,k===0?.10:.075);
        dummy.updateMatrix();traffic.setMatrixAt(i*3+k,dummy.matrix);
      }
    }
    traffic.instanceMatrix.needsUpdate=true;
  }
  const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)');
  let lastStep=-1,previousMap=null,previousDay=-1,previousTone=-1;
  function updateDay(){
    const day=water.material.uniforms.uDia.value,tone=water.material.uniforms.uTono.value.x;
    const daylight=fachada.map===atlasDia;
    // La hora puede volver al mismo valor. Restaurar los pigmentos aunque
    // sólo haya cambiado la ganancia que pone el reloj de la sala.
    for(const [m,pigment] of painted){
      m.color.copy(pigment).multiplyScalar(.78+.74*day);
      m.color.r*=1+1.6*(tone-.13);
    }
    for(const [obj] of groups)obj.material.color.setRGB(1+(tone-.13)*1.6,1,1-(tone-.13)*1.45);
    active.visible=!daylight;
    if(day===previousDay&&tone===previousTone&&fachada.map===previousMap)return;
    previousDay=day;previousTone=tone;previousMap=fachada.map;
    for(const [obj,list] of groups){
      list.forEach(([,night,sunlit],i)=>obj.setColorAt(i,tint.copy(night).lerp(sunlit,day)));
      obj.instanceColor.needsUpdate=true;
    }
  }
  function animate(seconds) {
    const t=reduced?.matches?0:seconds;
    updateDay();
    clock.value=t%3600;
    moverTrafico(t);
    const phase=t*.042+.48;
    boat.position.set(-19.8+Math.cos(phase)*7,-2.08+Math.sin(t*.61)*.017,-13.7+Math.sin(phase)*2.2);
    boat.rotation.set(Math.sin(t*.46)*.015,Math.atan2(-Math.cos(phase)*2.2,-Math.sin(phase)*7),0);
    const step=Math.floor(t*4);
    if(active.visible&&step!==lastStep) {
      for(let i=0;i<liveWindows.length;i++){
        const level=Math.sin(i*8.7+t*.12)+.6*Math.cos(i*4.1+t*.17);
        active.setColorAt(i,tint.copy(dark).lerp(amber,T.MathUtils.smoothstep(level,.4,1.1)*.9));
      }
      active.instanceColor.needsUpdate=true;lastStep=step;
    }
  }
  root.userData.animate=animate;
  animate(0);
  return animate;
};
'use strict'
// Ejecutar dentro del mismo ámbito que escena.js, una vez armadas las instancias.
G.mejorarInterior = function ({ THREE: T, scene, renderer, camera, preparar }) {
  if (scene.userData.animarInterior) return scene.userData.animarInterior
  const pi = Math.PI, turn = 2*pi
  const fine = !matchMedia('(pointer: coarse)').matches
  const maxAniso = Math.min(fine ? 8 : 4, renderer.capabilities.getMaxAnisotropy())
  let state = 73331
  const random = () => (state = Math.imul(state,1664525) + 1013904223 >>> 0) / 4294967296
  const table = Float32Array.from({length: 65536}, () => random() * 2 - 1)
  const smooth = a => a*a*(3-2*a)
  // Ruido periódico. Los bordes envuelven sin costura también en las juntas del piso.
  function field(u,v,n,m) {
    const x=u*n, y=v*m, i=Math.floor(x), j=Math.floor(y)
    const f=smooth(x-i), g=smooth(y-j)
    const ix=i&(n-1), iz=(i+1)&(n-1), iy=(j&(m-1))*256, iw=((j+1)&(m-1))*256
    return (table[ix+iy]*(1-f)+table[iz+iy]*f)*(1-g)+(table[ix+iw]*(1-f)+table[iz+iw]*f)*g
  }
  function surface(w,h,pixel) {
    const t=tex(w,h,c=>{
      const a=c.createImageData(w,h), d=a.data
      for(let y=0,k=0;y<h;y++) for(let x=0;x<w;x++,k+=4) {
        const b=pixel(x/w,y/h,x,y)
        d[k]=d[k+1]=d[k+2]=b
        d[k+3]=255
      }
      c.putImageData(a,0,0)
    },false)
    t.anisotropy=maxAniso
    return repeat(t,1,1)
  }
  function finish(m,color,map,rough,bump,metal=0) {
    m.color.setHex(color)
    Object.assign(m,{map,bumpMap:map,bumpScale:bump,roughness:rough,metalness:metal,needsUpdate:true})
    return m
  }
  // Dar trabajo a la GPU mientras se calculan veta, textiles y anatomía.
  const room=roomLight()
  const backlight=lit(1.62,1.47,-3.28,0x77ddec,1.3,2.85)
  const polished=[bronze,alum,brass,ink,charcoal,cream,coffee,oak,stone,glass,...tapetes]
  for(const m of polished)m.envMap=room
  // Compartir programas PBR. Un texel neutro mantiene constantes los canales
  // opcionales de color, relieve y rugosidad de los materiales del mismo grupo.
  const white=tex(1,1,c=>{c.fillStyle='#fff';c.fillRect(0,0,1,1)},false)
  const prepared=new Set()
  function prepararMaterial(o){
    const m=o.material
    if(!m?.isMeshStandardMaterial||prepared.has(m)||plantCols.includes(m))return
    prepared.add(m)
    m.map??=white
    m.bumpMap??=white
    if(m.envMap)m.roughnessMap??=white
  }
  scene.traverse(prepararMaterial)
  preparar?.()
  const veneer=surface(512,512,(u,v)=>{
    const f=field(u,v,4,4), ripple=field(u,v,8,16)
    const z=v+.036*f+.005*ripple+.0012*field(u,v,32,64)+.014*Math.sin(turn*(u+v))
    const growth=field(u,z,2,32), w=turn*(37*z+.7*growth+.24*field(u,z,4,64))
    const pores=field(u,z,32,256)
    return 180 + 34*f+18*growth+21*field(u,z,4,128) + 12*ripple +
      12*Math.sin(w) - 26*Math.pow(.5+.5*Math.cos(w),10) + 18*pores + (random()-.5)*18
  })
  const marble=surface(512,512,(u,v)=>{
    const broad=field(u,v,4,4), fineVein=field(u,v,16,16)
    const t=u+.24*broad+.046*fineVein+.015*field(u,v,64,64)+.003*field(u,v,256,256)
    const b=Math.abs(Math.sin(turn*(2*t+v)))
    return 172+26*broad+13*fineVein+7*field(u,v,128,128)+
      Math.max(0,1-5*b)*16+Math.max(0,1-25*b)*38+(random()-.5)*19
  })
  // Lijado longitudinal y pátina. El microrelieve y el brillo usan la misma
  // dirección para que las marcas se vean sólo al ras de la luz.
  const satin=surface(256,256,(u,v)=>208+21*field(u,v,4,256)+15*field(u,v,32,128)
    +9*field(u,v,4,4)+(random()-.5)*19)
  const wool=surface(256,256,(u,v,x,y)=>{
    const over=((x>>2)+(y>>2))%2,twist=Math.cos((over?x:y)*pi*.5)
    return 183+26*twist+12*Math.sin((x+y)*pi*.5)+19*field(u,v,8,8)+57*(random()-.5)
  })
  // Grano prensado y cantos lustrados del cuero.
  const hide=surface(256,256,(u,v)=>{
    const cell=field(u+.009*field(u,v,32,32),v,64,64)
    const edge=Math.min(u,v,1-u,1-v)
    return 189+17*field(u,v,4,4)+21*field(u,v,128,128)
      -38*Math.max(0,1-Math.abs(cell)*6)+22*Math.max(0,1-35*edge)+21*(random()-.5)
  })
  const ceramic=surface(192,128,(u,v)=>{
    const clay=field(u,v,16,4)+.43*field(u,v,64,32)
    return 225+10*clay+5*Math.cos(42*turn*v)+15*Math.pow(v,9)-(random()>.996?52:0)
  })
  finish(oak,0xb67c51,veneer,.56,.0023)
  finish(grain,0x935b3f,veneer,.54,.0027)
  finish(darkOak,0x734734,veneer,.57,.0021)
  finish(stone,0xe5c9a3,marble,.32,.0017)
  finish(floorM,0x534f4d,repeat(marble.clone(),3,3),.71,.0015)
  floorM.opacity=.91
  joint.color.setHex(0x252325)
  finish(petrol,0x29534e,wool,.81,.004)
  for (const m of fabrics) {
    m.map=m.bumpMap=wool
    m.bumpScale=.004
  }
  finish(ink,0x1c2326,satin,.29,.0009,.38)
  finish(charcoal,0x25313a,satin,.39,.0006,.34)
  finish(bronze,0xd39a62,satin,.31,.001,.68)
  finish(alum,0xb2afb0,satin,.27,.0008,.68)
  finish(brass,0xf4c98b,satin,.26,.001,.73)
  finish(cream,0xf1d7b7,ceramic,.3,.0005)
  for(const m of [bronze,alum,brass,ink,charcoal,cream,coffee,oak,stone]){
    m.roughnessMap=m===coffee?satin:m.map
    m.roughness*=1.24
  }
  for(const m of tapetes)finish(m,m.color.getHex(),hide,.62,.002)
  // Vidrio de los paños, con reflejo rasante de la sala. No cubre los monitores.
  glass.color.setHex(0xc3dee1)
  glass.opacity=.085
  glass.side=T.FrontSide
  glass.roughness=.13

  // Reflejos especulares de los ventanales, la garganta y el cielorraso.
  // El mapa de entorno sólo alimenta superficies pulidas. El piso conserva su Reflector.
  // CubeUV de la sala. Las seis caras representan los ventanales a la
  // izquierda y al fondo, la biblioteca, el piso y las tiras del cielorraso.
  // Para cada rugosidad se integra un cono más ancho sobre esas fuentes.
  // El formato de Three reserva seis filtros adicionales de 16 px a la derecha.
  function roomLight(){
    const width=3*7*16,height=4*64
    const pixels=new Uint8Array(4*width*height)
    const faces=[
      (x,y)=>[1,y,x],(x,y)=>[-x,1,-y],(x,y)=>[-x,y,1],
      (x,y)=>[-1,y,-x],(x,y)=>[-x,-1,y],(x,y)=>[x,y,-1]
    ]
    for(let level=6;level>=-2;level--){
      const size=2**Math.max(4,level),blur=[.9,.68,.46,.27,.15,.085,.036,.016,.008][level+2]
      for(const [face,dir] of faces.entries()){
        const ox=face%3*size+Math.max(0,4-level)*48,oy=height-4*size+(face>2?size:0)
        for(let y=0;y<size;y++)for(let x=0;x<size;x++){
          const [a,b,c]=dir((2*x-1)/(size-2)-1,(2*y-1)/(size-2)-1)
          const scale=1/Math.hypot(a,b,c),dx=a*scale,dy=b*scale,dz=c*scale
          const left=Math.max(0,-dx),back=Math.max(0,-dz)
          const horizon=Math.exp(-((dy-.09)**2)/(.067+blur))
          const sky=(left+.35*back)*horizon/(1+blur*2)
          const strip=Math.exp(-((dy-.44)**2)/(.0005+blur*blur))
          const light=(.37+.61*back)*strip*.028/(.028+blur)
          const ceiling=Math.max(0,dy)*(.5+.5*Math.cos(28*dx)/(1+blur*18))
          const k=4*((oy+y)*width+ox+x)
          pixels[k]=255*Math.min(1,.036+.25*sky+.92*light+.165*ceiling)
          pixels[k+1]=255*Math.min(1,.025+.36*sky+.63*light+.105*ceiling)
          pixels[k+2]=255*Math.min(1,.021+.49*sky+.35*light+.051*ceiling)
          pixels[k+3]=255
        }
      }
    }
    const t=new T.DataTexture(pixels,width,height)
    t.mapping=T.CubeUVReflectionMapping
    t.minFilter=t.magFilter=T.LinearFilter
    t.needsUpdate=true
    return t
  }
  for(const m of polished) {
    m.envMapIntensity=m===glass?3.4:m.metalness>.45?1.65:m===oak?.21:.42
    m.needsUpdate=true
  }
  // Luz azul de la fachada y rebotes cálidos de las luminarias.
  skyLight.color.setHex(0xbedbff);skyLight.groundColor.setHex(0xb48970);skyLight.intensity=1.18
  key.color.setHex(0x91bfff);key.intensity=.78
  key.position.set(-10,6.65,-2.65)
  fill.color.setHex(0xffd8b3);fill.intensity=.84
  const lights=scene.children.filter(o=>o.isPointLight&&o!==backlight)
  for (const l of lights) {
    if(l.position.z < -3) {l.position.set(1.7,4.51,-3.09); l.intensity=4.6; l.distance=5.7}
    else if (l.position.x<0){l.position.set(-3.56,2.91,-1.26);l.intensity=6.9;l.distance=6.4}
    else {l.position.set(2.3,3.24,1.15);l.intensity=9.8;l.distance=6.6}
  }
  warm.color.multiplyScalar(1.55);bright.color.multiplyScalar(1.46)
  const paperLight=tex(256,256,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,0,h)
    for(const [p,tone] of [[0,'#87552f'],[.22,'#eeb979'],[.55,'#fff7e8'],[.83,'#f5ce99'],[1,'#b76932']])g.addColorStop(p,tone)
    c.fillStyle=g;c.fillRect(0,0,w,h)
    for(let j=0;j<512;j++) {
      c.fillStyle='rgba(91,45,10,'+(random()*.1)+')'
      c.fillRect(random()*w,random()*h,1,random()*18)
    }
  })
  const silk=unlit(0xffebc7,{map:paperLight});silk.color.multiplyScalar(1.65)
  scene.traverse(o=>{if(o.geometry===Gball&&o.material===bright)o.material=silk})
  // Reagrupar las piezas nuevas por material, con UV independientes en cada tabla.
  const details=group()
  details.name='Carpintería, iluminación y objetos de trabajo'
  panel(-4,2.62,-4.286,6,4.8,glass,details)
  panel(-7.032,2.62,1.25,11,4.8,glass,details).rotation.y=pi/2
  const columns=group(0,0,0,details)
  const slats=new T.RoundedBoxGeometry(.053,4.98,.11,1,.006)
  const frame=new T.Matrix4(), pos=new T.Vector3(), size=new T.Vector3(), quat=new T.Quaternion()
  const walnut=grain.clone()
  walnut.color.setHex(0xad7753)
  for (const o of scene.children) {
    if(!o.isInstancedMesh||o.geometry!==cube||(o.material!==grain&&o.material!==oak))continue
    const keep=[]
    for(let i=0;i<o.count;i++) {
      o.getMatrixAt(i,frame)
      frame.decompose(pos,quat,size)
      if(Math.abs(size.y-4.98)>.001||Math.abs(pos.z+4.2)>.001) {keep.push(frame.clone());continue}
      const slat=mesh(slats,o.material===grain?(random()>.27?grain:walnut):oak,...pos.toArray(),columns)
      slat.userData.grain=[random(),random()]
    }
    keep.forEach((m,i)=>o.setMatrixAt(i,m))
    o.count=keep.length;o.instanceMatrix.needsUpdate=true
    o.boundingSphere=null
  }
  // Tejido y guardas del tapiz, con la trama fina separada del dibujo general.
  const carpet=tex(1024,512,(c,w,h)=>{
    c.fillStyle='#21423f';c.fillRect(0,0,w,h)
    for(let i=0;i<15000;i++){
      c.fillStyle=random()>.54?'#e4cda40c':'#16202718'
      c.fillRect(random()*w,random()*h,random()*28,1)
    }
    for(let s of [-1,1]){
      c.save();c.translate(s<0?w:0,s<0?h:0);c.scale(s,s)
      for(let i=0;i<36;i++){
        c.strokeStyle=i%7?'#a9d5bc1d':'#eac4904a';c.lineWidth=i%7?1:1.5
        c.beginPath();c.moveTo(55+i*12,0)
        c.bezierCurveTo(-130+i*16,230,410+i*4,347,280+i*10,h+20)
        c.stroke()
      }
      c.restore()
    }
    c.strokeStyle='#102a2a';c.lineWidth=17;c.strokeRect(7,7,w-14,h-14)
    c.strokeStyle='#c8a279';c.lineWidth=.9;c.strokeRect(21,21,w-42,h-42)
    c.setLineDash([2,3]);c.strokeRect(6,6,w-12,h-12)
  })
  rug.map=carpet;rug.color.setHex(0xffffff);rug.bumpMap=repeat(wool.clone(),10,6);rug.bumpScale=.005
  // Superficies continuas para telas y anatomía. Las secciones comparten normales.
  function surfaceGrid(cols,rows,at,closed=false){
    const p=[],uvs=[],index=[]
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      const u=i/cols,v=j/rows
      p.push(...at(u,v));uvs.push(u,v)
      if(i&&j){const k=j*(cols+1)+i;index.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1)}
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(p,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uvs,2))
    g.setIndex(index);g.computeVertexNormals()
    if(closed){
      const n=g.attributes.normal
      for(let j=0;j<=rows;j++){
        const a=j*(cols+1),b=a+cols
        const d=new T.Vector3().fromBufferAttribute(n,a).add(new T.Vector3().fromBufferAttribute(n,b)).normalize()
        n.setXYZ(a,d.x,d.y,d.z);n.setXYZ(b,d.x,d.y,d.z)
      }
    }
    return g
  }
  function sweep(rows,m,parent,fold=0,res=18) {
    const g=surfaceGrid(res,rows.length-1,(u,v)=>{
      const j=Math.round(v*(rows.length-1))
      const [x,y,z,rx,ry]=rows[j],a=rows[Math.max(0,j-1)],b=rows[Math.min(rows.length-1,j+1)]
      const angle=u*turn,dy=b[1]-a[1],dz=b[2]-a[2],len=Math.hypot(dy,dz)||1
      const ripple=1+fold*(.044*Math.sin(7*angle-3*v)+.041*Math.sin(4*angle+21*v)+.028*Math.sin(3*angle-42*v))
      const w=rx*ripple*Math.sin(angle),h=ry*ripple*Math.cos(angle)
      return [x+w,y-dz*h/len,z+dy*h/len]
    },true)
    return mesh(g,m,0,0,0,parent)
  }
  // El hilo sigue el crecimiento desde la nuca. El brillo se corta por mechón.
  const strandMap=surface(512,256,(u,v)=>{
    const x=u+.003*field(u,v,8,4)+.002*field(u,v,32,8)
    return 163+43*field(x,v,32,2)+51*field(x,v,128,4)+36*field(x,v,256,4)+23*(random()-.5)
  })
  const jewel=mat(0xb58952,.23,.8,{envMap:room,envMapIntensity:1.8})
  const darkTrim=mat(0x242328,.34,.27,{envMap:room,envMapIntensity:.85})
  const thread=mat(0xe9d2a2,.58)
  const smoothPoint=(x,y,z,s,m,p)=>{const o=mesh(cached('beadV3',()=>new T.SphereGeometry(1,12,8)),m,x,y,z,p);o.scale.set(...s);return o}
  const paperBlue=mat(0x9baabc,.51)
  const hairTones=[0x3c2723,0x2c1f1c,0x58382b,0x6e3b2c]
  const skinTones=[0xca8868,0x995d46,0xb87556,0xe4a384]
  const outfit=[0x405780,0xbd653c,0x347968,0x959ca5]
  const jacket=[0x243752,0x814128,0x1d5046,0x505962]
  const personal=[],up=new T.Vector3(0,1,0)
  const complexion=surface(128,128,(u,v)=>238+7*field(u,v,8,8)+6*field(u,v,16,16)+13*(random()-.5))
  for(const [n,head] of faces.entries()){
    const body=head.parent,hair=haircolors[n],shirt=fabrics[n],sk=skin[n]
    const coat=finish(mat(0),jacket[n],wool,.79,.0011)
    const trim=n%2?paperBlue:thread
    finish(hair,hairTones[n],strandMap,n===1?.61:.49,.00038)
    hair.envMap=room;hair.envMapIntensity=.65
    finish(sk,skinTones[n],complexion,.62,.00015)
    sk.envMap=room;sk.envMapIntensity=.47
    shirt.color.setHex(outfit[n]);shirt.bumpScale=.0008
    // Apoyo en la cadera y torsión hacia la pantalla. Las mangas siguen el
    // hombro, mientras los puntos de apoyo de las manos quedan en la mesa.
    const bob=n===3,bun=n===0,wide=!bob&&!bun
    body.rotation.y=armAngles[n]*.54
    const shift=[-.047,-.044,.044,.096][n]
    const height=[.003,.019,.012,-.005][n]
    head.position.set(shift,1.206+height,bob?-.087:-.115)
    head.scale.set(wide?.87:.84,wide?.89:.86,wide?.88:.85)
    const wear=group(0,0,0,body)
    const sections=[
      [.44,.153,.109,0],[.55,.167,.128,-.009],[.65,.151,.11,-.029],
      [.727,.154,.106,-.042],[.82,.173,.119,-.06],[.918,.19,.13,-.079],
      [.987,.201,.116,-.09],[1.018,.192,.104,-.096],[1.049,.137,.087,-.099],
      [1.071,.081,.069,-.102],[1.076,.044,.04,-.105]
    ]
    function backPoint(u,v) {
      const t=v*(sections.length-1),i=Math.min(Math.floor(t),sections.length-2)
      const [y,rx,rz,z]=sections[i].map((a,k)=>a+(sections[i+1][k]-a)*(t-i))
      const a=u*turn, sx=Math.sin(a),cz=Math.cos(a)
      const h=T.MathUtils.smoothstep(y,.56,1.08),x=rx*sx*(wide?1.02:.94)
      const seam=Math.abs(sx),shoulder=Math.exp(-((y-.901)**2)/.0039)
      // Pinzas que nacen en las axilas y pliegues de compresión en la cintura.
      const pinch=(y-.92+.42*(.18-Math.abs(x)))*88
      const waist=Math.exp(-((y-.725)**2)/.0054)
      const wave=.0075*waist*Math.sin(116*y+19*x+n)+.006*seam*shoulder*Math.sin(pinch+n)
        +.0038*Math.sin(57*x+6*y+n)*h+.004*Math.sin(32*x-13*y)*shoulder
      const ridge=.009*shoulder*Math.cos(34*x-3.1)
      return [x+shift*h*.66+sx*wave,y+height*h,z+cz*(rz+wave+ridge)+.013*h*(bob?1:0)]
    }
    mesh(surfaceGrid(40,46,backPoint,true),shirt,0,0,0,wear)
    const seamLine=(u,v,du,dv,r,m)=>{
      const pts=Array.from({length:12},(_,i)=>{
        const p=backPoint(u+du*i/11,v+dv*i/11);p[2]+=.0009;return p
      })
      bend(pts,r,m,wear,14)
    }
    const neckX=shift*.72,neckZ=bob?-.086:-.103
    loft([[1.017,.085,.074],[1.05,.073,.065],[1.089,.058,.055],[1.128,.054,.054],[1.17,.065,.066]]
      .map(([y,w,d],i)=>[y+height,w,d,neckZ-i*.002,neckX+i*shift*.06]),sk,wear)
    // Cuello vuelto en los sacos, puño de punto en las otras dos prendas.
    const stand=n===0||n===1
    const collar=group(neckX,1.055+height,neckZ,wear)
    collar.rotation.z=-shift*.77
    loft([[-.016,.091,.081],[.008,.081,.074],[.014,.078,.072],[stand?.041:.022,.073,.066],
      [stand?.043:.024,.062,.06],[.005,.059,.057]],coat,collar)
    if(stand)loft([[-.009,.093,.085],[.014,.09,.082],[.037,.081,.076],[.043,.074,.068]],
      n===0?shirt:coat,collar)
    const chain=torus(0,stand?.04:.023,0,.071,.0013,n===0||n===3?jewel:trim,collar)
    chain.scale.x=1.05
    for(const s of [-1,1]){
      seamLine(s*.077,.81,s*.114,-.19,.00145,coat)
      if(stand)seamLine(s*.081,.807,s*.114,-.19,.00088,shirt)
    }
    if(n===1||n===3)seamLine(-.156,.563,.312,0,.0011,coat)
    if(n===0||n===1)seamLine(0,.55,0,-.36,.001,coat)
    combine(wear)
    // Piel y peinado siguen la cabeza original y conservan sus gestos.
    head.clear()
    const face=group(0,0,0,head)
    const profile=[
      [-.139,.009,.010,-.061],[-.131,.041,.049,-.056],[-.115,.057,.069,-.041],
      [-.092,.069,.082,-.028],[-.068,.081,.091,-.018],[-.044,.088,.100,-.011],
      [-.023,.09,.101,-.005],[0,.091,.105,-.005],[.034,.092,.108,-.002],
      [.072,.09,.099,.003],[.105,.072,.083,.007],[.125,.047,.057,.009],[.136,.003,.004,.011]
    ]
    loft(profile,sk,face)
    const lip=mat(n%2?0x884435:0xa14f40,.59)
    for(const s of [-1,1]){
      smoothPoint(s*.09,-.032,.003,[.013,.027,.018],sk,face).rotation.z=-s*.16
      smoothPoint(s*.097,-.03,.002,[.0058,.017,.012],lip,face)
      bend([[s*.019,-.009,-.105],[s*.04,-.003,-.101],[s*.059,-.009,-.089]],.0031,hair,face,8)
      bend([[s*.022,-.024,-.104],[s*.04,-.026,-.099],[s*.056,-.024,-.087]],.0018,darkTrim,face,7)
      if(n===0||n===3) {
        smoothPoint(s*.098,-.052,.002,[.005,.005,.005],jewel,face)
        torus(s*.099,-.064,.003,.0115,.0018,jewel,face).rotation.set(0,s*.9,0)
      }
    }
    loft([[-.071,.004,.004,-.112],[-.064,.013,.011,-.114],[-.055,.012,.014,-.116],[-.042,.009,.012,-.11],[-.012,.005,.006,-.101]],sk,face)
    bend([[-.019,-.085,-.106],[-.008,-.086,-.112],[0,-.085,-.113],[.009,-.086,-.111],[.019,-.085,-.106]],.0025,lip,face,8)
    // Una superficie continua de la coronilla a las puntas. El largo, la
    // dirección de peinado y el contorno de las sienes cambian en cada cabeza.
    function lockPoint(u,v,offset=0){
      const a=u*turn, ca=Math.cos(a), sa=Math.sin(a)
      const rear=Math.max(0,ca),front=Math.max(0,-ca)
      const fall=bob?T.MathUtils.smoothstep(ca,-.42,.23):0
      const edge=1.85+(wide?.48:.82)*rear-.66*front+.073*Math.sin(a*3)+.029*Math.sin(a*21)
      const d=1-v, sweep=n===2?.53:bun?-.28:.21
      const phi=edge*d, curl=n===1?.005*Math.cos(24*a+13*v)*Math.cos(32*v+5*a):0
      const lock=.0024*Math.sin(23*a+3*Math.cos(phi))+.0017*Math.sin(39*a+2*phi)+curl
      const angle=a+sweep*v+.085*Math.sin(phi*3+2*a)+fall*.076*Math.sin(16*d+3*a)
      const t=Math.sin(phi),r=t*(1+.024*Math.sin(a*4-5*phi))
      const wave=fall*d*d*(.012*Math.cos(12*d+a*3)+.006*Math.sin(28*d+a*5))
      const fade=wide?1-.089*d**5:1
      let x=((bob?.107:.102)+offset+lock)*r*Math.sin(angle)*fade
      let z=.006+((wide?.122:.129)+offset+lock)*r*Math.cos(angle)*fade
      let y=.024+(.133+lock+offset)*Math.cos(phi)+.004*Math.sin(3*a)*r
      if(n===2){x-=.034*v*v;y+=.01*r*Math.sin(a+1.4)*v}
      if(bun){y+=rear*.026*v;z+=.018*rear*r}
      if(bob){
        const depth=d**2.3*fall
        x+=sa*(.086*depth+.014*Math.sin(d*4)*fall)+wave
        y+=depth*(-.174+.015*Math.cos(17*a)+.011*Math.sin(9*a)-.021*ca)
        z+=depth*(.12+.039*ca)+wave+.018*fall*Math.sin(pi*d)
      }
      return [x,y,z]
    }
    mesh(surfaceGrid(fine?96:72,bob?40:26,(u,v)=>lockPoint(u,v),true),hair,0,0,0,face)
    // Mechones finos con punta afinada que siguen la misma curva del cuero cabelludo.
    const highlights=hair.clone()
    highlights.color.multiplyScalar(n===1?1.36:1.54)
    for(let j=0;j<(bob?48:32);j++){
      const base=(j+.19*Math.sin(41*j))/(bob?48:32)
      const ends=.62+.3*(.5+.5*Math.sin(j*19))
      const strand=surfaceGrid(2,bob?17:11,(u,v)=>{
        const w=Math.sin(pi*v)**.6
        const a=base+.006*Math.sin(j+9*v)+(u-.5)*w*(bob?.009:.011)
        const p=lockPoint(a,v*ends,.0023+.003*w*Math.sin(pi*u))
        p[1]-=(1-v)**5*(bob?.022:.009)*(.5+.5*Math.sin(j*11))
        return p
      })
      mesh(strand,j%3?hair:highlights,0,0,0,face)
    }
    if(bob){hair.side=highlights.side=T.DoubleSide}
    if(n===1){
      // Rizos cortos, aplanados en las sienes y agrupados hacia la frente.
      for(let j=0;j<68;j++){
        const u=j*.618034%1,v=.24+.62*(j/68)
        const arc=Array.from({length:7},(_,i)=>{
          const a=turn*i/7+j
          return lockPoint(u+.028*Math.cos(a),v+.04*Math.sin(a),.002+.002*Math.sin(a))
        })
        bend(arc,.0045,j%6?hair:highlights,face,7)
      }
    }
    if(bun){
      const chignon=surfaceGrid(56,20,(u,v)=>{
        const a=turn*u,h=v*pi,r=Math.sin(h)*(.068+.005*Math.sin(11*a+4*h)+.003*Math.sin(17*a-3*h))
        return [r*Math.sin(a)-.012*v,-.06*Math.cos(h)+.113,.122+r*Math.cos(a)]
      },true)
      mesh(chignon,hair,0,0,0,face)
      const tie=torus(0,.088,.11,.05,.005,jewel,face);tie.rotation.x=.62
    }
    if(n===1||n===3){
      // Gafas de lectura finas y patillas apoyadas en las orejas.
      for(const s of [-1,1]){
        const frame=torus(s*.04,-.026,-.113,.031,.0023,n===1?darkTrim:jewel,face)
        frame.rotation.set(0,-s*.18,0);frame.scale.set(1.11,1,.8)
        bend([[s*.075,-.018,-.108],[s*.092,-.014,-.07],[s*.098,-.006,.004],[s*.096,-.022,.027]],.0025,darkTrim,face,8)
      }
      bend([[-.009,-.021,-.115],[0,-.018,-.12],[.009,-.021,-.115]],.0019,jewel,face,5)
    }
    if(n===0){
      // Diadema de Atención, con micrófono y almohadillas.
      bend([[-.109,-.021,.005],[-.112,.051,.006],[-.087,.126,.01],[0,.171,.02],[.087,.126,.01],[.112,.051,.006],[.109,-.021,.005]],.009,darkTrim,face,32)
      for(const s of [-1,1]){
        smoothPoint(s*.105,-.026,0,[.019,.042,.04],darkTrim,face)
        cyl(s*.119,-.026,0,.033,.011,bronze,face).rotation.z=pi/2
        cyl(s*.126,-.026,0,.029,.008,darkTrim,face).rotation.z=pi/2
        torus(s*.13,-.026,0,.022,.0014,bronze,face).rotation.set(0,pi/2,0)
      }
      bend([[.125,-.043,-.008],[.12,-.074,-.08],[.087,-.088,-.117],[.05,-.089,-.128]],.0027,darkTrim,face,12)
      smoothPoint(.048,-.089,-.128,[.012,.006,.006],darkTrim,face)
    }
    combine(face)
    for(const s of [-1,1]){
      const handIndex=2*n+(s===1?1:0),arm=gestures[handIndex]
      arm.clear()
      // Coordenadas de la tecla o del ratón llevadas al espacio del cuerpo.
      const mouse=s===1, angle=body.rotation.y
      const tx=mouse?.238:[-.095,-.073,-.117,-.064][n],tz=mouse?.224:.244
      const w=tx*Math.cos(angle)-(tz-.685)*Math.sin(angle)
      const wz=tx*Math.sin(angle)+(tz-.685)*Math.cos(angle)
      const elbow=s*(wide?.252:.231)+shift*.54, shoulder=s*(wide?.174:.159)+shift*.62
      const y=1+height, ez=-.201
      const fore=(t,r,h)=>[elbow+(w-elbow)*t,.837-.004*t,ez+(wz-ez)*t,r,h]
      sweep([
        [shoulder*.79,y+.027,-.077,.027,.027],[shoulder*.95,y+.014,-.093,.055,.059],
        [shoulder,y-.011,-.092,.07,.076],[shoulder+s*.012,y-.042,-.102,.069,.071],
        [shoulder+s*.028,y-.073,-.113,.061,.065],[shoulder+s*.032,y-.089,-.122,.062,.063],
        [shoulder+s*.038,y-.104,-.131,.058,.06],[elbow-s*.011,.871,-.147,.06,.056],
        [elbow-s*.006,.863,-.152,.055,.053],[elbow,.855,-.16,.061,.057],
        [elbow,.844,-.176,.057,.054],fore(0,.057,.052),
        fore(.07,.056,.05),fore(.12,.05,.046),fore(.16,.057,.05),fore(.21,.052,.045),
        fore(.31,.049,.044),fore(.42,.047,.043),fore(.56,.044,.039),
        fore(.64,.045,.042),fore(.68,.04,.036),fore(.73,.044,.037),fore(.8,.038,.033)
      ],shirt,arm,1,24)
      sweep([fore(.77,.038,.032),fore(.79,.041,.035),fore(.9,.038,.031),
        fore(.916,.039,.032),fore(.926,.037,.031),fore(.93,.021,.016)],coat,arm,.42)
      const hand=group(w,.834,wz,arm)
      hand.rotation.y=-angle+(mouse?.035:s*.18)
      sweep([[0,0,.029,.027,.023],[0,0,.012,.03,.024],[0,0,0,.029,.02],
        [0,.002,-.022,.032,.019],[0,.004,-.043,.038,.018],[.002*s,.006,-.06,.04,.016],
        [.002*s,.006,-.071,.035,.014],[0,.004,-.078,.019,.008],[0,0,-.08,.002,.002]],sk,hand)
      const keys=[]
      for(let k=0;k<4;k++){
        const x=s*(k-1.5)*.018, length=-(mouse?.067:.076)+[.006,0,.007,.018][k]
        const finger=group(x,.005,-.064,hand), spread=(k-1.3)*s*.004
        const tip=mouse?-.018:-.02, arch=mouse?.001:.009
        sweep([[0,0,.009,.009,.011],[0,.003,0,.0098,.01],
          [spread*.35,arch,length*.29,.009,.008],[spread*.52,arch-.001,length*.44,.0088,.009],
          [spread*.8,.001,length*.67,.0077,.0077],[spread,-.006,length*.82,.008,.0076],
          [spread,tip+.004,length,.0067,.0065],[spread,tip,length-.001,.003,.003]],sk,finger,0,10)
        if(!mouse&&k<3)keys.push(finger)
      }
      sweep([[-s*.019,-.002,-.022,.014,.014],[-s*.033,-.003,-.04,.013,.013],
        [-s*.044,-.009,-.052,.011,.011],[-s*.051,-.014,-.067,.01,.009],
        [-s*.05,-.016,-.08,.008,.008],[-s*.049,-.017,-.083,.003,.003]],sk,hand,0,12)
      if(!mouse||bob){
        sweep([[0,0,.002,.031,.025],[0,0,-.013,.031,.024]],mouse?jewel:darkTrim,hand)
        if(!mouse){
          cyl(0,.025,-.006,.016,.005,jewel,hand)
          cyl(0,.028,-.006,.013,.002,darkTrim,hand)
          line([-.004,.029,-.002],[.001,.029,-.014],.0008,thread,hand)
        }
      }
      // Sólo quedan articulados los dedos que pulsan teclas.
      for(const finger of keys){
        finger.position.applyAxisAngle(up,hand.rotation.y).add(hand.position)
        finger.rotation.order='YXZ'
        finger.rotation.y=hand.rotation.y
        hand.remove(finger)
      }
      combine(arm)
      if(keys.length)arm.add(...keys)
      personal.push({n,s,arm,head,wear,keys,baseY:head.position.y})
    }
  }
  // Nervaduras en la vegetación existente, también en las macetas de escritorio.
  const foliage=tex(96,256,(c,w,h)=>{
    const l=c.createLinearGradient(0,0,w,0)
    for(const [p,v] of [[0,'#989b7a'],[.38,'#ced3a4'],[.49,'#f1f7de'],[.51,'#b6b99e'],[1,'#7a9062']])l.addColorStop(p,v)
    c.fillStyle=l;c.fillRect(0,0,w,h)
    c.strokeStyle='#fffed973';c.lineWidth=1.4
    for(const sign of [-1,1])for(let i=0;i<13;i++){
      c.beginPath();c.moveTo(48,i*19+24);c.quadraticCurveTo(48+32*sign,i*19+17,48+49*sign,i*19-11);c.stroke()
    }
    c.fillStyle='#ffedb3b3';c.fillRect(47,0,2,h)
  })
  // Hojas arqueadas con la nervadura en relieve. Comparten la geometría por grupo.
  const blade=surfaceGrid(4,fine?9:6,(u,v)=>{
    const x=u*2-1,r=Math.pow(Math.max(0,Math.sin(pi*v)),.79)
    return [.16*x*r*(1+.13*Math.sin(11*v))+.049*v*v,
      v-.075*v**5,.11*r-.065*r*Math.abs(x)+.04*r*x*Math.sin(4*v)-.112*v**4]
  })
  const colors=[0x456448,0x5b804d,0x8fa955,0x709153,0x345743]
  for(const [i,m] of plantCols.entries()){
    m.map=foliage;m.color.setHex(colors[i]);m.roughness=.39;m.needsUpdate=true
    m.envMap=room;m.envMapIntensity=.39
  }

  for(const o of scene.children) {
    if(o.isInstancedMesh&&o.geometry===leafG) {
      o.geometry=blade;o.boundingSphere=null
      for(let i=0;i<o.count;i++){
        o.getMatrixAt(i,frame)
        const light=.54+.42*Math.min(1,Math.max(0,(frame.elements[13]-.32)/2))+.12*random()
        o.setColorAt(i,new T.Color(light,light,light))
      }
    }
  }
  const stoneware=finish(mat(0),0xd9c7ac,surface(256,128,(u,v)=>180+44*Math.sin(54*u*turn)+10*field(u,v,16,8)),.44,.0039)
  for(const o of scene.children)if(o.material===plaster&&o.geometry?.type==='CylinderGeometry')o.material=stoneware
  for(const [x,z,s] of macetas){
    const planter=group(x,0,z,details);planter.scale.setScalar(s)
    cyl(0,.024,0,.31,.045,bronze,planter,1.016)
    torus(0,.549,0,.374,.007,brass,planter)
  }
  // Luz indirecta y sombras de contacto. Perfiles continuos en lugar de filas de luces.
  function spill(color,amount,mode=0) {
    const map=tex(128,128,(c,w,h)=>{
      const g=c.createLinearGradient(0,0,0,h)
      for(const [t,b] of [[0,1],[.07,.66],[.28,.29],[.59,.088],[1,0]])g.addColorStop(t,'rgba(255,255,255,'+b+')')
      c.fillStyle=g;c.fillRect(0,0,w,h)
      const edge=c.createLinearGradient(0,0,w,0)
      for(const [t,v] of [[0,'#fff0'],[.05,'#fff'],[.95,'#fff'],[1,'#fff0']])edge.addColorStop(t,v)
      c.globalCompositeOperation='destination-in';c.fillStyle=edge;c.fillRect(0,0,w,h)
    })
    return unlit(color,{map,transparent:true,opacity:amount,blending:mode?T.NormalBlending:T.AdditiveBlending,depthWrite:false})
  }
  const amber=spill(0xffa348,.39), baseLight=spill(0xffb56d,.32), ao=spill(0x110e13,.71,1)
  panel(1.52,3.84,-4.136,5.1,1.8,amber,details)
  panel(1.52,.834,-4.137,4.4,.34,baseLight,details)
  panel(3,.006,-3.105,8.32,.98,baseLight,details).rotation.x=-pi/2
  panel(3,.43,-3.612,7.92,.39,ao,details)
  box(3,.611,-3.607,7.98,.012,.011,brass,0,details)
  for(let k=0;k<10;k++)box(-.555+k*.73,.505,-3.603,.191,.014,.024,bronze,.005,details)
  for(const [x,z,angle,n] of [[5.47,-4.09,0,2.82],[6.84,-1.07,-pi/2,4.35]]) {
    const p=group(x,0,z,details);p.rotation.y=angle
    for(let k=0;k<4;k++) {
      const y=.71+k*.9
      panel(0,y+.444,.081,n-.044,.832,amber,p)
      panel(0,y+.035,.256,n-.045,.36,ao,p).rotation.x=-pi/2
      box(0,y-.003,.447,n,.009,.006,bronze,0,p)
    }
  }
  for(const x of [-1.195,5.117])for(const y of [.067,4.857])box(x,y,-3.732,.277,.075,.49,bronze,.039,details)
  // Juntas y pie de lámpara, canal de luz bajo el asiento.
  for(const [x,y,z,r] of [[-4.65,3.61,-1.6,.52],[-3.63,3.16,-1.87,.37],[-4.77,2.84,-.65,.29]]) {
    cyl(x,4.965,z,.076,.064,bronze,details)
    cyl(x,y-r*.809,z,.069,.022,bronze,details)
    for(const d of [-1,1])torus(x,y+d*r*.782,z,.26*r,.007,bronze,details)
  }
  const lounge=group(-6.22,0,.465,details)
  lounge.rotation.y=pi/2
  box(0,.069,0,2.69,.067,.88,bronze,.024,lounge)
  torus(.124,.424,1.33,.59,.006,brass,lounge)
  torus(.124,.097,1.33,.317,.007,bronze,lounge)
  const leather=finish(mat(0),0x704532,hide,.58,.0019)
  const paper=finish(mat(0),0xefdbbe,satin,.78,.001)
  const glaze=mat(0xa25432,.21,.13,{envMap:room,envMapIntensity:.72})
  const crema=unlit(0xffdfae,{map:tex(192,192,(c,w,h)=>{
    const g=c.createRadialGradient(96,96,11,96,96,96)
    for(const [t,v] of [[0,'#744939'],[.78,'#482218'],[.96,'#e9a14c'],[1,'#875326']])g.addColorStop(t,v)
    c.fillStyle=g;c.fillRect(0,0,w,h)
    c.lineCap='round'
    for(let j=0;j<7;j++)for(const d of [-1,1]){
      c.strokeStyle='#fff3dc';c.lineWidth=4+j*.86
      const y=55+j*12
      c.beginPath();c.moveTo(94,y+7);c.bezierCurveTo(94+d*48,y-8,94+d*(55-j*5),y-38,94+d*9,y-24);c.stroke()
    }
    c.beginPath();c.moveTo(94,68);c.lineTo(94,153);c.stroke()
  })})
  const decal=unlit(0xffffff,{map:tex(1024,344,(c,w,h)=>{
    c.fillStyle='#e6ddd6';c.textAlign='center';c.textBaseline='middle';c.font='500 27px Arial'
    const rows=['1234567890-+=','QWERTYUIOP[]|','ASDFGHJKL;:.~','⇧ZXCVBNM,./←→']
    for(let j=0;j<4;j++)for(let i=0;i<13;i++)c.fillText(rows[j][i],(i+.5)*w/13,(j+.5)*h/4)
  }),transparent:true,opacity:.67,depthWrite:false})
  const haze=unlit(0x6dcabb,{map:gradient([[0,'#fff'],[.5,'#fff5'],[1,'#fff0']]),transparent:true,opacity:.067,depthWrite:false,blending:T.AdditiveBlending})
  // Sombreado local justo debajo de teclado, apoyos, tazas y costuras.
  const contact=unlit(0x09090d,{transparent:true,depthWrite:false,opacity:.82,map:tex(384,192,(c,w,h)=>{
    c.fillStyle='#fff'
    for(const blur of [10,3]){
      c.filter='blur('+blur+'px)'
      c.fillRect(25,30,w-50,h-60)
    }
  })})
  const vapor=[]
  const steamGeo=new T.PlaneGeometry(1,1,1,18)
  const steam=unlit(0xfff5e0,{map:tex(64,128,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,w,0)
    for(const [v,a] of [[0,0],[.23,.22],[.52,.85],[.76,.33],[1,0]])g.addColorStop(v,'rgba(255,255,255,'+a+')')
    c.fillStyle=g;c.fillRect(0,0,w,h)
    const e=c.createLinearGradient(0,0,0,h)
    for(const [v,a] of [[0,0],[.55,.45],[.85,.82],[1,0]])e.addColorStop(v,'rgba(255,255,255,'+a+')')
    c.globalCompositeOperation='destination-in';c.fillStyle=e;c.fillRect(0,0,w,h)
  }),transparent:true,opacity:.17,depthWrite:false,side:T.DoubleSide})
  const cueros=[0x2b426b,0x8e4522,0x24604f,0x5d666d].map(c=>finish(mat(0),c,hide,.59,.0019))
  for(const m of [...cueros,leather,...tapetes]){
    m.envMap=room;m.envMapIntensity=.54;m.roughnessMap=hide
  }
  const walnutShell=finish(mat(0),0x6f4431,veneer,.36,.0016)
  const workstationGlow=unlit(0xffad65,{map:gradient([[0,'#ffffffe0'],[.4,'#ffffff68'],[1,'#ffffff00']]),transparent:true,opacity:.102,blending:T.AdditiveBlending,depthWrite:false})
  const occlusion=unlit(0x150b0a,{map:gradient([[0,'#ffffffff'],[.6,'#ffffff88'],[1,'#ffffff00']]),transparent:true,opacity:.74,depthWrite:false})
  // Luminarias rasantes: reforzar el reflejo difuso de la pared sin sumar luces por píxel.
  for(let k=0;k<5;k++){
    const x=-.6+k*1.1
    cyl(x,4.934,-3.515,.084,.082,bronze,details)
    cyl(x,4.889,-3.515,.072,.017,bright,details)
    panel(x,4.116,-4.125,1.66,2.07,workstationGlow,details)
  }
  const curtain=spill(0xffbd71,.24)
  panel(-4,.018,-3.699,6,.73,curtain,details).rotation.x=-pi/2
  const cove=group(-6.83,0,1.25,details);cove.rotation.y=pi/2
  panel(0,.018,.37,10.99,.74,curtain,cove).rotation.x=-pi/2
  box(0,.175,.012,10.98,.011,.024,warm,0,cove)
  // Franja de sombra bajo cada zócalo. La alfombra conserva su relieve.
  panel(3,.0065,-3.51,8.1,.29,ao,details).rotation.x=-pi/2
  const lampShade=bronze.clone()
  lampShade.color.setHex(0xc19268)
  const fanGlow=unlit(0xfac999)
  const stations=[[-3.27,-.812,.19],[-1.18,-.916,-.08],[1.06,.736,.033],[3.22,.73,-.116]]
  stations.forEach(([x,z,a],n)=>{
    const p=group(x,0,z,details)
    p.rotation.y=a
    const q=n%2===1?-.58:.589
    const flat=(cx,y,cz,w,d,m)=>{const s=panel(cx,y,cz,w,d,m,p);s.rotation.x=-pi/2;return s}
    // Huella corta en la base y penumbra al lado opuesto del ventanal.
    const pad=(cx,cz,w,d,y=.7828,rot=0)=>{
      flat(cx,y,cz,w*1.2,d*1.54,contact).rotation.z=rot
      flat(cx+.026,y+.0002,cz+.017,w*1.72,d*2.05,occlusion).rotation.z=rot
    }
    pad(0,.18,.76,.31)
    pad(-q,.105,.237,.296,.7828,-.17)
    pad(q,-.207,.193,.274,.7828,.16*Math.sign(q))
    flat(q+.018,.783,.18,.213,.206,occlusion)
    flat(.238,.7897,.157,.146,.195,occlusion)
    flat(-.08,.813,.145,.185,.11,occlusion)
    flat(-.07,.7894,.227,.162,.171,occlusion)
    flat(.216,.7894,.23,.15,.16,occlusion)
    const foot=(n===0||n===3)
    flat(foot?-1.435*q:-q,.783,foot?.14:-.177,foot?.119:.273,foot?.119:.273,occlusion)
    for(const side of [-1,1]){
      pad(.809*side,0,.092,.692,.0513)
      flat(.16*side,.052,.268,.196,.356,occlusion)
    }
    pad(0,-.185,.267,.169)
    pad(-.043,.143,.383,.129,.7896)
    flat(-.048,.8128,.139,.351,.12,decal)
    flat(0,.7835,-.087,.96,.52,haze)
    // Respaldo acolchado con carcasa de nogal curvada y nervio de soporte.
    flat(0,.052,.682,1.13,.95,occlusion)
    const chair=group(0,0,.674,p)
    function profileSeat(x,v) {
      const edge=Math.abs(x)**4
      return [x*(.231+.016*Math.sin(pi*v)),.454+.516*v-.039*edge*(2*v-1),.212+.058*v+.029*Math.sin(pi*v)-.045*x*x]
    }
    const chairBack=surfaceGrid(22,14,(u,v)=>profileSeat(2*u-1,v))
    mesh(chairBack,walnutShell,0,0,0,chair)
    const cushion=surfaceGrid(22,14,(u,v)=>{
      const [px,py,pz]=profileSeat(2*u-1,v)
      return [px*.954,py-.002,pz+.013+.006*Math.cos(u*turn*6)*Math.sin(pi*v)]
    })
    mesh(cushion,cueros[n],0,0,0,chair)
    for(const s of [-1,1]){
      // Vivo de la tapicería y pespunte sobre el borde del respaldo.
      bend(Array.from({length:12},(_,i)=>{
        const [x,y,z]=profileSeat(.92*s,i/11)
        return [x*.96,y,z+.017]
      }),.00125,thread,chair,13)
      bend([0,.1,.32,.65,.93,1].map(t=>profileSeat(s,t)),.009,walnutShell,chair,13)
      bend([[s*.027,.385,0],[s*.073,.356,.217],[s*.109,.49,.257],[s*.173,.606,.263]],.014,alum,chair,15)
      bend([[s*.021,.387,0],[s*.059,.357,.226],[s*.105,.485,.265],[s*.174,.607,.27]],.005,brass,chair,13)
    }
    for(const v of [0,1])bend([-1,-.83,-.4,0,.4,.83,1].map(t=>profileSeat(t,v)),.008,walnutShell,chair,18)
    box(0,.575,.282,.102,.019,.005,bronze,.002,chair)
    cyl(0,.22,0,.045,.068,ink,chair)
    for(let i=0;i<5;i++){
      const a=i*turn/5
      flat(.276*Math.cos(a),.053,.674+.276*Math.sin(a),.145,.105,occlusion)
    }
    flat(q,.783,.168,.25,.236,occlusion)
    if(!foot)flat(-q,.783,-.2,.34,.317,occlusion)
    flat(0,.7898,.146,.592,.218,occlusion)
    flat(0,.7831,-.152,.68,.351,occlusion)
    for(const s of [-1,1]){
      flat(s*.807,.055,0,.304,1.031,occlusion)
      box(s*.808,.372,.369,.019,.5,.013,walnutShell,.004,p)
    }
    flat(n%2===1?-.542:.514,.7822,.04,.61,.714,workstationGlow)
    // Cada puesto tiene una luz de lectura integrada al borde superior del monitor.
    box(0,1.408,-.159,.351,.017,.022,lampShade,.007,p)
    box(0,1.402,-.146,.322,.004,.005,fanGlow,0,p)
    flat(0,.7836,-.05,1.22,.589,workstationGlow)
    // Carga inalámbrica y bandeja de útiles.
    const tray=group(q,.783,-.207,p)
    tray.rotation.y=.16*(q<0?-1:1)
    box(0,.009,0,.193,.015,.274,leather,.007,tray)
    box(0,.016,0,.182,.006,.265,walnutShell,.003,tray)
    box(0,.024,0,.086,.011,.172,alum,.005,tray)
    box(0,.03,0,.083,.003,.168,ink,.001,tray)
    box(0,.032,0,.078,.001,.162,darkTrim,0,tray)
    box(0,.0328,.075,.031,.0006,.0019,cream,0,tray)
    box(0,.0328,-.049,.055,.0006,.002,mint,0,tray)
    for(const k of [0,1,2])box(-.011,.0328,-.039+.005*k,.033,.0006,.001,alum,0,tray)
    panel(0,.0195,0,.127,.245,contact,tray).rotation.x=-pi/2
    // Canto incrustado, tacos y zapatas a juego.
    for(const s of [-1,1]){
      box(0,.753,s*.45,1.909,.005,.002,bronze,0,p)
      box(s*.809,.085,0,.085,.046,.728,bronze,.012,p)
      box(s*.809,.676,0,.087,.021,.721,brass,.006,p)
      box(s*.809,.376,.366,.027,.503,.005,bronze,.002,p)
      box(s*.433,1.155,-.17,.004,.455,.018,alum,.002,p)
    }
    box(0,1.396,-.17,.822,.005,.026,alum,.002,p)
    box(0,.915,-.151,.83,.004,.006,alum,0,p)
    cyl(.38,.916,-.147,.002,.002,mint,p).rotation.x=pi/2
    cyl(-.172,.783,-.337,.036,.004,bronze,p)
    cyl(-.172,.786,-.337,.028,.003,ink,p)
    bend([[-.172,.786,-.337],[-.156,.814,-.309],[-.049,.824,-.252],[0,.864,-.224],[0,.943,-.197]],.004,ink,p)
    // Libreta con lomo y elástico, y una lapicera de dos materiales.
    const book=group(-q,.804,.105,p);book.rotation.y=-.17
    box(.002,0,0,.236,.019,.297,paper,.005,book)
    box(-.11,0,0,.021,.034,.298,leather,.007,book)
    box(.084,.017,0,.009,.002,.295,leather,.001,book)
    box(-.068,.017,-.105,.039,.001,.004,brass,0,book)
    line([-q+.002,.832,.038],[-q+.019,.832,.116],.0063,ink,p)
    line([-q+.037,.831,.193],[-q+.041,.831,.212],.0058,bronze,p,.12)
    line([-q+.003,.837,.041],[-q+.013,.837,.084],.0019,brass,p)
    // Porcelana, posavasos y café.
    cyl(q,.786,.17,.081,.007,leather,p)
    torus(q,.79,.17,.074,.0016,brass,p)
    torus(q,.798,.17,.047,.0025,glaze,p)
    torus(q,.897,.17,.051,.0021,cream,p)
    const milk=mesh(new T.CircleGeometry(.0485,40),crema,q,.899,.17,p)
    milk.castShadow=false;milk.rotation.x=-pi/2;milk.rotation.z=n
    const cup=new T.Mesh(steamGeo,steam)
    cup.position.set(x+Math.cos(a)*q+.17*Math.sin(a),1.013,z-Math.sin(a)*q+.17*Math.cos(a))
    cup.castShadow=false;cup.scale.set(.045,.223,1);scene.add(cup);vapor.push(cup)
    // Pequeñas costuras en el tapete, el respaldo y el cuero de las sillas.
    for(const s of [-1,1]) {
      box(s*.369,.7892,.182,.0015,.0006,.278,stitch,0,p)

    }


  })
  // Un solo dibujo por acabado, sin recalcular geometría estática durante el recorrido.
  combine(details)
  function combine(root){
  root.updateWorldMatrix(true,true)
  const local=new T.Matrix4().copy(root.matrixWorld).invert()
  const parts=new Map()
  root.traverse(o=>{
    if(!o.isMesh)return
    const m=o.material
    if(!parts.has(m))parts.set(m,{p:[],n:[],uv:[],idx:[]})
    const a=parts.get(m), offset=a.p.length/3, g=o.geometry, v=new T.Vector3()
    const rel=new T.Matrix4().multiplyMatrices(local,o.matrixWorld)
    const normal=new T.Matrix3().getNormalMatrix(rel)
    const attrs=g.attributes, grainUV=o.userData.grain
    for(let i=0;i<attrs.position.count;i++){
      v.fromBufferAttribute(attrs.position,i).applyMatrix4(rel)
      a.p.push(v.x,v.y,v.z)
      v.fromBufferAttribute(attrs.normal,i).applyNormalMatrix(normal)
      a.n.push(v.x,v.y,v.z)
      const u=attrs.uv.getX(i), w=attrs.uv.getY(i)
      if(grainUV)a.uv.push(grainUV[0]+w*1.54,grainUV[1]+u*.065)
      else a.uv.push(u,w)
    }
    if(g.index)for(const i of g.index.array)a.idx.push(i+offset)
    else for(let i=0;i<attrs.position.count;i++)a.idx.push(i+offset)
  })
  root.clear()
  parts.forEach((a,m)=>{
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(a.p,3))
    g.setAttribute('normal',new T.Float32BufferAttribute(a.n,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(a.uv,2))
    g.setIndex(a.idx)
    mesh(g,m,0,0,0,root)
  })
  parts.clear()
  }
  scene.traverse(prepararMaterial)
  renderer.shadowMap.needsUpdate=true
  const attr=steamGeo.attributes.position
  const movement=matchMedia('(prefers-reduced-motion: reduce)')
  function animate(seconds){
    const a=(movement.matches?0:seconds)*turn/42
    for(let i=0;i<attr.count;i++){
      const h=attr.getY(i)+.5
      const side=(i%2-.5)*(.42+h)
      attr.setX(i,side+.32*h*Math.sin(9*h-a*15)+.16*h*Math.sin(16*h-a*23))
    }
    attr.needsUpdate=true
    for(const cup of vapor)cup.quaternion.copy(camera.quaternion)
    // Respiración, pequeños giros de atención y digitación en ráfagas.
    for(const {n,s,arm,head,wear,keys,baseY} of personal){
      const phase=n*1.87,breath=Math.sin(a*(8+n)+phase)
      const typing=smooth(Math.max(0,Math.sin((6+n)*a+phase)))
      if(s===-1){
        wear.scale.y=1+.004*breath
        wear.position.y=-.0018*breath
        head.position.y=baseY+.0024*breath
        head.rotation.x=-.087+.016*breath-.063*typing
        head.rotation.z=.017*Math.sin(5*a+phase)
        head.rotation.y=(n%2?-.086:.079)+.062*Math.sin(6*a+phase)
        for(let k=0;k<keys.length;k++){
          const strike=Math.max(0,Math.cos((109+k*6)*a+k*2.09+phase))
          keys[k].rotation.x=.052-typing*.103*strike**3
        }
      }
      // La muñeca queda apoyada mientras el hombro acompaña la respiración.
      arm.rotation.x=.005*breath
      arm.position.y=-.0022*breath
    }
    for(let i=1;i<blade.attributes.position.count;i+=5){
      const y=blade.attributes.uv.getY(i),delta=.014*y*y*Math.sin(5*a+y*4)
      for(let k=i-1;k<i+4;k++)blade.attributes.position.setY(k,y-.075*y**5+delta)
    }
    blade.attributes.position.needsUpdate=true
    // Respetar el encendido progresivo controlado por aplicarLuz.
    backlight.intensity*=1+.039*Math.sin(8*a)
  }
  scene.userData.animarInterior=animate
  return animate
}
// Motor de la sala: cámara, encendido de luces, foco, calidad y etiquetas ancladas a los escritorios.
// Escena, exterior, interior y lente son de Codex (Oficina V3); acá se manejan.
const post=new T.Scene(),flat=new T.OrthographicCamera(-1,1,1,-1,0,1);
const target=new T.WebGLRenderTarget(32,32,{samples:4,type:T.HalfFloatType});
target.depthTexture=new T.DepthTexture(32,32,T.UnsignedIntType);
const fx=new T.ShaderMaterial({uniforms:{zmap:{value:target.depthTexture},image:{value:target.texture},px:{value:new T.Vector2()}},
  vertexShader:'varying vec2 coord;void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'void main(){}'});
post.add(new T.Mesh(new T.PlaneGeometry(2,2),fx));
let elapsed=0,pose=[],isTall=false,animTime=0,nivel=2,manual=false,reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
G.armarSala=function(animExterior,animInterior){
  const PUESTOS=[[-3.27,-.812,.19],[-1.18,-.916,-.08],[1.06,.736,.033],[3.22,.73,-.116]];
  const OJO=[[1.0,1.78,1.75,46],[.95,1.74,1.8,46],[-.95,1.7,1.75,46],[-.78,1.62,1.62,46]];
  const local=([x,z,a],lx,y,lz)=>[x+lx*cos(a)+lz*sin(a),y,z-lx*sin(a)+lz*cos(a)];
  const vista={
    general:()=>isTall?[4.6,2.7,7.9,1.35,1.5,-1,74]:[4.75,2.62,6.45,-.35,1.62,-.95,46],
    afuera:()=>isTall?[5.6,2.2,6.95,1.3,1.75,-1.6,58]:[5.7,1.95,6.9,-.9,1.9,-1.4,38],
    pared:()=>isTall?[1.6,1.95,2.6,1.6,1.55,-4,66]:[1.15,2.2,1.05,1.52,2.12,-4,45],
    puesto:i=>{const o=OJO[i],e=local(PUESTOS[i],...o),t=local(PUESTOS[i],0,isTall?.98:1.12,-.12);return [...e,...t,isTall?62:o[3]]}
  };
  // La ciudad sigue la hora real: d es cuánta luz de día hay y c cuánto color de sol bajo.
  const muelle=scene.getObjectByName('Oficina · muelle nocturno'),afueraM=[];
  let agua=null;muelle.traverse(o=>{const m=o.material;if(!m)return;if(m.uniforms?.uDia)agua=m;else if(m.isMeshBasicMaterial&&!afueraM.includes(m))afueraM.push(m);if(o.isPoints)o.userData.farol=true});
  const cieloNoche=outside.material.map;let dia={d:0,c:0};
  function cieloDe(d,c){return tex(2048,1024,(g,w,h)=>{
    const mez=(a,b,u)=>new T.Color(a).lerp(new T.Color(b),u),tono=(n,di,b)=>'#'+mez(n,di,d).lerp(new T.Color(b),c*.75).getHexString();
    const l=g.createLinearGradient(0,0,0,h*.56);
    [[0,'#101b35','#2f6fae','#33406f'],[.45,'#2a4560','#6fa5cf','#8d6f93'],[.8,'#5d7388','#b7d2e2','#f0a878'],[1,'#8b8794','#e3ebec','#ffd9a0']].forEach(([y,...t])=>l.addColorStop(y,tono(...t)));
    g.fillStyle=l;g.fillRect(0,0,w,h);
    for(let i=0;i<150;i++){const x=rnd()*w,y=90+rnd()*410,a=60+rnd()*190,b=5+rnd()*20;for(const s of [-w,0,w]){g.save();g.translate(x+s,y);g.scale(a,b);const q=g.createRadialGradient(0,0,0,0,0,1);
      q.addColorStop(0,c>.3?'rgba(255,214,178,.16)':'rgba(255,255,255,.17)');q.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=q;g.fillRect(-1,-1,2,2);g.restore()}}
    for(let x=0;x<w;){const a=3+rnd()*9,y=548-rnd()**2*40;g.fillStyle=tono('#354a60','#9db4c4','#a07b80');g.fillRect(x,y,a,h-y);x+=a+rnd()*3}})}
  function ponerHora(hr){
    const sube=(a,b)=>{const u=Math.min(1,Math.max(0,(hr-a)/(b-a)));return u*u*(3-2*u)};
    const d=sube(5.6,7.6)*(1-sube(18.6,20.6)),c=Math.min(1,Math.max(0,1-Math.abs(hr-6.6)/1.3)+Math.max(0,1-Math.abs(hr-19.6)/1.4));
    dia={d,c};outside.material.map=d+c>.02?cieloDe(d,c):cieloNoche;outside.material.needsUpdate=true;
    const f=new T.Color(1,1,1).lerp(new T.Color(1.85,1.82,1.78),d).lerp(new T.Color(1.75,1.35,1.2),c*.6);afueraM.forEach(m=>{const u=m.userData;m.color.copy(f);
      if(u.dia){m.map=d>.45?u.dia:u.noche;if(d>.45)m.color.setRGB(1.02,1,.97).lerp(new T.Color(1.02,.78,.66),c*.7)}});
    agua.uniforms.uDia.value=Math.max(d,c*.75);agua.uniforms.uTono.value.set(.13+.12*c,.25,.35-.06*c);
    key.color.setHex(0x91bfff).lerp(new T.Color(0xffe3bd),d).lerp(new T.Color(0xffa766),c*.8);
    muelle.traverse(o=>{if(o.userData.farol)o.visible=d<.6});pendiente=true;
  }
  // Encendido. Se guardan los valores de día de trabajo y se escalan por etapa.
  const luces=scene.children.filter(o=>o.isPointLight).map(o=>({o,v:o.intensity}));
  const tibias=[...new Set([warm,bright,...(()=>{const s=[];scene.traverse(o=>{const m=o.material;if(m&&m.isMeshBasicMaterial&&m.map&&o.geometry===Gball)s.push(m)});return s})()])].map(m=>({m,v:m.color.clone()}));
  const halos=[];scene.traverse(o=>{if(o.isSprite)halos.push({m:o.material,v:o.material.opacity})});
  const derrames=[];scene.traverse(o=>{const m=o.material;if(m&&m.isMeshBasicMaterial&&m.transparent&&m.blending===T.AdditiveBlending)derrames.push({m,v:m.opacity})});
  const cielo=skyLight.intensity,relleno=fill.intensity,luna=key.intensity;
  let luz=0,luzHasta=0;
  const tramo=(a,b)=>{const u=Math.min(1,Math.max(0,(luz-a)/(b-a)));return u*u*(3-2*u)};
  // Arranque de lámpara: dos parpadeos cortos y queda. Con movimiento reducido no parpadea.
  const chispa=(a,b)=>{const u=(luz-a)/(b-a);if(u<=0)return 0;if(u>=1||reduced)return tramo(a,b);return tramo(a,b)*(u>.18&&u<.26?.35:u>.4&&u<.45?.6:1)};
  function aplicarLuz(){
    const lamp=chispa(.12,.5),cinta=tramo(.3,.75),pant=tramo(.5,.95);
    tibias.forEach(({m,v})=>m.color.copy(v).multiplyScalar(.035+.965*lamp));
    halos.forEach(({m,v})=>m.opacity=v*lamp);
    derrames.forEach(({m,v})=>m.opacity=v*cinta);
    luces.forEach(({o,v},i)=>o.intensity=v*(i%2?lamp:cinta));
    charts.forEach((m,i)=>m.color.setScalar(.05+.95*tramo(.48+i*.07,.66+i*.08)));
    title.color.setHex(0xffebc2).multiplyScalar(.12+.88*pant);
    skyLight.intensity=cielo*(.26+.74*cinta)*(1+.45*dia.d);fill.intensity=relleno*(.12+.88*cinta);key.intensity=luna*(.62+.38*cinta)*(1+.95*dia.d+.5*dia.c);
  }
  // Pulso de Jarvis: los aros del techo respiran mientras piensa.
  let pulso=0,pulsoHasta=0;
  const presupuesto=[560000,1050000,1840000,3400000];
  let ancho=1,alto=1,corrimiento=0,corrHasta=0,bajada=0,bajHasta=0,puntero=[0,0],par=[0,0];
  let move=null,activo=true,last=performance.now(),ultima=0,medir=0,marcas=0,rapidas=0,pendiente=false,lentos=0,malas=0,primeros=0,desdeT=0,dibujos=0,alTrabarse=null;
  nivel=innerWidth<700?1:2;
  if(matchMedia('(pointer: coarse)').matches)nivel=1;
  const nodo=$('mundo'),anclas=[];
  function resize(){
    const w=nodo.clientWidth,h=nodo.clientHeight;if(!w||!h)return;
    const antes=isTall;ancho=w;alto=h;isTall=w/h<1.03;
    const escala=Math.min(Math.max(1,devicePixelRatio),Math.sqrt(presupuesto[nivel]/w/h));
    renderer.setPixelRatio(1);renderer.setSize(Math.round(w*escala),Math.round(h*escala),false);
    camera.aspect=w/h;const c=$('stage');target.setSize(c.width,c.height);fx.uniforms.px.value.set(1/c.width,1/c.height);
    if(antes!==isTall&&pose.length&&!move)pose=[0,...actual()];
    pendiente=true;
  }
  let actual=vista.afuera;
  function dibujar(){
    if(!pose.length)return;
    const t=reduced?0:animTime,k=move?0:1;
    par[0]+=(puntero[0]-par[0])*.07;par[1]+=(puntero[1]-par[1])*.07;
    const dx=(pose[4]-pose[1]),dz=(pose[6]-pose[3]),l=Math.hypot(dx,dz)||1,amp=reduced?0:.045*Math.min(1,l/5);
    camera.position.set(pose[1]-dz/l*par[0]*amp*3,pose[2]+(reduced?0:.008*sin(t*1.6))-par[1]*amp*1.6,pose[3]+dx/l*par[0]*amp*3);
    camera.lookAt(pose[4],pose[5],pose[6]);camera.fov=pose[7];
    camera.setViewOffset(ancho,alto,corrimiento*ancho,bajada*alto,ancho,alto);camera.updateProjectionMatrix();
    aplicarLuz();
    if(pulso>.01){const p=1+pulso*.55*(reduced?1:.5+.5*sin(t*7));bright.color.multiplyScalar(p);title.color.multiplyScalar(1+pulso*.5*(reduced?1:.5+.5*sin(t*7)))}
    enfocar();animExterior(t);animInterior(t);
    renderer.setRenderTarget(target);renderer.render(scene,camera);renderer.setRenderTarget(null);renderer.render(post,flat);
    colocar();
  }
  const p3=new T.Vector3();
  // Las chapas que se pisan se escalonan: la del escritorio de atrás sube y estira su hilo.
  function colocar(){
    const cajas=anclas.map((el,i)=>{
      // La de Automotores va al costado de su monitor: arriba taparía la pantalla de la pared.
      const q=i===3?local(PUESTOS[i],.8,1.0,-.1):local(PUESTOS[i],0,1.55,-.2);p3.set(...q).project(camera);
      const b=el.firstChild;return {el,b,x:(p3.x*.5+.5)*ancho,y:(-p3.y*.5+.5)*alto,w:b.offsetWidth/2+5,h:b.offsetHeight+7};
    }).sort((a,b)=>b.y-a.y);
    cajas.forEach((c,k)=>{const y0=c.y;
      for(let v=0;v<3;v++)for(const o of cajas.slice(0,k))if(Math.abs(c.x-o.x)<c.w+o.w&&c.y>o.y-o.h&&c.y-c.h<o.y)c.y=o.y-o.h;
      c.el.style.transform=`translate(${c.x.toFixed(1)}px,${c.y.toFixed(1)}px)`;c.b.style.setProperty('--hilo',(16+y0-c.y).toFixed(0)+'px');
    });
  }
  const suave=u=>u*u*u*(u*(6*u-15)+10);
  function ir(fn,ms=1500){
    actual=fn;const a=[0,...fn()];
    if(reduced||!pose.length){pose=a;move=null;pendiente=true;return Promise.resolve()}
    return new Promise(ok=>{move?.ok?.();move={de:pose.slice(),a,t0:performance.now(),ms,ok}});
  }
  function calidad(now){
    if(!medir){medir=now;marcas=0;return}
    marcas++;if(now-medir<2300)return;
    const fps=1000*marcas/(now-medir);medir=now;marcas=0;const antes=nivel;
    if(fps<17&&nivel>0){nivel--;rapidas=0}else if(fps>27&&nivel<3&&!lentos&&++rapidas>=3){nivel++;rapidas=0}
    if(nivel<antes)lentos=1;
    if(nivel!==antes){mirror.visible=nivel>0;resize()}
  }
  // Dos medidas seguidas por debajo de 5 cuadros por segundo, o una por debajo de 1: el equipo no da. Cuenta también
  // durante la entrada, salvo los tres primeros cuadros, que preparan los materiales.
  function vigilar(now){
    if(primeros<3){primeros++;return}
    if(!desdeT||now-desdeT>30000){desdeT=now;dibujos=0;return}
    dibujos++;if(now-desdeT<2500)return;
    const fps=dibujos*1000/(now-desdeT);malas=fps<1?2:fps<5?malas+1:0;desdeT=now;dibujos=0;
    if(malas>1)alTrabarse?.();
  }
  let cuadro=()=>{};
  function ciclo(now){
    requestAnimationFrame(ciclo);
    const dt=Math.min(.12,(now-last)/1000);last=now;
    if(document.hidden||(!activo&&!pendiente)){medir=desdeT=0;return} // en reposo, un dato nuevo se dibuja una vez
    const acerca=(v,h,q)=>Math.abs(h-v)<.0006?h:v+(h-v)*Math.min(1,dt*q);
    const quieta=!move&&luz===luzHasta&&corrimiento===corrHasta&&bajada===bajHasta;
    if(!reduced)animTime+=dt;
    luz=reduced?luzHasta:luz<luzHasta?Math.min(luzHasta,luz+dt/2.6):Math.max(luzHasta,luz-dt/.9);
    corrimiento=reduced?corrHasta:acerca(corrimiento,corrHasta,4);bajada=reduced?bajHasta:acerca(bajada,bajHasta,4);
    pulso=acerca(pulso,pulsoHasta,6);
    if(move){const u=Math.min(1,(now-move.t0)/move.ms),e=suave(u);pose=move.de.map((v,i)=>v+(move.a[i]-v)*e);
      pose[2]+=.16*sin(PI*e);if(u===1){const ok=move.ok;move=null;ok()}}
    // En reposo, 30 cuadros por segundo alcanzan; en viaje, todos los que dé el equipo.
    if(quieta&&!pendiente&&(reduced||now-ultima<31))return;
    if(quieta&&!reduced)calidad(now);
    if(!reduced)vigilar(now);
    ultima=now;pendiente=false;cuadro(animTime);dibujar();
  }
  addEventListener('resize',resize);
  // Con la pestaña tapada no hay cuadros: ese hueco no es lentitud.
  addEventListener('visibilitychange',()=>{medir=desdeT=malas=0});
  addEventListener('pointermove',e=>{if(e.pointerType==='mouse')puntero=[e.clientX/innerWidth*2-1,e.clientY/innerHeight*2-1]},{passive:true});
  const sala={
    vista,ir,anclas,resize,ponerHora,
    luz(v,ya){luzHasta=v;if(ya)luz=v;pendiente=true},
    correr(x,y=0){corrHasta=x;bajHasta=y;pendiente=true},
    pensar(v){pulsoHasta=v?1:0;pendiente=true},
    cadaCuadro(f){cuadro=f},
    siSeTraba(f){alTrabarse=f},
    repintar(){pendiente=true},
    pausar(v){activo=!v;last=performance.now();medir=desdeT=0},
    quieto(v){reduced=v;if(move){pose=move.a;move.ok();move=null}pendiente=true},
    foto(){const c=document.createElement('canvas');c.width=96;c.height=54;const g=c.getContext('2d');g.drawImage($('stage'),0,0,96,54);return c.toDataURL('image/jpeg',.8)},
    prueba(){return {nivel,pose:pose.slice(),luz,move:!!move,llamadas:renderer.info.render.calls}}
  };
  resize();pose=[0,...vista.afuera()];requestAnimationFrame(ciclo);
  return sala;
};
const animExterior=G.mejorarExterior({THREE:T,scene,renderer,camera});
function prepararSala(){
  renderer.setRenderTarget(target)
  renderer.compile(scene,camera)
  renderer.setRenderTarget(null)
}
const animInterior=G.mejorarInterior({THREE:T,scene,renderer,camera,preparar:prepararSala});
// Corrección de luz en espacio lineal. El mapa de profundidad usa el frustum de la escena.
const lente=new T.Vector4(6,1,0,1)
fx.uniforms.lente={value:lente}
fx.fragmentShader=`
varying vec2 coord;
uniform sampler2D zmap,image;
uniform vec2 px;
uniform vec4 lente;
float z(vec2 p){return .035/(1.00025932-texture2D(zmap,p).r);}
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
void main(){
 vec2 p=coord;
 float d=z(p);
 vec3 mid=texture2D(image,p).rgb;
 float nearFocus=max(0.,lente.x/max(.32,d)-1.);
 float farFocus=max(0.,1.-lente.x/max(.32,d));
 float radius=clamp(nearFocus*3.5+farFocus*4.25,0.,8.4)*lente.y;
 float mask=smoothstep(.16,1.25,radius);
 vec2 unit=px*clamp(1./(900.*px.y),.76,2.4);
 vec3 b=mid, glow=vec3(0.);
 float w=1., occ=0.;
 vec2 spin=vec2(.793,.609);
 for(int i=0;i<16;i++){
   if(lente.z<.5 && i>=8) break;
   float k=(float(i)+.5)/(lente.z<.5?8.:16.);
   vec2 r=spin*sqrt(k)*unit;
   spin=mat2(-.73737,.67549,-.67549,-.73737)*spin;
   vec2 uv=p+r*(3.+23.*k);
   float q=z(uv);
   float delta=d-q;
   float shadow=smoothstep(.012,.06,delta)*(1.-smoothstep(.09,.5,delta));
   occ+=shadow*(1.-k*.46);
   vec3 tap=texture2D(image,uv).rgb;
   glow+=tap*smoothstep(.54,1.18,lum(tap))*(1.22-k);
   if(mask>.001){
     vec2 at=p+r*radius;
     vec3 c=texture2D(image,at).rgb;
     float wt=(1.+smoothstep(.25,1.2,lum(c))*.75)*(1.-smoothstep(.12,.4,1.-z(at)/d));
     b+=c*wt; w+=wt;
   }
 }
 float amt=lente.z<.5?.125:.0625;
 vec3 c=mix(mid,b/w,mask*.9);
 c*=1.-min(.43,occ*amt*.9);
 c+=glow*(amt*.17);
 float l=lum(c);
 // Luz exterior fría, luminarias de tungsteno. Conservar las pantallas y los negros.
 vec3 low=vec3(.82,.923,1.04), high=vec3(1.04,.985,.93);
 c*=mix(low,high,smoothstep(.026,.45,l));
 // Hombro suave para conservar el color de las altas luces y la veta bajo el sol.
 c*=lente.w;
 vec3 exceso=max(c-1.05,vec3(0.));
 c-=exceso*exceso/(exceso+1.35);
 c+=vec3(.0012,.0023,.0045);
 c=c*(2.12*c+.079)/(c*(1.93*c+.59)+.204);
 c=mix(vec3(lum(c)),c,1.045);
 vec2 v=p-vec2(.49,.52);
 c*=1.035-.41*dot(v,v);
 c=pow(clamp(c,vec3(0.),vec3(1.)),vec3(.4545));
 float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 c+=.011*(grain-.5);
 gl_FragColor=vec4(c,1.);
}`;
fx.needsUpdate=true
function motas(){
 const rnd=(()=>{let n=314159;return()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296)})()
 const g=new T.BufferGeometry(),arr=[],seeds=[]
 for(let i=0;i<440;i++){arr.push(13*rnd()-6.5,4.6*rnd()+.2,8*rnd()-3.6);seeds.push(rnd(),rnd(),rnd())}
 g.setAttribute('position',new T.Float32BufferAttribute(arr,3))
 g.setAttribute('seed',new T.Float32BufferAttribute(seeds,3))
 const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,
 uniforms:{clock:{value:0},ratio:{value:1}},
 vertexShader:`
 attribute vec3 seed; uniform float clock,ratio; varying float alpha;
 void main(){
   float a=6.2831853*seed.y+clock*(1.+floor(seed.x*4.));
   vec3 p=position+vec3(.19*sin(a),.26*cos(a*.0+clock*2.+seed.z*49.)+.085*sin(a),.14*cos(a));
   vec4 view=modelViewMatrix*vec4(p,1.);
   gl_Position=projectionMatrix*view;
   float away=length(p.xz-vec2(-3.,-1.2));
   alpha=(.012+.12*pow(max(0.,cos(a)),4.))*(.25+.95*seed.z)*smoothstep(.75,2.,-view.z)*(1.-smoothstep(7.,13.,-view.z))*(.73+.52*exp(-away));
   gl_PointSize=clamp((3.+seed.z*11.)/max(1.,-view.z),1.2,6.)*ratio;
 }`,fragmentShader:`varying float alpha;void main(){vec2 p=gl_PointCoord-.5;
 gl_FragColor=vec4(1.,.77,.47,alpha*exp(-18.*dot(p,p)));}`})
 let points=new T.Points(g,mat);points.frustumCulled=false;scene.add(points)
 return (s,quality,stop)=>{points.visible=quality>0&&!stop;mat.uniforms.clock.value=s;mat.uniforms.ratio.value=Math.min(2.,target.height/860)}
}
const vida=motas()
skyLight.intensity=1.18;fill.intensity=.4;key.intensity=1.93
skyLight.color.setHex(0xd7e5f8)
key.shadow.normalBias=.006
function enfocar(){
 // Mientras el monitor está apagado sólo se ve su superficie oscura.
 // Vincular la textura al encender, también si el usuario omite la transición.
 for(let i=0;i<soportes.length;i++){
   const screen=soportes[i],chart=charts[i]
   if(screen.material!==chart&&chart.color.r>.05){
     screen.material.dispose()
     screen.material=chart
   }
 }
 const range=new T.Vector3(pose[4],pose[5],pose[6]).distanceTo(camera.position)
 const close=1.-T.MathUtils.smoothstep(range,2.0,7.3)
 const quality=nivel
 lente.set(range,quality===0?.14:.28+.71*close,quality>=2?1:0,1.04)
 vida(animTime*tau/42,quality,reduced)
}
G.SALA=G.armarSala(animExterior,animInterior);
// Encolar los programas juntos permite al controlador compilarlos en paralelo
// antes del primer dibujo. La sala se procesa en lineal y la lente en pantalla.
prepararSala()
renderer.compile(post,flat)
charts.push(...G.pantallas({T,tex,unlit}))
// La puerta ya se puede dibujar. Subir cada lienzo en un intervalo libre
// evita cargar las cinco texturas a la vez al encender la sala.
let proximaPantalla=0
function subirPantalla(){
  if(proximaPantalla>=charts.length)return
  const i=proximaPantalla++
  if(soportes[i].material!==charts[i])renderer.initTexture(charts[i].map)
  if(proximaPantalla<charts.length)requestAnimationFrame(subirPantalla)
}
requestAnimationFrame(()=>requestAnimationFrame(subirPantalla))
await respiro(3);
return { sala: G.SALA, Pared: G.Pared, Puesto: G.Puesto, pantallas: charts.map((m) => m.map.image) };
}

/** Sin 3D: la pared y, cuando se piden, las pantallas de cada negocio, en 2D. */
export function soloPantallas(op) {
const G = { DATOS: { negocios: op.negocios }, LOGOS_IMG: op.logos };
const vivo = () => !op.senal.aborted;
const setInterval = () => 0;
const T = { CanvasTexture: function (c) { this.image = c; }, MeshBasicMaterial: function (o) { Object.assign(this, o); } };
// Pantallas de la sala: la de pared y las cuatro bandejas de escritorio (canvas 2D).
// Datos inventados para la muestra (vienen de datos.js). Ver CONTRATO.md.
// `plano`: solo la pared, a media medida y sin las texturas caras (para ponerla sobre la foto, sin 3D). Los escritorios
// se dibujan recién cuando se piden.
G.pantallas = ({ T, plano = false }) => {
  const N = G.DATOS.negocios;
  const W = 2100, H = 1155, w = 1400, h = 770;
  const MARFIL = '#f6ead6', APAGADO = '#c3b49e', BRONCE = '#d39a62', MENTA = '#8de4c8';
  const FUENTE = op.letra;
  const ver = (v) => (v == null ? '—' : typeof v === 'number' ? v.toLocaleString('es-AR') : v); // sin dato no es cero
  const ZONA = 'America/Argentina/Buenos_Aires';
  const horaMinuto = (d) => d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: ZONA });
  const quieto = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

  // ---------- utilidades ----------
  const lienzo = (ancho, alto) => { const c = document.createElement('canvas'); c.width = ancho; c.height = alto; return c; };
  let semilla = 7;
  const azar = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;
  const fuente = (c, tam, peso = 600) => { c.font = `${peso} ${tam}px ${FUENTE}`; };
  // Escribe y achica si no entra en `max`.
  function texto(c, s, x, y, tam, color = MARFIL, peso = 600, max = 0, alinear = 'left') {
    s = String(s);
    fuente(c, tam, peso);
    if (max) { const m = c.measureText(s).width; if (m > max) { tam = Math.floor(tam * max / m); fuente(c, tam, peso); } }
    c.textAlign = alinear; c.textBaseline = 'alphabetic';
    c.save(); c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowOffsetY = Math.max(2, tam * .025); c.shadowBlur = 4;
    c.fillStyle = color; c.fillText(s, x, y); c.restore();
    const ancho = c.measureText(s).width;
    c.textAlign = 'left';
    return ancho;
  }
  const forma = (c, x, y, a, b, r) => { c.beginPath(); c.roundRect(x, y, a, b, r); };
  const relleno = (c, x, y, a, b, r, estilo) => { forma(c, x, y, a, b, r); c.fillStyle = estilo; c.fill(); };
  function degrade(c, x0, y0, x1, y1, paradas) {
    const g = c.createLinearGradient(x0, y0, x1, y1);
    paradas.forEach((col, i) => g.addColorStop(i / (paradas.length - 1), col));
    return g;
  }
  function luz(c, x, y, r, color) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color); g.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
    c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Objeto apoyado: sombra de contacto, sombra larga y canto iluminado desde arriba a la izquierda.
  function placa(c, x, y, a, b, r, estilo, { sombra = 30, canto = .3, pinta } = {}) {
    c.save();
    c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = sombra; c.shadowOffsetX = sombra * .25; c.shadowOffsetY = sombra * .55;
    relleno(c, x, y, a, b, r, '#0d0c0b');
    c.shadowBlur = 5; c.shadowOffsetX = 2; c.shadowOffsetY = 4;
    relleno(c, x, y, a, b, r, '#0d0c0b');
    c.restore();
    c.save(); forma(c, x, y, a, b, r); c.clip();
    c.fillStyle = estilo; c.fillRect(x, y, a, b);
    if (pinta) pinta();
    c.restore();
    forma(c, x + 1.5, y + 1.5, a - 3, b - 3, Math.max(0, r - 1));
    c.lineWidth = 3;
    c.strokeStyle = degrade(c, x, y, x + a * .35, y + b, [`rgba(255,238,210,${canto})`, 'rgba(255,238,210,.04)', 'rgba(0,0,0,.45)']);
    c.stroke();
  }
  function grano(c, ancho, alto, fuerza = .05, paso = 3) {
    const t = lienzo(256, 256), g = t.getContext('2d');
    for (let y = 0; y < 256; y += paso) for (let x = 0; x < 256; x += paso) {
      const v = azar();
      g.fillStyle = v > .5 ? `rgba(255,240,215,${(v - .5) * 2 * fuerza})` : `rgba(0,0,0,${(.5 - v) * 3 * fuerza})`;
      g.fillRect(x, y, paso, paso);
    }
    c.fillStyle = c.createPattern(t, 'repeat'); c.fillRect(0, 0, ancho, alto);
  }
  function vineta(c, ancho, alto, fuerza = .55) {
    const g = c.createRadialGradient(ancho * .42, alto * .3, alto * .2, ancho * .5, alto * .5, ancho * .7);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${fuerza})`);
    c.fillStyle = g; c.fillRect(0, 0, ancho, alto);
  }
  function logo(c, i, cx, cy, lado) {
    const img = (G.LOGOS_IMG || [])[i];
    if (!img || !(img.naturalWidth || img.width)) return;
    c.save(); c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = lado * .05; c.shadowOffsetY = lado * .04;
    c.drawImage(img, cx - lado / 2, cy - lado / 2, lado, lado);
    if (i === 0) { // el dorado de VITA es de trazo fino: se refuerza para que se lea de lejos
      c.shadowColor = 'transparent'; c.filter = 'brightness(1.35)';
      c.drawImage(img, cx - lado / 2, cy - lado / 2, lado, lado);
      c.drawImage(img, cx - lado / 2 + 1, cy - lado / 2, lado, lado);
    }
    c.restore();
  }

  // ---------- materiales de cada negocio (se generan una vez) ----------
  function cuero(c, a, b) {
    c.fillStyle = '#1b2c4d'; c.fillRect(0, 0, a, b);
    // poros: cada uno con luz arriba a la izquierda y sombra abajo a la derecha
    for (let i = 0; i < a * b / 120; i++) {
      const x = azar() * a, y = azar() * b, r = 3 + azar() * 6, g = azar() * 3.14;
      c.fillStyle = 'rgba(0,0,8,.34)'; c.beginPath(); c.ellipse(x + 1.6, y + 1.8, r, r * .7, g, 0, 7); c.fill();
      c.fillStyle = 'rgba(122,156,222,.13)'; c.beginPath(); c.ellipse(x - .8, y - .9, r * .82, r * .55, g, 0, 7); c.fill();
    }
    c.lineCap = 'round';
    for (let i = 0; i < 90; i++) { // arrugas
      let x = azar() * a, y = azar() * b; c.beginPath(); c.moveTo(x, y);
      c.quadraticCurveTo(x + azar() * 90 - 45, y + azar() * 60 - 30, x + azar() * 160 - 80, y + azar() * 80 - 40);
      c.strokeStyle = 'rgba(3,6,18,.3)'; c.lineWidth = 2; c.stroke();
    }
  }
  function trama(c, a, b) {
    c.fillStyle = '#23211f'; c.fillRect(0, 0, a, b);
    grano(c, a, b, .09, 2);
    // trama de imprenta: puntos que crecen hacia la esquina de arriba a la derecha
    for (let y = 0, f = 0; y < b + 20; y += 17, f++) for (let x = (f % 2) * 9; x < a + 20; x += 18) {
      const d = Math.max(0, 1 - Math.hypot(x - a, y) / (a * .62));
      c.fillStyle = d > .04 ? `rgba(255,122,52,${.16 + d * .5})` : 'rgba(255,235,210,.07)';
      c.beginPath(); c.arc(x, y, 1.7 + d * d * 8, 0, 7); c.fill();
    }
  }
  function tejido(c, a, b) {
    c.fillStyle = '#0d2b23'; c.fillRect(0, 0, a, b);
    const p = 14;
    for (let y = 0, f = 0; y < b; y += p / 2, f++) for (let x = (f % 2) * p / 2 - p; x < a; x += p) {
      const v = azar() * .07;
      c.fillStyle = `rgba(92,170,135,${.19 + v})`; c.fillRect(x, y + 1, p - 4, p / 2 - 2);
      c.fillStyle = 'rgba(210,255,230,.13)'; c.fillRect(x + 1, y + 1, p - 6, 1.6);
      c.fillStyle = 'rgba(0,0,0,.38)'; c.fillRect(x, y + p / 2 - 1.5, p - 3, 2);
    }
    for (let x = 0; x < a; x += 9 + azar() * 40) { c.fillStyle = `rgba(0,0,0,${azar() * .14})`; c.fillRect(x, 0, 3 + azar() * 7, b); }
  }
  function cepillado(c, a, b, claro) {
    c.fillStyle = degrade(c, 0, 0, a, b, claro ? ['#dfe4e8', '#a7b0b9', '#c9cfd5', '#8f98a2'] : ['#4a5058', '#2b3036', '#383e45', '#202429']);
    c.fillRect(0, 0, a, b);
    for (let i = 0; i < b * 2.2; i++) {
      const x = azar() * a - 200, y = azar() * b, l = 120 + azar() * 600;
      c.fillStyle = azar() > .5 ? `rgba(255,255,255,${azar() * (claro ? .3 : .1)})` : `rgba(10,14,20,${azar() * (claro ? .17 : .3)})`;
      c.fillRect(x, y, l, .6 + azar() * 1.4);
    }
  }
  const pintores = [cuero, trama, tejido, (c, a, b) => cepillado(c, a, b, false)], hechas = [];
  const unaVez = (k, alto, pintar) => { if (!hechas[k]) { hechas[k] = lienzo(w, alto); pintar(hechas[k].getContext('2d'), w, alto); } return hechas[k]; };
  const textura = (i) => unaVez(i, h, pintores[i]);
  const aluminio = () => unaVez(4, 250, (c, a, b) => cepillado(c, a, b, true));

  // ---------- salida ----------
  const escala = plano ? .5 : 1;
  const salidas = [lienzo(W * escala, H * escala), lienzo(w, h), lienzo(w, h), lienzo(w, h), lienzo(w, h)];
  const mats = salidas.map((cv) => {
    const map = new T.CanvasTexture(cv);
    map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8;
    return new T.MeshBasicMaterial({ map });
  });
  const marcar = (i) => { mats[i].map.needsUpdate = true; };

  // ---------- puestos ----------
  const resaltados = [false, false, false, false];
  function puesto(i, resaltado = false) {
    const n = N[i];
    if (!n) return;
    resaltados[i] = !!resaltado;
    const c = salidas[i + 1].getContext('2d');
    const acento = n.tinta;
    c.clearRect(0, 0, w, h);
    c.drawImage(textura(i), 0, 0);
    luz(c, 250, -60, 1000, `rgba(255,224,180,${resaltado ? .27 : .15})`);
    vineta(c, w, h, resaltado ? .3 : .5);

    // detalle propio y encabezado
    let tituloColor = MARFIL, rubroColor = acento;
    if (i === 0) { // filete dorado doble y costura
      const oro = degrade(c, 0, 0, w, h, ['#fbe3a6', '#a97c34', '#f0cf86', '#8a6428']);
      c.strokeStyle = oro; c.lineWidth = 7; forma(c, 20, 20, w - 40, h - 40, 20); c.stroke();
      c.lineWidth = 2.5; forma(c, 36, 36, w - 72, h - 72, 12); c.stroke();
      c.fillStyle = oro; c.fillRect(300, 232, 560, 4);
    } else if (i === 1) { // marcas de registro y regla naranja
      c.fillStyle = degrade(c, 0, 0, w, 0, ['#ff5a1f', '#ffb13b']); c.fillRect(0, 0, w, 20);
      c.strokeStyle = 'rgba(246,234,214,.55)'; c.lineWidth = 2;
      [[w - 62, 70], [w - 62, h - 40]].forEach(([x, y]) => {
        c.beginPath(); c.arc(x, y, 15, 0, 7); c.moveTo(x - 25, y); c.lineTo(x + 25, y); c.moveTo(x, y - 25); c.lineTo(x, y + 25); c.stroke();
      });
    } else if (i === 2) { // costura del tejido
      c.save(); c.setLineDash([24, 14]); c.lineCap = 'round';
      c.lineWidth = 6; c.strokeStyle = 'rgba(0,0,0,.55)'; forma(c, 27, 29, w - 50, h - 50, 30); c.stroke();
      c.strokeStyle = '#9fd9ba'; forma(c, 25, 25, w - 50, h - 50, 30); c.stroke(); c.restore();
    } else { // banda de aluminio con tornillos
      placa(c, -10, -10, w + 20, 255, 0, '#aab', { canto: .5, pinta: () => c.drawImage(aluminio(), 0, -5, w, 260) });
      [[w - 60, 55], [w - 60, 180]].forEach(([x, y]) => {
        c.fillStyle = degrade(c, x - 16, y - 16, x + 16, y + 16, ['#f4f6f8', '#59616b']); c.beginPath(); c.arc(x, y, 16, 0, 7); c.fill();
        c.strokeStyle = '#333a42'; c.lineWidth = 4; c.beginPath(); c.moveTo(x - 9, y + 5); c.lineTo(x + 9, y - 5); c.stroke();
      });
      tituloColor = '#14181d'; rubroColor = '#2c343d';
    }

    // logo en su chapa
    const chapa = ['#0e1830', '#161413', '#f1ead9', '#171b20'][i];
    placa(c, 62, 54, 190, 190, i === 0 ? 95 : 30, chapa, { canto: .5, sombra: 26 });
    if (i === 0) { c.strokeStyle = '#d8b168'; c.lineWidth = 6; c.beginPath(); c.arc(157, 149, 88, 0, 7); c.stroke(); }
    logo(c, i, 157, 149, i === 0 ? 190 : 176);
    const solido = i === 3; // sobre aluminio la sombra oscura embarra el texto
    if (solido) {
      fuente(c, 92, 750); c.fillStyle = 'rgba(255,255,255,.6)'; c.fillText(n.nombre, 298, 153);
      c.fillStyle = tituloColor; c.fillText(n.nombre, 298, 150);
      fuente(c, 52, 600); c.fillStyle = rubroColor; c.fillText('Bandeja de ' + n.rubro, 298, 215);
    } else {
      texto(c, n.nombre, 298, 150, 100, tituloColor, 750, w - 410);
      texto(c, 'Bandeja de ' + n.rubro, 298, 214, 50, rubroColor, 600);
    }

    // dos cifras
    const tarjeta = ['#0f1b35', '#191716', '#0a231c', '#1c2025'][i];
    [[n.captados, ['Captados', 'sin derivar'], 62], [n.esperan, ['Esperan', 'respuesta'], 716]].forEach(([valor, rot, x], k) => {
      placa(c, x, 278, 622, 232, 22, tarjeta, { pinta: () => luz(c, x + 120, 260, 420, 'rgba(255,230,195,.11)') });
      if (k === 1) relleno(c, x + 22, 300, 12, 188, 6, acento);
      const ancho = texto(c, ver(valor), x + 62, 463, 212, k === 1 ? acento : MARFIL, 800, 270);
      const tx = x + 62 + Math.max(ancho, 130) + 34;
      texto(c, rot[0], tx, 384, 66, MARFIL, 650, x + 596 - tx);
      texto(c, rot[1], tx, 456, 66, MARFIL, 650, x + 596 - tx);
    });

    // curva de la semana
    placa(c, 62, 536, 1276, 188, 22, tarjeta, {});
    if (n.dias) {
      texto(c, 'Escribieron', 96, 616, 50, MARFIL, 650);
      texto(c, 'en la semana', 96, 674, 46, APAGADO, 500);
      const d = n.dias, max = Math.max(...d, 1), min = Math.min(...d), x0 = 440, x1 = 1292;
      const p = d.map((v, k) => [x0 + (x1 - x0) * k / (d.length - 1), 696 - (v - min) / (max - min || 1) * 126]);
      const trazo = () => {
        c.beginPath(); c.moveTo(p[0][0], p[0][1]);
        for (let k = 1; k < p.length; k++) { const m = (p[k - 1][0] + p[k][0]) / 2; c.bezierCurveTo(m, p[k - 1][1], m, p[k][1], p[k][0], p[k][1]); }
      };
      trazo(); c.lineTo(x1, 724); c.lineTo(x0, 724); c.closePath();
      c.save(); c.globalAlpha = .34; c.fillStyle = degrade(c, 0, 560, 0, 724, [acento, 'rgba(0,0,0,0)']); c.fill(); c.restore();
      c.lineCap = 'round';
      c.save(); c.translate(0, 6); trazo(); c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = 15; c.stroke(); c.restore();
      trazo(); c.strokeStyle = acento; c.lineWidth = 13; c.stroke();
      const [ux, uy] = p[p.length - 1];
      c.fillStyle = MARFIL; c.beginPath(); c.arc(ux, uy, 17, 0, 7); c.fill();
    } else { // la semana en dos barras: los que escribieron y, de ellos, cuántos quedaron captados
      const sem = n.semana || {}, tope = Math.max(sem.escribieron || 0, sem.captados || 0, 1);
      texto(c, 'Esta semana', 96, 645, 50, APAGADO, 500, 290);
      [['escribieron', sem.escribieron, MARFIL], ['captados', sem.captados, acento]].forEach(([rot, v, color], k) => {
        const y = 560 + k * 80;
        texto(c, ver(v), 520, y + 50, 58, color, 750, 120, 'right');
        texto(c, rot, 544, y + 48, 44, MARFIL, 500);
        barra(c, 840, y + 14, 452, 36, (v || 0) / tope, color);
      });
    }

    // reflejo del vidrio
    c.fillStyle = degrade(c, 0, 0, w * .7, h, ['rgba(255,240,220,.07)', 'rgba(255,240,220,0)', 'rgba(255,240,220,0)']);
    c.fillRect(0, 0, w, h);
    if (resaltado) {
      c.save(); c.shadowColor = acento; c.shadowBlur = 40; c.strokeStyle = acento; c.lineWidth = 16; c.strokeRect(8, 8, w - 16, h - 16); c.restore();
    }
    marcar(i + 1);
  }

  // ---------- pared ----------
  const pared = salidas[0], P = pared.getContext('2d');
  const fondo = lienzo(W * escala, H * escala);
  P.scale(escala, escala);
  (() => {
    const c = fondo.getContext('2d'); c.scale(escala, escala);
    c.fillStyle = degrade(c, 0, 0, W * .4, H, ['#211d1a', '#151413', '#0d1412']); c.fillRect(0, 0, W, H);
    luz(c, 380, -140, 1250, 'rgba(232,166,96,.17)');
    luz(c, W, H + 100, 1100, 'rgba(40,120,108,.2)');
    for (let x = 0; x < W; x += 6) { c.fillStyle = `rgba(255,228,190,${azar() * .016})`; c.fillRect(x, 0, 2, H); } // veta vertical
    grano(c, W, H, .06, plano ? 5 : 2);
    vineta(c, W, H, .5);
    c.strokeStyle = degrade(c, 0, 0, W, H, ['#f0c590', '#7d532f', '#d39a62', '#5b3a22']);
    c.lineWidth = 10; forma(c, 16, 16, W - 32, H - 32, 22); c.stroke();
  })();
  let modo = 'hoy', minuto = '', ultima = null, copia = null;
  const limpiar = () => { P.clearRect(0, 0, W, H); P.drawImage(fondo, 0, 0, W, H); };

  // Barra metálica en una canaleta.
  function barra(c, x, y, largo, alto, fraccion, color) {
    relleno(c, x, y, largo, alto, alto / 2, 'rgba(0,0,0,.55)');
    forma(c, x, y, largo, alto, alto / 2); c.strokeStyle = 'rgba(255,232,200,.13)'; c.lineWidth = 2; c.stroke();
    if (fraccion <= 0) return;
    const a = Math.max(alto, largo * Math.min(1, fraccion));
    placa(c, x, y, a, alto, alto / 2, color, {
      sombra: 16, canto: .55,
      pinta: () => { c.fillStyle = degrade(c, 0, y, 0, y + alto, ['rgba(255,255,255,.42)', 'rgba(255,255,255,0)', 'rgba(0,0,0,.38)']); c.fillRect(x, y, a, alto); }
    });
  }
  // Ficha de la marca: su material y su logo.
  function ficha(c, i, x, y, lado) {
    placa(c, x, y, lado, lado, lado * .2, '#171513', {
      sombra: 18, canto: .55,
      pinta: () => {
        if (plano) { c.fillStyle = ['#1b2c4d', '#23211f', '', '#343a41'][i]; c.fillRect(x, y, lado, lado); }
        else c.drawImage(textura(i), 500, 260, lado * 2, lado * 2, x, y, lado, lado);
        if (i === 2) { c.fillStyle = '#f1ead9'; c.fillRect(x, y, lado, lado); }
      }
    });
    logo(c, i, x + lado / 2, y + lado / 2, lado * (i === 0 ? 1.12 : .9));
  }

  function hoy() {
    modo = 'hoy';
    const d = new Date();
    minuto = horaMinuto(d);
    limpiar();
    const c = P;
    const leidos = N.filter((n) => n.esperan != null), faltan = N.some((n) => n.esperan == null && !n.inactivo);
    const suma = leidos.reduce((s, n) => s + n.esperan, 0), total = !leidos.length || (faltan && !suma) ? null : suma; // «0» solo si se leyeron todos
    texto(c, minuto, 100, 340, 330, MARFIL, 700, 800);
    const fecha = d.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: ZONA }).replace(',', '');
    texto(c, fecha.charAt(0).toUpperCase() + fecha.slice(1), 112, 425, 58, APAGADO, 500, 780);
    placa(c, 960, 76, 1064, 372, 30, '#2a1d15', {
      pinta: () => { // nogal
        for (let y = 76; y < 448; y += 3) { c.fillStyle = `rgba(${azar() > .5 ? '150,95,58' : '8,4,2'},${.08 + azar() * .24})`; c.fillRect(960, y + Math.sin(y * .09) * 3, 1064, 1 + azar() * 3); }
        luz(c, 1150, 40, 700, 'rgba(255,205,140,.2)');
      }
    });
    const an = texto(c, ver(total), 1020, 362, 300, MENTA, 800, 380);
    const tx = 1020 + an + 48;
    texto(c, total === 1 ? 'persona espera' : 'personas esperan', tx, 250, 90, MARFIL, 700, 1990 - tx);
    texto(c, faltan ? 'falta leer una parte' : 'respuesta', tx, 352, 90, faltan ? BRONCE : MARFIL, 700, 1990 - tx);

    const max = Math.max(...N.map((n) => n.esperan || 0), 1);
    N.forEach((n, i) => {
      const y = 492 + i * 156;
      placa(c, 76, y, 1948, 140, 24, 'rgba(38,33,29,1)', { sombra: 22, canto: .2 });
      ficha(c, i, 100, y + 14, 112);
      texto(c, n.corto, 252, y + (n.viejo ? 70 : 94), 68, MARFIL, 650, 500);
      if (n.viejo) texto(c, n.viejo, 252, y + 122, 42, APAGADO, 500, 500);
      barra(c, 790, y + 45, 980, 50, (n.esperan || 0) / max, n.tinta);
      texto(c, ver(n.esperan), 1976, y + 112, 118, n.tinta, 800, 190, 'right');
    });
    ultima = hoy; marcar(0);
  }

  function renglones(c, s, max) {
    const salida = [''];
    String(s).split(/\s+/).forEach((palabra) => {
      const k = salida.length - 1, prueba = (salida[k] + ' ' + palabra).trim();
      if (c.measureText(prueba).width <= max || !salida[k]) salida[k] = prueba; else salida.push(palabra);
    });
    return salida;
  }
  function respuesta(dato = {}) {
    modo = 'respuesta';
    limpiar();
    const c = P, filas = (dato.filas || []).slice(0, 6);
    emblema(c, 148, 152, 68, 0);
    texto(c, dato.titulo || '', 260, 190, 104, MARFIL, 750, 1760);
    c.fillStyle = degrade(c, 80, 0, 2020, 0, [BRONCE, 'rgba(211,154,98,0)']); c.fillRect(80, 252, 1940, 5);
    const hayNota = !!dato.nota;
    const zona = hayNota ? 690 : 800, alto = Math.min(190, zona / Math.max(1, filas.length));
    const max = Math.max(...filas.map((f) => Math.abs(parseFloat(f.valor)) || 0), 1);
    const y0 = 290 + (zona - alto * filas.length) / 2;
    filas.forEach((f, k) => {
      const y = y0 + k * alto, n = N[f.negocio] || N[0], idx = N.indexOf(n), ph = alto - 18;
      placa(c, 76, y, 1948, ph, 24, '#26211d', { sombra: 22, canto: .2 });
      const lado = Math.min(128, ph - 24);
      ficha(c, idx, 100, y + (ph - lado) / 2, lado);
      texto(c, f.etiqueta || n.corto, 100 + lado + 38, y + ph / 2 + 22, Math.min(64, ph * .46), MARFIL, 650, 600 - lado);
      const bh = Math.min(56, ph * .38);
      barra(c, 770, y + (ph - bh) / 2, 900, bh, (Math.abs(parseFloat(f.valor)) || 0) / max, n.tinta);
      const tam = Math.min(132, ph * .84);
      texto(c, ver(f.valor), 1984, y + ph / 2 + tam * .36, tam, n.tinta, 800, 280, 'right');
    });
    if (hayNota) {
      fuente(c, 54, 500);
      const l = renglones(c, dato.nota, 1900);
      if (l.length > 2) { l.length = 2; l[1] += '…'; }
      l.forEach((s, k) => texto(c, s, 100, (l.length === 1 ? 1062 : 1030) + k * 66, 54, APAGADO, 500, 1900));
    }
    ultima = () => respuesta(dato); marcar(0);
  }

  // Jarvis: tres arcos y un trazo, como el cartel de la sala.
  function emblema(c, x, y, r, giro) {
    c.lineCap = 'round'; c.lineWidth = r * .15;
    for (let i = 0; i < 3; i++) {
      const rr = r * (1 - i * .3), a = Math.PI + giro * (i === 1 ? -1.3 : 1) * (1 + i * .35);
      c.strokeStyle = i === 1 ? BRONCE : MENTA;
      c.beginPath(); c.arc(x, y, rr, a, a + Math.PI * 1.45); c.stroke();
    }
    c.fillStyle = MARFIL; c.beginPath(); c.arc(x, y, r * .13, 0, 7); c.fill();
  }

  // "Pensando": todo lo caro queda dibujado de antemano.
  const CX = W / 2, CY = 500;
  const nodos = [[330, 270], [330, 730], [1770, 270], [1770, 730]];
  const orden = [0, 2, 1, 3]; // qué negocio va en cada esquina
  const curva = (k, u) => {
    const [x, y] = nodos[k], lado = x < CX ? 1 : -1;
    const a = [x + lado * 120, y], b = [CX - lado * 420, y], d = [CX - lado * 420, CY], e = [CX - lado * 225, CY];
    const v = 1 - u, p = (j) => v * v * v * a[j] + 3 * v * v * u * b[j] + 3 * v * u * u * d[j] + u * u * u * e[j];
    return [p(0), p(1)];
  };
  let base = null;
  const brillo = lienzo(160, 160);
  luz(brillo.getContext('2d'), 80, 80, 80, 'rgba(141,228,200,.6)');
  luz(brillo.getContext('2d'), 80, 80, 30, 'rgba(235,255,247,1)');
  const halo = lienzo(800, 800); luz(halo.getContext('2d'), 400, 400, 400, 'rgba(91,196,164,.3)');
  function armarBase() {
    base = lienzo(W, H);
    const c = base.getContext('2d');
    c.drawImage(fondo, 0, 0);
    nodos.forEach(([x, y], k) => {
      const i = orden[k];
      c.beginPath(); c.moveTo(...curva(k, 0));
      for (let u = 1; u <= 30; u++) c.lineTo(...curva(k, u / 30));
      c.lineCap = 'round'; c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = 16; c.stroke();
      c.strokeStyle = 'rgba(211,154,98,.55)'; c.lineWidth = 6; c.stroke();
      ficha(c, i, x - 110, y - 110, 220);
      texto(c, N[i].corto, x, y + 190, 66, MARFIL, 650, 440, 'center');
    });
    // dial de bronce
    placa(c, CX - 225, CY - 225, 450, 450, 225, '#1b1815', { sombra: 60, canto: .4 });
    c.strokeStyle = degrade(c, CX - 225, CY - 225, CX + 225, CY + 225, ['#f3cb98', '#6d482a', '#c48d58']);
    c.lineWidth = 20; c.beginPath(); c.arc(CX, CY, 212, 0, 7); c.stroke();
    c.lineWidth = 3; c.strokeStyle = 'rgba(246,234,214,.3)';
    for (let k = 0; k < 60; k++) {
      const a = k / 60 * Math.PI * 2, r = k % 5 ? 187 : 178;
      c.beginPath(); c.moveTo(CX + Math.cos(a) * r, CY + Math.sin(a) * r); c.lineTo(CX + Math.cos(a) * 196, CY + Math.sin(a) * 196); c.stroke();
    }
    texto(c, 'Jarvis está mirando', CX, 990, 88, MARFIL, 700, 1500, 'center');
    texto(c, 'las cuatro bandejas', CX, 1088, 88, MARFIL, 700, 1500, 'center');
  }
  function pensando(t = 0) {
    modo = 'pensando';
    if (!base) armarBase();
    const s = quieto.matches ? 0 : t;
    const c = P;
    c.drawImage(base, 0, 0);
    c.globalAlpha = .75 + .25 * Math.sin(s * 2.4);
    c.drawImage(halo, CX - 400, CY - 400);
    c.globalAlpha = 1;
    for (let k = 0; k < 4; k++) {
      for (let j = 0; j < 9; j++) { // pulso que viaja de cada bandeja hacia Jarvis
        const u = (s * .55 + k * .23) % 1 - j * .022;
        if (u < 0) continue;
        const [x, y] = curva(k, u), lado = 92 - j * 8;
        c.globalAlpha = 1 - j * .105;
        c.drawImage(brillo, x - lado / 2, y - lado / 2, lado, lado);
      }
    }
    c.globalAlpha = 1;
    emblema(c, CX, CY, 145, s * 1.6);
    ultima = null; marcar(0);
  }

  // f: 0 encendida, 1 apagada del todo (sirve para fundir).
  function apagada(f = 1) {
    f = Math.max(0, Math.min(1, +f));
    if (modo !== 'apagada') {
      copia = copia || lienzo(W, H);
      const c = copia.getContext('2d'); c.clearRect(0, 0, W, H); c.drawImage(pared, 0, 0);
      modo = 'apagada';
    }
    P.drawImage(copia, 0, 0);
    P.globalAlpha = f; P.fillStyle = '#0a0908'; P.fillRect(0, 0, W, H);
    P.fillStyle = degrade(P, 0, 0, W * .7, H, ['rgba(255,225,190,.09)', 'rgba(255,225,190,0)', 'rgba(255,225,190,0)']); P.fillRect(0, 0, W, H);
    P.globalAlpha = 1; marcar(0);
  }

  G.Pared = { hoy, pensando, respuesta, apagada };
  G.Puesto = { dibujar: puesto };

  const todo = () => {
    if (!plano) N.forEach((_, i) => puesto(i, resaltados[i]));
    base = null;
    if (modo === 'pensando') pensando(0); else if (modo !== 'apagada') (ultima || hoy)();
  };
  if (!plano) todo();
  // La tipografía puede llegar después: se vuelve a dibujar una vez.
  if (document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(() => { if (vivo()) todo(); }).catch(() => {});
  // El reloj de la pared sigue la hora real.
  setInterval(() => {
    const d = new Date();
    if (modo === 'hoy' && minuto !== horaMinuto(d)) hoy();
  }, 5000);

  return mats;
};
const mats = G.pantallas({ T, plano: true });
return { sala: null, Pared: G.Pared, Puesto: G.Puesto, pantallas: mats.map((m) => m.map.image) };
}
