// Texturas pintadas por código (sin descargas): revoque, baldosa vainilla, asfalto, toldos, rejas de hierro, parquet, persianas.
import * as THREE from '../vendor/three.module.min.js';
import {rng, mix, sh} from '../base.js';

const cache = new Map();
function tex(clave, w, h, pintar, rep = [1, 1], srgb = true) {
  if (cache.has(clave)) return cache.get(clave);
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); pintar(g, w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; cache.set(clave, t); return t;
}
const ruidoFino = (g, w, h, a, seed, n = 6000) => { const r = rng(seed); for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${r() < .5 ? '0,0,0' : '255,255,255'},${a * r()})`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); } };

export const revoque = () => tex('revoque', 256, 256, (g, w, h) => { g.fillStyle = '#e8e8e8'; g.fillRect(0, 0, w, h); ruidoFino(g, w, h, .09, 3, 9000);
  const r = rng(9); for (let i = 0; i < 6; i++) { const x = r() * w, gr = g.createLinearGradient(x, 0, x + 20, h); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(60,50,40,.08)'); g.fillStyle = gr; g.fillRect(x, h * .4, 14 + r() * 20, h * .6); } });
export const almohadillado = () => tex('almoh', 256, 256, (g, w, h) => { g.fillStyle = '#e4e4e4'; g.fillRect(0, 0, w, h); ruidoFino(g, w, h, .08, 4, 6000);
  g.fillStyle = 'rgba(0,0,0,.28)'; for (let y = 0; y < h; y += 32) g.fillRect(0, y, w, 3); g.fillStyle = 'rgba(255,255,255,.25)'; for (let y = 3; y < h; y += 32) g.fillRect(0, y, w, 1); });
export const baldosa = () => tex('baldosa', 512, 512, (g, w, h) => { g.fillStyle = '#b8b0a2'; g.fillRect(0, 0, w, h); const n = 4, s = w / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.fillStyle = mix('#c2baab', '#aaa192', ((i * 7 + j * 3) % 5) / 8); g.fillRect(i * s + 2, j * s + 2, s - 4, s - 4);
    for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) { const x = i * s + 12 + a * (s - 24) / 5, y = j * s + 12 + b * (s - 24) / 5; g.fillStyle = 'rgba(255,255,255,.22)'; g.beginPath(); g.arc(x - 1, y - 1, 6, 0, 7); g.fill(); g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.arc(x + 1.5, y + 1.5, 6, 0, 7); g.fill(); g.fillStyle = mix('#c2baab', '#aaa192', .4); g.beginPath(); g.arc(x, y, 5.5, 0, 7); g.fill(); } }
  g.fillStyle = 'rgba(60,55,50,.6)'; for (let i = 0; i <= n; i++) { g.fillRect(i * s - 2, 0, 4, h); g.fillRect(0, i * s - 2, w, 4); } ruidoFino(g, w, h, .06, 5, 8000); }, [6, 2]);
export const asfalto = () => tex('asfalto', 512, 512, (g, w, h) => { g.fillStyle = '#3c3d42'; g.fillRect(0, 0, w, h); ruidoFino(g, w, h, .25, 6, 30000);
  const r = rng(2); for (let i = 0; i < 8; i++) { g.strokeStyle = 'rgba(20,20,22,.35)'; g.lineWidth = 2; g.beginPath(); let x = r() * w, y = r() * h; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (r() - .5) * 60; y += r() * 40; g.lineTo(x, y); } g.stroke(); } }, [8, 2]);
export const toldo = (c1, c2) => tex('toldo' + c1 + c2, 256, 64, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? c1 : c2; g.fillRect(i * w / 8, 0, w / 8, h); }
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,.15)'); gr.addColorStop(1, 'rgba(0,0,0,.25)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); ruidoFino(g, w, h, .05, 7, 2000); });
// reja de hierro forjado con volutas (transparente)
export const reja = () => tex('reja', 512, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = '#141414'; g.lineCap = 'round';
  g.lineWidth = 8; g.beginPath(); g.moveTo(0, 6); g.lineTo(w, 6); g.moveTo(0, h - 6); g.lineTo(w, h - 6); g.stroke(); g.lineWidth = 4;
  for (let x = 0; x < w; x += 32) { g.beginPath(); g.moveTo(x + 16, 6); g.lineTo(x + 16, h - 6); g.stroke(); }
  g.lineWidth = 3.5; for (let x = 0; x < w; x += 64) { for (const s of [-1, 1]) { g.beginPath(); g.arc(x + 32 + s * 9, 40, 9, 0, Math.PI * 1.6); g.stroke(); g.beginPath(); g.arc(x + 32 + s * 9, 88, 9, Math.PI, Math.PI * 2.6); g.stroke(); } } }, [1, 1], true);
export const parquet = () => tex('parquet', 512, 512, (g, w, h) => { g.fillStyle = '#6b4a2e'; g.fillRect(0, 0, w, h); const r = rng(11); const L = 96, A = 24;
  for (let y = -L; y < h + L; y += A) for (let x = -L; x < w + L; x += L * 2) { for (const k of [0, 1]) { g.save(); g.translate(x + k * L, y + k * A); g.rotate(k ? -Math.PI / 4 : Math.PI / 4);
    g.fillStyle = mix('#8a6040', '#5e3f26', r()); g.fillRect(0, 0, L, A - 2); g.fillStyle = 'rgba(255,230,190,.06)'; g.fillRect(0, 2, L, 3); g.restore(); } }
  ruidoFino(g, w, h, .08, 12, 9000); }, [4, 4]);
export const persiana = () => tex('persiana', 128, 256, (g, w, h) => { g.fillStyle = '#5a3a24'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 12) { g.fillStyle = '#6e4a30'; g.fillRect(4, y + 2, w - 8, 8); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(4, y + 9, w - 8, 2); } g.strokeStyle = '#3b2616'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6); g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke(); });
export const metalica = () => tex('metalica', 256, 256, (g, w, h) => { g.fillStyle = '#8d9096'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 10) { g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(0, y, w, 3); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, y + 6, w, 3); } ruidoFino(g, w, h, .1, 13, 3000); });
export const pared = (col, zocalo = '#4a3a2c', guarda = true) => tex('pared' + col + zocalo, 512, 512, (g, w, h) => { g.fillStyle = col; g.fillRect(0, 0, w, h); ruidoFino(g, w, h, .04, 14, 6000);
  if (guarda) { g.fillStyle = sh(col, -.12); g.fillRect(0, h * .62, w, h * .38); g.fillStyle = sh(col, .15); g.fillRect(0, h * .6, w, 8); g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(0, h * .6 + 8, w, 3);
    for (let x = 20; x < w; x += 128) { g.strokeStyle = 'rgba(0,0,0,.12)'; g.lineWidth = 3; g.strokeRect(x, h * .66, 100, h * .26); } }
  g.fillStyle = zocalo; g.fillRect(0, h - 22, w, 22); }, [2, 1]);
export const azulejo = (col) => tex('azul' + col, 256, 256, (g, w, h) => { g.fillStyle = '#e9e6dd'; g.fillRect(0, 0, w, h); const s = 32;
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.fillStyle = (i + j) % 2 ? '#f2efe6' : sh(col, .55); g.fillRect(i * s + 1, j * s + 1, s - 2, s - 2); } }, [6, 3]);
// cielo como textura vertical (degradé + resplandor)
export function cielo(top, hor, sol) { return tex('cielo' + top + hor + sol, 64, 512, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, top); gr.addColorStop(.55, mix(top, hor, .55)); gr.addColorStop(.82, hor); gr.addColorStop(1, sol); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, [1, 1]); }
// textura de resplandor (para farolas, sol, bokeh)
export const brillo = () => tex('brillo', 128, 128, (g, w, h) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
export const fondoEstudio = (a, b) => tex('estudio' + a + b, 512, 512, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h * .42, 10, w / 2, h * .5, w * .7); gr.addColorStop(0, b); gr.addColorStop(1, a); g.fillStyle = gr; g.fillRect(0, 0, w, h); ruidoFino(g, w, h, .035, 21, 9000); });
