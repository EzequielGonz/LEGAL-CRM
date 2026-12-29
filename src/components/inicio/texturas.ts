import { CanvasTexture, EquirectangularReflectionMapping, SRGBColorSpace } from "three";
import { azar, manzanasDeAtras, PALETA_CIUDAD, torresDeEnfrente } from "@/lib/oficina/ciudad";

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

export type PantallaPin = {
  cantidad: number;
  error: string | null;
  estado: "espera" | "verificando" | "entrando";
};

export function crearPantallaPin() {
  const ctx = lienzo(1280, 720);
  const mapa = textura(ctx);
  ctx.scale(2, 2);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  function pintar({ cantidad, error, estado }: PantallaPin) {
    ctx.fillStyle = "#101820";
    ctx.fillRect(0, 0, 640, 360);
    ctx.fillStyle = "#f6f1e9";
    ctx.font = "600 60px system-ui";
    ctx.fillText("Panel central", 320, 58);
    ctx.font = "500 36px system-ui";
    ctx.fillText("Ingresá tu PIN", 320, 119);

    const puntos = cantidad === 6 ? 6 : 8;
    for (let i = 0; i < puntos; i++) {
      ctx.beginPath();
      ctx.arc(320 + (i - (puntos - 1) / 2) * 52, 176, 11, 0, 2 * Math.PI);
      if (i < cantidad) {
        ctx.fillStyle = "#f0cd8c";
        ctx.fill();
      } else {
        ctx.strokeStyle = "#a8a9a7";
        ctx.lineWidth = 3;
        ctx.stroke();
      }
    }
    if (error) {
      ctx.fillStyle = "#ffb7a5";
      ctx.font = "500 34px system-ui";
      let linea = "";
      let y = 214;
      for (const palabra of error.split(/\s+/)) {
        const unida = linea ? linea + " " + palabra : palabra;
        if (linea && ctx.measureText(unida).width > 582) {
          ctx.fillText(linea, 320, y, 582);
          y += 34;
          linea = palabra;
        } else {
          linea = unida;
        }
      }
      ctx.fillText(linea, 320, y, 582);
    } else {
      ctx.fillStyle = "#c6cbd1";
      const leyenda = { espera: "6 u 8 números", verificando: "Verificando…", entrando: "Entrando…" };
      ctx.fillText(leyenda[estado], 320, 241);
    }
    mapa.needsUpdate = true;
  }

  return { mapa, pintar };
}

// Auditoría ola 1 (20/12): Safari anterior a 18 ignora `ctx.filter` y no todos tienen `roundRect`. Sin desenfoque, las
// sombras de contacto y la luz de pared quedaban como parches duros. Estas ayudas usan el filtro si está y, si no,
// la sombra del lienzo (shadowBlur), que existe en todos: la forma se dibuja fuera del lienzo y solo cae su sombra.
const FUERA_DEL_LIENZO = 8192;

export function soportaFiltro(ctx: CanvasRenderingContext2D): boolean {
  if (!("filter" in ctx)) return false;
  const previo = ctx.filter;
  ctx.filter = "blur(1px)";
  const ok = ctx.filter === "blur(1px)";
  ctx.filter = previo;
  return ok;
}

/** Rellena lo que traza `trazar` con el color dado y desenfoque de `radio` px (en píxeles del lienzo). */
export function rellenoDesenfocado(ctx: CanvasRenderingContext2D, radio: number, color: string, trazar: () => void) {
  ctx.save();
  ctx.fillStyle = color;
  if (soportaFiltro(ctx)) {
    ctx.filter = "blur(" + radio + "px)";
    trazar();
  } else {
    // Se corre el dibujo en el espacio del lienzo (antes de la transformación actual) y la sombra lo devuelve.
    const m = ctx.getTransform();
    ctx.setTransform(1, 0, 0, 1, -FUERA_DEL_LIENZO, 0);
    ctx.transform(m.a, m.b, m.c, m.d, m.e, m.f);
    // La forma va opaca: la sombra toma el alfa del color (y el globalAlpha), igual que el relleno con filtro.
    ctx.fillStyle = "#000";
    ctx.shadowColor = color;
    ctx.shadowBlur = radio * 2;
    ctx.shadowOffsetX = FUERA_DEL_LIENZO;
    ctx.shadowOffsetY = 0;
    trazar();
  }
  ctx.restore();
}

