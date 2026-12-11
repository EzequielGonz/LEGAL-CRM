// Renderiza y revisa las piezas fijas de una marca (carrusel, post, historias).
// Uso: node render.cjs <pagina.html> <spec.json> <resultado.json>
// spec: { salida, revision, marca, piezas: [{ id, archivo }] }
// Por pieza: 1) ajusta el texto (achica y, si no alcanza, reparte con la variante data-alt),
// 2) revisa desbordes, cortes, encimados, zona segura y contraste, 3) exporta el PNG a 1080 de ancho.
// Al final arma la hoja a tamaño de teléfono (~390 px) en la carpeta de revisión.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const [pagina, specRuta, resultadoRuta] = process.argv.slice(2);
const spec = JSON.parse(fs.readFileSync(specRuta, 'utf8'));
// Márgenes libres por formato (px a 1080 de ancho): arriba, derecha, abajo, izquierda.
const ZONAS = { historia: [250, 60, 250, 60], carrusel: [48, 34, 48, 34], post: [48, 34, 48, 34] };

(async () => {
  const nav = await chromium.launch();
  const page = await nav.newPage({ viewport: { width: 1200, height: 2000 }, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(path.resolve(pagina)).href, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(250);
  const faltan = await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'error').map((f) => f.family));
  const resultado = { piezas: [], fuentesConError: faltan };
  fs.mkdirSync(spec.salida, { recursive: true });
  fs.mkdirSync(spec.revision, { recursive: true });

  for (const pz of spec.piezas) {
    const sel = '#' + pz.id;
    // 1) Ajuste del texto.
    const ajuste = await page.evaluate((sel) => {
      const ab = document.querySelector(sel);
      // Cada zona se ajusta sola: si el título no entra se achica el título, no el resto de la pieza.
      const zonas = [...ab.querySelectorAll('.z')];
      const fitsDe = (z) => [...z.querySelectorAll('[data-fs]')];
      const aplicar = (fs, s) => fs.forEach((e) => { e.style.fontSize = Math.max(+e.dataset.fs * s, +e.dataset.min) + 'px'; });
      const sobra = (z) => {
        const c = z.firstElementChild; if (!c) return null;
        const zr = z.getBoundingClientRect(), cr = c.getBoundingClientRect();
        // Tolerancia: las cursivas sobresalen unos px de su caja sin estar cortadas.
        if (Math.max(cr.height, c.scrollHeight) > zr.height + 1 || c.scrollWidth > z.clientWidth + 6) return z.dataset.nombre || 'zona';
        for (const e of fitsDe(z)) {
          const tol = Math.max(2, parseFloat(e.style.fontSize) * 0.09);
          if (e.scrollWidth > e.clientWidth + tol) return 'palabra larga: ' + e.textContent.trim().slice(0, 30);
        }
        return null;
      };
      const desborde = () => { for (const z of zonas) { const r = sobra(z); if (r) return r; } return null; };
      const probar = (piso = 0.3) => {
        let peor = 1;
        for (const z of zonas) {
          // data-crecer: si el texto es corto, la zona arranca más grande y baja hasta que entra (llena la historia).
          const fs = fitsDe(z); let s = z.dataset.crecer ? +z.dataset.crecer : 1; aplicar(fs, s);
          // Una palabra que no entra a lo ancho (la palabra clave larga) se achica sola, sin arrastrar al resto.
          for (const e of fs) {
            let k = 1;
            const ancha = () => e.scrollWidth > e.clientWidth + Math.max(2, parseFloat(e.style.fontSize) * 0.09);
            while (ancha() && +e.dataset.fs * k > +e.dataset.min) { k = +(k - 0.02).toFixed(3); e.style.fontSize = Math.max(+e.dataset.fs * k, +e.dataset.min) + 'px'; }
            if (k < 1) e.dataset.fs = String(+e.dataset.fs * k);
          }
          while (sobra(z) && s > piso) {
            s = +(s - 0.02).toFixed(3); aplicar(fs, s);
            if (fs.every((e) => +e.dataset.fs * s <= +e.dataset.min)) break;
          }
          peor = Math.min(peor, Math.min(s, 1));
        }
        return peor;
      };
      // data-smin: cuánto se deja achicar el texto antes de probar la variante (repartir o sacar el objeto).
      const smin = ab.dataset.smin ? +ab.dataset.smin : 0.3;
      let s = probar(ab.dataset.alt ? smin : 0.3);
      let variante = null;
      if (desborde() && ab.dataset.alt) {
        for (const v of ab.dataset.alt.split(' ')) { ab.classList.add(v); variante = (variante ? variante + '+' : '') + v; s = probar(); if (!desborde()) break; }
      }
      // data-encima: el objeto ilustrado se saca solo si algún renglón de texto lo pisa.
      if (ab.dataset.encima) {
        const lineas = [];
        for (const e of ab.querySelectorAll('.z *')) {
          if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
          const rg = document.createRange(); rg.selectNodeContents(e); lineas.push(...rg.getClientRects());
        }
        const pisa = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2;
        const objs = [...ab.querySelectorAll('[data-objeto]')].map((o) => o.getBoundingClientRect());
        if (objs.some((o) => lineas.some((l) => pisa(l, o)))) { ab.classList.add('sin-obj'); variante = (variante ? variante + '+' : '') + 'sin-obj'; }
      }
      // Renglones de más (portada: máximo 3; no se achica, se acorta).
      let lineas = null;
      for (const e of ab.querySelectorAll('[data-max-lineas]')) {
        const st = getComputedStyle(e);
        const n = Math.round(e.getBoundingClientRect().height / parseFloat(st.lineHeight));
        if (n > +e.dataset.maxLineas) lineas = `título en ${n} renglones, máximo ${e.dataset.maxLineas}`;
      }
      return { escala: s, variante, noEntra: desborde(), lineas };
    }, sel);

    // 2) Revisión geométrica (texto cortado, fuera de la pieza o de la zona segura, encimado).
    const avisos = await page.evaluate(({ sel, ZONAS }) => {
      const ab = document.querySelector(sel);
      const r0 = ab.getBoundingClientRect();
      const z = ZONAS[ab.dataset.formato];
      const out = [];
      const nombre = (e) => `«${(e.textContent || '').trim().slice(0, 32)}»`;
      const visible = (e) => { const s = getComputedStyle(e); return s.display !== 'none' && s.visibility !== 'hidden' && Number(s.opacity) > 0.05; };
      const textos = [...ab.querySelectorAll('*')].filter((e) => visible(e) && !e.closest('svg') && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()));
      const cajas = textos.map((e) => { const rg = document.createRange(); rg.selectNodeContents(e); return { e, r: rg.getBoundingClientRect() }; });
      for (const { e, r } of cajas) {
        const st = getComputedStyle(e);
        if (e.scrollWidth > e.clientWidth + 2 && st.overflow !== 'visible') out.push('Texto cortado: ' + nombre(e));
        if (e.closest('[data-deco]')) continue;
        if (r.left < r0.left - 1 || r.right > r0.right + 1 || r.top < r0.top - 1 || r.bottom > r0.bottom + 1) out.push('Texto fuera de la pieza: ' + nombre(e));
        else if (z) {
          const [zt, zr, zb, zl] = z;
          if (r.top < r0.top + zt || r.bottom > r0.bottom - zb || r.left < r0.left + zl || r.right > r0.right - zr) out.push(`Texto fuera de la zona segura (${ab.dataset.formato}): ` + nombre(e));
        }
      }
      const pisa = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2;
      const objetos = [...ab.querySelectorAll('[data-objeto], [data-figura], img')].filter(visible).map((e) => ({ e, r: e.getBoundingClientRect() }));
      for (let i = 0; i < cajas.length; i++) {
        const a = cajas[i];
        if (a.e.closest('[data-deco]')) continue;
        for (let j = i + 1; j < cajas.length; j++) {
          const b = cajas[j];
          if (a.e.contains(b.e) || b.e.contains(a.e) || b.e.closest('[data-deco]')) continue;
          const dy = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
          if (pisa(a.r, b.r) && dy > 0.3 * Math.min(a.r.height, b.r.height)) out.push('Textos encimados: ' + nombre(a.e) + ' y ' + nombre(b.e));
        }
        // Contra ilustraciones se mide renglón por renglón (la caja entera de un párrafo da falsos avisos).
        const rg = document.createRange(); rg.selectNodeContents(a.e); const lns = [...rg.getClientRects()];
        for (const o of objetos) if (!o.e.contains(a.e) && lns.some((l) => pisa(l, o.r))) out.push('Texto sobre ilustración o logo: ' + nombre(a.e));
      }
      for (const img of ab.querySelectorAll('img')) {
        if (!img.naturalWidth) { out.push('Imagen sin cargar: ' + img.getAttribute('src')); continue; }
        const r = img.getBoundingClientRect();
        if (Math.abs(r.width / r.height - img.naturalWidth / img.naturalHeight) > 0.02) out.push('Logo deformado: ' + img.getAttribute('src'));
      }
      for (const e of ab.querySelectorAll('[data-objeto], .rail, .cta')) {
        if (e.closest('[data-sangrado]')) continue;
        const r = e.getBoundingClientRect();
        if (r.width && (r.left < r0.left - 1 || r.right > r0.right + 1 || r.top < r0.top - 1 || r.bottom > r0.bottom + 1)) out.push('Elemento fuera de la pieza: ' + (e.className || e.tagName));
      }
      // Espacio muerto: la franja vertical más alta sin texto, ilustración, número ni logo dentro de la zona útil.
      const llenos = [...cajas.map((c) => c.r), ...objetos.map((o) => o.r),
        ...[...ab.querySelectorAll('.numeral, .op, .burbuja, .rail')].filter(visible).map((e) => e.getBoundingClientRect())]
        .filter((r) => r.height > 4).map((r) => [r.top - r0.top, r.bottom - r0.top]).sort((a, b) => a[0] - b[0]);
      if (z && llenos.length) {
        let y = z[0], hueco = 0, donde = 0;
        for (const [a, b] of llenos) { if (a - y > hueco) { hueco = a - y; donde = y; } y = Math.max(y, b); }
        const fin = r0.height - z[2];
        if (fin - y > hueco) { hueco = fin - y; donde = y; }
        if (hueco > 0.22 * r0.height) out.push(`Espacio muerto: ${Math.round(hueco)} px vacíos desde y=${Math.round(donde)} (llenalo o acercá los bloques)`);
      }
      return [...new Set(out)];
    }, { sel, ZONAS });

    // 3) Contraste: se compara el color de cada texto contra el fondo real que tiene detrás
    // (captura sin texto), y se toma el percentil 10 del contraste en toda la caja del texto.
    const el = await page.$(sel);
    const archivo = path.join(spec.salida, pz.archivo);
    await el.screenshot({ path: archivo });
    await page.evaluate((sel) => document.querySelector(sel).classList.add('sin-texto'), sel);
    const fondo = (await el.screenshot()).toString('base64');
    await page.evaluate((sel) => document.querySelector(sel).classList.remove('sin-texto'), sel);
    const contraste = await page.evaluate(async ({ sel, fondo }) => {
      const ab = document.querySelector(sel);
      const r0 = ab.getBoundingClientRect();
      const img = new Image(); img.src = 'data:image/png;base64,' + fondo; await img.decode();
      const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
      const cx = cv.getContext('2d'); cx.drawImage(img, 0, 0);
      const px = cx.getImageData(0, 0, cv.width, cv.height).data;
      const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
      const lum = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
      const out = [];
      const textos = [...ab.querySelectorAll('*')].filter((e) => !e.closest('[data-deco]') && !e.closest('svg') && getComputedStyle(e).visibility !== 'hidden' && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()));
      for (const e of textos) {
        const st = getComputedStyle(e);
        const m = st.color.match(/[\d.]+/g).map(Number);
        const [tr, tg, tb, ta = 1] = m;
        // Solo los nodos de texto propios (no los hijos con otro fondo, como la palabra clave dentro de una frase),
        // y la franja central del renglón: la caja de la fuente es más alta que la letra y que su fondo.
        const rects = [];
        for (const n of e.childNodes) {
          if (n.nodeType !== 3 || !n.textContent.trim()) continue;
          const rg = document.createRange(); rg.selectNodeContents(n); rects.push(...rg.getClientRects());
        }
        const ratios = [];
        for (const r of rects) {
          const mg = r.height * 0.22;
          for (let y = Math.max(0, r.top - r0.top + mg); y < Math.min(cv.height, r.bottom - r0.top - mg); y += 3) {
            for (let x = Math.max(0, r.left - r0.left + 2); x < Math.min(cv.width, r.right - r0.left - 2); x += 3) {
              const i = (Math.floor(y) * cv.width + Math.floor(x)) * 4;
              const br = px[i], bg = px[i + 1], bb = px[i + 2];
              const fr = tr * ta + br * (1 - ta), fg = tg * ta + bg * (1 - ta), fb = tb * ta + bb * (1 - ta);
              const l1 = lum(fr, fg, fb), l2 = lum(br, bg, bb);
              ratios.push((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05));
            }
          }
        }
        if (!ratios.length) continue;
        ratios.sort((a, b) => a - b);
        const p10 = ratios[Math.floor(ratios.length * 0.1)];
        const fs = parseFloat(st.fontSize), peso = Number(st.fontWeight) || 400;
        const pide = fs >= 46 || (fs >= 36 && peso >= 700) ? 3 : 4.5;
        if (p10 < pide) out.push(`Contraste bajo (${p10.toFixed(2)} < ${pide}): «${e.textContent.trim().slice(0, 32)}»`);
      }
      return out;
    }, { sel, fondo });

    const todos = [...avisos, ...contraste];
    if (ajuste.noEntra && !(ajuste.lineas && ajuste.noEntra === 'título')) todos.unshift('NO ENTRA: ' + ajuste.noEntra + ' (acortá el texto)');
    if (ajuste.lineas) todos.unshift('NO ENTRA: ' + ajuste.lineas + ' (acortá el título)');
    resultado.piezas.push({ id: pz.id, archivo: pz.archivo, escala: ajuste.escala, variante: ajuste.variante, avisos: todos });
  }

  // Hoja a tamaño de teléfono.
  const cols = 4;
  const hojaHtml = path.join(spec.revision, `${spec.marca}-telefono.html`);
  fs.writeFileSync(hojaHtml, `<!doctype html><body style="margin:0;background:#8a8a8a;display:flex;flex-wrap:wrap;align-items:flex-start;gap:14px;padding:14px;width:${cols * 404 - 14}px">${spec.piezas.map((p) => `<img src="${pathToFileURL(path.join(path.resolve(spec.salida), p.archivo)).href}" style="width:390px">`).join('')}</body>`);
  const hoja = await nav.newPage({ viewport: { width: cols * 404 + 14, height: 800 }, deviceScaleFactor: 1 });
  await hoja.goto(pathToFileURL(path.resolve(hojaHtml)).href, { waitUntil: 'load' });
  await hoja.screenshot({ path: path.join(spec.revision, `${spec.marca}-telefono.png`), fullPage: true });
  fs.unlinkSync(hojaHtml);
  fs.writeFileSync(resultadoRuta, JSON.stringify(resultado, null, 2));
  await nav.close();
})().catch((e) => { console.error(e); process.exit(1); });
