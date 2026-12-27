// Pantallas de la sala: la de pared y las cuatro bandejas de escritorio (canvas 2D).
// Datos inventados para la muestra (vienen de datos.js). Ver CONTRATO.md.
// `plano`: solo la pared, a media medida y sin las texturas caras (para ponerla sobre la foto, sin 3D). Los escritorios
// se dibujan recién cuando se piden.
window.pantallas = ({ T, plano = false }) => {
  const N = window.DATOS.negocios;
  const W = 2100, H = 1155, w = 1400, h = 770;
  const MARFIL = '#f6ead6', APAGADO = '#c3b49e', BRONCE = '#d39a62', MENTA = '#8de4c8';
  const FUENTE = '"Inter Tight", Arial, sans-serif';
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
    const img = (window.LOGOS_IMG || [])[i];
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

  window.Pared = { hoy, pensando, respuesta, apagada };
  window.Puesto = { dibujar: puesto };

  const todo = () => {
    if (!plano) N.forEach((_, i) => puesto(i, resaltados[i]));
    base = null;
    if (modo === 'pensando') pensando(0); else if (modo !== 'apagada') (ultima || hoy)();
  };
  if (!plano) todo();
  // La tipografía puede llegar después: se vuelve a dibujar una vez.
  if (document.fonts && document.fonts.load) {
    Promise.all([500, 600, 650, 700, 750, 800].map((p) => document.fonts.load(`${p} 80px "Inter Tight"`))).then(todo).catch(() => {});
  }
  // El reloj de la pared sigue la hora real.
  setInterval(() => {
    const d = new Date();
    if (modo === 'hoy' && minuto !== horaMinuto(d)) hoy();
  }, 5000);

  return mats;
};
