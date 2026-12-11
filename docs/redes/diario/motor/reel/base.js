// Utilidades comunes del motor de reels v2: azar con semilla, curvas, colores y marcas.
export const W = 1080, H = 1920;
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, k) => a + (b - a) * k;
export const inv = (a, b, v) => clamp((v - a) / (b - a));
export const eOut = k => 1 - Math.pow(1 - clamp(k), 3);
export const eIn = k => Math.pow(clamp(k), 3);
export const eIO = k => { k = clamp(k); return k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; };
export const eBack = k => { k = clamp(k); const c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
export const eElast = k => { k = clamp(k); return k === 0 || k === 1 ? k : Math.pow(2, -10 * k) * Math.sin((k * 10 - .75) * 2.0944) + 1; };
export function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
// ruido suave determinístico (1D) para temblores y respiración
export const ruido = (t, s = 0) => Math.sin(t * 1.7 + s) * .5 + Math.sin(t * 3.1 + s * 2.3) * .3 + Math.sin(t * 5.3 + s * .7) * .2;

export function hex2rgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
export function mix(a, b, k) { const A = hex2rgb(a), B = hex2rgb(b); return '#' + A.map((v, i) => Math.round(lerp(v, B[i], k)).toString(16).padStart(2, '0')).join(''); }
export const sh = (c, k) => k < 0 ? mix(c, '#000000', -k) : mix(c, '#ffffff', k);
export const rgba = (h, a) => { const [r, g, b] = hex2rgb(h); return `rgba(${r},${g},${b},${a})`; };

export function lienzo(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
export function rr(ctx, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
export function sombra(ctx, col = 'rgba(0,0,0,.45)', blur = 40, oy = 18) { ctx.shadowColor = col; ctx.shadowBlur = blur; ctx.shadowOffsetY = oy; ctx.shadowOffsetX = 0; }
export function sinSombra(ctx) { ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; ctx.shadowOffsetX = 0; }

// Marcas: colores y tipografías de marcas.md. Nada de una marca se usa en otra.
export const MARCAS = {
  vita: {nombre: 'VITA Abogados', logo: 'logos/vita.png', logoH: 74, fondo: '#0E1218', base: '#112250', apoyo: '#3B507D', acc: '#D4AF37', acc2: '#C1AE7A',
    tinta: '#0E1218', claro: '#F5F4F0', sup: '#E7E2CE', ft: 'Playfair Display', ftw: 700, ftItal: true, fs: 'Manrope', mayus: false,
    sombraGrade: '#0b2a48', luzGrade: '#f2c46b', malo: '#b0413e', ritmo: 'sereno'},
  mkt: {nombre: 'Kocos Marketing', logo: 'logos/marketing.png', logoH: 42, fondo: '#1B1B1B', base: '#323232', apoyo: '#5D493D', acc: '#FC6E20', acc2: '#C9AC93',
    tinta: '#1B1B1B', claro: '#FFE7D0', sup: '#FFE7D0', ft: 'Outfit', ftw: 800, ftItal: false, fs: 'Manrope', mayus: false,
    sombraGrade: '#2a1a3a', luzGrade: '#ff9a4a', malo: '#d8434a', ritmo: 'picante'},
  cob: {nombre: 'Compara tu Obra Social', logo: 'logos/coberturas.png', logoH: 60, fondo: '#0B2B26', base: '#003D3B', apoyo: '#235347', acc: '#8EB69B', acc2: '#DAF1DE',
    tinta: '#0B2B26', claro: '#DAF1DE', sup: '#D5E6DA', ft: 'Manrope', ftw: 800, ftItal: false, fs: 'Manrope', mayus: false,
    sombraGrade: '#06303a', luzGrade: '#ffd9a0', malo: '#c25b4a', ritmo: 'calido'},
  autos: {nombre: 'Automotores Kocos', logo: 'logos/autos.png', logoH: 70, fondo: '#000521', base: '#011F65', apoyo: '#0E4EB2', acc: '#4E9BE4', acc2: '#207CCF',
    tinta: '#000521', claro: '#FFFFFF', sup: '#dfe9f7', ft: 'Archivo', ftw: 800, ftItal: false, fs: 'Plus Jakarta Sans', mayus: true,
    sombraGrade: '#001a4a', luzGrade: '#9fd0ff', malo: '#d4463f', ritmo: 'enérgico'},
};

// Registro de cajas de texto del cuadro actual (para la revisión automática de desbordes y solapes)
export const REG = {cajas: []};
// px (opcional): tamaño efectivo de la letra en pantalla, para que la revisión controle el mínimo de 40 px
export function registrar(tipo, x, y, w, h, texto = '', px) { const c = {tipo, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), texto: String(texto).slice(0, 40)}; if (px) c.px = Math.round(px); REG.cajas.push(c); }

// Ajuste de texto: corta en líneas para un ancho y achica hasta que entra (nunca desborda)
export function ajustar(ctx, texto, fuente, peso, maxW, maxLineas, tam, tamMin = 30, ital = false) {
  const palabras = String(texto).split(/\s+/).filter(Boolean);
  for (let s = tam; s >= tamMin; s -= 2) {
    ctx.font = `${ital ? 'italic ' : ''}${peso} ${s}px "${fuente}"`;
    const lineas = []; let cur = '';
    for (const p of palabras) { const prueba = cur ? cur + ' ' + p : p; if (ctx.measureText(prueba).width <= maxW || !cur) cur = prueba; else { lineas.push(cur); cur = p; } }
    if (cur) lineas.push(cur);
    if (lineas.length <= maxLineas && lineas.every(l => ctx.measureText(l).width <= maxW)) return {s, lineas};
  }
  ctx.font = `${ital ? 'italic ' : ''}${peso} ${tamMin}px "${fuente}"`; return {s: tamMin, lineas: [palabras.join(' ')]};
}
// registra una caja dibujada con transformaciones: la pasa a coordenadas de pantalla
export function registrarCtx(ctx, tipo, x, y, w, h, texto = '', px) {
  const m = ctx.getTransform(); const P = [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].map(([a, b]) => [m.a * a + m.c * b + m.e, m.b * a + m.d * b + m.f]);
  const xs = P.map(p => p[0]), ys = P.map(p => p[1]); const x0 = Math.min(...xs), y0 = Math.min(...ys), x1 = Math.max(...xs), y1 = Math.max(...ys);
  if (x1 < 0 || y1 < 0 || x0 > W || y0 > (REG.limiteY ?? H)) return; // fuera de cuadro o tapado por el corte del objeto
  const c = {tipo, x: Math.round(x0), y: Math.round(y0), w: Math.round(x1 - x0), h: Math.round(Math.min(y1, REG.limiteY ?? H) - y0), texto: String(texto).slice(0, 40)};
  if (px) c.px = Math.round(px); REG.cajas.push(c);
}
