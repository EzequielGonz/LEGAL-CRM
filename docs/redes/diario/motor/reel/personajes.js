// Personajes fijos por serie (SERIES.md): cada uno con su aspecto, su objeto en la mano y su gesto propio,
// para que se reconozcan de un capítulo al otro. Si el plan trae otro personaje, se arma por sus rasgos.
import {rr, sh, rgba} from './base.js';

// ---- objetos de mano (coordenadas de la mano, escala del personaje) ----
export const PROPS = {
  celular(ctx, o = {}) { const a = o.acc || '#4E9BE4'; ctx.save(); ctx.rotate(-.18);
    ctx.fillStyle = '#121418'; rr(ctx, -38, -78, 76, 150, 14); ctx.fill();
    const g = ctx.createLinearGradient(0, -70, 0, 66); g.addColorStop(0, sh(a, .35)); g.addColorStop(1, sh(a, -.25)); ctx.fillStyle = g; rr(ctx, -32, -70, 64, 134, 9); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.85)'; rr(ctx, -26, -52, 52, 14, 5); ctx.fill(); rr(ctx, -26, -32, 40, 10, 4); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.beginPath(); ctx.moveTo(-32, -70); ctx.lineTo(8, -70); ctx.lineTo(-32, 0); ctx.fill(); ctx.restore(); },
  lupa(ctx) { ctx.save(); ctx.rotate(-.5); ctx.strokeStyle = '#2b2b2b'; ctx.lineWidth = 18; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, 30); ctx.lineTo(0, 110); ctx.stroke();
    ctx.strokeStyle = '#8EB69B'; ctx.lineWidth = 12; ctx.beginPath(); ctx.arc(0, -30, 54, 0, 7); ctx.stroke(); ctx.fillStyle = 'rgba(220,245,255,.35)'; ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.ellipse(-18, -50, 14, 8, -.6, 0, 7); ctx.fill(); ctx.restore(); },
  resaltador(ctx) { ctx.save(); ctx.rotate(-.9); ctx.fillStyle = '#f5d90a'; rr(ctx, -16, -70, 32, 120, 10); ctx.fill(); ctx.fillStyle = '#222'; rr(ctx, -16, -90, 32, 28, 8); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.35)'; rr(ctx, -10, -64, 6, 100, 3); ctx.fill(); ctx.restore(); },
  papel(ctx, o = {}) { ctx.save(); ctx.rotate(-.12); ctx.fillStyle = '#f7f3ea'; ctx.shadowColor = 'rgba(0,0,0,.3)'; ctx.shadowBlur = 14; rr(ctx, -70, -110, 140, 190, 6); ctx.fill(); ctx.shadowBlur = 0;
    ctx.fillStyle = o.acc || '#3B507D'; ctx.fillRect(-54, -92, 80, 12); ctx.fillStyle = '#c9c2b2'; for (let i = 0; i < 7; i++) ctx.fillRect(-54, -66 + i * 18, 108 - (i % 3) * 18, 6); ctx.restore(); },
  carpeta(ctx) { ctx.save(); ctx.rotate(-.1); ctx.fillStyle = '#2f4f7a'; rr(ctx, -80, -110, 160, 210, 8); ctx.fill(); ctx.fillStyle = '#f2ede2'; rr(ctx, -70, -100, 140, 30, 4); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.fillRect(-80, -110, 14, 210); ctx.restore(); },
  franela(ctx) { ctx.save(); ctx.fillStyle = '#d9473c'; ctx.beginPath(); ctx.moveTo(-60, -40); ctx.quadraticCurveTo(0, -70, 60, -36); ctx.quadraticCurveTo(70, 20, 40, 60); ctx.quadraticCurveTo(-10, 40, -56, 66); ctx.quadraticCurveTo(-80, 10, -60, -40); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 4; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-50, -30 + i * 22); ctx.lineTo(50, -26 + i * 22); ctx.stroke(); } ctx.restore(); },
  lista(ctx, o = {}) { ctx.save(); ctx.rotate(-.08); ctx.fillStyle = '#6b4a2b'; rr(ctx, -78, -112, 156, 210, 10); ctx.fill(); ctx.fillStyle = '#fbf8f0'; rr(ctx, -66, -96, 132, 186, 6); ctx.fill();
    ctx.fillStyle = '#9aa0a8'; rr(ctx, -26, -122, 52, 24, 6); ctx.fill();
    for (let i = 0; i < 5; i++) { ctx.strokeStyle = o.acc || '#4E9BE4'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(-54, -66 + i * 32); ctx.lineTo(-46, -58 + i * 32); ctx.lineTo(-34, -76 + i * 32); ctx.stroke();
      ctx.fillStyle = '#c9c2b2'; ctx.fillRect(-24, -70 + i * 32, 76 - (i % 2) * 20, 7); } ctx.restore(); },
  cartilla(ctx) { ctx.save(); ctx.rotate(-.15); ctx.fillStyle = '#e8e2cf'; rr(ctx, -66, -100, 132, 180, 6); ctx.fill(); ctx.fillStyle = '#8EB69B'; ctx.fillRect(-66, -100, 132, 40);
    ctx.fillStyle = 'rgba(120,110,90,.6)'; for (let i = 0; i < 6; i++) ctx.fillRect(-52, -46 + i * 20, 100 - (i % 3) * 22, 6); ctx.fillStyle = 'rgba(160,120,60,.25)'; ctx.beginPath(); ctx.arc(30, 40, 30, 0, 7); ctx.fill(); ctx.restore(); },
  folleto(ctx, o = {}) { ctx.save(); ctx.rotate(.1); ctx.fillStyle = '#fff'; rr(ctx, -70, -100, 140, 190, 6); ctx.fill(); ctx.fillStyle = o.acc || '#4E9BE4'; ctx.fillRect(-70, -100, 140, 70);
    ctx.fillStyle = '#fff'; ctx.font = '800 30px "Archivo"'; ctx.textAlign = 'center'; ctx.fillText('¡0 KM!', 0, -54); ctx.fillStyle = '#c9c2b2'; for (let i = 0; i < 5; i++) ctx.fillRect(-54, -10 + i * 20, 100, 6); ctx.restore(); },
  tijera(ctx) { ctx.save(); ctx.rotate(-.6); ctx.strokeStyle = '#c7ccd3'; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(10, -110); ctx.moveTo(8, 0); ctx.lineTo(-10, -110); ctx.stroke();
    ctx.strokeStyle = '#e05a7a'; ctx.lineWidth = 8; for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * 18, 26, 18, 0, 7); ctx.stroke(); } ctx.restore(); },
};

