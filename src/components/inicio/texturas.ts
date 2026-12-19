import { CanvasTexture, SRGBColorSpace } from "three";

// La misma veta, las mismas láminas y el mismo grano en cada visita.
function azar(semilla: number) {
  return () => {
    semilla = (Math.imul(1664525, semilla) + 1013904223) >>> 0;
    return semilla / 4294967296;
  };
}

export function lienzo(ancho: number, alto: number) {
  const canvas = document.createElement("canvas");
  canvas.width = ancho;
  canvas.height = alto;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No se pudo dibujar la textura");
  return ctx;
}

export function textura(ctx: CanvasRenderingContext2D) {
  const mapa = new CanvasTexture(ctx.canvas);
  mapa.colorSpace = SRGBColorSpace;
  mapa.anisotropy = 4;
  return mapa;
}

export function grano(ctx: CanvasRenderingContext2D, intensidad: number) {
  const { width, height } = ctx.canvas;
  const datos = ctx.getImageData(0, 0, width, height);
  const aleatorio = azar(43);
  for (let i = 0; i < datos.data.length; i += 4) {
    const d = (aleatorio() - 0.5) * intensidad;
    for (let j = i; j < i + 3; j++) datos.data[j] += d;
  }
  ctx.putImageData(datos, 0, 0);
}

// Cortes de nogal con fibras largas. El ruido de baja frecuencia desvía
// las fibras alrededor de los nudos sin repetir un mosaico sobre la mesa.
export function nogal(ligero: boolean) {
  const n = ligero ? 512 : 1024;
  const ctx = lienzo(n * 2, n);
  const datos = ctx.createImageData(n * 2, n);
  const aleatorio = azar(131);
  const muestras = Float32Array.from({ length: 8192 }, aleatorio);
  function ruido(t: number) {
    const i = Math.floor(t);
    return muestras[i & 8191] + (muestras[(i + 1) & 8191] - muestras[i & 8191]) * (t - i);
  }
  for (let j = 0; j < n; j++) {
    const y = j * 1024 / n;
    const tabla = Math.floor(y / 171);
    const borde = y % 171;
    for (let i = 0; i < n * 2; i++) {
      const x = i * 1024 / n + tabla * 383;
      const distancia = Math.hypot((x % 910 - 409) * 0.24, borde - 54);
      const v = y + 7 * Math.sin(x * 0.006 + y * 0.022) + ruido(x * 0.021) * 1.3
        + 22 * Math.exp(-distancia / 36);
      const poro = ruido(v * 1.8 + ruido(x / 19)) * 0.23 + aleatorio() * 0.13;
      const tono = 0.5 + ruido(tabla) * 0.18 + ruido(v / 37) * 0.21 + ruido(v * 0.22) * 0.12
        + poro - Math.pow(Math.abs(Math.sin(v * 0.31 + ruido(v / 27) * 4)), 9) * 0.12;
      const k = (j * n * 2 + i) * 4;
      const luz = tono * (borde < 1.2 ? 0.64 : 1);
      datos.data[k] = 130 * luz;
      datos.data[k + 1] = 77 * luz;
      datos.data[k + 2] = 45 * luz;
      datos.data[k + 3] = 255;
    }
  }
  ctx.putImageData(datos, 0, 0);
  return textura(ctx);
}

export function superficie(color: string, intensidad: number) {
  const ctx = lienzo(512, 512);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 512, 512);
  grano(ctx, intensidad);
  return textura(ctx);
}

// Dos grabados originales. Las crestas se trazan de atrás hacia adelante.
export function grabado(nocturno: boolean) {
  const ctx = lienzo(480, 640);
  const aleatorio = azar(nocturno ? 12 : 83);
  ctx.fillStyle = nocturno ? "#1e3035" : "#ddc8a1";
  ctx.fillRect(0, 0, 480, 640);
  ctx.fillStyle = nocturno ? "#f3d79a" : "#bc5929";
  ctx.beginPath();
  ctx.arc(nocturno ? 315 : 170, nocturno ? 196 : 245, nocturno ? 69 : 117, 0, Math.PI * 2);
  ctx.fill();
  if (nocturno) {
    for (let i = 0; i < 120; i++) ctx.fillRect(aleatorio() * 480, aleatorio() * 360, 1.5, 1.5);
  }
  const tintas = nocturno
    ? ["#938569", "#5f6961", "#3c5350", "#223332", "#101c21"]
    : ["#b3936c", "#846550", "#37494b", "#273238", "#182324"];
  tintas.forEach((tinta, i) => {
    ctx.beginPath();
    ctx.moveTo(0, 640);
    const fase = aleatorio() * 8;
    let relieve = 0;
    for (let x = 0; x <= 480; x++) {
      relieve = relieve * 0.966 + (aleatorio() - 0.5) * 6;
      const y = 290 + i * 64 + 61 * Math.sin(x * 0.009 + fase) + 18 * Math.sin(x * 0.032 + fase);
      ctx.lineTo(x, y + relieve + (i === 4 ? aleatorio() * 25 : 0));
    }
    ctx.lineTo(480, 640);
    ctx.fillStyle = tinta;
    ctx.fill();
  });
  grano(ctx, 30);
  return textura(ctx);
}

export function halo() {
  const ctx = lienzo(256, 256);
  const luz = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  luz.addColorStop(0, "white");
  luz.addColorStop(0.42, "rgba(255,255,255,.48)");
  luz.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = luz;
  ctx.fillRect(0, 0, 256, 256);
  return textura(ctx);
}
