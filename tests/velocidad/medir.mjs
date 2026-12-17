#!/usr/bin/env node
/**
 * Medición simple de velocidad (05/12, plan A7). Pide cada pantalla varias veces y muestra cuánto tarda
 * en llegar el primer byte y la página completa (mediana y peor caso). Solo lee: hace GET de páginas.
 *
 * Uso (contra la Preview o un `npm run dev` local, nunca con claves en el repo):
 *   BASE_URL=https://<preview>.vercel.app SESION='<valor de la cookie crm_sesion>' node tests/velocidad/medir.mjs
 * Opcional: VUELTAS=5 (por defecto 3). La primera vuelta de cada pantalla se descarta (arranque en frío).
 *
 * Ojo: la Preview comparte base con producción; estas lecturas son reales pero no cambian nada.
 */
const BASE = process.env.BASE_URL;
const SESION = process.env.SESION;
const VUELTAS = Math.max(1, Number(process.env.VUELTAS ?? 3));
if (!BASE || !SESION) {
  console.error("Faltan BASE_URL y SESION (valor de la cookie crm_sesion). No se mide nada.");
  process.exit(1);
}

const PERFILES = ["juridico", "agencia_0km", "coberturas_medicas", "marketing"];
const PANTALLAS = [
  ...PERFILES.map((p) => `/hoy?perfil=${p}`),
  ...PERFILES.map((p) => `/salud?perfil=${p}`),
  "/perfiles",
  ...PERFILES.map((p) => `/oportunidades?perfil=${p}&indicador=captado_sin_derivar`),
  ...PERFILES.map((p) => `/hoy/responder?perfil=${p}`),
];

async function una(ruta) {
  const t0 = performance.now();
  const r = await fetch(new URL(ruta, BASE), { headers: { Cookie: `crm_sesion=${SESION}` }, redirect: "manual" });
  const primerByte = performance.now() - t0;
  await r.arrayBuffer();
  return { estado: r.status, primerByte, total: performance.now() - t0 };
}

const mediana = (xs) => {
  const o = [...xs].sort((a, b) => a - b);
  return o[Math.floor(o.length / 2)];
};
const s = (ms) => `${(ms / 1000).toFixed(2).replace(".", ",")} s`;

console.log(`Pantalla | estado | 1.er byte (mediana) | completa (mediana) | completa (peor)`);
for (const ruta of PANTALLAS) {
  await una(ruta).catch(() => null); // en frío, no cuenta
  const vueltas = [];
  for (let i = 0; i < VUELTAS; i++) vueltas.push(await una(ruta));
  const totales = vueltas.map((v) => v.total);
  console.log(`${ruta} | ${vueltas[0].estado} | ${s(mediana(vueltas.map((v) => v.primerByte)))} | ${s(mediana(totales))} | ${s(Math.max(...totales))}`);
}