// Personajes de SERIES.md. gesto: el ademán propio que aparece en los planos neutros (la firma del personaje).
export const FIJOS = {
  ramiro: {nombre: 'Ramiro', genero: 'm', edad: 34, piel: 1, peinado: 'corto', ropa: 'campera', color: '#2a5a8a', barba: true, anteojos: false, prop: 'celular', gesto: 'nada', semilla: 'ramiro'},
  marta: {nombre: 'Marta', genero: 'f', edad: 52, piel: 0, peinado: 'rodete', ropa: 'camisa', color: '#6a4a7a', anteojos: true, prop: 'resaltador', gesto: 'subraya', semilla: 'marta'},
  nico: {nombre: 'Nico', genero: 'm', edad: 27, piel: 2, peinado: 'rulos', ropa: 'buzo', color: '#4a6a3a', barba: false, anteojos: false, prop: null, gesto: 'palmas', semilla: 'nico'},
  hector: {nombre: 'Don Héctor', genero: 'm', edad: 61, piel: 1, peinado: 'pelado', ropa: 'camisa', color: '#7a6a4a', anteojos: true, barba: false, prop: 'celular', gesto: 'lejos', semilla: 'hector'},
  lucia: {nombre: 'Lucía', genero: 'f', edad: 41, piel: 1, peinado: 'largo', ropa: 'camisa', color: '#3a3a3a', anteojos: false, prop: 'celular', gesto: 'audio', semilla: 'lucia'},
  sofi: {nombre: 'Sofi', genero: 'f', edad: 29, piel: 2, peinado: 'colita', ropa: 'remera', color: '#c9603a', anteojos: false, prop: 'celular', gesto: null, semilla: 'sofi'},
  agus: {nombre: 'Agus', genero: 'm', edad: 24, piel: 3, peinado: 'corto', ropa: 'remera', color: '#FC6E20', anteojos: false, barba: false, prop: null, gesto: 'hombros', semilla: 'agus'},
  graciela: {nombre: 'Graciela', genero: 'f', edad: 63, piel: 0, peinado: 'rulos', ropa: 'saco', color: '#5a6f62', anteojos: true, prop: 'lupa', gesto: null, semilla: 'graciela'},
  tomas: {nombre: 'Tomás', genero: 'm', edad: 26, piel: 1, peinado: 'corto', ropa: 'camisa', color: '#3a6a8a', anteojos: false, barba: false, prop: 'papel', gesto: null, semilla: 'tomas'},
  vale: {nombre: 'Vale', genero: 'f', edad: 38, piel: 2, peinado: 'colita', ropa: 'delantal', color: '#2a2a2a', anteojos: false, prop: 'celular', gesto: null, semilla: 'vale'},
  paula: {nombre: 'Paula', genero: 'f', edad: 35, piel: 1, peinado: 'largo', ropa: 'campera', color: '#235347', anteojos: false, prop: 'cartilla', gesto: null, semilla: 'paula'},
  lean: {nombre: 'Lean', genero: 'm', edad: 31, piel: 1, peinado: 'corto', ropa: 'buzo', color: '#0E4EB2', anteojos: false, barba: true, prop: 'celular', gesto: 'cuenta', semilla: 'lean'},
  norma: {nombre: 'Norma', genero: 'f', edad: 47, piel: 1, peinado: 'rulos', ropa: 'camisa', color: '#7a2f48', anteojos: false, prop: 'folleto', gesto: null, semilla: 'norma'},
  carlos: {nombre: 'Don Carlos', genero: 'm', edad: 66, piel: 0, peinado: 'pelado', ropa: 'campera', color: '#3a4a5a', anteojos: true, barba: true, prop: 'franela', gesto: null, semilla: 'carlos'},
  juli: {nombre: 'Juli', genero: 'f', edad: 29, piel: 3, peinado: 'rodete', ropa: 'remera', color: '#4E9BE4', anteojos: false, prop: 'lista', gesto: null, semilla: 'juli'},
};