/** `roundRect` donde existe; si no, el mismo contorno con arcos. */
export function rectanguloRedondeado(ctx: CanvasRenderingContext2D, x: number, y: number, ancho: number, alto: number, radio: number) {
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(x, y, ancho, alto, radio);
    return;
  }
  ctx.moveTo(x + radio, y);
  ctx.arcTo(x + ancho, y, x + ancho, y + alto, radio);
  ctx.arcTo(x + ancho, y + alto, x, y + alto, radio);
  ctx.arcTo(x, y + alto, x, y, radio);
  ctx.arcTo(x, y, x + ancho, y, radio);
  ctx.closePath();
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

// Corte tangencial del tronco. La misma tabla de anillos da fibras rectas
// en los bordes y arcos más anchos al pasar cerca de la médula.
export function nogal(ligero: boolean) {
  const n = ligero ? 512 : 1024;
  // La fibra es longitudinal. Conviene concentrar muestras en el eje corto.
  const ctx = lienzo(n, n);
  const datos = ctx.createImageData(n, n);
  // Datos lineales separados del albedo. Verde = rugosidad, rojo = relieve.
  const fisica = lienzo(n, n);
  const canales = fisica.createImageData(n, n);
  const aleatorio = azar(131);
  const muestras = Float32Array.from({ length: 8192 }, aleatorio);
  function ruido(t: number) {
    const i = Math.floor(t);
    return muestras[i & 8191] + (muestras[(i + 1) & 8191] - muestras[i & 8191]) * (t - i);
  }
  function curva(t: number) {
    const i = Math.floor(t);
    const a = t - i;
    return ruido(i + a * a * (3 - 2 * a));
  }
  // Se calcula una sola vez la alternancia de madera temprana y tardía.
  const anillos = Float32Array.from({ length: 8192 }, (_, i) => {
    const v = i / 4;
    const anillo = Math.sin(v * 0.51 + 5 * curva(v / 36) + ruido(v / 7));
    return 0.72 + 0.29 * ruido(v / 28) + 0.18 * ruido(v / 4)
      - 0.15 * anillo ** 8 + 0.14 * (ruido(v * 1.5) - 0.5);
  });
  // Cada listón mide 19 cm sobre el tablero de 115 cm. Usar milímetros
  // para las fibras conserva su escala al bajar la resolución en celular.
  const paso = 1150 / n;
  const ejes = [-60, 198, 285, 30, -95, 314];
  for (const [tabla, eje] of ejes.entries()) {
    const tono = 0.87 + 0.19 * aleatorio();
    const desde = Math.floor(n * tabla / ejes.length);
    const hasta = Math.floor(n * (tabla + 1) / ejes.length);
    for (let i = 0; i < n; i++) {
      const x = i * 3600 / n + tabla * 5763;
      const centro = eje - 16 + 34 * curva(x / 720) + 5 * curva(x / 160);
      const fondo = 24 + 72 * curva(x / 980) + 12 * curva(x / 160);
      const deriva = 0.75 * ruido(x / 20) + 0.25 * ruido(x / 7);
      const fibra = 2 * ruido(x / 15);
      for (let j = desde; j < hasta; j++) {
        const y = (j - desde) * paso;
        const radio = Math.sqrt((y - centro) ** 2 + fondo ** 2);
        const v = radio + deriva + 1.2 * ruido(y / 39 + x / 120);
        const poro = ruido(y * 1.7 + v * 2 + fibra) - 0.5;
        const veta = anillos[(tabla * 1117 + Math.floor(v * 4)) & 8191];
        const grano = muestras[(i * 29 + j * 337) & 8191] - 0.5;
        const junta = j === desde;
        const luz = tono * (veta + 0.19 * poro + 0.09 * grano) * (junta ? 0.7 : 1);
        const k = (j * n + i) * 4;
        datos.data[k] = 104 * luz;
        datos.data[k + 1] = 64 * luz;
        datos.data[k + 2] = 41 * luz;
        datos.data[k + 3] = 255;
        canales.data[k] = junta ? 18 : 145 * veta + 40 * poro + 18 * grano;
        canales.data[k + 1] = junta ? 180 : 98 + 56 * (1 - veta) - 34 * poro + 12 * grano;
        canales.data[k + 3] = 255;
      }
    }
  }
  ctx.putImageData(datos, 0, 0);
  fisica.putImageData(canales, 0, 0);
  const poros = new CanvasTexture(fisica.canvas);
  poros.anisotropy = 4;
  return { veta: textura(ctx), poros };
}