const sinTildes = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const OFICIOS = [[/abogad|administrativ|oficina|emplead/, 'camisa'], [/m[eé]dic|enfermer|kinesi/, 'ambo'], [/mec[aá]nic|taller|obrer|construc/, 'overol'],
  [/repartidor|moto|delivery|chofer|taxista/, 'campera'], [/peluquer|cociner|panader|almac/, 'delantal'], [/estudiante|joven/, 'buzo'], [/jubilad|docente|gerente|due[nñ]/, 'saco']];

export function personajeDe(texto, semilla) {
  const t = sinTildes(texto || '');
  for (const [k, v] of Object.entries(FIJOS)) { const n = sinTildes(v.nombre.replace(/^Don /, '')); if (new RegExp(`\\b${n}\\b`).test(t)) return {...v, clave: k}; }
  // genérico: por rasgos del texto
  const edad = +(t.match(/(\d{2})\s*(a[nñ]os)?/) || [])[1] || 38;
  const f = /\b(ella|mujer|senora|seniora|mama|abuela|jubilada|empleada|duena|vecina|[a-z]+a,)\b/.test(t) || /^\s*[a-z]+a\b/.test(t);
  let ropa = 'remera'; for (const [rx, r] of OFICIOS) if (rx.test(t)) { ropa = r; break; }
  return {nombre: '', genero: f ? 'f' : 'm', edad, ropa, color: null, prop: /celular|whatsapp|chat|mensaje/.test(t) ? 'celular' : null, gesto: null, semilla: semilla || t};
}