// Penumbra de objetos apoyados. Las dos escalas dejan el centro firme
// y el contorno blando, incluso sin mapa de sombras en la GPU.
export function contacto(rectangular: boolean) {
  const ctx = lienzo(256, 256);
  for (const radio of [19, 4]) {
    ctx.globalAlpha = radio === 19 ? 0.62 : 0.78;
    rellenoDesenfocado(ctx, radio, "#080506", () => {
      ctx.beginPath();
      if (rectangular) rectanguloRedondeado(ctx, 47, 47, 162, 162, 8);
      else ctx.arc(128, 128, 81, 0, 2 * Math.PI);
      ctx.fill();
    });
  }
  return textura(ctx);
}

// Reflejos para los metales y el esmalte. En el mapa equirectangular el
// frente está a 3/4 del ancho, la ventana a la derecha y la lámpara a la izquierda.
export function reflejos() {
  const ctx = lienzo(512, 256);
  const sala = ctx.createLinearGradient(0, 0, 0, 256);
  sala.addColorStop(0, "#394057");
  sala.addColorStop(0.48, "#24232a");
  sala.addColorStop(0.56, "#100e0d");
  sala.addColorStop(1, "#70402a");
  ctx.fillStyle = sala;
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = "#b1c9e9";
  for (let x = 225; x < 280; x += 20) ctx.fillRect(x, 49, 17, 84);
  ctx.fillStyle = "#ffe2ab";
  ctx.beginPath();
  ctx.ellipse(456, 76, 36, 25, -0.38, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#8491a3";
  ctx.fillRect(79, 92, 98, 47);
  const mapa = textura(ctx);
  mapa.mapping = EquirectangularReflectionMapping;
  return mapa;
}

// El centro queda libre para la tipografía proyectada en el cristal.
// Un mismo reflejo recorre los biseles del aro exterior y su filete interior.
export function vidrio(ligero: boolean) {
  const escala = ligero ? 1 : 2;
  const ctx = lienzo(640 * escala, 360 * escala);
  ctx.scale(escala, escala);
  ctx.translate(320, 180);
  const fondo = ctx.createRadialGradient(0, 0, 32, 0, 0, 375);
  fondo.addColorStop(0, "#0d1016");
  fondo.addColorStop(0.66, "#19212c");
  fondo.addColorStop(0.81, "#10151d");
  fondo.addColorStop(1, "#06080d");
  ctx.fillStyle = fondo;
  ctx.fillRect(-320, -180, 640, 360);

  const oro = ctx.createLinearGradient(-270, -110, 270, 110);
  oro.addColorStop(0, "#ffe3a0");
  oro.addColorStop(0.13, "#ac783e");
  oro.addColorStop(0.38, "#362921");
  oro.addColorStop(0.73, "#362921");
  oro.addColorStop(0.92, "#b98a47");
  oro.addColorStop(1, "#f8d99d");
  function aro(radio: number, ancho: number, tinta: string | CanvasGradient, opacidad: number) {
    ctx.globalAlpha = opacidad;
    ctx.strokeStyle = tinta;
    ctx.lineWidth = ancho;
    ctx.beginPath();
    ctx.arc(0, 0, radio, 0, 2 * Math.PI);
    ctx.stroke();
  }
  ctx.shadowColor = "black";
  ctx.shadowBlur = 14 * escala;
  ctx.shadowOffsetY = 5 * escala;
  aro(296, 24, "#07090e", 0.96);
  ctx.shadowBlur = ctx.shadowOffsetY = 0;
  ctx.shadowColor = "transparent";
  aro(296, 21, "#1d232b", 1);
  aro(305, 1, oro, 0.32);
  aro(286, 2, oro, 0.84);
  aro(276, 1, oro, 0.48);

  const reflejo = ctx.createLinearGradient(-282, -172, 278, 158);
  reflejo.addColorStop(0, "rgba(255,184,99,.16)");
  reflejo.addColorStop(0.32, "rgba(255,184,99,0)");
  reflejo.addColorStop(0.76, "rgba(150,195,245,0)");
  reflejo.addColorStop(1, "rgba(150,195,245,.07)");
  ctx.globalAlpha = 1;
  ctx.fillStyle = reflejo;
  ctx.fillRect(-320, -180, 640, 360);
  return textura(ctx);
}

// Luz indirecta en la pared de 5 × 3 m. El rebote ámbar de la lámpara
// y la persiana azul comparten la textura emisiva, también en celular.
export function luzDePared() {
  const ctx = lienzo(1024, 640);
  ctx.fillStyle = "black";
  ctx.fillRect(0, 0, 1024, 640);
  ctx.save();
  ctx.translate(728, 298);
  ctx.rotate(-0.28);
  ctx.scale(1.45, 1);
  const luz = ctx.createRadialGradient(0, 0, 4, 0, 0, 266);
  luz.addColorStop(0, "#85b2e3");
  luz.addColorStop(1, "black");
  ctx.fillStyle = luz;
  ctx.globalAlpha = 0.42;
  ctx.fillRect(-266, -266, 532, 532);
  ctx.globalAlpha = 1;
  if (soportaFiltro(ctx)) {
    ctx.filter = "blur(5px)";
    for (let i = -6; i <= 6; i++) ctx.fillRect(-260, i * 38, 520, 14);
  } else {
    // Sin filtro: la persiana (pintada con degradé, que la sombra no copia) se suaviza con copias corridas de a 1 px.
    ctx.globalAlpha = 1 / 9;
    for (let i = -6; i <= 6; i++) for (let k = -4; k <= 4; k++) ctx.fillRect(-260, i * 38 + k, 520, 14);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  ctx.translate(512, 640 * 2.2 / 3);
  ctx.scale(1024 / 5, -640 / 3);
  ctx.save();
  ctx.translate(-0.51, 0.31);
  ctx.rotate(0.38);
  ctx.scale(1, 0.68);
  const rebote = ctx.createRadialGradient(0, 0, 0, 0, 0, 0.92);
  rebote.addColorStop(0, "#e9954a");
  rebote.addColorStop(0.32, "#ae5927");
  rebote.addColorStop(0.68, "#4b2010");
  rebote.addColorStop(1, "rgba(45,18,8,0)");
  ctx.fillStyle = rebote;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
  rellenoDesenfocado(ctx, 14, "rgba(0,0,0,.74)", () => {
    ctx.fillRect(-0.33, 0.05, 0.79, 0.47);
    ctx.fillRect(-2.5, -0.2, 5, 0.24);
  });
  return textura(ctx);
}

export function esmalte() {
  const ctx = lienzo(64, 128);
  const luz = ctx.createLinearGradient(0, 128, 0, 0);
  luz.addColorStop(0, "#f6ae54");
  luz.addColorStop(0.24, "#ffce72");
  luz.addColorStop(0.55, "#ffecb5");
  luz.addColorStop(1, "#fffbea");
  ctx.fillStyle = luz;
  ctx.fillRect(0, 0, 64, 128);
  grano(ctx, 6);
  return textura(ctx);
}

// La espuma se acumula junto a la porcelana y se abre hacia el asa.
export function cafe() {
  const ctx = lienzo(128, 128);
  const r = azar(157);
  const espuma = ctx.createRadialGradient(60, 61, 0, 64, 64, 64);
  espuma.addColorStop(0, "#1b0e07");
  espuma.addColorStop(0.74, "#371a0b");
  espuma.addColorStop(0.92, "#895125");
  espuma.addColorStop(1, "#d29752");
  ctx.fillStyle = espuma;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = "#4f240a";
  for (let i = 0; i < 110; i++) {
    const angulo = r() * 5.3;
    const radio = 58 - 9 * r() ** 3;
    ctx.beginPath();
    ctx.arc(64 + radio * Math.cos(angulo), 64 + radio * Math.sin(angulo), 0.4 + r() ** 3 * 2, 0, Math.PI * 2);
    ctx.fill();
  }
  grano(ctx, 12);
  return textura(ctx);
}

export function superficie(color: string, intensidad: number, lado = 512) {
  const ctx = lienzo(lado, lado);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, lado, lado);
  grano(ctx, intensidad);
  return textura(ctx);
}

// Cuero grafito. El pespunte queda a 5 mm del canto del tapete de 64 × 31 cm.
export function tapete(ligero: boolean) {
  const escala = ligero ? 1 : 2;
  const ctx = lienzo(512 * escala, 256 * escala);
  ctx.scale(escala, escala);
  ctx.fillStyle = "#292a2b";
  ctx.fillRect(0, 0, 512, 256);
  ctx.beginPath();
  ctx.rect(4, 4, 504, 248);
  ctx.strokeStyle = "#151516";
  ctx.lineWidth = 1.7;
  ctx.stroke();
  ctx.strokeStyle = "#807260";
  ctx.lineWidth = 0.7;
  ctx.setLineDash([2.5, 1.5]);
  ctx.stroke();
  grano(ctx, 19);
  return textura(ctx);
}

// Mástil inclinado y abanico de tensores del puente peatonal.
function puente(ctx: CanvasRenderingContext2D, tinta: string) {
  ctx.fillStyle = ctx.strokeStyle = tinta;
  ctx.fillRect(0, 396, 480, 8);
  ctx.beginPath();
  ctx.moveTo(271, 436);
  ctx.lineTo(76, 92);
  ctx.lineTo(299, 436);
  ctx.fill();
  ctx.beginPath();
  for (let i = 0; i < 24; i++) {
    ctx.moveTo(81 + 6.5 * i, 101 + 11.4 * i);
    ctx.lineTo(4 + 10 * i, 396);
  }
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

// El mismo perfil de edificios de la Oficina, en lámina o en panorámica.
function edificios(ctx: CanvasRenderingContext2D, tinta: string, luz: string, panorama: boolean) {
  const torres = torresDeEnfrente().sort((a, b) => a.z - b.z);
  const bloques = panorama ? [...torres, ...manzanasDeAtras()] : torres;
  for (const bloque of bloques) {
    const r = azar(bloque.semilla);
    const x = bloque.x - bloque.ancho / 2;
    const h = bloque.alto;
    const w = bloque.ancho;
    const intensidad = bloque.z < -140 ? 0.5 : 1;
    ctx.globalAlpha = intensidad;
    ctx.fillStyle = tinta;
    ctx.fillRect(x, -h, w, h);
    ctx.fillStyle = luz;
    if (panorama) {
      ctx.globalAlpha = intensidad * 0.3;
      ctx.fillRect(x, -h, w, 0.65);
      ctx.fillRect(x, -h, 0.45, h);
      ctx.globalAlpha = intensidad * 0.08;
      ctx.fillRect(x, -h, w * 0.23, h);
    }
    for (let y = 3 - h; y < -1; y += 4) {
      ctx.globalAlpha = intensidad * 0.4;
      ctx.fillRect(x, y, w * 0.23, 0.7);
      if (panorama) {
        for (let dx = w * 0.28; dx < w - 2; dx += 2.6) {
          ctx.globalAlpha = intensidad * (r() > 0.77 ? r() : 0.05);
          ctx.fillRect(x + dx, y, 1.6, 1.55);
        }
      } else if (r() > 0.74) {
        ctx.fillRect(x + w * 0.44, y, w * 0.45, 1.2);
      }
    }
  }
  ctx.globalAlpha = 1;
}

// Panorámica 4:1 del selector. Se pinta una vez, sin animar las luces.
export function costanera(ctx: CanvasRenderingContext2D) {
  const { width, height } = ctx.canvas;
  const r = azar(316);
  const orilla = 362;
  const oro = PALETA_CIUDAD.oro;
  ctx.save();
  ctx.scale(width / 2048, height / 512);
  ctx.save();
  ctx.translate(1024, orilla);
  ctx.scale(3.45, 1.85);
  edificios(ctx, PALETA_CIUDAD.aguaReflejo, oro, true);
  ctx.restore();
  ctx.save();
  ctx.translate(500, -22);
  ctx.scale(1.82, 0.88);
  ctx.globalAlpha = 0.72;
  puente(ctx, oro);
  ctx.restore();

  ctx.fillStyle = oro;
  for (let x = 0; x < 2048; x += 17) {
    ctx.globalAlpha = r() * 0.65;
    ctx.fillRect(x, orilla - 5, 12, 2);
  }
  // Una sola copia reducida del perfil para no leer el lienzo de destino
  // en cada banda del reflejo. El agua pierde detalle hacia la cámara.
  const reflejo = lienzo(1024, 181);
  reflejo.drawImage(ctx.canvas, 0, 0, width, height * orilla / 512, 0, 0, 1024, 181);
  for (let y = 0; y < 150; y += 2) {
    ctx.globalAlpha = (0.12 + r() * 0.55) * (1 - y / 150);
    ctx.drawImage(reflejo.canvas, 0, 179 - y, 1024, 2,
      (r() - 0.5) * (8 + y * 0.6), orilla + y, 2048, 1.7);
  }
  ctx.restore();
}

// Díptico de la costanera de la Oficina desde el otro lado del dique.
export function grabado(nocturno: boolean) {
  const ctx = lienzo(384, 512);
  ctx.scale(0.8, 0.8);
  const aleatorio = azar(nocturno ? 12 : 83);
  const tinta = nocturno ? PALETA_CIUDAD.aguaReflejo : "#302723";
  const papel = nocturno ? "#cbb896" : "#e3d2af";
  const cielo = ctx.createLinearGradient(0, 0, 0, 421);
  cielo.addColorStop(0, nocturno ? PALETA_CIUDAD.perfil : "#cda981");
  cielo.addColorStop(1, nocturno ? "#477078" : papel);
  ctx.fillStyle = cielo;
  ctx.fillRect(0, 0, 480, 640);
  ctx.fillStyle = nocturno ? papel : "#ad4827";
  ctx.beginPath();
  ctx.arc(nocturno ? 337 : 152, nocturno ? 191 : 239, nocturno ? 65 : 119, 0, Math.PI * 2);
  ctx.fill();
  const orilla = 418;
  ctx.save();
  ctx.translate(nocturno ? 118 : 214, orilla);
  ctx.scale(0.94, nocturno ? 1.42 : 0.87);
  edificios(ctx, tinta, papel, false);
  ctx.restore();
  ctx.fillStyle = tinta;
  ctx.fillRect(0, orilla, 480, 640 - orilla);
  ctx.fillStyle = papel;
  for (let i = 0; i < 520; i++) {
    ctx.globalAlpha = aleatorio() * 0.54;
    ctx.fillRect(aleatorio() * 480, orilla + aleatorio() * 222, 2 + aleatorio() * 51, 1.4);
  }
  ctx.globalAlpha = 1;
  if (nocturno) { ctx.translate(480, 0); ctx.scale(-1, 1); }
  puente(ctx, nocturno ? papel : tinta);
  grano(ctx, 37);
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
